import { z } from 'zod';
import { ValidationError } from './errors';

export function validate<T extends z.ZodType>(
  schema: T,
  data: unknown,
): z.output<T> {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ValidationError(z.prettifyError(result.error));
  }

  return result.data;
}
