import { describe, expect, it } from 'vitest';
import { createIncidentRecord, createIncidentReference } from './incident';

describe('createIncidentReference', () => {
  it.each([
    [0, 'GR-1000'],
    [0.99999, 'GR-9999'],
  ])('maps %s to %s', (value, expected) => {
    expect(createIncidentReference(() => value)).toBe(expected);
  });
});

describe('createIncidentRecord', () => {
  it('opens an incident against the location and line', () => {
    expect(
      createIncidentRecord(
        {
          locationCode: 'GRA',
          line: 'up',
          incidentType: 'unit-failure',
          summary: 'Unit failed on the up line at Grantham',
        },
        '2026-12-27T14:38:21.000Z',
        'GR-4471',
      ),
    ).toEqual({
      locationCode: 'GRA',
      line: 'up',
      incidentType: 'unit-failure',
      summary: 'Unit failed on the up line at Grantham',
      reference: 'GR-4471',
      status: 'open',
      recordedAt: '2026-12-27T14:38:21.000Z',
    });
  });
});
