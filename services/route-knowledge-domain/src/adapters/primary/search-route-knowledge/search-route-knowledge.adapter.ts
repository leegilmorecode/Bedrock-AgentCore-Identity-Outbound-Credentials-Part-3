import { searchRouteKnowledgeOperation } from '@contract';
import { createApiHandler } from '@gilmore-rail/domain-api-kit';
import { searchRouteKnowledgeUseCase } from '@use-cases/search-route-knowledge';

/** `POST` {@link searchRouteKnowledgeOperation.path}, which the gateway serves as the `searchRouteKnowledge` tool */
export const handler = createApiHandler(
  searchRouteKnowledgeOperation,
  searchRouteKnowledgeUseCase,
);
