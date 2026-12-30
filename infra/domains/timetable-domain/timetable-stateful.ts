import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type { Construct } from 'constructs';
import { seedItems } from 'timetable-domain/seed';

import { DynamoDbTable, TableSeed } from '../../app-constructs';
import { getRemovalPolicyFromStage } from '../../utils';
import type { DomainStatefulProps } from '../domain-props';

// owned by the Timetable team: the working timetable
export class TimetableStatefulStack extends cdk.NestedStack {
  public readonly table: dynamodb.TableV2;

  constructor(scope: Construct, id: string, props: DomainStatefulProps) {
    super(scope, id, props);

    const { stage } = props;

    this.table = new DynamoDbTable(this, 'TimetableTable', {
      tableName: `gilmore-rail-timetable-${stage}`,
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      removalPolicy: getRemovalPolicyFromStage(stage),
    }).table;

    new TableSeed(this, 'TimetableSeed', {
      table: this.table,
      items: seedItems,
    });
  }
}
