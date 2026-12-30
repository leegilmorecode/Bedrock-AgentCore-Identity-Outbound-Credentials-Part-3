import {
  ConditionalCheckFailedException,
  DynamoDBClient,
} from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { IncidentRecord } from '@gilmore-rail/shared-domain';

const client = DynamoDBDocumentClient.from(new DynamoDBClient());

// false if the reference is already taken: a reference is only four digits, so two can clash
export async function saveIncident(incident: IncidentRecord): Promise<boolean> {
  try {
    await client.send(
      new PutCommand({
        TableName: process.env.TABLE_NAME,
        Item: {
          pk: `INCIDENT#${incident.reference}`,
          sk: 'RECORD',
          ...incident,
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      }),
    );
    return true;
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false;
    throw error;
  }
}
