import {
  type ApiContract,
  defineOperation,
} from '@gilmore-rail/domain-api-kit/contract';
import {
  affectedServicesResultSchema,
  clockTimeSchema,
  lines,
} from '@gilmore-rail/shared-domain';
import { z } from 'zod';

export const findAffectedServicesOperation = defineOperation({
  operationId: 'findAffectedServices',
  path: '/services/affected-by-blockage',
  summary: 'Find the services affected by a blockage',
  description:
    'Find the passenger services due at a location around the time of a disruption, each with a status: BLOCKED (cannot pass), DELAYED, AT_RISK or ON_TIME (not affected, or already past the location). ' +
    'Call this first for any disruption, to learn which services are hit. ' +
    'Each service also has its timetabled position when the disruption was reported: `lastStation` it left (null if it has not started), `nextStation` it is due at (null if it has finished), and `hold`, where to hold it (null if it has already passed the disruption). The train that broke down has `failed: true` and no position, as it is at the disruption. ' +
    'Returns the route section, the services ranked most affected first (at most `limit`), and `totalMatched`, the number of services over the location in the window.',
  request: z.object({
    location: z
      .string()
      .describe('Station or junction name or code, e.g. "Grantham" or "GRA"'),
    line: z
      .enum(lines)
      .describe('The blocked line: up (towards London), down, or both'),
    reportedAt: clockTimeSchema.describe(
      'When the disruption was reported, HH:MM 24 hour UK time',
    ),
    failedHeadcode: z
      .string()
      .optional()
      .describe(
        'Headcode of the train that has broken down, e.g. "1A05". Leave out if no train has failed or it is not known',
      ),
    limit: z.int().min(1).max(10).default(5),
  }),
  response: affectedServicesResultSchema,
});

export const contract: ApiContract = {
  title: 'GilmoreRAIL Timetable API',
  version: '1.0.0',
  description: 'The working timetable, owned by the Timetable team',
  operations: [findAffectedServicesOperation],
};
