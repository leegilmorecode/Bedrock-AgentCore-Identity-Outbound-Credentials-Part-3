import { incidentRecordSchema } from '@gilmore-rail/shared-domain';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@adapters/secondary/incident-table-adapter', () => ({
  saveIncident: vi.fn(),
}));

import { saveIncident } from '@adapters/secondary/incident-table-adapter';
import { recordIncidentUseCase } from './record-incident';

const request = {
  location: 'Grantham',
  line: 'up',
  incidentType: 'unit-failure',
  summary: 'Unit failure at Grantham',
} as const;

beforeEach(() => {
  vi.mocked(saveIncident).mockReset();
});

it('saves the incident and returns it with its reference', async () => {
  vi.mocked(saveIncident).mockResolvedValue(true);

  const incident = await recordIncidentUseCase(request);

  expect(incidentRecordSchema.parse(incident)).toEqual(incident);
  expect(incident).toMatchObject({ locationCode: 'GRA', status: 'open' });
});

it('tries another reference when one is taken', async () => {
  vi.mocked(saveIncident).mockResolvedValueOnce(false).mockResolvedValue(true);

  await recordIncidentUseCase(request);

  expect(saveIncident).toHaveBeenCalledTimes(2);
});
