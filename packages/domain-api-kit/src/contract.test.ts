import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { defineOperation, toOpenApiDocument } from './contract';

const document = toOpenApiDocument(
  {
    title: 'Test API',
    version: '1.0.0',
    description: 'A test',
    operations: [
      defineOperation({
        operationId: 'findThings',
        path: '/things/search',
        summary: 'Find things',
        description: 'Call this to find things.',
        request: z.object({
          near: z.string().describe('Where to look'),
          limit: z.int().min(1).max(5).default(3),
        }),
        response: z.object({
          totalMatched: z.int(),
          hold: z.string().nullable(),
          at: z.iso.datetime(),
        }),
      }),
    ],
  },
  'https://api.example.com/v1',
);

describe('toOpenApiDocument', () => {
  it('describes each operation as a tool', () => {
    const { post } = document.paths['/things/search'];

    expect(document.servers).toEqual([{ url: 'https://api.example.com/v1' }]);
    expect(post.operationId).toBe('findThings');
    expect(post.description).toBe('Call this to find things.');
    expect(post.requestBody.content['application/json'].schema).toEqual({
      type: 'object',
      properties: {
        near: { type: 'string', description: 'Where to look' },
        limit: { type: 'integer', minimum: 1, maximum: 5, default: 3 },
      },
      required: ['near'],
    });
  });

  it('keeps the response schema short', () => {
    const { post } = document.paths['/things/search'];

    expect(post.responses[200].content['application/json'].schema).toEqual({
      type: 'object',
      properties: {
        totalMatched: { type: 'integer' },
        hold: { type: 'string', nullable: true },
        at: { type: 'string', format: 'date-time' },
      },
      required: ['totalMatched', 'hold', 'at'],
    });
  });
});
