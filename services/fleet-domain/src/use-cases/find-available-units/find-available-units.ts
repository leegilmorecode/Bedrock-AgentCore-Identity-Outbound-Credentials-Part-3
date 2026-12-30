import { getFleetUnits } from '@adapters/secondary/fleet-table-adapter';
import type { findAvailableUnitsOperation } from '@contract';
import { findAvailableUnits } from '@domain/fleet';
import { logger, requireLocation } from '@gilmore-rail/domain-api-kit';
import type { AvailableUnitsResult } from '@gilmore-rail/shared-domain';
import type { z } from 'zod';

type Request = z.output<typeof findAvailableUnitsOperation.request>;

export async function findAvailableUnitsUseCase({
  near,
  ...criteria
}: Request): Promise<AvailableUnitsResult> {
  const nearCode = requireLocation(near);

  const result = findAvailableUnits({
    units: await getFleetUnits(),
    near: nearCode,
    ...criteria,
  });

  logger.info('available units found', {
    nearCode,
    unitClass: criteria.unitClass,
    totalMatched: result.totalMatched,
  });

  return result;
}
