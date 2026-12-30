import { saveIncident } from '@adapters/secondary/incident-table-adapter';
import type { recordIncidentOperation } from '@contract';
import { createIncidentRecord } from '@domain/incident';
import { logger, requireLocation } from '@gilmore-rail/domain-api-kit';
import type { IncidentRecord } from '@gilmore-rail/shared-domain';
import type { z } from 'zod';

type Request = z.output<typeof recordIncidentOperation.request>;

const MAX_ATTEMPTS = 5;

export async function recordIncidentUseCase({
  location,
  ...details
}: Request): Promise<IncidentRecord> {
  const locationCode = requireLocation(location);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const incident = createIncidentRecord(
      { locationCode, ...details },
      new Date().toISOString(),
    );

    if (await saveIncident(incident)) {
      logger.info('incident recorded', {
        reference: incident.reference,
        locationCode,
        incidentType: incident.incidentType,
      });
      return incident;
    }
  }

  throw new Error(`no free incident reference in ${MAX_ATTEMPTS} attempts`);
}
