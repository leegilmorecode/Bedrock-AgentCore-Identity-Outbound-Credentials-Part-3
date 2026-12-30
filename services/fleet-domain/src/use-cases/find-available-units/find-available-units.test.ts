import type { FleetUnit } from '@domain/fleet';
import { availableUnitsResultSchema } from '@gilmore-rail/shared-domain';
import { expect, it, vi } from 'vitest';
import fleet from '../../seed/fleet.json';

vi.mock('@adapters/secondary/fleet-table-adapter', () => ({
  getFleetUnits: async () => fleet.units as FleetUnit[],
}));

import { findAvailableUnitsUseCase } from './find-available-units';

it('returns the nearest spare units in the seeded fleet', async () => {
  const result = await findAvailableUnitsUseCase({
    near: 'GRA',
    at: '11:00',
    maxDistanceMiles: 60,
    limit: 3,
  });

  expect(availableUnitsResultSchema.parse(result)).toEqual(result);
  expect(result.units[0]).toMatchObject({
    unit: '170 503',
    freeToLeaveAt: '11:15',
  });
});
