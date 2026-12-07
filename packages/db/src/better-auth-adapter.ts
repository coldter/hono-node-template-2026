/* oxlint-disable anti-slop/no-unsafe-dictionary-type, anti-slop/no-unknown-parameters, anti-slop/no-runtime-typeof -- Better Auth's CustomAdapter interface passes untyped model field dictionaries and union values */
import type { BetterAuthOptions } from "better-auth";
import { createAdapterFactory } from "better-auth/adapters";
import type {
  AdapterFactoryConfig,
  CleanedWhere,
  CustomAdapter,
  DBAdapterInstance,
} from "better-auth/adapters";

import { withTransaction } from "./client";
import type { Executor } from "./client";

const CAMEL_BOUNDARY = /(?<prev>[a-z0-9])(?<next>[A-Z])/gu;

export const camelToSnake = (value: string): string =>
  value.replaceAll(CAMEL_BOUNDARY, "$<prev>_$<next>").toLowerCase();

const quoteIdent = (ident: string): string =>
  `"${ident.replaceAll('"', '""')}"`;

interface ResolvedModel {
  readonly dbTable: string;
  readonly fieldToColumn: ReadonlyMap<string, string>;
  readonly allSelectSql: string;
}

type SchemaLike = Record<
  string,
  {
    readonly modelName?: string;
    readonly fields: Record<
      string,
      {
        readonly fieldName?: string;
        readonly type?: unknown;
      }
    >;
  }
>;

const buildModelRegistry = (
  schema: SchemaLike,
  getModelName: (model: string) => string
): ReadonlyMap<string, ResolvedModel> => {
  const registry = new Map<string, ResolvedModel>();

  for (const [modelKey, tableDef] of Object.entries(schema)) {
    const pluralOrMappedName = getModelName(modelKey);
    const dbTable = quoteIdent(camelToSnake(pluralOrMappedName));
    const fieldToColumn = new Map<string, string>();
    const selectParts: string[] = [];

    const addField = (logicalField: string, mappedField: string) => {
      const dbCol = quoteIdent(camelToSnake(mappedField));
      fieldToColumn.set(logicalField, dbCol);
      fieldToColumn.set(mappedField, dbCol);
      selectParts.push(`${dbCol} as ${quoteIdent(mappedField)}`);
    };

    addField("id", "id");

    for (const [fieldKey, fieldAttr] of Object.entries(tableDef.fields)) {
      const mapped = fieldAttr.fieldName || fieldKey;
      addField(fieldKey, mapped);
    }

    const resolved: ResolvedModel = {
      allSelectSql: selectParts.join(", "),
      dbTable,
      fieldToColumn,
    };

    registry.set(modelKey, resolved);
    registry.set(pluralOrMappedName, resolved);
  }

  return registry;
};

const resolveModel = (
  registry: ReadonlyMap<string, ResolvedModel>,
  model: string,
  modelKey?: string
): ResolvedModel => {
  const resolved =
    (modelKey ? registry.get(modelKey) : undefined) ?? registry.get(model);

  if (!resolved) {
    throw new Error(`Unknown Better Auth model: "${model}"`);
  }

  return resolved;
};

const resolveColumn = (resolved: ResolvedModel, field: string): string => {
  const column = resolved.fieldToColumn.get(field);

  if (!column) {
    throw new Error(
      `Unknown Better Auth field "${field}" on table ${resolved.dbTable}`
    );
  }

  return column;
};

const buildSelectSql = (
  resolved: ResolvedModel,
  select?: readonly string[]
): string => {
  if (!select || select.length === 0) {
    return resolved.allSelectSql;
  }

  const seen = new Set<string>();
  const parts: string[] = [];

  for (const field of select) {
    if (seen.has(field)) {
      continue;
    }

    seen.add(field);
    const column = resolveColumn(resolved, field);
    parts.push(`${column} as ${quoteIdent(field)}`);
  }

  return parts.join(", ");
};

const isStringArray = (
  value: CleanedWhere["value"] | readonly CleanedWhere["value"][]
): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

