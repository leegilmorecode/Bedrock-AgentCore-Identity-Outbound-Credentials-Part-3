import { recordIncidentOperation } from '@contract';
import { createApiHandler } from '@gilmore-rail/domain-api-kit';
import { recordIncidentUseCase } from '@use-cases/record-incident';

/** `POST` {@link recordIncidentOperation.path}, which the gateway serves as the `recordIncident` tool */
export const handler = createApiHandler(
  recordIncidentOperation,
  recordIncidentUseCase,
);
