import { createGatewayClient } from '@adapters/secondary/gateway-adapter';
import {
  createDeskAgent,
  createExtractorAgent,
  DESK_LIMITS,
  EXTRACTOR_LIMITS,
  selectDeskTools,
} from '@agent/desk-agent';
import { buildDeskPrompt, buildExtractionPrompt } from '@agent/prompts';
import { createStreamEventMapper } from '@agent/stream-events';
import {
  extractedDisruptionSchema,
  UNKNOWN_LOCATION,
  unknownLocationMessage,
} from '@domain/disruption-report';
import { findIncidentReference, withIncidentReference } from '@domain/incident';
import {
  type DeskEvent,
  disruptionSchema,
  draftRecoveryPlanSchema,
  getUkClockTime,
  incidentRecordSchema,
} from '@gilmore-rail/shared-domain';
import type { InvocationRequest } from '@schemas/invocation-request';
import { getISOString, getLogger } from '@shared';
import type { AgentResult, McpClient, Usage } from '@strands-agents/sdk';

type Emit = (event: DeskEvent) => void;

// a run stopped by a limit has no structured output, so say why rather than fail to parse it
const assertWithinLimits = (result: AgentResult | undefined) => {
  if (result?.stopReason.startsWith('limit')) {
    throw new Error(`agent stopped by its limits: ${result.stopReason}`);
  }
};

const totalUsage = (results: AgentResult[]) =>
  results
    .map((result) => result.metrics?.accumulatedUsage)
    .filter((usage): usage is Usage => Boolean(usage))
    .reduce(
      (total, usage) => ({
        inputTokens: total.inputTokens + usage.inputTokens,
        outputTokens: total.outputTokens + usage.outputTokens,
        cacheReadInputTokens:
          total.cacheReadInputTokens + (usage.cacheReadInputTokens ?? 0),
        cacheWriteInputTokens:
          total.cacheWriteInputTokens + (usage.cacheWriteInputTokens ?? 0),
      }),
      {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadInputTokens: 0,
        cacheWriteInputTokens: 0,
      },
    );

export async function runDisruptionDeskUseCase(
  { disruptionId, report, amendment }: InvocationRequest,
  emit: Emit,
  cancelSignal?: AbortSignal,
): Promise<void> {
  const logger = getLogger().child({ disruptionId });

  emit({ kind: 'input', at: getISOString(), text: amendment?.note ?? report });

  let gateway: McpClient | undefined;

  try {
    const extraction = await createExtractorAgent().invoke(
      buildExtractionPrompt(report, getUkClockTime()),
      {
        structuredOutputSchema: extractedDisruptionSchema,
        cancelSignal,
        limits: EXTRACTOR_LIMITS,
      },
    );
    assertWithinLimits(extraction);
    const extracted = extractedDisruptionSchema.parse(
      extraction.structuredOutput,
    );
    // stop before any tool is called, or an incident is recorded somewhere nobody reported
    if (extracted.locationCode === UNKNOWN_LOCATION) {
      logger.info('report names no known location');
      emit({
        kind: 'error',
        at: getISOString(),
        message: unknownLocationMessage,
      });
      return;
    }
    const disruption = disruptionSchema.parse(extracted);
    emit({ kind: 'parse', at: getISOString(), disruption });

    const mapEvent = createStreamEventMapper();
    let result: AgentResult | undefined;
    // an amendment keeps the incident already opened for the first plan
    const openIncident =
      amendment && findIncidentReference(amendment.previousPlan.summary);
    let reference = openIncident;

    gateway = createGatewayClient();
    const tools = selectDeskTools(await gateway.listTools(), openIncident);
    // without the tools the model could only make a plan up
    if (!tools.length) throw new Error('the gateway listed no desk tools');

    for await (const event of createDeskAgent(tools).stream(
      buildDeskPrompt({ report, disruption, amendment, openIncident }),
      {
        structuredOutputSchema: draftRecoveryPlanSchema,
        cancelSignal,
        limits: DESK_LIMITS,
      },
    )) {
      for (const deskEvent of mapEvent(event)) {
        emit(deskEvent);
        if (deskEvent.kind === 'tool' && deskEvent.tool === 'recordIncident') {
          const incident = incidentRecordSchema.safeParse(deskEvent.result);
          if (incident.success) reference ??= incident.data.reference;
        }
      }
      if (event.type === 'agentResultEvent') result = event.result;
    }

    assertWithinLimits(result);
    const plan = withIncidentReference(
      draftRecoveryPlanSchema.parse(result?.structuredOutput),
      reference,
    );
    emit({ kind: 'plan', at: getISOString(), plan });

    const usage = totalUsage(result ? [extraction, result] : [extraction]);
    logger.info(
      {
        ...usage,
        incidentType: disruption.incidentType,
        steps: plan.steps.length,
      },
      'recovery plan proposed',
    );
    emit({ kind: 'done', at: getISOString(), usage });
  } catch (error) {
    logger.error({ err: error }, 'disruption desk agent failed');
    emit({
      kind: 'error',
      at: getISOString(),
      message:
        'The desk agent could not finish this disruption. Please try again.',
    });
  } finally {
    await gateway?.disconnect().catch((error) => {
      logger.warn({ err: error }, 'could not close the gateway connection');
    });
  }
}
