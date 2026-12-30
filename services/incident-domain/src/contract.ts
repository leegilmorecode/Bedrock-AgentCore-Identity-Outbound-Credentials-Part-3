import {
  type ApiContract,
  defineOperation,
} from '@gilmore-rail/domain-api-kit/contract';
import {
  incidentRecordSchema,
  incidentTypes,
  lines,
} from '@gilmore-rail/shared-domain';
import { z } from 'zod';

export const recordIncidentOperation = defineOperation({
  operationId: 'recordIncident',
  path: '/incidents/record',
  summary: 'Open an incident record',
  description:
    'Open an incident record against the location and line, and get its reference (e.g. GR-4471). ' +
    'Call this once per disruption, after you know what happened and where. Do not call it twice for the same disruption. ' +
    'Returns the incident record with its reference.',
  request: z.object({
    location: z
      .string()
      .describe('Station or junction name or code, e.g. "Grantham" or "GRA"'),
    line: z
      .enum(lines)
      .describe('The blocked line: up (towards London), down, or both'),
    incidentType: z.enum(incidentTypes).describe('The type of incident'),
    summary: z
      .string()
      .min(1)
      .max(200)
      .describe('One sentence describing the incident for the log'),
  }),
  response: incidentRecordSchema,
});

export const contract: ApiContract = {
  title: 'GilmoreRAIL Incident API',
  version: '1.0.0',
  description: 'The railway incident record, owned by the Control team',
  operations: [recordIncidentOperation],
};
