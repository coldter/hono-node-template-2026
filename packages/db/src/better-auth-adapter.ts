/* oxlint-disable anti-slop/no-unsafe-dictionary-type, anti-slop/no-unknown-parameters, anti-slop/no-runtime-typeof -- Better Auth's CustomAdapter interface passes untyped model field dictionaries and union values */
import type { BetterAuthOptions } from "better-auth";
import { createAdapterFactory } from "better-auth/adapters";
import type {
  AdapterFactoryConfig,
  CleanedWhere,
  CustomAdapter,
  DBAdapterInstance,
} from "better-auth/adapters";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

import { withTransaction } from "./client";
import type { Executor } from "./client";

const CAMEL_BOUNDARY = /(?<prev>[a-z0-9])(?<next>[A-Z])/gu;

export const camelToSnake = (value: string): string =>
  value.replaceAll(CAMEL_BOUNDARY, "$<prev>_$<next>").toLowerCase();

const quoteIdent = (ident: string): string =>
  `\`${ident.replaceAll("`", "``")}\``;

interface ResolvedModel {
  readonly dbTable: string;
  readonly fieldToColumn: ReadonlyMap<string, string>;
  readonly jsonColumns: ReadonlySet<string>;
  readonly allSelectSql: string;
}

type SchemaLike = Record<
  string,
  {
    readonly fields: Record<
      string,
      {
        readonly fieldName?: string;
        readonly type?: unknown;
      }
    >;
  }
>;

const isJsonFieldType = (type: unknown): boolean =>
  type === "json" || type === "string[]" || type === "number[]";

