import { retrievePassages } from '@adapters/secondary/knowledge-base-adapter';
import type { searchRouteKnowledgeOperation } from '@contract';
import { toCitedExtracts } from '@domain/route-knowledge';
import { logger, requireLocation } from '@gilmore-rail/domain-api-kit';
import {
  getLocation,
  type RouteKnowledgeResult,
} from '@gilmore-rail/shared-domain';
import type { z } from 'zod';

type Request = z.output<typeof searchRouteKnowledgeOperation.request>;

export async function searchRouteKnowledgeUseCase({
  query,
  location,
  documentType,
  limit,
}: Request): Promise<RouteKnowledgeResult> {
  const locationCode = requireLocation(location);

  const passages = await retrievePassages({
    // the documents name their locations, so naming it here ranks the right ones higher
    query: `${getLocation(locationCode).name}: ${query}`,
    documentType,
  });
  const result = toCitedExtracts({ passages, locationCode, limit });

  logger.info('route knowledge searched', {
    locationCode,
    documentType,
    totalMatched: result.totalMatched,
    documentIds: result.extracts.map(({ documentId }) => documentId),
  });

  return result;
}
