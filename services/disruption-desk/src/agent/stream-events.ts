import {
  type DeskEvent,
  fromGatewayToolName,
} from '@gilmore-rail/shared-domain';
import { getISOString } from '@shared/date-utils';
import type { AgentStreamEvent, ToolResultContent } from '@strands-agents/sdk';
import { describeToolResult } from './tool-details';

// the gateway sends an api's json answer as text, and a result can also arrive as json
function readAnswer(content: ToolResultContent[]): unknown {
  for (const block of content) {
    if (block.type === 'jsonBlock') return block.json;
    if (block.type === 'textBlock') {
      try {
        return JSON.parse(block.text);
      } catch {
        // not json, so it is a message rather than an answer
      }
    }
  }
  return undefined;
}

// maps the strands event stream to the handful of desk events the console shows
export function createStreamEventMapper() {
  let text = '';

  return (event: AgentStreamEvent): DeskEvent[] => {
    switch (event.type) {
      case 'modelStreamUpdateEvent': {
        const update = event.event;
        if (
          update.type === 'modelContentBlockDeltaEvent' &&
          update.delta.type === 'textDelta'
        ) {
          text += update.delta.text;
        }
        return [];
      }
      case 'modelMessageEvent': {
        const reasoning = text.trim();
        text = '';
        return event.stopReason === 'toolUse' && reasoning
          ? [{ kind: 'model', at: getISOString(), text: reasoning }]
          : [];
      }
      case 'afterToolCallEvent': {
        const tool = fromGatewayToolName(event.toolUse.name);
        if (!tool) return [];

        const { status, content } = event.result;
        const failed = (detail: string): DeskEvent[] => [
          { kind: 'tool', at: getISOString(), tool, status: 'error', detail },
        ];

        const answer = readAnswer(content);
        if (status === 'error' || answer === undefined) {
          const message = content.find((block) => block.type === 'textBlock');
          return failed(message?.text ?? 'The tool returned an error.');
        }

        try {
          return [
            {
              kind: 'tool',
              at: getISOString(),
              tool,
              status: 'success',
              detail: describeToolResult(tool, answer),
              result: answer,
            },
          ];
        } catch {
          // another team owns the api, so a changed contract must not end the run
          return failed('The answer did not match the published contract.');
        }
      }
      default:
        return [];
    }
  };
}
