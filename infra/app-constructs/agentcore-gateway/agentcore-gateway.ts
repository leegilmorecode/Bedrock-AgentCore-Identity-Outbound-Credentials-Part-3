import * as cdk from 'aws-cdk-lib';
import * as agentcore from 'aws-cdk-lib/aws-bedrockagentcore';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

interface AgentCoreGatewayProps {
  gatewayName: string;
  description: string;
}

export interface GatewayReference {
  gatewayId: string;
  gatewayArn: string;
  gatewayUrl: string;
  roleName: string;
}

// the l2 Gateway always sets the mcp protocol type, so this uses the l1
export class AgentCoreGateway extends Construct {
  public readonly gateway: GatewayReference;

  constructor(scope: Construct, id: string, props: AgentCoreGatewayProps) {
    super(scope, id);

    const { gatewayName, description } = props;
    const { account, region } = cdk.Stack.of(this);

    // starts with no access to any api: each domain team grants it their own credential, and nothing else
    const role = new iam.Role(this, `${id}Role`, {
      assumedBy: new iam.ServicePrincipal('bedrock-agentcore.amazonaws.com', {
        conditions: {
          StringEquals: { 'aws:SourceAccount': account },
          ArnLike: {
            'aws:SourceArn': `arn:aws:bedrock-agentcore:${region}:${account}:gateway/*`,
          },
        },
      }),
    });

    // agentcore identity creates a workload identity for the gateway, named after it. the gateway proves
    // who it is with that identity before the token vault gives it a team's token. which token it may
    // have is up to each team, who grant it their own credential provider and secret
    const agentCore = `arn:aws:bedrock-agentcore:${region}:${account}`;
    const directory = `${agentCore}:workload-identity-directory/default`;
    const workloadIdentity = `${directory}/workload-identity/${gatewayName}-*`;
    role.addToPrincipalPolicy(
      new iam.PolicyStatement({
        actions: ['bedrock-agentcore:GetWorkloadAccessToken'],
        resources: [directory, workloadIdentity],
      }),
    );
    role.addToPrincipalPolicy(
      new iam.PolicyStatement({
        actions: ['bedrock-agentcore:GetResourceOauth2Token'],
        resources: [
          directory,
          workloadIdentity,
          `${agentCore}:token-vault/default`,
        ],
      }),
    );

    const gateway = new agentcore.CfnGateway(this, `${id}Gateway`, {
      name: gatewayName,
      description,
      roleArn: role.roleArn,
      // callers sign their requests, and need bedrock-agentcore:InvokeGateway
      authorizerType: 'AWS_IAM',
      // protocolType is left out on purpose. with MCP the gateway could only ever have mcp targets, and
      // later parts of the series add http targets (a2a agents and runtimes) to this same gateway.
      // /mcp still lists every tool without it
      protocolConfiguration: {
        // the gateway only accepts the versions listed here
        mcp: { supportedVersions: ['2025-11-25', '2026-07-28'] },
      },
      // passes an api's own error on to the model, which reads the valid values in it and tries again
      exceptionLevel: 'DEBUG',
    });

    this.gateway = {
      gatewayId: gateway.attrGatewayIdentifier,
      gatewayArn: gateway.attrGatewayArn,
      gatewayUrl: gateway.attrGatewayUrl,
      roleName: role.roleName,
    };
  }
}
