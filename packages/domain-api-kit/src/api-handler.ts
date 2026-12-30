import { injectLambdaContext } from '@aws-lambda-powertools/logger/middleware';
import { Metrics, MetricUnit } from '@aws-lambda-powertools/metrics';
import { logMetrics } from '@aws-lambda-powertools/metrics/middleware';
import { Tracer } from '@aws-lambda-powertools/tracer';
import { captureLambdaHandler } from '@aws-lambda-powertools/tracer/middleware';
import middy from '@middy/core';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import type { z } from 'zod';
import type { ApiOperation } from './contract';
import { ResourceNotFoundError, ValidationError } from './errors';
import { logger } from './logger';
import { validate } from './schema-validator';

const tracer = new Tracer();
const metrics = new Metrics();

const respond = (statusCode: number, body: unknown): APIGatewayProxyResult => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

function parseBody(body: string | null): unknown {
  try {
    return JSON.parse(body ?? '{}');
  } catch {
    throw new ValidationError('The request body is not valid JSON');
  }
}

// the model reads these messages and tries again, so the ones it can act on are passed on whole
function toErrorResponse(error: unknown): APIGatewayProxyResult {
  if (error instanceof ValidationError) {
    logger.warn('validation error', { reason: error.message });
    return respond(400, { message: error.message });
  }
  if (error instanceof ResourceNotFoundError) {
    logger.warn('resource not found', { reason: error.message });
    return respond(404, { message: error.message });
  }
  logger.error('unhandled error', error as Error);
  return respond(500, { message: 'An error has occurred' });
}

// serves one operation of a contract: validates the request, runs the use case, returns its answer
export function createApiHandler<
  Request extends z.ZodObject,
  Response extends z.ZodObject,
>(
  { operationId, request }: ApiOperation<Request, Response>,
  useCase: (input: z.output<Request>) => Promise<z.output<Response>>,
) {
  const adapter = async (
    event: APIGatewayProxyEvent,
  ): Promise<APIGatewayProxyResult> => {
    try {
      const result = await useCase(validate(request, parseBody(event.body)));
      metrics.addMetric(`${operationId}Success`, MetricUnit.Count, 1);
      return respond(200, result);
    } catch (error) {
      metrics.addMetric(`${operationId}Error`, MetricUnit.Count, 1);
      return toErrorResponse(error);
    }
  };

  return middy(adapter)
    .use(injectLambdaContext(logger, { resetKeys: true }))
    .use(captureLambdaHandler(tracer))
    .use(logMetrics(metrics));
}
