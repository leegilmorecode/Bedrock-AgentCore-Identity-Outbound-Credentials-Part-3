import {
  getLocation,
  type LocationCode,
  type RouteKnowledgeResult,
  routeDocumentTypes,
} from '@gilmore-rail/shared-domain';
import { z } from 'zod';

// the attributes in each document's .metadata.json file
export const documentMetadataSchema = z.object({
  documentId: z.string(),
  title: z.string(),
  documentType: z.enum(routeDocumentTypes),
  // location codes separated by commas, i.e. "GRA,BKJ"
  locations: z.string(),
});

export type DocumentMetadata = z.infer<typeof documentMetadataSchema>;

export interface RetrievedPassage {
  text: string;
  metadata: DocumentMetadata;
}

const INTERNAL_LINE = /^internal:/i;

// phone numbers and names the team keeps in its documents, but does not publish
const redact = (text: string): string =>
  text
    .split('\n')
    .filter((line) => !INTERNAL_LINE.test(line.trim()))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

// the api returns cited extracts, not raw search results: one per document, for this location only,
// with the team's internal notes removed. passages arrive most relevant first
export function toCitedExtracts({
  passages,
  locationCode,
  limit,
}: {
  passages: RetrievedPassage[];
  locationCode: LocationCode;
  limit: number;
}): RouteKnowledgeResult {
  const seen = new Set<string>();
  const matched = passages.filter(({ metadata }) => {
    const applies = metadata.locations.split(',').includes(locationCode);
    if (!applies || seen.has(metadata.documentId)) return false;
    seen.add(metadata.documentId);
    return true;
  });

  return {
    totalMatched: matched.length,
    extracts: matched.slice(0, limit).map(({ text, metadata }) => ({
      documentId: metadata.documentId,
      title: metadata.title,
      documentType: metadata.documentType,
      appliesTo: metadata.locations
        .split(',')
        .map((code) => getLocation(code as LocationCode).name),
      extract: redact(text),
    })),
  };
}
