import type { ServicePattern } from '@domain/timetable';
import { affectedServicesResultSchema } from '@gilmore-rail/shared-domain';
import { expect, it, vi } from 'vitest';
import timetable from '../../seed/timetable.json';

vi.mock('@adapters/secondary/timetable-table-adapter', () => ({
  getServicePatterns: async () => timetable.patterns as ServicePattern[],
}));

import { findAffectedServicesUseCase } from './find-affected-services';

it('returns the same answer over the seeded timetable as the part 1 tool did', async () => {
  const result = await findAffectedServicesUseCase({
    location: 'Grantham',
    line: 'up',
    reportedAt: '11:00',
    failedHeadcode: '1A05',
    limit: 5,
  });

  expect(affectedServicesResultSchema.parse(result)).toEqual(result);
  expect(result.services).toHaveLength(5);
  expect(result.totalMatched).toBeGreaterThan(5);
  expect(result.services).toContainEqual(
    expect.objectContaining({ headcode: '1A05', failed: true }),
  );
  expect(result.services).toContainEqual(
    expect.objectContaining({ hold: expect.stringContaining('at ') }),
  );
});

it('names the valid locations when it does not know one', async () => {
  await expect(
    findAffectedServicesUseCase({
      location: 'Crewe',
      line: 'up',
      reportedAt: '11:00',
      limit: 5,
    }),
  ).rejects.toThrow('Grantham (GRA)');
});
