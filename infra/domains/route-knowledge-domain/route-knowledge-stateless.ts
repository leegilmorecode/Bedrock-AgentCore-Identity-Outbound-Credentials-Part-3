import * as path from 'node:path';

import { domainServices } from '@gilmore-rail/shared-domain';
import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import type { Construct } from 'constructs';
import { contract } from 'route-knowledge-domain/contract';

import {
  DomainApi,
  GatewayApiTarget,
  TeamCredential,
} from '../../app-constructs';
import { getRemovalPolicyFromStage } from '../../utils';
import type { DomainStatelessProps } from '../domain-props';

interface RouteKnowledgeStatelessProps extends DomainStatelessProps {
  knowledgeBaseId: string;
  knowledgeBaseArn: string;
}

const servicePath = path.join(
  __dirname,
  '../../../services/route-knowledge-domain',
);

// owned by the Network Operations team: their credential, their api, and its place on the gateway
export class RouteKnowledgeStatelessStack extends cdk.NestedStack {
  public readonly apiUrl: string;

  constructor(
    scope: Construct,
    id: string,
    props: RouteKnowledgeStatelessProps,
  ) {
    super(scope, id, props);

    const {
      stage,
      logLevel,
      gateway,
      tokenIssuer,
      knowledgeBaseId,
      knowledgeBaseArn,
    } = props;

    const { credential } = new TeamCredential(
      this,
      'RouteKnowledgeCredential',
      {
        issuer: tokenIssuer,
        team: domainServices.routeKnowledge.target,
        name: `gilmore-rail-route-knowledge-${stage}`,
      },
    );

    const api = new DomainApi(this, 'RouteKnowledgeApi', {
      name: `gilmore-rail-route-knowledge-${stage}`,
      contract,
      handlers: {
        searchRouteKnowledge: path.join(
          servicePath,
          'src/adapters/primary/search-route-knowledge/search-route-knowledge.adapter.ts',
        ),
      },
      environment: { KNOWLEDGE_BASE_ID: knowledgeBaseId },
      authorization: {
        userPool: tokenIssuer.userPool,
        scope: credential.scope,
      },
      logLevel,
      removalPolicy: getRemovalPolicyFromStage(stage),
    });
    for (const handler of api.functions) {
      handler.addToRolePolicy(
        new iam.PolicyStatement({
          actions: ['bedrock:Retrieve'],
          resources: [knowledgeBaseArn],
        }),
      );
    }

    new GatewayApiTarget(this, 'RouteKnowledgeGatewayTarget', {
      gateway,
      targetName: domainServices.routeKnowledge.target,
      contract,
      api,
      credential,
    });

    this.apiUrl = api.serverUrl;
  }
}
