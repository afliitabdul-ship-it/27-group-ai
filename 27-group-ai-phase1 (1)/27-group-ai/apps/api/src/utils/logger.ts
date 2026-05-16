// ============================================================
// 27 GROUP AI — CENTRALIZED LOGGER
// ============================================================
import winston from 'winston';

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

const isDev = process.env['NODE_ENV'] !== 'production';

const devFormat = printf(({ level, message, timestamp: ts, ...meta }) => {
  const metaStr = Object.keys(meta).length ? `\n${JSON.stringify(meta, null, 2)}` : '';
  return `${String(ts)} [${level}] ${String(message)}${metaStr}`;
});

export const logger = winston.createLogger({
  level: process.env['LOG_LEVEL'] ?? 'info',
  format: combine(
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    isDev ? combine(colorize(), devFormat) : json()
  ),
  transports: [new winston.transports.Console()],
  // In production, add file/cloud transport here
});

// Child logger factory — attaches context to every log line
export function createChildLogger(context: Record<string, unknown>) {
  return logger.child(context);
}
