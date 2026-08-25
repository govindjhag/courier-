import IORedis from "ioredis";
import { config } from "../config/config";

/// BullMQ requires maxRetriesPerRequest: null on the connection it's handed.
export function createRedisConnection(): IORedis {
  return new IORedis(config.redis.url, { maxRetriesPerRequest: null });
}
