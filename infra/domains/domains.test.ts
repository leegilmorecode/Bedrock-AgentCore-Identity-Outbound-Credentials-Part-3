import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';

import { getEnvironmentConfig } from '../app-config';
import { PlatformGatewayStack } from '../gateway/gateway';
import {
  FleetDomainStack,
  IncidentDomainStack,
  RouteKnowledgeDomainStack,
  TimetableDomainStack,
} from '.';

const domains = {
  TimetableDomainStack,
  FleetDomainStack,
  IncidentDomainStack,
  RouteKnowledgeDomainStack,
};
type DomainName = keyof typeof domains;

let gateway: Template;
let gatewayStack: PlatformGatewayStack;
const stacks = {} as Record<DomainName, cdk.Stack>;

const nested = (name: DomainName, id: 'Data' | 'Api') =>
  Template.fromStack(stacks[name].node.findChild(id) as cdk.NestedStack);

beforeAll(() => {
  const { env, shared } = getEnvironmentConfig('develop');
  const app = new cdk.App();
  gatewayStack = new PlatformGatewayStack(app, 'Gateway', { env, shared });
  for (const [name, DomainStack] of Object.entries(domains)) {
    stacks[name as DomainName] = new DomainStack(app, name, {
      env,
      shared,
      gateway: gatewayStack.gateway,
      tokenIssuer: gatewayStack.tokenIssuer,
    });
  }
  gateway = Template.fromStack(gatewayStack);
});

const templates = () => [
  gateway,
  ...Object.keys(domains).flatMap((name) => [
    Template.fromStack(stacks[name as DomainName]),
    nested(name as DomainName, 'Data'),
    nested(name as DomainName, 'Api'),
  ]),
];

describe('PlatformGatewayStack', () => {
  it('never sets a protocol type, so later parts can add http targets', () => {
    gateway.resourceCountIs('AWS::BedrockAgentCore::Gateway', 1);
    gateway.hasResourceProperties('AWS::BedrockAgentCore::Gateway', {
      ProtocolType: Match.absent(),
      AuthorizerType: 'AWS_IAM',
    });
  });

  it('owns one user pool, with a domain that does not give away the account id', () => {
    const { env } = getEnvironmentConfig('develop');
    gateway.resourceCountIs('AWS::Cognito::UserPool', 1);
    gateway.hasResourceProperties('AWS::Cognito::UserPoolDomain', {
      Domain: Match.stringLikeRegexp('^gilmore-rail-develop-[0-9a-f]{8}$'),
    });
    expect(JSON.stringify(gateway.toJSON())).not.toContain(
      `-${env.account}.auth`,
    );
  });

  it('lets the gateway ask for tokens, but grants no team credential itself', () => {
    const policies = JSON.stringify(gateway.findResources('AWS::IAM::Policy'));
    expect(policies).toContain('bedrock-agentcore:GetWorkloadAccessToken');
    expect(policies).toContain('token-vault/default');
    expect(policies).not.toContain('oauth2credentialprovider');
    expect(policies).not.toContain('secretsmanager');
  });
});

