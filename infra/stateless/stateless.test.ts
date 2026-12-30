import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';

import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';

import { getEnvironmentConfig } from '../app-config';
import { DisruptionDeskStatefulStack } from '../stateful/stateful';
import { DisruptionDeskStatelessStack } from './stateless';

const GATEWAY_ARN =
  'arn:aws:bedrock-agentcore:eu-west-1:111111111111:gateway/gw-1';

let template: Template;

beforeAll(() => {
  const consolePath = mkdtempSync(path.join(tmpdir(), 'console-'));
  writeFileSync(path.join(consolePath, 'index.html'), '<!doctype html>');

  const { env, stateful, stateless, shared } = getEnvironmentConfig('develop');
  const app = new cdk.App();
  const statefulStack = new DisruptionDeskStatefulStack(app, 'Stateful', {
    env,
    stateful,
    shared,
  });
  const stack = new DisruptionDeskStatelessStack(app, 'Stateless', {
    env,
    stateful,
    stateless: {
      ...stateless,
      costMonitoring: {
        ...stateless.costMonitoring,
        alertEmail: 'controller@example.com',
      },
    },
    shared,
    table: statefulStack.table,
    gateway: {
      gatewayId: 'gw-1',
      gatewayArn: GATEWAY_ARN,
      gatewayUrl: 'https://gw-1.example.com/mcp',
      roleName: 'gateway-role',
    },
    consolePath,
  });

  template = Template.fromStack(stack);
});

describe('DisruptionDeskStatelessStack', () => {
  it('runs the agent on agentcore runtime over http with the model configured', () => {
    template.hasResourceProperties('AWS::BedrockAgentCore::Runtime', {
      AgentRuntimeName: 'gilmore_rail_desk_develop',
      ProtocolConfiguration: 'HTTP',
      NetworkConfiguration: { NetworkMode: 'PUBLIC' },
      EnvironmentVariables: Match.objectLike({
        MODEL_ID: 'eu.amazon.nova-2-lite-v1:0',
        MODEL_EFFORT: 'model-default',
      }),
    });
  });

  it('lets the agent invoke only its own model', () => {
    template.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: [
              'bedrock:InvokeModel',
              'bedrock:InvokeModelWithResponseStream',
            ],
            Resource: Match.arrayWith([
              'arn:aws:bedrock:*::foundation-model/amazon.nova-2-lite-v1:0*',
            ]),
          }),
        ]),
      },
    });
  });

  it('gives the agent the gateway, and permission to call only that gateway', () => {
    template.hasResourceProperties('AWS::BedrockAgentCore::Runtime', {
      EnvironmentVariables: Match.objectLike({
        GATEWAY_URL: 'https://gw-1.example.com/mcp',
      }),
    });
    template.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: 'bedrock-agentcore:InvokeGateway',
            Resource: GATEWAY_ARN,
          }),
        ]),
      },
    });
  });

  it('charts gateway calls with the dimensions agentcore publishes', () => {
    const [dashboard] = Object.values(
      template.findResources('AWS::CloudWatch::Dashboard'),
    );
    const body = JSON.stringify(dashboard).replaceAll('\\', '');

    expect(body).toContain(
      '"Invocations","Operation","InvokeGateway","Protocol","MCP",{',
    );
  });

  it('charts the cognito tokens issued, and adds their cost to the total', () => {
    const [dashboard] = Object.values(
      template.findResources('AWS::CloudWatch::Dashboard'),
    );
    const body = JSON.stringify(dashboard).replaceAll('\\', '');

    expect(body).toContain(
      '"AWS/Usage","CallCount","Class","None","Resource","ClientAuthentication","Service","Cognito User Pool","Type","API",{',
    );
    expect(body).toContain('FILL(tokensIssued,0)*0.00225');
    expect(body).toContain('model + runtime + gateway + tokens');
  });

  it('charts the token requests for each team, and any that fail', () => {
    const [dashboard] = Object.values(
      template.findResources('AWS::CloudWatch::Dashboard'),
    );
    const body = JSON.stringify(dashboard).replaceAll('\\', '');

    for (const target of [
      'timetable',
      'fleet',
      'incident',
      'route-knowledge',
    ]) {
      expect(body).toContain(
        `"ResourceAccessTokenFetchSuccess","ProviderName","gilmore-rail-${target}-develop","TokenVault","default","Type","M2M",{`,
      );
    }
    expect(body).toContain('"ResourceAccessTokenFetchFailures",{');
  });

  it('raises the web function timeout so the stream is not cut at 30 seconds', () => {
    template.hasResourceProperties('AWS::Lambda::WebFunctionRevision', {
      ServiceConfig: Match.objectLike({ TimeoutSeconds: 300 }),
    });
  });

  it('serves the console from s3 and the api from the web function without caching', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
        CacheBehaviors: [
          Match.objectLike({
            PathPattern: '/v1/*',
            Compress: false,
            CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
          }),
        ],
      }),
    });
  });

  it('emails an alert when the estimated hourly model cost is too high', () => {
    template.hasResourceProperties('AWS::CloudWatch::Alarm', {
      Threshold: 0.5,
      TreatMissingData: 'notBreaching',
      Metrics: Match.arrayWith([
        Match.objectLike({
          MetricStat: Match.objectLike({
            Metric: Match.objectLike({
              Namespace: 'AWS/Bedrock',
              Dimensions: [
                { Name: 'ModelId', Value: 'eu.amazon.nova-2-lite-v1:0' },
              ],
            }),
          }),
        }),
      ]),
    });
    template.hasResourceProperties('AWS::SNS::Subscription', {
      Protocol: 'email',
      Endpoint: 'controller@example.com',
    });
  });

  it('lets cloudwatch publish the alarm to the alerts topic', () => {
    template.hasResourceProperties('AWS::SNS::TopicPolicy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Action: 'sns:Publish',
            Principal: { Service: 'cloudwatch.amazonaws.com' },
          }),
        ]),
      },
    });
  });

  it('never fixes a log group name', () => {
    for (const logGroup of Object.values(
      template.findResources('AWS::Logs::LogGroup'),
    )) {
      expect(typeof logGroup.Properties?.LogGroupName).not.toBe('string');
    }
  });

  it('sets a $5 monthly budget that credits do not hide', () => {
    template.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: Match.objectLike({
        BudgetLimit: { Amount: 5, Unit: 'USD' },
        TimeUnit: 'MONTHLY',
        CostTypes: { IncludeCredit: false, IncludeRefund: false },
      }),
      NotificationsWithSubscribers: Match.arrayWith([
        Match.objectLike({
          Notification: Match.objectLike({
            NotificationType: 'ACTUAL',
            Threshold: 80,
          }),
        }),
      ]),
    });
  });
});
