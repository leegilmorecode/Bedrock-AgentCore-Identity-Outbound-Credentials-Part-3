import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { FleetUnit } from '@domain/fleet';
import { FLEET_PK } from '../../../seed/keys';

const client = DynamoDBDocumentClient.from(new DynamoDBClient());

// the example fleet is small enough to read in one query
export async function getFleetUnits(): Promise<FleetUnit[]> {
  const { Items = [] } = await client.send(
    new QueryCommand({
      TableName: process.env.TABLE_NAME,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': FLEET_PK },
    }),
  );
  return Items.map(({ pk, sk, ...item }) => item as FleetUnit);
}
