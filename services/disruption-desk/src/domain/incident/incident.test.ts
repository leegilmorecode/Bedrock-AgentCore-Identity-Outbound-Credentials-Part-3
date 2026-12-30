import { recoveryPlanSchema } from '@gilmore-rail/shared-domain';
import { describe, expect, it } from 'vitest';
import { findIncidentReference, withIncidentReference } from './incident';

describe('withIncidentReference', () => {
  const plan = { summary: 'Hold 1E18.', steps: ['Hold 1E18.'] };

  it('adds the reference once', () => {
    const once = withIncidentReference(plan, 'GR-4471');
    expect(once.summary).toBe('Incident GR-4471: Hold 1E18.');
    expect(withIncidentReference(once, 'GR-4471')).toEqual(once);
    expect(findIncidentReference(once.summary)).toBe('GR-4471');
  });

  it('leaves the plan alone when no incident was recorded', () => {
    expect(withIncidentReference(plan, undefined)).toEqual(plan);
  });

  it('keeps the longest summary the agent can write whole and valid', () => {
    const long = { ...plan, summary: 'x'.repeat(300) };
    const result = withIncidentReference(long, 'GR-4471');
    expect(result.summary).toContain(long.summary);
    expect(recoveryPlanSchema.safeParse(result).success).toBe(true);
  });
});
