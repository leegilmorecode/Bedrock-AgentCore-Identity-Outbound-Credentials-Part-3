import {
  type ApiContract,
  toOpenApiDocument,
} from '@gilmore-rail/domain-api-kit/contract';
import * as cdk from 'aws-cdk-lib';
import * as agentcore from 'aws-cdk-lib/aws-bedrockagentcore';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

import type { GatewayReference } from '../agentcore-gateway';
import type { DomainApi } from '../domain-api';
import type { TeamCredentialReference } from '../team-credential';

interface GatewayApiTargetProps {
  gateway: GatewayReference;
  // goes in front of the tool name the model sees, i.e. timetable___findAffectedServices
  targetName: string;
  contract: ApiContract;
  api: DomainApi;
  // the token the gateway sends to this api, and to no other
  credential: TeamCredentialReference;
}

// how a domain team puts its api on the organisation's gateway. each operation in the contract
// becomes a tool, named by its operationId and described to the model by its description
export class GatewayApiTarget extends Construct {
  constructor(scope: Construct, id: string, props: GatewayApiTargetProps) {
    super(scope, id);

    const { gateway, targetName, contract, api, credential } = props;
    const stack = cdk.Stack.of(this);

    // lives with the team, so removing the team's stack also removes the access. the gateway can fetch
    // this team's token, and has no iam access to the api itself
    const access = new iam.CfnRolePolicy(this, `${id}Access`, {
      policyName: `use-${targetName}-credential`,
      roleName: gateway.roleName,
      policyDocument: new iam.PolicyDocument({
        statements: [
          new iam.PolicyStatement({
            actions: ['bedrock-agentcore:GetResourceOauth2Token'],
            resources: [credential.providerArn],
          }),
          new iam.PolicyStatement({
            actions: ['secretsmanager:GetSecretValue'],
            resources: [credential.secretArn],
          }),
        ],
      }),
    });

    const target = new agentcore.CfnGatewayTarget(this, `${id}Target`, {
      gatewayIdentifier: gateway.gatewayId,
      name: targetName,
      description: contract.description,
      targetConfiguration: {
        mcp: {
          openApiSchema: {
            inlinePayload: stack.toJsonString(
              toOpenApiDocument(contract, api.serverUrl),
            ),
          },
        },
      },
      // agentcore identity gets a token for the team's scope with the client credentials flow, and
      // reuses it until it expires
      credentialProviderConfigurations: [
        {
          credentialProviderType: 'OAUTH',
          credentialProvider: {
            oauthCredentialProvider: {
              providerArn: credential.providerArn,
              scopes: [credential.scope],
              grantType: 'CLIENT_CREDENTIALS',
            },
          },
        },
      ],
    });
    target.addResourceDependency(access);
  }
}
