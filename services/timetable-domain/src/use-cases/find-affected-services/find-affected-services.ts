import { getServicePatterns } from '@adapters/secondary/timetable-table-adapter';
import type { findAffectedServicesOperation } from '@contract';
import { expandPatterns, findAffectedServices } from '@domain/timetable';
import { logger, requireLocation } from '@gilmore-rail/domain-api-kit';
import type { AffectedServicesResult } from '@gilmore-rail/shared-domain';
import type { z } from 'zod';

type Request = z.output<typeof findAffectedServicesOperation.request>;

export async function findAffectedServicesUseCase({
  location,
  ...criteria
}: Request): Promise<AffectedServicesResult> {
  const locationCode = requireLocation(location);

  const result = findAffectedServices({
    services: expandPatterns(await getServicePatterns()),
    locationCode,
    ...criteria,
  });

  logger.info('affected services found', {
    locationCode,
    line: criteria.line,
    totalMatched: result.totalMatched,
  });

  return result;
}
