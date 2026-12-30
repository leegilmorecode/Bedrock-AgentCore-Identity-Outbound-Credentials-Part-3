import {
  type ApiContract,
  defineOperation,
} from '@gilmore-rail/domain-api-kit/contract';
import {
  routeDocumentTypes,
  routeKnowledgeResultSchema,
} from '@gilmore-rail/shared-domain';
import { z } from 'zod';

export const searchRouteKnowledgeOperation = defineOperation({
  operationId: 'searchRouteKnowledge',
  path: '/route-knowledge/search',
  summary: 'Search the written plans and notices for a location',
  description:
    'Search what the railway has written down about a location: agreed contingency plans, engineering access notices, and station and platform constraints. ' +
    'Call this once per disruption, after you know which services are hit, to find the agreed plan before you propose your own. ' +
    'Returns the most relevant extracts, best first (at most `limit`), each with the `documentId` to cite, and `totalMatched`. ' +
    'If `extracts` is empty there is no written plan for the location: say so, and never make one up.',
  request: z.object({
    query: z
      .string()
      .min(3)
      .max(300)
      .describe(
        'What you need to know, in plain English, e.g. "up line blocked by a failed train, where to hold and turn back services"',
      ),
    location: z
      .string()
      .describe('Station or junction name or code, e.g. "Grantham" or "GRA"'),
    documentType: z
      .enum(routeDocumentTypes)
      .optional()
      .describe('Leave out to search every type of document'),
    limit: z.int().min(1).max(5).default(3),
  }),
  response: routeKnowledgeResultSchema,
});

export const contract: ApiContract = {
  title: 'GilmoreRAIL Route Knowledge API',
  version: '1.0.0',
  description:
    'Contingency plans, engineering notices and station constraints, owned by the Network Operations team',
  operations: [searchRouteKnowledgeOperation],
};
