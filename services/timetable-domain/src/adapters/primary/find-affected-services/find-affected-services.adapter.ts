import { findAffectedServicesOperation } from '@contract';
import { createApiHandler } from '@gilmore-rail/domain-api-kit';
import { findAffectedServicesUseCase } from '@use-cases/find-affected-services';

/** `POST` {@link findAffectedServicesOperation.path}, which the gateway serves as the `findAffectedServices` tool */
export const handler = createApiHandler(
  findAffectedServicesOperation,
  findAffectedServicesUseCase,
);
