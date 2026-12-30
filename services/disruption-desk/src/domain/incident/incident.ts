import type { RecoveryPlan } from '@gilmore-rail/shared-domain';

const REFERENCE = /\bGR-\d{4}\b/;

export const findIncidentReference = (text: string): string | undefined =>
  text.match(REFERENCE)?.[0];

// added in code, as a model can forget it
export function withIncidentReference(
  plan: RecoveryPlan,
  reference: string | undefined,
): RecoveryPlan {
  if (!reference || plan.summary.includes(reference)) return plan;
  return { ...plan, summary: `Incident ${reference}: ${plan.summary}` };
}
