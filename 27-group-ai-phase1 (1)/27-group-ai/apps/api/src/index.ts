// ============================================================
// 27 GROUP AI — API ENTRY POINT
// ============================================================
import './config/env.js'; // Validate env first — exits if invalid
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
import { router } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { logger } from './utils/logger.js';
import { env } from './config/env.js';

const app = express();

// ─── Security middleware ──────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

app.use(cors({
  origin: [env.DASHBOARD_URL],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Project-Id'],
}));

// ─── Performance middleware ───────────────────────────────────
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Rate limiting ────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX_REQUESTS,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
});
app.use('/v1', limiter);

// ─── Trust proxy (for real IPs behind load balancer) ─────────
app.set('trust proxy', 1);

// ─── Request logging ──────────────────────────────────────────
app.use((req, _res, next) => {
  logger.http(`${req.method} ${req.path}`, {
    ip: req.ip,
    user_agent: req.headers['user-agent'],
  });
  next();
});

// ─── Routes ───────────────────────────────────────────────────
app.use('/v1', router);

// ─── Error handling ───────────────────────────────────────────
app.use(notFoundHandler);
app.use(errorHandler);

// ─── Graceful shutdown ────────────────────────────────────────
let server: ReturnType<typeof app.listen>;

function gracefulShutdown(signal: string) {
  logger.info(`${signal} received. Starting graceful shutdown...`);
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
  // Force shutdown after 30s
  setTimeout(() => process.exit(1), 30_000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled rejection', { reason });
});

// ─── Start server ─────────────────────────────────────────────
server = app.listen(env.API_PORT, () => {
  logger.info(`🚀 27 Group AI API running`, {
    port: env.API_PORT,
    env: env.NODE_ENV,
    url: env.API_BASE_URL,
  });
});

export { app };
