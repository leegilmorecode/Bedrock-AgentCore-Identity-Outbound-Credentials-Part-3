import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { ServicePattern } from '@domain/timetable';
import { TIMETABLE_PK } from '../../../seed/keys';

const client = DynamoDBDocumentClient.from(new DynamoDBClient());

// one partition holds the whole weekday timetable, a handful of patterns, so one query reads it all
export async function getServicePatterns(): Promise<ServicePattern[]> {
  const { Items = [] } = await client.send(
    new QueryCommand({
      TableName: process.env.TABLE_NAME,
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': TIMETABLE_PK },
    }),
  );
  return Items.map(({ pk, sk, ...item }) => item as ServicePattern);
}
