import { describe, expect, it } from 'vitest';
import {
  buildDeskPrompt,
  buildExtractionPrompt,
  DESK_SYSTEM_PROMPT,
} from './prompts';

describe('buildExtractionPrompt', () => {
  it('leaves out the current time when the report states one', () => {
    const prompt = buildExtractionPrompt('Failure at 11:00', '10:48');
    expect(prompt).not.toContain('10:48');
  });

  it('gives the current time when the report states none', () => {
    const prompt = buildExtractionPrompt('Failure at Grantham', '10:48');
    expect(prompt).toContain('Current UK time: 10:48');
  });
});

describe('buildDeskPrompt', () => {
  it('names the failed train', () => {
    const prompt = buildDeskPrompt({
      report: 'Unit failure at Grantham at 11:00, 1A05 stopped',
      disruption: {
        locationCode: 'GRA',
        line: 'up',
        incidentType: 'unit-failure',
        reportedAt: '11:00',
        summary: 'Unit failure at Grantham',
      },
    });
    expect(prompt).toContain('- Failed train: 1A05');
  });
});

it('asks for a changed plan, searching every unit class, when the controller amends it', () => {
  const prompt = buildDeskPrompt({
    report: 'Unit failure on the up line at Grantham at 11:00',
    disruption: {
      locationCode: 'GRA',
      line: 'up',
      incidentType: 'unit-failure',
      reportedAt: '11:00',
      summary: 'Unit failure at Grantham',
    },
    amendment: {
      note: 'Use the Doncaster unit instead',
      previousPlan: { summary: 'Use 170 503', steps: ['Use 170 503'] },
    },
    openIncident: 'GR-6604',
  });

  expect(prompt).toContain('Use the Doncaster unit instead');
  expect(prompt).toContain('Never return the same plan');
  expect(prompt).toContain('near Grantham without unitClass');
});

it('only looks for a spare unit when a service has failed or is cancelled', () => {
  expect(DESK_SYSTEM_PROMPT).toContain(
    'Only if a service is marked failed, you will cancel one, or the controller asks about a unit',
  );
  expect(DESK_SYSTEM_PROMPT).not.toContain('If any service is BLOCKED');
});

it('groups services held at the same place, so the step limit does not drop any', () => {
  expect(DESK_SYSTEM_PROMPT).toContain(
    'Every BLOCKED or DELAYED service needs an action',
  );
  expect(DESK_SYSTEM_PROMPT).toContain(
    'Services held at the same place share one step',
  );
});
