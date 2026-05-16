// ============================================================
// 27 GROUP AI — GLOBAL ERROR HANDLER
// ============================================================
import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/response.js';
import { logger } from '../utils/logger.js';
import { ZodError } from 'zod';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Known application error
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, {
        code: err.code,
        path: req.path,
        method: req.method,
        stack: err.stack,
      });
    } else {
      logger.warn(err.message, { code: err.code, path: req.path });
    }

    sendError(res, err.code, err.message, err.statusCode, err.details);
    return;
  }

  // Zod validation error (shouldn't normally reach here, but just in case)
  if (err instanceof ZodError) {
    const details: Record<string, string> = {};
    for (const issue of err.issues) {
      details[issue.path.join('.')] = issue.message;
    }
    sendError(res, 'VALIDATION_ERROR', 'Validation failed', 422, details);
    return;
  }

  // Unknown error — don't leak internal details
  logger.error('Unhandled error', {
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
    path: req.path,
    method: req.method,
  });

  sendError(res, 'INTERNAL_ERROR', 'An unexpected error occurred', 500);
}

// 404 handler — register AFTER all routes
export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 'NOT_FOUND', `Route ${req.method} ${req.path} not found`, 404);
}