const compileInCondition = (
  column: string,
  operator: "in" | "not_in",
  value: CleanedWhere["value"],
  isInsensitive: boolean,
  pushParam: (val: unknown) => string
): string => {
  const items = Array.isArray(value) ? value : [value];

  if (items.length === 0) {
    return operator === "in" ? "false" : "true";
  }

  const op = operator === "in" ? "in" : "not in";

  if (isInsensitive && isStringArray(items)) {
    const placeholders = items
      .map((item) => pushParam(item.toLowerCase()))
      .join(", ");

    return `lower(${column}) ${op} (${placeholders})`;
  }

  const placeholders = items.map((item) => pushParam(item)).join(", ");

  return `${column} ${op} (${placeholders})`;
};

const compilePatternCondition = (
  column: string,
  operator: "contains" | "starts_with" | "ends_with",
  value: CleanedWhere["value"],
  isInsensitive: boolean,
  pushParam: (val: unknown) => string
): string => {
  const strValue = String(value);
  let pattern: string;

  if (operator === "contains") {
    pattern = `%${strValue}%`;
  } else if (operator === "starts_with") {
    pattern = `${strValue}%`;
  } else {
    pattern = `%${strValue}`;
  }

  const op = isInsensitive ? "ilike" : "like";

  return `${column} ${op} ${pushParam(pattern)}`;
};

const compileEqualityCondition = (
  column: string,
  operator: "eq" | "ne",
  value: CleanedWhere["value"],
  isInsensitive: boolean,
  pushParam: (val: unknown) => string
): string => {
  if (value === null) {
    return operator === "eq" ? `${column} is null` : `${column} is not null`;
  }

  const op = operator === "eq" ? "=" : "<>";

  if (isInsensitive && typeof value === "string") {
    return `lower(${column}) ${op} ${pushParam(value.toLowerCase())}`;
  }

  return `${column} ${op} ${pushParam(value)}`;
};

const COMPARISON_SQL_OPS: Record<"gt" | "gte" | "lt" | "lte", string> = {
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};

const compileCondition = (
  column: string,
  condition: CleanedWhere,
  pushParam: (val: unknown) => string
): string => {
  const { operator, value, mode } = condition;

  const isInsensitive =
    mode === "insensitive" &&
    (typeof value === "string" || isStringArray(value));

  if (operator === "in" || operator === "not_in") {
    return compileInCondition(
      column,
      operator,
      value,
      isInsensitive,
      pushParam
    );
  }

  if (
    operator === "contains" ||
    operator === "starts_with" ||
    operator === "ends_with"
  ) {
    return compilePatternCondition(
      column,
      operator,
      value,
      isInsensitive,
      pushParam
    );
  }

  if (operator === "eq" || operator === "ne") {
    return compileEqualityCondition(
      column,
      operator,
      value,
      isInsensitive,
      pushParam
    );
  }

  return `${column} ${COMPARISON_SQL_OPS[operator]} ${pushParam(value)}`;
};

const compileWhereClause = (
  resolved: ResolvedModel,
  where: readonly CleanedWhere[] | undefined,
  params: unknown[]
): string => {
  if (!where || where.length === 0) {
    return "";
  }

  const pushParam = (val: unknown): string => {
    params.push(val);

    return `$${params.length}`;
  };

  const andParts: string[] = [];
  const orParts: string[] = [];

  for (const condition of where) {
    const column = resolveColumn(resolved, condition.field);
    const sqlExpr = compileCondition(column, condition, pushParam);

    if (condition.connector === "OR") {
      orParts.push(sqlExpr);
    } else {
      andParts.push(sqlExpr);
    }
  }

  const groups: string[] = [];

  if (andParts.length > 0) {
    groups.push(`(${andParts.join(" and ")})`);
  }

  if (orParts.length > 0) {
    groups.push(`(${orParts.join(" or ")})`);
  }

  return groups.length > 0 ? ` where ${groups.join(" and ")}` : "";
};

const normalizeRecord = (value: unknown): Record<string, unknown> => {
  if (typeof value === "object" && value !== null) {
    // SAFETY: Better Auth adapter factory passes plain field-value records for writes.
    return value as Record<string, unknown>;
  }

  return {};
};

const runQuery = <R extends Record<string, unknown>>(
  executor: Executor,
  text: string,
  values: unknown[]
) => executor.query<R>(text, values);

