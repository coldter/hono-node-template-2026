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
  redactSensitiveFields,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "@/lib/otel-config";
import { addSpanEvent } from "@/lib/otel-utils";

export { UnrecoverableError } from "bullmq";

export const DEFAULT_QUEUE_NAME = "default";

const DEFAULT_REMOVE_ON_COMPLETE = {
  age: 3600,
  count: 1000,
};

const DEFAULT_REMOVE_ON_FAIL = {
  age: 604_800,
  count: 5000,
};

const DEFAULT_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 3,
  backoff: {
    delay: 1000,
    type: "exponential",
  },
  removeOnComplete: DEFAULT_REMOVE_ON_COMPLETE,
  removeOnFail: DEFAULT_REMOVE_ON_FAIL,
};

export interface JobBackoffOptions {
  readonly delay: number;
  readonly type: "exponential" | "fixed";
}

export interface JobScheduleOptions {
  readonly every?: number;
  readonly pattern?: string;
  readonly tz?: string;
}

export interface JobDispatchOptions {
  readonly attempts?: number;
  readonly backoff?: JobBackoffOptions;
  readonly deduplication?: DeduplicationOptions;
  readonly delay?: number;
  readonly jobId?: string;
  readonly priority?: number;
}

export interface JobContext {
  readonly attempt: number;
  readonly jobId: string | undefined;
  readonly log: Logger;
  readonly maxAttempts: number;
  readonly queueName: string;
}

export interface JobDefinition<TPayload extends object, TResult = void> {
  readonly attempts?: number;
  readonly backoff?: JobBackoffOptions;
  readonly concurrency?: number;
  readonly events: readonly string[];
  readonly handle: (
    payload: TPayload,
    ctx: JobContext
  ) => Promise<TResult> | TResult;
  readonly name: string;
  readonly queue: string;
  readonly schedule?: JobScheduleOptions;
}

export interface EventJobInput<
  TPayload extends object,
  TEventName extends string,
  TResult = void,
> {
  readonly attempts?: number;
  readonly backoff?: JobBackoffOptions;
  readonly concurrency?: number;
  readonly handle: (
    payload: TPayload,
    ctx: JobContext
  ) => Promise<TResult> | TResult;
  readonly name: string;
  readonly on: TEventName | readonly TEventName[];
  readonly queue?: string;
}

export interface StandaloneJobInput<TPayload extends object, TResult = void> {
  readonly attempts?: number;
  readonly backoff?: JobBackoffOptions;
  readonly concurrency?: number;
  readonly handle: (
    payload: TPayload,
    ctx: JobContext
  ) => Promise<TResult> | TResult;
  readonly name: string;
  readonly queue?: string;
  readonly schedule?: JobScheduleOptions;
}

export interface DispatchEventResult {
  readonly dispatched: number;
  readonly error?: Error;
  readonly success: boolean;
}

export interface EnqueueJobResult {
  readonly error?: Error;
  readonly jobId?: string;
  readonly success: boolean;
}

export interface RegisteredJobSummary {
  readonly events: readonly string[];
  readonly name: string;
  readonly queue: string;
  readonly scheduled: boolean;
}

export interface JobEngineConfig {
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
  readonly concurrency?: number;
  readonly events: readonly string[];
  readonly name: string;
  readonly queue: string;
  readonly run: (bullJob: BullJob, ctx: JobContext) => Promise<BullJobResult>;
  readonly schedule?: JobScheduleOptions;
  readonly source: object;
}

