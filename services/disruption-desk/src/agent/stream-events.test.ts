import { type AgentStreamEvent, TextBlock } from '@strands-agents/sdk';
import { describe, expect, it } from 'vitest';
import { createStreamEventMapper } from './stream-events';

const event = (value: unknown) => value as AgentStreamEvent;

const textDelta = (text: string) =>
  event({
    type: 'modelStreamUpdateEvent',
    event: {
      type: 'modelContentBlockDeltaEvent',
      delta: { type: 'textDelta', text },
    },
  });

const toolResult = (name: string, content: unknown[], status = 'success') =>
  event({
    type: 'afterToolCallEvent',
    toolUse: { name, toolUseId: 't1', input: {} },
    result: { type: 'toolResultBlock', toolUseId: 't1', status, content },
  });

describe('createStreamEventMapper', () => {
  it('emits the text written before a tool call as reasoning', () => {
    const map = createStreamEventMapper();

    expect(map(textDelta('Weighing a hold '))).toEqual([]);
    expect(map(textDelta('at Newark.'))).toEqual([]);
    expect(
      map(event({ type: 'modelMessageEvent', stopReason: 'toolUse' })),
    ).toEqual([
      expect.objectContaining({
        kind: 'model',
        text: 'Weighing a hold at Newark.',
      }),
    ]);
  });

  it('drops the final turn text, which is the structured plan', () => {
    const map = createStreamEventMapper();

    map(textDelta('{"summary":"x"}'));

    expect(
      map(event({ type: 'modelMessageEvent', stopReason: 'endTurn' })),
    ).toEqual([]);
  });

  it.each([
    ['text', (json: unknown) => new TextBlock(JSON.stringify(json))],
    ['json', (json: unknown) => ({ type: 'jsonBlock', json })],
  ])(
    'describes a gateway tool result sent as %s and keeps its data',
    (_, toBlock) => {
      const map = createStreamEventMapper();
      const result = {
        section: { route: 'ECML', from: 'Peterborough', to: 'Doncaster' },
        totalMatched: 11,
        services: [
          {
            headcode: '1A05',
            origin: 'Edinburgh',
            destination: "London King's Cross",
            due: '14:52',
            direction: 'up',
            status: 'BLOCKED',
          },
        ],
      };
      const block = toBlock(result);

      expect(
        map(toolResult('timetable___findAffectedServices', [block])),
      ).toEqual([
        expect.objectContaining({
          kind: 'tool',
          tool: 'findAffectedServices',
          status: 'success',
          detail:
            'Timetable team, through the gateway. 1 of 11 services returned.',
          result,
        }),
      ]);
    },
  );

  it('passes on a tool error so the console can show it', () => {
    const map = createStreamEventMapper();

    expect(
      map(
        toolResult(
          'incident___recordIncident',
          [{ type: 'textBlock', text: 'Unknown location "Crewe"' }],
          'error',
        ),
      ),
    ).toEqual([
      expect.objectContaining({
        kind: 'tool',
        status: 'error',
        detail: 'Unknown location "Crewe"',
      }),
    ]);
  });

  it('reports an answer that does not match the contract, and carries on', () => {
    const map = createStreamEventMapper();

    expect(
      map(toolResult('fleet___findAvailableUnits', [new TextBlock('{}')])),
    ).toEqual([
      expect.objectContaining({
        tool: 'findAvailableUnits',
        status: 'error',
        detail: 'The answer did not match the published contract.',
      }),
    ]);
  });

  it('ignores tools that are not desk tools', () => {
    const map = createStreamEventMapper();

    expect(map(toolResult('strands_structured_output', []))).toEqual([]);
  });
});
