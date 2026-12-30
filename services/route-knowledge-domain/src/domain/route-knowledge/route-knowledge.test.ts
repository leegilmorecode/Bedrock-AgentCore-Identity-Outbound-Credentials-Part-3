import { describe, expect, it } from 'vitest';
import { type RetrievedPassage, toCitedExtracts } from './route-knowledge';

const passage = (
  documentId: string,
  locations: string,
  text = 'Hold up services at Newark North Gate.',
): RetrievedPassage => ({
  text,
  metadata: {
    documentId,
    title: `Title of ${documentId}`,
    documentType: 'contingency-plan',
    locations,
  },
});

describe('toCitedExtracts', () => {
  it('keeps one extract per document, for the location only, in ranked order', () => {
    const result = toCitedExtracts({
      passages: [
        passage('KRS-14B', 'GRA,BKJ'),
        passage('KRS-21A', 'DON'),
        passage('KRS-14B', 'GRA,BKJ'),
        passage('STN-GRA', 'GRA'),
      ],
      locationCode: 'GRA',
      limit: 5,
    });

    expect(result.totalMatched).toBe(2);
    expect(result.extracts.map(({ documentId }) => documentId)).toEqual([
      'KRS-14B',
      'STN-GRA',
    ]);
    expect(result.extracts[0].appliesTo).toEqual([
      'Grantham',
      'Barkston Junction',
    ]);
  });

  it('never publishes internal lines', () => {
    const { extracts } = toCitedExtracts({
      passages: [
        passage(
          'KRS-14B',
          'GRA',
          'Hold at Newark.\nInternal: ring 01632 960001',
        ),
      ],
      locationCode: 'GRA',
      limit: 1,
    });

    expect(extracts[0].extract).toBe('Hold at Newark.');
  });

  it('counts every match, even beyond the limit', () => {
    const result = toCitedExtracts({
      passages: [passage('A', 'GRA'), passage('B', 'GRA')],
      locationCode: 'GRA',
      limit: 1,
    });

    expect(result).toMatchObject({ totalMatched: 2 });
    expect(result.extracts).toHaveLength(1);
  });
});
