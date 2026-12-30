import {
  findUnsupportedKeywords,
  toOpenApiDocument,
} from '@gilmore-rail/domain-api-kit/contract';
import { expect, it } from 'vitest';
import { contract } from './contract';

it('publishes one tool, using only what the gateway supports', () => {
  const document = toOpenApiDocument(contract, 'https://example.com');

  expect(contract.operations.map(({ operationId }) => operationId)).toEqual([
    'searchRouteKnowledge',
  ]);
  expect(findUnsupportedKeywords(document)).toEqual([]);
});
