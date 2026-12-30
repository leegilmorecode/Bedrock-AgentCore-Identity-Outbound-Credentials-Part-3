import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApiHandler } from './api-handler';
import { defineOperation } from './contract';
import { requireLocation } from './require-location';

const operation = defineOperation({
  operationId: 'findThings',
  path: '/things/search',
  summary: 'Find things',
  description: 'Call this to find things.',
  request: z.object({
    near: z.string(),
    line: z.enum(['up', 'down']),
    limit: z.int().default(3),
  }),
  response: z.object({ near: z.string() }),
});

const useCase = vi.fn(async ({ near }: { near: string }) => ({
  near: requireLocation(near),
}));
const handler = createApiHandler(operation, useCase);

const post = async (body: unknown) => {
  const response = await handler(
    { body: JSON.stringify(body) } as APIGatewayProxyEvent,
    { functionName: 'test' } as Context,
  );
  return { status: response.statusCode, body: JSON.parse(response.body) };
};

describe('createApiHandler', () => {
  it('fills in defaults and returns the answer', async () => {
    expect(await post({ near: 'Grantham', line: 'up' })).toEqual({
      status: 200,
      body: { near: 'GRA' },
    });
    expect(useCase).toHaveBeenCalledWith({
      near: 'Grantham',
      line: 'up',
      limit: 3,
    });
  });

  it('names the valid values when a request is wrong, so the model can retry', async () => {
    const wrongLine = await post({ near: 'Grantham', line: 'fast' });
    expect(wrongLine.status).toBe(400);
    expect(wrongLine.body.message).toMatch(/"up"\|"down"/);

    const wrongLocation = await post({ near: 'Crewe', line: 'up' });
    expect(wrongLocation.status).toBe(400);
    expect(wrongLocation.body.message).toContain('Grantham (GRA)');
  });

  it('does not leak an unexpected error', async () => {
    useCase.mockRejectedValueOnce(new Error('table arn:aws:secret'));
    expect(await post({ near: 'Grantham', line: 'up' })).toEqual({
      status: 500,
      body: { message: 'An error has occurred' },
    });
  });
});
