import * as path from 'node:path';

import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import { DocumentKnowledgeBase } from '../../app-constructs';
import { getRemovalPolicyFromStage } from '../../utils';
import type { DomainStatefulProps } from '../domain-props';

const documentsPath = path.join(
  __dirname,
  '../../../services/route-knowledge-domain/documents',
);

// owned by the Network Operations team: plans and notices written in prose, so a knowledge base, not a table
export class RouteKnowledgeStatefulStack extends cdk.NestedStack {
  public readonly knowledgeBaseId: string;
  public readonly knowledgeBaseArn: string;

  constructor(scope: Construct, id: string, props: DomainStatefulProps) {
    super(scope, id, props);

    const { stage } = props;

    const { knowledgeBaseId, knowledgeBaseArn } = new DocumentKnowledgeBase(
      this,
      'RouteKnowledge',
      {
        name: `gilmore-rail-route-knowledge-${stage}`,
        description:
          'Contingency plans, engineering access notices and station constraints',
        documentsPath,
        removalPolicy: getRemovalPolicyFromStage(stage),
      },
    );
    this.knowledgeBaseId = knowledgeBaseId;
    this.knowledgeBaseArn = knowledgeBaseArn;
  }
}
