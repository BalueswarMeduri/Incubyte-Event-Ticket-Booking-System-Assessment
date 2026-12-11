import { Redis } from "@upstash/redis";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

export function createRedisClient() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    return null;
  }
  return new Redis({ url, token });
}

export const redis = createRedisClient();
