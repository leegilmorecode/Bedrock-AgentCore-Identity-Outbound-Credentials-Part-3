import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import type { DomainStackProps } from '../domain-props';
import { RouteKnowledgeStatefulStack } from './route-knowledge-stateful';
import { RouteKnowledgeStatelessStack } from './route-knowledge-stateless';

// everything the Network Operations team deploys. it depends on the platform team's gateway, and on no other team
export class RouteKnowledgeDomainStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: DomainStackProps) {
    super(scope, id, props);

    const {
      shared: { stage, logLevel },
      gateway,
      tokenIssuer,
    } = props;

    const { knowledgeBaseId, knowledgeBaseArn } =
      new RouteKnowledgeStatefulStack(this, 'Data', { stage });
    const { apiUrl } = new RouteKnowledgeStatelessStack(this, 'Api', {
      stage,
      logLevel,
      gateway,
      tokenIssuer,
      knowledgeBaseId,
      knowledgeBaseArn,
    });

    new cdk.CfnOutput(this, 'RouteKnowledgeApiUrl', {
      description:
        "The route knowledge api (only accepts its own team's token)",
      value: apiUrl,
    });

    new cdk.CfnOutput(this, 'RouteKnowledgeBaseId', {
      description: 'The knowledge base behind the route knowledge api',
      value: knowledgeBaseId,
    });
  }
}
