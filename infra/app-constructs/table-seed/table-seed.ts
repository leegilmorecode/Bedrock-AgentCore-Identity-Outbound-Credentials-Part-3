import { createHash } from 'node:crypto';

import { marshall } from '@aws-sdk/util-dynamodb';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as cr from 'aws-cdk-lib/custom-resources';
import { Construct } from 'constructs';

interface TableSeedProps {
  table: dynamodb.ITableV2;
  // at most 25, the most dynamodb writes in one batch
  items: Record<string, unknown>[];
}

// writes example data to a table when it is created, and again whenever the data changes
export class TableSeed extends Construct {
  constructor(scope: Construct, id: string, props: TableSeedProps) {
    super(scope, id);

    const { table, items } = props;
    if (items.length > 25) throw new Error('A seed can have at most 25 items');

    const hash = createHash('sha256')
      .update(JSON.stringify(items))
      .digest('hex');

    const seed = new cr.AwsCustomResource(this, `${id}Seed`, {
      resourceType: 'Custom::TableSeed',
      installLatestAwsSdk: false,
      onUpdate: {
        service: '@aws-sdk/client-dynamodb',
        action: 'BatchWriteItem',
        parameters: {
          RequestItems: {
            [table.tableName]: items.map((item) => ({
              PutRequest: { Item: marshall(item) },
            })),
          },
        },
        physicalResourceId: cr.PhysicalResourceId.of(hash),
      },
      policy: cr.AwsCustomResourcePolicy.fromSdkCalls({
        resources: [table.tableArn],
      }),
    });
    seed.node.addDependency(table);
  }
}
