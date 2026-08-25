import { z } from "zod";

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(3000),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  DATABASE_URL: z.string().min(1),

  REDIS_URL: z.string().min(1),
  WORKER_CONCURRENCY: z.coerce.number().default(5),
  BULLMQ_JOB_ATTEMPTS: z.coerce.number().default(3),
  BULLMQ_BACKOFF_BASE_DELAY_MS: z.coerce.number().default(1000),

  URBANEBOLT_BASE_URL: z.string().min(1),
  URBANEBOLT_API_KEY: z.string().min(1),
  URBANEBOLT_API_SECRET: z.string().min(1).optional(),
  URBANEBOLT_TIMEOUT_MS: z.coerce.number().default(10000),
  URBANEBOLT_RETRY_MAX_ATTEMPTS: z.coerce.number().default(3),
  URBANEBOLT_RETRY_BASE_DELAY_MS: z.coerce.number().default(500),

  MOCKCOURIER_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  MOCKCOURIER_LATENCY_MS: z.coerce.number().default(200),
  MOCKCOURIER_TIMEOUT_MS: z.coerce.number().default(10000),
  MOCKCOURIER_RETRY_MAX_ATTEMPTS: z.coerce.number().default(3),
  MOCKCOURIER_RETRY_BASE_DELAY_MS: z.coerce.number().default(200),
});

export type Env = z.infer<typeof EnvSchema>;
