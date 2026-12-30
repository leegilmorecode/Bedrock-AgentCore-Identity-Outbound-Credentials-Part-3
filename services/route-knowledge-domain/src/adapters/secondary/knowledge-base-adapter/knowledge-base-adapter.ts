import {
  BedrockAgentRuntimeClient,
  RetrieveCommand,
} from '@aws-sdk/client-bedrock-agent-runtime';
import {
  documentMetadataSchema,
  type RetrievedPassage,
} from '@domain/route-knowledge';
import { logger } from '@gilmore-rail/domain-api-kit';
import type { RouteDocumentType } from '@gilmore-rail/shared-domain';

const client = new BedrockAgentRuntimeClient();

// more than is ever returned, as the location is matched after the search: aws does not document
// whether a list filter works on an s3 vectors index
const NUMBER_OF_RESULTS = 25;

export async function retrievePassages({
  query,
  documentType,
}: {
  query: string;
  documentType?: RouteDocumentType;
}): Promise<RetrievedPassage[]> {
  const { retrievalResults = [] } = await client.send(
    new RetrieveCommand({
      knowledgeBaseId: process.env.KNOWLEDGE_BASE_ID,
      retrievalQuery: { text: query },
      retrievalConfiguration: {
        vectorSearchConfiguration: {
          numberOfResults: NUMBER_OF_RESULTS,
          ...(documentType && {
            filter: { equals: { key: 'documentType', value: documentType } },
          }),
        },
      },
    }),
  );

  return retrievalResults.flatMap(({ content, metadata }) => {
    const parsed = documentMetadataSchema.safeParse(metadata);
    if (!content?.text || !parsed.success) {
      logger.warn('ignored a passage without citable metadata');
      return [];
    }
    return [{ text: content.text, metadata: parsed.data }];
  });
}
