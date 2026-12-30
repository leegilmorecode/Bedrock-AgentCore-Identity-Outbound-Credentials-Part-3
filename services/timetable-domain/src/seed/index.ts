import type { ServicePattern } from '../domain/timetable';
import { TIMETABLE_PK } from './keys';
import timetable from './timetable.json';

// the timetable team's table, one item per service pattern
export const seedItems = (timetable.patterns as ServicePattern[]).map(
  (pattern) => ({
    pk: TIMETABLE_PK,
    sk: `PATTERN#${pattern.headcodePrefix}`,
    ...pattern,
  }),
);
