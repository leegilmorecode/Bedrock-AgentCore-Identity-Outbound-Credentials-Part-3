import { z } from 'zod';

// one operation per question the agent asks. the zod schemas validate the request at runtime
// and generate the openapi document, so the contract the model reads cannot drift from the code
export interface ApiOperation<
  Request extends z.ZodObject = z.ZodObject,
  Response extends z.ZodObject = z.ZodObject,
> {
  // the gateway uses this as the tool name
  operationId: string;
  path: `/${string}`;
  summary: string;
  // the gateway uses this as the tool description, so it is written as a prompt:
  // what comes back, when to call it and when not to
  description: string;
  request: Request;
  response: Response;
}

export interface ApiContract {
  title: string;
  version: string;
  description: string;
  operations: ApiOperation[];
}

export const defineOperation = <
  Request extends z.ZodObject,
  Response extends z.ZodObject,
>(
  operation: ApiOperation<Request, Response>,
): ApiOperation<Request, Response> => operation;

type JsonSchema = Record<string, unknown>;

// drops what zod adds that only costs the model tokens: safe integer bounds, the date-time regex
// (the format says the same) and additionalProperties
function simplify(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(simplify);
  if (typeof value !== 'object' || value === null) return value;

  const schema = value as JsonSchema;
  return Object.fromEntries(
    Object.entries(schema)
      .filter(
        ([key, entry]) =>
          !(key === 'maximum' && entry === Number.MAX_SAFE_INTEGER) &&
          !(key === 'minimum' && entry === Number.MIN_SAFE_INTEGER) &&
          !(key === 'pattern' && schema.format === 'date-time') &&
          !(key === 'additionalProperties' && entry === false),
      )
      .map(([key, entry]) => [key, simplify(entry)]),
  );
}

const toSchema = (schema: z.ZodType, io: 'input' | 'output') =>
  simplify(z.toJSONSchema(schema, { target: 'openapi-3.0', io }));

const json = (schema: unknown) => ({ 'application/json': { schema } });

const errorResponse = (description: string) => ({
  description,
  content: json({
    type: 'object',
    properties: { message: { type: 'string' } },
    required: ['message'],
  }),
});

// gateway does not support oneOf, anyOf or allOf, so contracts stick to plain objects
export function toOpenApiDocument(contract: ApiContract, serverUrl: string) {
  const { title, version, description, operations } = contract;

  return {
    openapi: '3.0.1',
    info: { title, version, description },
    servers: [{ url: serverUrl }],
    paths: Object.fromEntries(
      operations.map((operation) => [
        operation.path,
        {
          post: {
            operationId: operation.operationId,
            summary: operation.summary,
            description: operation.description,
            requestBody: {
              required: true,
              content: json(toSchema(operation.request, 'input')),
            },
            responses: {
              200: {
                description: operation.summary,
                content: json(toSchema(operation.response, 'output')),
              },
              400: errorResponse(
                'The request is not valid. The message names the valid values.',
              ),
              404: errorResponse('Nothing matches the identifier given.'),
            },
          },
        },
      ]),
    ),
  };
}

// what gateway would refuse or ignore in a schema, so a contract test can catch it before a deploy
export const findUnsupportedKeywords = (document: unknown): string[] =>
  ['oneOf', 'anyOf', 'allOf', '$ref'].filter((keyword) =>
    JSON.stringify(document).includes(`"${keyword}"`),
  );
