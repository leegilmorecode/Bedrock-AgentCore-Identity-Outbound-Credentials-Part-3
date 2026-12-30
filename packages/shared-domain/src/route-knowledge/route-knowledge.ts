import { z } from 'zod';

export const routeDocumentTypes = [
  'contingency-plan',
  'engineering-access',
  'station-constraints',
] as const;

export type RouteDocumentType = (typeof routeDocumentTypes)[number];

export const routeExtractSchema = z.object({
  // what the agent cites, i.e. KRS-14B
  documentId: z.string(),
  title: z.string(),
  documentType: z.enum(routeDocumentTypes),
  // the locations the document was written for, by name
  appliesTo: z.array(z.string()),
  extract: z.string(),
});

export type RouteExtract = z.infer<typeof routeExtractSchema>;

export const routeKnowledgeResultSchema = z.object({
  totalMatched: z.int().nonnegative(),
  extracts: z.array(routeExtractSchema),
});

export type RouteKnowledgeResult = z.infer<typeof routeKnowledgeResultSchema>;
