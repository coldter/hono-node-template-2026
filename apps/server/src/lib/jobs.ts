import {
  createNodeRedisClient,
  Queue,
  RedisConnection,
  UnrecoverableError,
  Worker,
} from "bullmq";
import type {
  DefaultJobOptions,
  DeduplicationOptions,
  Job,
  JobsOptions,
  RedisOptions,
} from "bullmq";
import { BullMQOtel } from "bullmq-otel";
import { createClient } from "redis";
import type { Logger } from "winston";

import { env } from "@/env";
import { logger } from "@/lib/logger";
import { recordEventPush } from "@/lib/metrics";
import {
  OTEL_ENABLED,
  redactSensitiveFields,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "@/lib/otel-config";
import { addSpanEvent } from "@/lib/otel-utils";

export { UnrecoverableError } from "bullmq";

export const DEFAULT_QUEUE_NAME = "default";

const DEFAULT_REMOVE_ON_COMPLETE = { age: 3600, count: 1000 };
const DEFAULT_REMOVE_ON_FAIL = { age: 604_800, count: 5000 };

const DEFAULT_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 3,
  backoff: { delay: 1000, type: "exponential" },
  removeOnComplete: DEFAULT_REMOVE_ON_COMPLETE,
  removeOnFail: DEFAULT_REMOVE_ON_FAIL,
};

interface JobBackoffOptions {
  readonly delay: number;
  readonly type: "exponential" | "fixed";
}

export interface JobDispatchOptions {
  readonly attempts?: number;
  readonly backoff?: JobBackoffOptions;
  readonly deduplication?: DeduplicationOptions;
  readonly delay?: number;
  readonly jobId?: string;
  readonly priority?: number;
}

interface JobContext {
  readonly attempt: number;
  readonly jobId: string | undefined;
  readonly log: Logger;
  readonly maxAttempts: number;
  readonly queueName: string;
}

interface JobDefinition<TPayload extends object, TResult = void> {
  readonly attempts?: number;
  readonly backoff?: JobBackoffOptions;
  readonly events: readonly string[];
  readonly handle: (
    payload: TPayload,
    ctx: JobContext
  ) => Promise<TResult> | TResult;
  readonly name: string;
}

interface EventJobInput<
  TPayload extends object,
  TEventName extends string,
  TResult = void,
> {
  readonly attempts?: number;
  readonly backoff?: JobBackoffOptions;
  readonly handle: (
    payload: TPayload,
    ctx: JobContext
  ) => Promise<TResult> | TResult;
  readonly name: string;
  readonly on: TEventName | readonly TEventName[];
}

export interface DispatchEventResult {
  readonly dispatched: number;
  readonly error?: Error;
  readonly success: boolean;
}

interface JobEngineConfig {
  readonly concurrency: number;
  readonly enabled: boolean;
  readonly prefix: string;
  readonly redisUrl: string | undefined;
  readonly throwOnError: boolean;
}

type BullJobResult = object | undefined;
type BullQueue = Queue<object, BullJobResult, string>;
type BullWorker = Worker<object, BullJobResult, string>;
type BullJob = Job<object, BullJobResult, string>;

interface StoredJob {
  readonly attempts?: number;
  readonly backoff?: JobBackoffOptions;
  readonly events: readonly string[];
  readonly name: string;
  readonly run: (bullJob: BullJob, ctx: JobContext) => Promise<BullJobResult>;
  readonly source: object;
}

type AnyJobDefinition = JobDefinition<never, unknown>;

let clientFactoryConfigured = false;

const ensureNodeRedisFactory = (): void => {
  if (clientFactoryConfigured) {
    return;
  }

  clientFactoryConfigured = true;

  RedisConnection.clientFactory = (opts: RedisOptions) => {
    const raw = opts.url
      ? createClient({ url: opts.url })
      : createClient({
          database: opts.db,
          password: opts.password,
          socket: {
            host: opts.host ?? "127.0.0.1",
            port: opts.port ?? 6379,
          },
          username: opts.username,
        });

    return createNodeRedisClient(raw);
  };
};

