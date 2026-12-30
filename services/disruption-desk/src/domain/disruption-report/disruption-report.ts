import {
  disruptionSchema,
  type IncidentType,
  locationCodes,
  locations,
} from '@gilmore-rail/shared-domain';
import { z } from 'zod';

export const UNKNOWN_LOCATION = 'UNKNOWN';

// without a way to say it does not know the place, the model has to pick one that was never reported
export const extractedDisruptionSchema = disruptionSchema.extend({
  locationCode: z
    .enum([...locationCodes, UNKNOWN_LOCATION])
    .describe(
      `The code of the known location the report names, or ${UNKNOWN_LOCATION} if it names none of them`,
    ),
});

export const unknownLocationMessage = `The report does not name a location the desk knows, so nothing was planned or recorded. Please report it again with one of these: ${locations.map(({ name }) => name).join(', ')}.`;

const CLOCK_TIME = /\b([01]?\d|2[0-3]):[0-5]\d\b/;
const HEADCODE = /\b\d[A-Z]\d{2}\b/g;

// facts the report states outright are read in code, so they do not depend on the model
export const statesClockTime = (report: string): boolean =>
  CLOCK_TIME.test(report);

// only when the report names one train: with several, it does not say which of them failed
export function findFailedHeadcode(
  report: string,
  incidentType: IncidentType,
): string | undefined {
  if (incidentType !== 'unit-failure') return undefined;
  const headcodes = new Set(report.toUpperCase().match(HEADCODE));
  return headcodes.size === 1 ? [...headcodes][0] : undefined;
}
