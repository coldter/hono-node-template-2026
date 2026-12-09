import { readFileSync } from "node:fs";
import path from "node:path";

import { camelToSnake } from "@repo/db/auth-adapter";
import { getAuthTables } from "better-auth/db";
import { describe, expect, it } from "vitest";

import { auth } from "@/modules/auth/instance";

const CREATE_TABLE_BLOCK =
  /create\s+table\s+(?:["`](?<quoted>[^"`]+)["`]|(?<bare>[a-z_][a-z0-9_]*))\s*\((?<body>[\s\S]*?)\n\);/giu;

const COLUMN_DEFINITION =
  /^\s*(?:["`](?<quoted>[^"`]+)["`]|(?<bare>[a-z_][a-z0-9_]*))\s+/iu;

const CONSTRAINT_KEYWORDS = new Set([
  "check",
  "constraint",
  "exclude",
  "foreign",
  "index",
  "key",
  "primary",
  "unique",
]);

const parseSchemaSqlTables = (sql: string): Map<string, Set<string>> => {
  const tables = new Map<string, Set<string>>();

  for (const match of sql.matchAll(CREATE_TABLE_BLOCK)) {
    const tableName = (
      match.groups?.quoted ??
      match.groups?.bare ??
      ""
    ).toLowerCase();

    const body = match.groups?.body ?? "";
    const columns = new Set<string>();

    for (const rawLine of body.split("\n")) {
      const line = rawLine.trim();

      if (line === "" || line.startsWith("--")) {
        continue;
      }

      const colMatch = COLUMN_DEFINITION.exec(line);

      if (!colMatch) {
        continue;
      }

      const colName = (
        colMatch.groups?.quoted ??
        colMatch.groups?.bare ??
        ""
      ).toLowerCase();

      if (CONSTRAINT_KEYWORDS.has(colName)) {
        continue;
      }

      columns.add(colName);
    }

    tables.set(tableName, columns);
  }

  return tables;
};

describe("better auth schema contract", () => {
  it("maps every better auth model to a table and columns in reylo/schema.sql", () => {
    const schemaPath = path.resolve(
      import.meta.dirname,
      "../../../../packages/db/reylo/schema.sql"
    );

    const schemaSql = readFileSync(schemaPath, "utf-8");
    const actualTables = parseSchemaSqlTables(schemaSql);
    const expectedTables = Object.values(getAuthTables(auth.options));
    const missing: string[] = [];

    for (const table of expectedTables) {
      const sqlTableName = camelToSnake(`${table.modelName}s`);
      const columns = actualTables.get(sqlTableName);

      if (!columns) {
        missing.push(`table ${sqlTableName}`);
        continue;
      }

      const written = new Set([
        "id",
        ...Object.entries(table.fields).map(([key, field]) =>
          camelToSnake(field.fieldName || key)
        ),
      ]);

      for (const column of written) {
        if (!columns.has(column)) {
          missing.push(`column ${sqlTableName}.${column}`);
        }
      }
    }

    expect(missing).toStrictEqual([]);
  });
});
