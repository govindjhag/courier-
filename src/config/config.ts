import "dotenv/config";
import { EnvSchema } from "./env.schema";

function loadEnv() {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    // eslint-disable-next-line no-console
    console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
    throw new Error("Invalid environment configuration — see errors above");
  }
  return parsed.data;
}

const env = loadEnv();

export const config = {
  env: env.NODE_ENV,
  port: env.PORT,
  logLevel: env.LOG_LEVEL,

  db: {
    url: env.DATABASE_URL,
  },

  redis: {
    url: env.REDIS_URL,
  },

  worker: {
    concurrency: env.WORKER_CONCURRENCY,
  },

  bullmq: {
    jobAttempts: env.BULLMQ_JOB_ATTEMPTS,
    backoffBaseDelayMs: env.BULLMQ_BACKOFF_BASE_DELAY_MS,
  },

  couriers: {
    urbanebolt: {
      baseUrl: env.URBANEBOLT_BASE_URL,
      apiKey: env.URBANEBOLT_API_KEY,
      apiSecret: env.URBANEBOLT_API_SECRET,
      timeoutMs: env.URBANEBOLT_TIMEOUT_MS,
      retry: {
        maxAttempts: env.URBANEBOLT_RETRY_MAX_ATTEMPTS,
        baseDelayMs: env.URBANEBOLT_RETRY_BASE_DELAY_MS,
      },
    },
    mock: {
      failureRate: env.MOCKCOURIER_FAILURE_RATE,
      latencyMs: env.MOCKCOURIER_LATENCY_MS,
      timeoutMs: env.MOCKCOURIER_TIMEOUT_MS,
      retry: {
        maxAttempts: env.MOCKCOURIER_RETRY_MAX_ATTEMPTS,
        baseDelayMs: env.MOCKCOURIER_RETRY_BASE_DELAY_MS,
      },
    },
  },
} as const;
