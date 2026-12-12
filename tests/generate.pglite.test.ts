import { expect, test } from "bun:test"
import fs from "fs"
import os from "os"
import path from "path"
import { generate, hasDatabaseEnv } from "../src/generate"

const migrationFile = `
exports.up = async (pgm) => {
  pgm.createTable('foo', { id: 'id' })
}
exports.down = async (pgm) => {
  pgm.dropTable('foo')
}
`

test("generate with pglite runs migrations and dumps structure", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pgstrap-generate-"))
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
    pglite: true,
  })

  const zapatosFile = path.join(tmp, "db", "zapatos", "schema.d.ts")
  const structureDir = path.join(
    tmp,
    "db",
    "structure",
    "public",
    "tables",
    "foo",
  )

  expect(fs.existsSync(zapatosFile)).toBe(true)
  expect(fs.existsSync(path.join(structureDir, "table.sql"))).toBe(true)

  fs.rmSync(tmp, { recursive: true, force: true })
})

test("generate without database env falls back to pglite", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pgstrap-generate-"))
  const migrationsDir = path.join(tmp, "migrations")
  fs.mkdirSync(migrationsDir, { recursive: true })
  fs.writeFileSync(
    path.join(migrationsDir, "001_create_table.js"),
    migrationFile,
  )

  const prevEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    PGURL: process.env.PGURL,
    PGHOST: process.env.PGHOST,
    PGHOSTADDR: process.env.PGHOSTADDR,
  }
  delete process.env.DATABASE_URL
  delete process.env.PGURL
  delete process.env.PGHOST
  delete process.env.PGHOSTADDR

  try {
    expect(hasDatabaseEnv()).toBe(false)

    await generate({
      schemas: ["public"],
      defaultDatabase: "postgres",
      dbDir: path.join(tmp, "db"),
      migrationsDir,
    })

    const zapatosFile = path.join(tmp, "db", "zapatos", "schema.d.ts")
    const structureDir = path.join(
      tmp,
      "db",
      "structure",
      "public",
      "tables",
      "foo",
      "table.sql",
    )
    expect(fs.existsSync(zapatosFile)).toBe(true)
    expect(fs.existsSync(structureDir)).toBe(true)
  } finally {
    for (const [key, value] of Object.entries(prevEnv)) {
      if (value === undefined) delete (process.env as any)[key]
      else (process.env as any)[key] = value
    }
  }
})