const buildBullJobOptions = (
  defaults: Pick<StoredJob, "attempts" | "backoff">,
  override?: JobDispatchOptions,
  handlerScope?: string
): JobsOptions => {
  const opts: JobsOptions = {};
  const attempts = override?.attempts ?? defaults.attempts;
  const backoff = override?.backoff ?? defaults.backoff;

  if (attempts !== undefined) {
    opts.attempts = attempts;
  }

  if (backoff !== undefined) {
    opts.backoff = backoff;
  }

  if (override?.delay !== undefined) {
    opts.delay = override.delay;
  }

  if (override?.priority !== undefined) {
    opts.priority = override.priority;
  }

  if (override?.jobId !== undefined) {
    opts.jobId = handlerScope
      ? `${handlerScope}:${override.jobId}`
      : override.jobId;
  }

  if (override?.deduplication !== undefined) {
    opts.deduplication = handlerScope
      ? {
          ...override.deduplication,
          id: `${handlerScope}:${override.deduplication.id}`,
        }
      : override.deduplication;
  }

  return opts;
};

export const createJobEngine = <
  TEvents extends { [K in keyof TEvents]: object },
>(
  config: JobEngineConfig
) => {
  const registeredByName = new Map<string, StoredJob>();
  const handlersByEvent = new Map<string, StoredJob[]>();
  let queue: BullQueue | null = null;
  let worker: BullWorker | null = null;
  let telemetry: BullMQOtel | undefined;

  const isEnabled = (): boolean => config.enabled && Boolean(config.redisUrl);

  const getTelemetry = (): BullMQOtel | undefined => {
    if (!OTEL_ENABLED) {
      return;
    }

    telemetry ??= new BullMQOtel({
      enableMetrics: true,
      meterName: SERVICE_NAME,
      tracerName: SERVICE_NAME,
      version: SERVICE_VERSION,
    });

    return telemetry;
  };

  const getConnection = (): RedisOptions => {
    if (!config.redisUrl) {
      throw new Error(
        "Background jobs require REDIS_URL when JOBS_ENABLED=true"
      );
    }

    ensureNodeRedisFactory();

    return { url: config.redisUrl };
  };

  const getQueue = (): BullQueue => {
    if (queue) {
      return queue;
    }

    queue = new Queue<object, BullJobResult, string>(DEFAULT_QUEUE_NAME, {
      connection: getConnection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
      prefix: config.prefix,
      telemetry: getTelemetry(),
    });

    queue.on("error", (error) => {
      logger.error("BullMQ queue error", { error: error.message });
    });

    return queue;
  };

  const defineEventJob = <K extends keyof TEvents & string, TResult = void>(
    input: EventJobInput<TEvents[K], K, TResult>
  ): JobDefinition<TEvents[K], TResult> => ({
    attempts: input.attempts,
    backoff: input.backoff,
    events: Array.isArray(input.on) ? input.on : [input.on],
    handle: input.handle,
    name: input.name,
  });

  const register = (...definitions: readonly AnyJobDefinition[]): void => {
    for (const definition of definitions) {
      const existing = registeredByName.get(definition.name);

      if (existing) {
        if (existing.source === definition) {
          continue;
        }

        throw new Error(`Duplicate job registration: "${definition.name}"`);
      }

      const stored: StoredJob = {
        attempts: definition.attempts,
        backoff: definition.backoff,
        events: definition.events,
        name: definition.name,
        run: async (bullJob, ctx) => {
          // SAFETY: BullMQ serializes payloads under this job's name via the typed dispatchEvent entry point.
          const result = await definition.handle(bullJob.data as never, ctx);

          // SAFETY: job return values are JSON-serializable objects or undefined (void).
          return result as BullJobResult;
        },
        source: definition,
      };

      registeredByName.set(definition.name, stored);

      for (const eventName of definition.events) {
        const list = handlersByEvent.get(eventName) ?? [];
        list.push(stored);
        handlersByEvent.set(eventName, list);
      }
    }
  };

  const dispatchEvent = async <K extends keyof TEvents & string>(
    eventName: K,
    payload: TEvents[K],
    options?: JobDispatchOptions
  ): Promise<DispatchEventResult> => {
    if (!isEnabled()) {
      logger.debug(`Background jobs disabled, skipping event: ${eventName}`);

      return { dispatched: 0, success: true };
    }

    const handlers = handlersByEvent.get(eventName) ?? [];

    if (handlers.length === 0) {
      logger.warn(`No job handlers registered for event: ${eventName}`);

      return { dispatched: 0, success: true };
    }

    try {
      addSpanEvent("jobs.event.push", {
        eventName,
        handlerCount: handlers.length,
      });

      const activeQueue = getQueue();

      if (handlers.length === 1) {
        const [handler] = handlers;

        if (handler) {
          await activeQueue.add(
            handler.name,
            payload,
            buildBullJobOptions(handler, options, handler.name)
          );
        }
      } else {
        await activeQueue.addBulk(
          handlers.map((handler) => ({
            data: payload,
            name: handler.name,
            opts: buildBullJobOptions(handler, options, handler.name),
          }))
        );
      }

      recordEventPush(eventName, "success");

      logger.debug(`Event dispatched: ${eventName}`, {
        handlers: handlers.map((handler) => handler.name),
      });

      return { dispatched: handlers.length, success: true };
    } catch (error) {
      recordEventPush(eventName, "failure");
      const err = error instanceof Error ? error : new Error(String(error));

      logger.error(`Failed to dispatch event: ${eventName}`, {
        error: err.message,
        ...(env.NODE_ENV === "development"
          ? { payload: redactSensitiveFields(payload), stack: err.stack }
          : {}),
      });

      if (env.NODE_ENV === "test" && config.throwOnError) {
        throw err;
      }

      return { dispatched: 0, error: err, success: false };
    }
  };

  const processJob = (bullJob: BullJob): Promise<BullJobResult> => {
    const handler = registeredByName.get(bullJob.name);

    if (!handler) {
      return Promise.reject(
        new UnrecoverableError(
          `No registered job handler for "${bullJob.name}" on queue "${DEFAULT_QUEUE_NAME}"`
        )
      );
    }

    const attempt = bullJob.attemptsMade + 1;

    const maxAttempts =
      bullJob.opts.attempts ??
      handler.attempts ??
      DEFAULT_JOB_OPTIONS.attempts ??
      1;

    const jobLogger = logger.child({
      attempt,
      job: handler.name,
      jobId: bullJob.id,
      maxAttempts,
      queue: DEFAULT_QUEUE_NAME,
    });

    return handler.run(bullJob, {
      attempt,
      jobId: bullJob.id,
      log: jobLogger,
      maxAttempts,
      queueName: DEFAULT_QUEUE_NAME,
    });
  };

  const startWorkers = async (): Promise<void> => {
    if (!isEnabled()) {
      logger.info("Background jobs disabled, worker not started");

      return;
    }

    if (registeredByName.size === 0) {
      logger.warn("No jobs registered, worker not started");

      return;
    }

    if (worker) {
      return;
    }

    worker = new Worker<object, BullJobResult, string>(
      DEFAULT_QUEUE_NAME,
      processJob,
      {
        concurrency: config.concurrency,
        connection: getConnection(),
        prefix: config.prefix,
        removeOnComplete: DEFAULT_REMOVE_ON_COMPLETE,
        removeOnFail: DEFAULT_REMOVE_ON_FAIL,
        telemetry: getTelemetry(),
      }
    );

    worker.on("failed", (bullJob, error) => {
      logger.error("Job failed", {
        attempt: bullJob ? bullJob.attemptsMade : undefined,
        error: error.message,
        job: bullJob?.name,
        jobId: bullJob?.id,
      });
    });

    worker.on("stalled", (jobId) => {
      logger.warn("Job stalled", { jobId });
    });

    worker.on("error", (error) => {
      logger.error("BullMQ worker error", { error: error.message });
    });

    await worker.waitUntilReady();

    logger.info("BullMQ worker started", {
      concurrency: config.concurrency,
      jobs: registeredByName.size,
      prefix: config.prefix,
    });
  };

  const stopWorkers = async (): Promise<void> => {
    const activeWorker = worker;
    worker = null;

    if (activeWorker) {
      await activeWorker.close();
    }

    const activeQueue = queue;
    queue = null;

    if (activeQueue) {
      await activeQueue.close();
    }
  };

  const listJobs = () =>
    [...registeredByName.values()].map((job) => ({
      events: job.events,
      name: job.name,
      queue: DEFAULT_QUEUE_NAME,
    }));

  return {
    defineEventJob,
    dispatchEvent,
    isEnabled,
    listJobs,
    register,
    startWorkers,
    stopWorkers,
  };
};
