// ============================================================
// 27 GROUP AI — API RESPONSE HELPERS
// ============================================================
import type { Response } from 'express';
import type { ApiResponse, PaginationMeta, ErrorCode } from '@27group/shared-types';

export function sendSuccess<T>(res: Response, data: T, meta?: PaginationMeta, status = 200): void {
  const body: ApiResponse<T> = { success: true, data, ...(meta ? { meta } : {}) };
  res.status(status).json(body);
}

export function sendCreated<T>(res: Response, data: T): void {
  sendSuccess(res, data, undefined, 201);
}

export function sendError(
  res: Response,
  code: ErrorCode,
  message: string,
  statusCode = 500,
  details?: Record<string, unknown>
): void {
  const body: ApiResponse<never> = {
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  };
  res.status(statusCode).json(body);
}

export function buildPaginationMeta(total: number, page: number, limit: number): PaginationMeta {
  return {
    total,
    page,
    limit,
    has_more: page * limit < total,
  };
}

export function parsePagination(query: Record<string, unknown>): { page: number; limit: number } {
  const page = Math.max(1, parseInt(String(query['page'] ?? '1'), 10));
  const limit = Math.min(100, Math.max(1, parseInt(String(query['limit'] ?? '20'), 10)));
  return { page, limit };
}
