import {
  type ApiContract,
  defineOperation,
} from '@gilmore-rail/domain-api-kit/contract';
import {
  availableUnitsResultSchema,
  clockTimeSchema,
} from '@gilmore-rail/shared-domain';
import { z } from 'zod';
import { unitClasses } from './domain/fleet';

export const findAvailableUnitsOperation = defineOperation({
  operationId: 'findAvailableUnits',
  path: '/units/available-near',
  summary: 'Find spare units near a location',
  description:
    'Find stabled units that could replace a failed or cancelled service, nearest first, with when each is free to leave its current location, not when it would arrive. ' +
    'Call this only when a service has failed or is being cancelled. A service that is held keeps its own unit. Units in service or in maintenance are never returned. ' +
    'Returns at most `limit` units and `totalMatched`, the number within reach.',
  request: z.object({
    near: z
      .string()
      .describe(
        'Station or junction name or code, e.g. "Grantham" or "GRA". Never a depot or sidings, e.g. use "Doncaster" for Doncaster Carr',
      ),
    at: clockTimeSchema.describe(
      'The time to measure availability from, HH:MM 24 hour UK time',
    ),
    unitClass: z
      .enum(unitClasses)
      .optional()
      .describe(
        'Leave out to search every class. Only set it if the controller asked for a class, e.g. 801 or 802. Never copy it from an earlier plan',
      ),
    maxDistanceMiles: z.int().min(10).max(200).default(60),
    limit: z.int().min(1).max(5).default(3),
  }),
  response: availableUnitsResultSchema,
});

export const contract: ApiContract = {
  title: 'GilmoreRAIL Fleet API',
  version: '1.0.0',
  description: 'Units and their availability, owned by the Fleet team',
  operations: [findAvailableUnitsOperation],
};