describe.each<[DomainName, string, string]>([
  ['TimetableDomainStack', 'timetable', 'findAffectedServices'],
  ['FleetDomainStack', 'fleet', 'findAvailableUnits'],
  ['IncidentDomainStack', 'incident', 'recordIncident'],
  ['RouteKnowledgeDomainStack', 'route-knowledge', 'searchRouteKnowledge'],
])('%s', (id, target, tool) => {
  const scope = `${target}/invoke`;

  it('only lets its own scope into the api', () => {
    const template = nested(id, 'Api');

    template.allResourcesProperties('AWS::ApiGateway::Method', {
      AuthorizationType: 'COGNITO_USER_POOLS',
      AuthorizationScopes: [scope],
    });
    const [resourceServerId] = Object.keys(
      template.findResources('AWS::Cognito::UserPoolResourceServer'),
    );
    template.resourceCountIs('AWS::Cognito::UserPoolResourceServer', 1);
    template.hasResourceProperties('AWS::Cognito::UserPoolResourceServer', {
      Identifier: target,
      Scopes: [Match.objectLike({ ScopeName: 'invoke' })],
    });
    template.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      GenerateSecret: true,
      AllowedOAuthFlows: ['client_credentials'],
      // <team>/invoke, made from the resource server so cognito creates it first
      AllowedOAuthScopes: [
        { 'Fn::Join': ['', [{ Ref: resourceServerId }, '/invoke']] },
      ],
    });
  });

  it('attaches the api to the gateway with its own oauth credential', () => {
    const template = nested(id, 'Api');
    const [providerId] = Object.keys(
      template.findResources('AWS::BedrockAgentCore::OAuth2CredentialProvider'),
    );

    template.resourceCountIs('AWS::BedrockAgentCore::GatewayTarget', 1);
    template.hasResourceProperties('AWS::BedrockAgentCore::GatewayTarget', {
      Name: target,
      CredentialProviderConfigurations: [
        {
          CredentialProviderType: 'OAUTH',
          CredentialProvider: {
            OauthCredentialProvider: {
              ProviderArn: {
                'Fn::GetAtt': [providerId, 'CredentialProviderArn'],
              },
              Scopes: [scope],
              GrantType: 'CLIENT_CREDENTIALS',
            },
          },
        },
      ],
    });
    expect(
      JSON.stringify(
        template.findResources('AWS::BedrockAgentCore::GatewayTarget'),
      ),
    ).toContain(tool);
  });

  it('gives the gateway only its own credential, and no iam access to the api', () => {
    const template = nested(id, 'Api');
    const [providerId] = Object.keys(
      template.findResources('AWS::BedrockAgentCore::OAuth2CredentialProvider'),
    );

    template.hasResourceProperties('AWS::IAM::RolePolicy', {
      PolicyDocument: {
        Statement: [
          Match.objectLike({
            Action: 'bedrock-agentcore:GetResourceOauth2Token',
            Resource: { 'Fn::GetAtt': [providerId, 'CredentialProviderArn'] },
          }),
          Match.objectLike({ Action: 'secretsmanager:GetSecretValue' }),
        ],
      },
    });
    expect(
      JSON.stringify(template.findResources('AWS::IAM::RolePolicy')),
    ).toContain(`oauth2/gilmore-rail-${target}-develop-*`);
  });

  it('keeps the client secret out of the template', () => {
    const template = nested(id, 'Api');
    const [clientId] = Object.keys(
      template.findResources('AWS::Cognito::UserPoolClient'),
    );

    template.hasResourceProperties(
      'AWS::BedrockAgentCore::OAuth2CredentialProvider',
      {
        CredentialProviderVendor: 'CognitoOauth2',
        Oauth2ProviderConfigInput: {
          IncludedOauth2ProviderConfig: Match.objectLike({
            ClientSecret: { 'Fn::GetAtt': [clientId, 'ClientSecret'] },
          }),
        },
      },
    );
    // the l2's userPoolClientSecret would read it back with a custom resource
    expect(
      Object.keys(
        template.findResources('Custom::DescribeCognitoUserPoolClient'),
      ),
    ).toHaveLength(0);
  });
});

it('never calls an api with the gateway role, or with iam', () => {
  for (const template of templates()) {
    const json = JSON.stringify(template.toJSON());
    expect(json).not.toContain('GATEWAY_IAM_ROLE');
    expect(json).not.toContain('execute-api:Invoke');
  }
});

it('never fixes a log group name', () => {
  for (const template of templates()) {
    for (const logGroup of Object.values(
      template.findResources('AWS::Logs::LogGroup'),
    )) {
      expect(typeof logGroup.Properties?.LogGroupName).not.toBe('string');
    }
  }
});

it('lets each team deploy with only the gateway, and no other team', () => {
  for (const stack of Object.values(stacks)) {
    // resolves the references to other stacks
    Template.fromStack(stack);
    expect(stack.dependencies).toEqual([gatewayStack]);
  }
});

describe('stores', () => {
  it.each<DomainName>([
    'TimetableDomainStack',
    'FleetDomainStack',
    'IncidentDomainStack',
  ])('%s has its own table', (id) => {
    nested(id, 'Data').resourceCountIs('AWS::DynamoDB::GlobalTable', 1);
  });

  it('keeps route knowledge in a knowledge base, which only its own api can search', () => {
    nested('RouteKnowledgeDomainStack', 'Data').resourceCountIs(
      'AWS::Bedrock::KnowledgeBase',
      1,
    );
    for (const id of [
      'TimetableDomainStack',
      'FleetDomainStack',
      'IncidentDomainStack',
    ] as const) {
      expect(JSON.stringify(nested(id, 'Api').toJSON())).not.toContain(
        'bedrock:Retrieve',
      );
    }
  });
});
