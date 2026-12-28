import { expect, test } from "bun:test"
import { spawnSync } from "child_process"
import fs from "fs"
import os from "os"
import path from "path"
import { generate } from "../src/generate"
import { initPgstrap } from "../src/init"

const migrationFile = `
exports.up = async (pgm) => {
  pgm.createTable('foo', { id: 'id' })
}
exports.down = async (pgm) => {
  pgm.dropTable('foo')
}
`

test("generate uses pglite by default without requiring external postgres", async () => {
  const tmp = fs.mkdtempSync(
    path.join(os.tmpdir(), "pgstrap-generate-default-"),
  )
  const migrationsDir = path.join(tmp, "migrations")
  fs.mkdirSync(migrationsDir, { recursive: true })
  fs.writeFileSync(
    path.join(migrationsDir, "001_create_table.js"),
    migrationFile,
  )

  const prevPostgresUri = process.env.POSTGRES_URI
  const prevPgUri = process.env.PG_URI
  process.env.POSTGRES_URI = "postgres://127.0.0.1:59999/offline_db"
  process.env.PG_URI = "postgres://127.0.0.1:59999/offline_db"

  try {
    await generate({
      schemas: ["public", "analytics"],
      defaultDatabase: "my_service_name",
      dbDir: path.join(tmp, "db"),
      migrationsDir,
    })

    const zapatosFile = path.join(tmp, "db", "zapatos", "schema.d.ts")
    const tableSqlFile = path.join(
      tmp,
      "db",
      "structure",
      "public",
      "tables",
      "foo",
      "table.sql",
    )

    expect(fs.existsSync(zapatosFile)).toBe(true)
    expect(fs.existsSync(tableSqlFile)).toBe(true)
    expect(process.env.POSTGRES_URI).toBe(
      "postgres://127.0.0.1:59999/offline_db",
    )
    expect(process.env.PG_URI).toBe("postgres://127.0.0.1:59999/offline_db")
  } finally {
    if (prevPostgresUri === undefined) delete process.env.POSTGRES_URI
    else process.env.POSTGRES_URI = prevPostgresUri
    if (prevPgUri === undefined) delete process.env.PG_URI
    else process.env.PG_URI = prevPgUri
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test("cli `pgstrap generate` succeeds out of the box in an initialized project without postgres", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pgstrap-cli-generate-"))
  try {
    fs.writeFileSync(
      path.join(tmp, "package.json"),
      JSON.stringify({ name: "demo-app" }),
    )
    await initPgstrap({ cwd: tmp })

    const migrationsDir = path.join(tmp, "src", "db", "migrations")
    fs.mkdirSync(migrationsDir, { recursive: true })
    fs.writeFileSync(
      path.join(migrationsDir, "001_create_table.js"),
      migrationFile,
    )

    const cliPath = path.resolve(__dirname, "../src/cli.ts")
    const proc = spawnSync("bun", [cliPath, "generate"], {
      cwd: tmp,
      encoding: "utf8",
      env: {
        ...process.env,
        POSTGRES_URI: "postgres://127.0.0.1:59999/offline_db",
      },
      timeout: 25000,
    })

    expect(proc.status).toBe(0)
    expect(
      fs.existsSync(path.join(tmp, "src", "db", "zapatos", "schema.d.ts")),
    ).toBe(true)
    expect(
      fs.existsSync(
        path.join(
          tmp,
          "src",
          "db",
          "structure",
          "public",
          "tables",
          "foo",
          "table.sql",
        ),
      ),
    ).toBe(true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
