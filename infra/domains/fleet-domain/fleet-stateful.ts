import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type { Construct } from 'constructs';
import { seedItems } from 'fleet-domain/seed';

import { DynamoDbTable, TableSeed } from '../../app-constructs';
import { getRemovalPolicyFromStage } from '../../utils';
import type { DomainStatefulProps } from '../domain-props';

// owned by the Fleet team: units, where they are and when they are free
export class FleetStatefulStack extends cdk.NestedStack {
  public readonly table: dynamodb.TableV2;

  constructor(scope: Construct, id: string, props: DomainStatefulProps) {
    super(scope, id, props);

    const { stage } = props;

    this.table = new DynamoDbTable(this, 'FleetTable', {
      tableName: `gilmore-rail-fleet-${stage}`,
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      removalPolicy: getRemovalPolicyFromStage(stage),
    }).table;

    new TableSeed(this, 'FleetSeed', {
      table: this.table,
      items: seedItems,
    });
  }
}