const createPgCustomAdapter =
  (executor: Executor) =>
  ({
    schema,
    getModelName,
  }: {
    schema: SchemaLike;
    getModelName: (model: string) => string;
  }): CustomAdapter => {
    const registry = buildModelRegistry(schema, getModelName);

    return {
      async consumeOne<T>({
        model,
        modelKey,
        where,
      }: {
        model: string;
        modelKey?: string;
        where: CleanedWhere[];
      }): Promise<T | null> {
        if (where.length === 0) {
          return null;
        }

        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runQuery(
          executor,
          `delete from ${resolved.dbTable} where ctid in (select ctid from ${resolved.dbTable}${whereSql} limit 1) returning ${resolved.allSelectSql}`,
          params
        );

        const [row] = result.rows;

        // SAFETY: SELECT/RETURNING columns are projected directly from the Better Auth model schema.
        return (row as T | undefined) ?? null;
      },

      async count({ model, modelKey, where }) {
        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runQuery<{ total: number }>(
          executor,
          `select count(*)::int as total from ${resolved.dbTable}${whereSql}`,
          params
        );

        return result.rows[0]?.total ?? 0;
      },

      async create<T extends Record<string, unknown>>({
        data,
        model,
        modelKey,
        select,
      }: {
        data: T;
        model: string;
        modelKey?: string;
        select?: string[];
      }): Promise<T> {
        const resolved = resolveModel(registry, model, modelKey);

        const entries = Object.entries(data).filter(
          ([, val]) => val !== undefined
        );

        const columns: string[] = [];
        const placeholders: string[] = [];
        const params: unknown[] = [];

        for (const [field, val] of entries) {
          columns.push(resolveColumn(resolved, field));
          params.push(val);
          placeholders.push(`$${params.length}`);
        }

        const returningSql = buildSelectSql(resolved, select);

        const insertSql =
          columns.length > 0
            ? `insert into ${resolved.dbTable} (${columns.join(", ")}) values (${placeholders.join(", ")}) returning ${returningSql}`
            : `insert into ${resolved.dbTable} default values returning ${returningSql}`;

        const result = await runQuery(executor, insertSql, params);
        const [row] = result.rows;

        if (!row) {
          throw new Error(`Insert into ${resolved.dbTable} returned no row`);
        }

        // SAFETY: RETURNING projects columns matching the requested Better Auth model shape.
        return row as T;
      },

      async delete({ model, modelKey, where }) {
        if (where.length === 0) {
          return;
        }

        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const whereSql = compileWhereClause(resolved, where, params);

        await runQuery(
          executor,
          `delete from ${resolved.dbTable} where ctid in (select ctid from ${resolved.dbTable}${whereSql} limit 1)`,
          params
        );
      },

      async deleteMany({ model, modelKey, where }) {
        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runQuery(
          executor,
          `delete from ${resolved.dbTable}${whereSql}`,
          params
        );

        return result.rowCount ?? 0;
      },

      async findMany<T>({
        model,
        modelKey,
        where,
        limit,
        select,
        sortBy,
        offset,
      }: {
        model: string;
        modelKey?: string;
        where?: CleanedWhere[];
        limit: number;
        select?: string[];
        sortBy?: { field: string; direction: "asc" | "desc" };
        offset?: number;
      }): Promise<T[]> {
        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const selectSql = buildSelectSql(resolved, select);
        const whereSql = compileWhereClause(resolved, where, params);

        let orderSql = "";

        if (sortBy) {
          const sortCol = resolveColumn(resolved, sortBy.field);
          const direction = sortBy.direction === "desc" ? "desc" : "asc";
          orderSql = ` order by ${sortCol} ${direction}`;
        }

        params.push(limit);
        let pagingSql = ` limit $${params.length}`;

        if (offset !== undefined) {
          params.push(offset);
          pagingSql += ` offset $${params.length}`;
        }

        const result = await runQuery(
          executor,
          `select ${selectSql} from ${resolved.dbTable}${whereSql}${orderSql}${pagingSql}`,
          params
        );

        // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
        return result.rows as T[];
      },

      async findOne<T>({
        model,
        modelKey,
        where,
        select,
      }: {
        model: string;
        modelKey?: string;
        where: CleanedWhere[];
        select?: string[];
      }): Promise<T | null> {
        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const selectSql = buildSelectSql(resolved, select);
        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runQuery(
          executor,
          `select ${selectSql} from ${resolved.dbTable}${whereSql} limit 1`,
          params
        );

        const [row] = result.rows;

        // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
        return (row as T | undefined) ?? null;
      },

      async incrementOne<T>({
        model,
        modelKey,
        where,
        increment,
        set,
      }: {
        model: string;
        modelKey?: string;
        where: CleanedWhere[];
        increment: Record<string, number>;
        set?: Record<string, unknown>;
      }): Promise<T | null> {
        if (where.length === 0) {
          return null;
        }

        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const assignments: string[] = [];

        for (const [field, delta] of Object.entries(increment)) {
          const column = resolveColumn(resolved, field);
          params.push(delta);
          assignments.push(`${column} = ${column} + $${params.length}`);
        }

        if (set) {
          for (const [field, val] of Object.entries(set)) {
            if (val === undefined) {
              continue;
            }

            const column = resolveColumn(resolved, field);
            params.push(val);
            assignments.push(`${column} = $${params.length}`);
          }
        }

        if (assignments.length === 0) {
          return null;
        }

        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runQuery(
          executor,
          `update ${resolved.dbTable} set ${assignments.join(", ")} where ctid in (select ctid from ${resolved.dbTable}${whereSql} limit 1) returning ${resolved.allSelectSql}`,
          params
        );

        const [row] = result.rows;

        // SAFETY: RETURNING projects columns matching the requested Better Auth model shape.
        return (row as T | undefined) ?? null;
      },

      async update<T>({
        model,
        modelKey,
        where,
        update: updateData,
      }: {
        model: string;
        modelKey?: string;
        where: CleanedWhere[];
        update: T;
      }): Promise<T | null> {
        if (where.length === 0) {
          return null;
        }

        const resolved = resolveModel(registry, model, modelKey);

        const entries = Object.entries(normalizeRecord(updateData)).filter(
          ([, val]) => val !== undefined
        );

        if (entries.length === 0) {
          const params: unknown[] = [];
          const whereSql = compileWhereClause(resolved, where, params);

          const existing = await runQuery(
            executor,
            `select ${resolved.allSelectSql} from ${resolved.dbTable}${whereSql} limit 1`,
            params
          );

          const [row] = existing.rows;

          // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
          return (row as T | undefined) ?? null;
        }

        const params: unknown[] = [];
        const assignments: string[] = [];

        for (const [field, val] of entries) {
          const column = resolveColumn(resolved, field);
          params.push(val);
          assignments.push(`${column} = $${params.length}`);
        }

        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runQuery(
          executor,
          `update ${resolved.dbTable} set ${assignments.join(", ")} where ctid in (select ctid from ${resolved.dbTable}${whereSql} limit 1) returning ${resolved.allSelectSql}`,
          params
        );

        const [row] = result.rows;

        // SAFETY: RETURNING projects columns matching the requested Better Auth model shape.
        return (row as T | undefined) ?? null;
      },

      async updateMany({ model, modelKey, where, update: updateData }) {
        const resolved = resolveModel(registry, model, modelKey);

        const entries = Object.entries(updateData).filter(
          ([, val]) => val !== undefined
        );

        if (entries.length === 0) {
          return 0;
        }

        const params: unknown[] = [];
        const assignments: string[] = [];

        for (const [field, val] of entries) {
          const column = resolveColumn(resolved, field);
          params.push(val);
          assignments.push(`${column} = $${params.length}`);
        }

        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runQuery(
          executor,
          `update ${resolved.dbTable} set ${assignments.join(", ")}${whereSql}`,
          params
        );

        return result.rowCount ?? 0;
      },
    };
  };

export const createPgBetterAuthAdapter = (
  executor: Executor
): DBAdapterInstance => {
  let boundOptions: BetterAuthOptions | null = null;

  const baseConfig: AdapterFactoryConfig = {
    adapterId: "pg",
    adapterName: "PostgreSQL (pg) Adapter",
    supportsArrays: true,
    supportsBooleans: true,
    supportsDates: true,
    supportsJSON: true,
    supportsNumericIds: true,
    supportsUUIDs: true,
    usePlural: true,
  };

  const factory = createAdapterFactory({
    adapter: createPgCustomAdapter(executor),
    config: {
      ...baseConfig,
      transaction: (runInTx) =>
        withTransaction(executor, (tx) => {
          if (!boundOptions) {
            throw new Error("Better Auth adapter used before initialization");
          }

          const txAdapter = createAdapterFactory({
            adapter: createPgCustomAdapter(tx),
            config: {
              ...baseConfig,
              transaction: false,
            },
          })(boundOptions);

          return runInTx(txAdapter);
        }),
    },
  });

  return (options) => {
    boundOptions = options;

    return factory(options);
  };
};
