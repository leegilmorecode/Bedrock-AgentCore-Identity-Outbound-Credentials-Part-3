import { findAvailableUnitsOperation } from '@contract';
import { createApiHandler } from '@gilmore-rail/domain-api-kit';
import { findAvailableUnitsUseCase } from '@use-cases/find-available-units';

/** `POST` {@link findAvailableUnitsOperation.path}, which the gateway serves as the `findAvailableUnits` tool */
export const handler = createApiHandler(
  findAvailableUnitsOperation,
  findAvailableUnitsUseCase,
);
