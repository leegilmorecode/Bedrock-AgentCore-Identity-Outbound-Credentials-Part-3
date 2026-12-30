import type { FleetUnit } from '../domain/fleet';
import fleet from './fleet.json';
import { FLEET_PK } from './keys';

// the fleet team's table, one item per unit
export const seedItems = (fleet.units as FleetUnit[]).map((unit) => ({
  pk: FLEET_PK,
  sk: `UNIT#${unit.unit}`,
  ...unit,
}));