export type AnyJobDefinition = JobDefinition<never, unknown>;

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
  defaults: {
    readonly attempts?: number;
    readonly backoff?: JobBackoffOptions;
  },
  override?: JobDispatchOptions,
  handlerScope?: string
): JobsOptions => {
  const opts: JobsOptions = {};

  const attempts = override?.attempts ?? defaults.attempts;

  if (attempts !== undefined) {
    opts.attempts = attempts;
  }

  const backoff = override?.backoff ?? defaults.backoff;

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

const isEventList = <TEventName extends string>(
  events: TEventName | readonly TEventName[]
): events is readonly TEventName[] => Array.isArray(events);

const normalizeEvents = <TEventName extends string>(
  events: TEventName | readonly TEventName[]
): readonly TEventName[] => (isEventList(events) ? events : [events]);

const defineStandaloneJob = <
  TPayload extends object = Record<string, never>,
  TResult = void,
>(
  input: StandaloneJobInput<TPayload, TResult>
): JobDefinition<TPayload, TResult> => ({
  attempts: input.attempts,
  backoff: input.backoff,
  concurrency: input.concurrency,
  events: [],
  handle: input.handle,
  name: input.name,
  queue: input.queue ?? DEFAULT_QUEUE_NAME,
  schedule: input.schedule,
});

export const createJobEngine = <
  TEvents extends { [K in keyof TEvents]: object },
>(
  config: JobEngineConfig
) => {
  const registeredByName = new Map<string, StoredJob>();
  const handlersByEvent = new Map<string, StoredJob[]>();
  const queues = new Map<string, BullQueue>();
  const workers = new Map<string, BullWorker>();
  let telemetry: BullMQOtel | null = null;

  const isEnabled = (): boolean => config.enabled && Boolean(config.redisUrl);

  const getTelemetry = (): BullMQOtel => {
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

    return {
      url: config.redisUrl,
    };
  };

  const getQueue = (queueName: string): BullQueue => {
    const existing = queues.get(queueName);

    if (existing) {
      return existing;
    }

    const queue = new Queue<object, BullJobResult, string>(queueName, {
      connection: getConnection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
      prefix: config.prefix,
      telemetry: getTelemetry(),
    });

    queue.on("error", (error) => {
      logger.error("BullMQ queue error", {
        error: error.message,
        queue: queueName,
      });
    });

    queues.set(queueName, queue);

    return queue;
  };

  const defineEventJob = <K extends keyof TEvents & string, TResult = void>(
    input: EventJobInput<TEvents[K], K, TResult>
  ): JobDefinition<TEvents[K], TResult> => ({
    attempts: input.attempts,
    backoff: input.backoff,
    concurrency: input.concurrency,
    events: normalizeEvents(input.on),
    handle: input.handle,
    name: input.name,
    queue: input.queue ?? DEFAULT_QUEUE_NAME,
    schedule: undefined,
  });

  const registerOne = <TPayload extends object, TResult>(
    definition: JobDefinition<TPayload, TResult>
  ): void => {
    const existing = registeredByName.get(definition.name);

    if (existing) {
      if (existing.source === definition) {
        return;
      }

      throw new Error(`Duplicate job registration: "${definition.name}"`);
    }

    const stored: StoredJob = {
      attempts: definition.attempts,
      backoff: definition.backoff,
      concurrency: definition.concurrency,
      events: definition.events,
      name: definition.name,
      queue: definition.queue,
      run: async (bullJob, ctx) => {
        // SAFETY: BullMQ serializes payloads under this job's name via the typed dispatchEvent/enqueue entry points.
        const result = await definition.handle(bullJob.data as TPayload, ctx);

        // SAFETY: job return values are JSON-serializable objects or undefined (void).
        return result as BullJobResult;
      },
      schedule: definition.schedule,
      source: definition,
    };

    registeredByName.set(definition.name, stored);

    for (const eventName of definition.events) {
      const list = handlersByEvent.get(eventName) ?? [];
      list.push(stored);
      handlersByEvent.set(eventName, list);
    }
  };

  const register = (...definitions: readonly AnyJobDefinition[]): void => {
    for (const definition of definitions) {
      registerOne(definition);
    }
  };

  const enqueueHandlers = async <TPayload extends object>(
    handlers: readonly StoredJob[],
    payload: TPayload,
    options?: JobDispatchOptions
  ): Promise<void> => {
    const byQueue = new Map<string, StoredJob[]>();

    for (const handler of handlers) {
      const group = byQueue.get(handler.queue) ?? [];
      group.push(handler);
      byQueue.set(handler.queue, group);
    }

    await Promise.all(
      [...byQueue.entries()].map(async ([queueName, queueHandlers]) => {
        const queue = getQueue(queueName);

        if (queueHandlers.length === 1) {
          const [handler] = queueHandlers;

          if (!handler) {
            return;
          }

          await queue.add(
            handler.name,
            payload,
            buildBullJobOptions(handler, options, handler.name)
          );

          return;
        }

        await queue.addBulk(
          queueHandlers.map((handler) => ({
            data: payload,
            name: handler.name,
            opts: buildBullJobOptions(handler, options, handler.name),
          }))
        );
      })
    );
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

      await enqueueHandlers(handlers, payload, options);
      recordEventPush(eventName, "success");

      logger.debug(`Event dispatched: ${eventName}`, {
        handlers: handlers.map((handler) => handler.name),
      });

      return { dispatched: handlers.length, success: true };
    } catch (error) {
      recordEventPush(eventName, "failure");
      const err = error instanceof Error ? error : new Error(String(error));

      if (env.NODE_ENV === "development") {
        logger.error(`[JOBS] Failed to dispatch event: ${eventName}`, {
          error: err.message,
          payload: redactSensitiveFields(payload),
          stack: err.stack,
        });
      } else {
        logger.error(`Failed to dispatch event: ${eventName}`, {
          error: err.message,
        });
      }

      if (env.NODE_ENV === "test" && config.throwOnError) {
        throw err;
      }

      return { dispatched: 0, error: err, success: false };
    }
  };

  const enqueue = async <TPayload extends object, TResult>(
    job: JobDefinition<TPayload, TResult>,
    payload: TPayload,
    options?: JobDispatchOptions
  ): Promise<EnqueueJobResult> => {
    if (!isEnabled()) {
      logger.debug(`Background jobs disabled, skipping job: ${job.name}`);

      return { success: true };
    }

    try {
      const queue = getQueue(job.queue);

      const created = await queue.add(
        job.name,
        payload,
        buildBullJobOptions(job, options)
      );

      return { jobId: created.id, success: true };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));

      logger.error(`Failed to enqueue job: ${job.name}`, {
        error: err.message,
        queue: job.queue,
      });

      if (env.NODE_ENV === "test" && config.throwOnError) {
        throw err;
      }

      return { error: err, success: false };
    }
  };

  const processJob = (
    queueName: string,
    bullJob: BullJob
  ): Promise<BullJobResult> => {
    const handler = registeredByName.get(bullJob.name);

    if (!handler) {
      return Promise.reject(
        new UnrecoverableError(
          `No registered job handler for "${bullJob.name}" on queue "${queueName}"`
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
      queue: queueName,
    });

    return handler.run(bullJob, {
      attempt,
      jobId: bullJob.id,
      log: jobLogger,
      maxAttempts,
      queueName,
    });
  };

  const syncSchedules = async (
    queueName: string,
    queueJobs: readonly StoredJob[]
  ): Promise<void> => {
    const scheduled = queueJobs.filter((job) => job.schedule !== undefined);

    if (scheduled.length === 0) {
      return;
    }

    const queue = getQueue(queueName);

    await Promise.all(
      scheduled.map(async (job) => {
        if (!job.schedule) {
          return;
        }

        await queue.upsertJobScheduler(
          job.name,
          {
            every: job.schedule.every,
            pattern: job.schedule.pattern,
            tz: job.schedule.tz,
          },
          {
            data: {},
            name: job.name,
            opts: buildBullJobOptions(job),
          }
        );
      })
    );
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

    const jobsByQueue = new Map<string, StoredJob[]>();

    for (const job of registeredByName.values()) {
      const list = jobsByQueue.get(job.queue) ?? [];
      list.push(job);
      jobsByQueue.set(job.queue, list);
    }

    await Promise.all(
      [...jobsByQueue.entries()].map(async ([queueName, queueJobs]) => {
        if (workers.has(queueName)) {
          return;
        }

        await syncSchedules(queueName, queueJobs);

        const explicitConcurrencies = queueJobs
          .map((job) => job.concurrency)
          .filter((value): value is number => value !== undefined);

        const queueConcurrency =
          explicitConcurrencies.length > 0
            ? Math.max(...explicitConcurrencies)
            : config.concurrency;

        const worker = new Worker<object, BullJobResult, string>(
          queueName,
          (bullJob) => processJob(queueName, bullJob),
          {
            concurrency: queueConcurrency,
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
            queue: queueName,
          });
        });

        worker.on("stalled", (jobId) => {
          logger.warn("Job stalled", { jobId, queue: queueName });
        });

        worker.on("error", (error) => {
          logger.error("BullMQ worker error", {
            error: error.message,
            queue: queueName,
          });
        });

        workers.set(queueName, worker);
        await worker.waitUntilReady();
      })
    );

    logger.info("BullMQ workers started", {
      concurrency: config.concurrency,
      jobs: registeredByName.size,
      prefix: config.prefix,
      queues: [...jobsByQueue.keys()],
    });
  };

  const stopWorkers = async (): Promise<void> => {
    const activeWorkers = [...workers.values()];
    workers.clear();
    await Promise.all(activeWorkers.map((worker) => worker.close()));

    const activeQueues = [...queues.values()];
    queues.clear();
    await Promise.all(activeQueues.map((queue) => queue.close()));
  };

  const listJobs = (): readonly RegisteredJobSummary[] =>
    [...registeredByName.values()].map((job) => ({
      events: job.events,
      name: job.name,
      queue: job.queue,
      scheduled: job.schedule !== undefined,
    }));

  return {
    defineEventJob,
    defineJob: defineStandaloneJob,
    dispatchEvent,
    enqueue,
    isEnabled,
    listJobs,
    register,
    startWorkers,
    stopWorkers,
  };
};
