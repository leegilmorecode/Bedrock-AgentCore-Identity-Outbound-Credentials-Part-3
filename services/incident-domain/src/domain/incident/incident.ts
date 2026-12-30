import type { Disruption, IncidentRecord } from '@gilmore-rail/shared-domain';

export const createIncidentReference = (
  random: () => number = Math.random,
): string => `GR-${String(Math.floor(random() * 9000) + 1000)}`;

export function createIncidentRecord(
  incident: Pick<
    Disruption,
    'locationCode' | 'line' | 'incidentType' | 'summary'
  >,
  recordedAt: string,
  reference: string = createIncidentReference(),
): IncidentRecord {
  return { ...incident, reference, status: 'open', recordedAt };
}
