import { test, expect, beforeEach, afterEach } from "bun:test"
import fs from "fs"
import os from "os"
import path from "path"
import { generate } from "../src/generate"

const POSTGRES_ENV_VARS = [
  "POSTGRES_URI",
  "PG_URI",
  "DATABASE_URL",
  "DATABASE_URI",
  "POSTGRES_HOST",
  "POSTGRES_PORT",
  "POSTGRES_USER",
  "POSTGRES_USERNAME",
  "POSTGRES_PASS",
  "POSTGRES_PASSWORD",
  "POSTGRES_DATABASE",
  "POSTGRES_DB",
  "POSTGRES_SSL",
]

const migrationFile = `
exports.up = async (pgm) => {
  pgm.createTable('foo', { id: 'id' })
}
exports.down = async (pgm) => {
  pgm.dropTable('foo')
}
`

let savedEnv: Record<string, string | undefined>

beforeEach(() => {
  savedEnv = {}
  for (const key of POSTGRES_ENV_VARS) {
    savedEnv[key] = process.env[key]
    delete process.env[key]
  }
})

afterEach(() => {
  for (const key of POSTGRES_ENV_VARS) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
})

test("generate defaults to pglite when no postgres env is configured", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pgstrap-generate-auto-"))
  const migrationsDir = path.join(tmp, "migrations")
  fs.mkdirSync(migrationsDir, { recursive: true })
  fs.writeFileSync(
    path.join(migrationsDir, "001_create_table.js"),
    migrationFile,
  )

  await generate({
    schemas: ["public"],
    defaultDatabase: "postgres",
    dbDir: path.join(tmp, "db"),
    migrationsDir,
  })

  expect(fs.existsSync(path.join(tmp, "db", "zapatos", "schema.d.ts"))).toBe(
    true,
  )
  expect(
    fs.existsSync(
      path.join(tmp, "db", "structure", "public", "tables", "foo", "table.sql"),
    ),
  ).toBe(true)

  fs.rmSync(tmp, { recursive: true, force: true })
})