const buildModelRegistry = (
  schema: SchemaLike,
  getModelName: (model: string) => string
): ReadonlyMap<string, ResolvedModel> => {
  const registry = new Map<string, ResolvedModel>();

  for (const [modelKey, tableDef] of Object.entries(schema)) {
    const pluralOrMappedName = getModelName(modelKey);
    const dbTable = quoteIdent(camelToSnake(pluralOrMappedName));
    const fieldToColumn = new Map<string, string>();
    const jsonColumns = new Set<string>();
    const selectParts: string[] = [];

    const addField = (
      logicalField: string,
      mappedField: string,
      isJson: boolean
    ) => {
      const dbCol = quoteIdent(camelToSnake(mappedField));
      fieldToColumn.set(logicalField, dbCol);
      fieldToColumn.set(mappedField, dbCol);

      if (isJson) {
        jsonColumns.add(dbCol);
      }

      selectParts.push(`${dbCol} as ${quoteIdent(mappedField)}`);
    };

    addField("id", "id", false);

    for (const [fieldKey, fieldAttr] of Object.entries(tableDef.fields)) {
      const mapped = fieldAttr.fieldName || fieldKey;
      addField(fieldKey, mapped, isJsonFieldType(fieldAttr.type));
    }

    const resolved: ResolvedModel = {
      allSelectSql: selectParts.join(", "),
      dbTable,
      fieldToColumn,
      jsonColumns,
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

const pushWriteParam = (
  resolved: ResolvedModel,
  column: string,
  val: unknown,
  params: unknown[]
): void => {
  if (val === null || val === undefined) {
    params.push(val);

    return;
  }

  if (resolved.jsonColumns.has(column)) {
    params.push(typeof val === "string" ? val : JSON.stringify(val));

    return;
  }

  if (Array.isArray(val)) {
    params.push(JSON.stringify(val));

    return;
  }

  params.push(val);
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

  if (isInsensitive) {
    return `lower(${column}) like ${pushParam(pattern.toLowerCase())}`;
  }

  return `${column} like ${pushParam(pattern)}`;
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

    return "?";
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

  return ` where ${groups.join(" and ")}`;
};

const normalizeRecord = (value: unknown): Record<string, unknown> => {
  if (typeof value === "object" && value !== null) {
    // SAFETY: Better Auth adapter factory passes plain field-value records for writes.
    return value as Record<string, unknown>;
  }

  return {};
};

const runSelect = async (
  executor: Executor,
  text: string,
  values: unknown[]
): Promise<Record<string, unknown>[]> => {
  const [rows] = await executor.query<RowDataPacket[]>(text, values);

  return rows;
};

const runExec = async (
  executor: Executor,
  text: string,
  values: unknown[]
): Promise<ResultSetHeader> => {
  const [result] = await executor.query<ResultSetHeader>(text, values);

  return result;
};

const createMysqlCustomAdapter =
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
      consumeOne<T>({
        model,
        modelKey,
        where,
      }: {
        model: string;
        modelKey?: string;
        where: CleanedWhere[];
      }): Promise<T | null> {
        if (where.length === 0) {
          return Promise.resolve(null);
        }

        const resolved = resolveModel(registry, model, modelKey);

        return withTransaction(executor, async (tx) => {
          const params: unknown[] = [];
          const whereSql = compileWhereClause(resolved, where, params);

          const rows = await runSelect(
            tx,
            `select ${resolved.allSelectSql} from ${resolved.dbTable}${whereSql} limit 1 for update`,
            params
          );

          const [row] = rows;

          if (!row) {
            return null;
          }

          await runExec(
            tx,
            `delete from ${resolved.dbTable} where \`id\` = ?`,
            [row.id]
          );

          // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
          return row as T;
        });
      },

      async count({ model, modelKey, where }) {
        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const whereSql = compileWhereClause(resolved, where, params);

        const rows = await runSelect(
          executor,
          `select count(*) as total from ${resolved.dbTable}${whereSql}`,
          params
        );

        return Number(rows[0]?.total ?? 0);
      },

      create<T extends Record<string, unknown>>({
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
          const column = resolveColumn(resolved, field);
          columns.push(column);
          pushWriteParam(resolved, column, val, params);
          placeholders.push("?");
        }

        const selectSql = buildSelectSql(resolved, select);

        const insertSql =
          columns.length > 0
            ? `insert into ${resolved.dbTable} (${columns.join(", ")}) values (${placeholders.join(", ")})`
            : `insert into ${resolved.dbTable} () values ()`;

        return withTransaction(executor, async (tx) => {
          const header = await runExec(tx, insertSql, params);
          const lookupId = data.id ?? header.insertId;

          const rows = await runSelect(
            tx,
            `select ${selectSql} from ${resolved.dbTable} where \`id\` = ? limit 1`,
            [lookupId]
          );

          const [row] = rows;

          if (!row) {
            throw new Error(`Insert into ${resolved.dbTable} returned no row`);
          }

          // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
          return row as T;
        });
      },

      async delete({ model, modelKey, where }) {
        if (where.length === 0) {
          return;
        }

        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const whereSql = compileWhereClause(resolved, where, params);

        await runExec(
          executor,
          `delete from ${resolved.dbTable}${whereSql} limit 1`,
          params
        );
      },

      async deleteMany({ model, modelKey, where }) {
        const resolved = resolveModel(registry, model, modelKey);
        const params: unknown[] = [];
        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runExec(
          executor,
          `delete from ${resolved.dbTable}${whereSql}`,
          params
        );

        return result.affectedRows;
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
        let pagingSql = " limit ?";

        if (offset !== undefined) {
          params.push(offset);
          pagingSql += " offset ?";
        }

        const rows = await runSelect(
          executor,
          `select ${selectSql} from ${resolved.dbTable}${whereSql}${orderSql}${pagingSql}`,
          params
        );

        // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
        return rows as T[];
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

        const rows = await runSelect(
          executor,
          `select ${selectSql} from ${resolved.dbTable}${whereSql} limit 1`,
          params
        );

        const [row] = rows;

        // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
        return (row as T | undefined) ?? null;
      },

      incrementOne<T>({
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
          return Promise.resolve(null);
        }

        const resolved = resolveModel(registry, model, modelKey);
        const assignments: string[] = [];
        const updateParams: unknown[] = [];

        for (const [field, delta] of Object.entries(increment)) {
          const column = resolveColumn(resolved, field);
          updateParams.push(delta);
          assignments.push(`${column} = ${column} + ?`);
        }

        if (set) {
          for (const [field, val] of Object.entries(set)) {
            if (val === undefined) {
              continue;
            }

            const column = resolveColumn(resolved, field);
            pushWriteParam(resolved, column, val, updateParams);
            assignments.push(`${column} = ?`);
          }
        }

        if (assignments.length === 0) {
          return Promise.resolve(null);
        }

        return withTransaction(executor, async (tx) => {
          const whereParams: unknown[] = [];
          const whereSql = compileWhereClause(resolved, where, whereParams);

          const targets = await runSelect(
            tx,
            `select \`id\` from ${resolved.dbTable}${whereSql} limit 1 for update`,
            whereParams
          );

          const [target] = targets;

          if (!target) {
            return null;
          }

          await runExec(
            tx,
            `update ${resolved.dbTable} set ${assignments.join(", ")} where \`id\` = ?`,
            [...updateParams, target.id]
          );

          const rows = await runSelect(
            tx,
            `select ${resolved.allSelectSql} from ${resolved.dbTable} where \`id\` = ? limit 1`,
            [target.id]
          );

          const [row] = rows;

          // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
          return (row as T | undefined) ?? null;
        });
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

          const [row] = await runSelect(
            executor,
            `select ${resolved.allSelectSql} from ${resolved.dbTable}${whereSql} limit 1`,
            params
          );

          // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
          return (row as T | undefined) ?? null;
        }

        const assignments: string[] = [];
        const updateParams: unknown[] = [];

        for (const [field, val] of entries) {
          const column = resolveColumn(resolved, field);
          pushWriteParam(resolved, column, val, updateParams);
          assignments.push(`${column} = ?`);
        }

        return withTransaction(executor, async (tx) => {
          const whereParams: unknown[] = [];
          const whereSql = compileWhereClause(resolved, where, whereParams);

          const targets = await runSelect(
            tx,
            `select \`id\` from ${resolved.dbTable}${whereSql} limit 1 for update`,
            whereParams
          );

          const [target] = targets;

          if (!target) {
            return null;
          }

          await runExec(
            tx,
            `update ${resolved.dbTable} set ${assignments.join(", ")} where \`id\` = ?`,
            [...updateParams, target.id]
          );

          const rows = await runSelect(
            tx,
            `select ${resolved.allSelectSql} from ${resolved.dbTable} where \`id\` = ? limit 1`,
            [target.id]
          );

          const [row] = rows;

          // SAFETY: SELECT projects columns matching the requested Better Auth model shape.
          return (row as T | undefined) ?? null;
        });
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
          pushWriteParam(resolved, column, val, params);
          assignments.push(`${column} = ?`);
        }

        const whereSql = compileWhereClause(resolved, where, params);

        const result = await runExec(
          executor,
          `update ${resolved.dbTable} set ${assignments.join(", ")}${whereSql}`,
          params
        );

        return result.affectedRows;
      },
    };
  };

export const createMysqlBetterAuthAdapter = (
  executor: Executor
): DBAdapterInstance => {
  const baseConfig: AdapterFactoryConfig = {
    adapterId: "mysql2",
    adapterName: "MySQL (mysql2) Adapter",
    supportsArrays: true,
    supportsBooleans: false,
    supportsDates: true,
    supportsJSON: true,
    supportsNumericIds: true,
    supportsUUIDs: false,
    usePlural: true,
  };

  return (options: BetterAuthOptions) =>
    createAdapterFactory({
      adapter: createMysqlCustomAdapter(executor),
      config: {
        ...baseConfig,
        transaction: (runInTx) =>
          withTransaction(executor, (tx) => {
            const txAdapter = createAdapterFactory({
              adapter: createMysqlCustomAdapter(tx),
              config: {
                ...baseConfig,
                transaction: false,
              },
            })(options);

            return runInTx(txAdapter);
          }),
      },
    })(options);
};
