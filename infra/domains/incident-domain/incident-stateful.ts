import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type { Construct } from 'constructs';

import { DynamoDbTable } from '../../app-constructs';
import { getRemovalPolicyFromStage } from '../../utils';
import type { DomainStatefulProps } from '../domain-props';

// owned by the Control team: the railway's incident record, which is not the desk's event log
export class IncidentStatefulStack extends cdk.NestedStack {
  public readonly table: dynamodb.TableV2;

  constructor(scope: Construct, id: string, props: DomainStatefulProps) {
    super(scope, id, props);

    const { stage } = props;

    this.table = new DynamoDbTable(this, 'IncidentTable', {
      tableName: `gilmore-rail-incidents-${stage}`,
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      removalPolicy: getRemovalPolicyFromStage(stage),
    }).table;
  }
}
