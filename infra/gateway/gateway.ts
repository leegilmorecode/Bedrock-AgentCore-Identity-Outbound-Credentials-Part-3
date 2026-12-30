import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import {
  AgentCoreGateway,
  type GatewayReference,
  TokenIssuer,
  type TokenIssuerReference,
} from '../app-constructs';
import type { Stage } from '../types';
import { getRemovalPolicyFromStage } from '../utils';

export interface GatewayStackProps extends cdk.StackProps {
  shared: {
    stage: Stage | string;
  };
}

// owned by the platform team: the organisation's one front door for agents, and the user pool that
// issues each domain team's tokens. it knows nothing about the domain teams, who add their own scope,
// credential and target from infra/domains
export class PlatformGatewayStack extends cdk.Stack {
  public readonly gateway: GatewayReference;
  public readonly tokenIssuer: TokenIssuerReference;

  constructor(scope: Construct, id: string, props: GatewayStackProps) {
    super(scope, id, props);

    const { stage } = props.shared;

    this.gateway = new AgentCoreGateway(this, 'AgentGateway', {
      gatewayName: `gilmore-rail-${stage}`,
      description: `GilmoreRAIL agent gateway ${stage}`,
    }).gateway;

    this.tokenIssuer = new TokenIssuer(this, 'TokenIssuer', {
      name: `gilmore-rail-${stage}`,
      removalPolicy: getRemovalPolicyFromStage(stage),
    }).issuer;

    new cdk.CfnOutput(this, 'GatewayUrl', {
      description: 'The agent gateway (IAM auth, serves mcp on /mcp)',
      value: this.gateway.gatewayUrl,
    });

    new cdk.CfnOutput(this, 'TokenIssuerUrl', {
      description:
        "Where the gateway gets each team's token (client credentials)",
      value: this.tokenIssuer.domainUrl,
    });
  }
}
