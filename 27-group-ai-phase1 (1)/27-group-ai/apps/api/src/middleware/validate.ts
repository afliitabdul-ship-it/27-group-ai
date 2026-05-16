// ============================================================
// 27 GROUP AI — REQUEST VALIDATION MIDDLEWARE
// ============================================================
import type { Request, Response, NextFunction } from 'express';
import { z, type ZodSchema } from 'zod';
import { ValidationError } from '../utils/errors.js';

type ValidateTarget = 'body' | 'query' | 'params';

/**
 * validate(schema, target)
 * Validates request body/query/params against a Zod schema.
 * Attaches parsed (type-coerced) data back to req.
 */
export function validate<T>(schema: ZodSchema<T>, target: ValidateTarget = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      const details: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const path = issue.path.join('.');
        details[path] = issue.message;
      }
      return next(new ValidationError('Validation failed', details));
    }

    // Replace raw input with parsed (coerced + defaulted) values
    req[target] = result.data as any;
    next();
  };
}

// ─── Common Zod schemas ───────────────────────────────────────

export const uuidSchema = z.string().uuid('Invalid UUID format');

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const projectIdParamSchema = z.object({
  projectId: uuidSchema,
});

export const idParamSchema = z.object({
  id: uuidSchema,
});
