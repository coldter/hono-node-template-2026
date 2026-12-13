import { metrics } from "@opentelemetry/api";
import type { Meter } from "@opentelemetry/api";

import { SERVICE_NAME } from "./otel-config";

interface Instruments {
  rateLimitRejections: ReturnType<Meter["createCounter"]>;
  jobEventPushes: ReturnType<Meter["createCounter"]>;
}

interface PoolStats {
  readonly totalCount: number;
  readonly idleCount: number;
  readonly waitingCount: number;
}

let instruments: Instruments | null = null;
let pendingPoolStats: PoolStats | null = null;

const createPoolGauges = (meter: Meter, pool: PoolStats): void => {
  meter
    .createObservableGauge("db.client.connection.count", {
      description: "Open connections in the MySQL pool, by state",
    })
    .addCallback((result) => {
      result.observe(pool.idleCount, { "db.client.connection.state": "idle" });
      result.observe(pool.totalCount - pool.idleCount, {
        "db.client.connection.state": "used",
      });
    });
  meter
    .createObservableGauge("db.client.connection.pending_requests", {
      description: "Requests waiting for a MySQL pool connection",
    })
    .addCallback((result) => {
      result.observe(pool.waitingCount);
    });
};

export const initializeMetrics = (): void => {
  if (instruments) {
    return;
  }

  const meter = metrics.getMeter(SERVICE_NAME);
  instruments = {
    jobEventPushes: meter.createCounter("jobs.events.pushed", {
      description: "Background job event dispatch attempts",
    }),
    rateLimitRejections: meter.createCounter("rate_limit.rejections", {
      description: "Requests rejected by the global rate limiter",
    }),
  };

  if (pendingPoolStats) {
    createPoolGauges(meter, pendingPoolStats);
    pendingPoolStats = null;
  }
};

export const recordRateLimitRejection = (
  reason: "fail_closed" | "limit_exceeded"
): void => {
  if (!instruments) {
    return;
  }

  instruments.rateLimitRejections.add(1, { reason });
};

export const recordEventPush = (
  eventName: string,
  outcome: "success" | "failure"
): void => {
  if (!instruments) {
    return;
  }

  instruments.jobEventPushes.add(1, { "event.name": eventName, outcome });
};

export const registerDbPoolGauges = (pool: PoolStats): void => {
  if (instruments) {
    createPoolGauges(metrics.getMeter(SERVICE_NAME), pool);

    return;
  }

  pendingPoolStats = pool;
};
