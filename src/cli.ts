#!/usr/bin/env node
import yargs from "yargs"
import { createMigration, generate, initPgstrap, migrate, reset } from "./"
import { getProjectContext } from "./get-project-context"
;(yargs as any)
  .command("init", "initialize pgstrap", {}, async () => {
    await initPgstrap({
      cwd: process.cwd(),
    })
  })
  .command(
    "create-migration [name]",
    "create a new migration",
    (yargs) => {
      yargs.positional("name", {
        describe: "name of the migration file",
        type: "string",
      })
    },
    async (argv) => {
      const ctx = await getProjectContext()
      createMigration(argv.name as string, ctx)
    },
  )
  .command("reset", "resets the database", {}, async () => {
    await reset(await getProjectContext())

    // Reset hangs, probably due to unclosed pg connection
    process.exit(0)
  })
  .command("migrate", "migrates the database", {}, async () => {
    migrate(await getProjectContext())
  })
  .command(
    "generate",
    "generate types and sql documentation from database (uses in-memory PGlite when no database is configured)",
    (yargs) => {
      yargs.option("pglite", { type: "boolean", default: false })
    },
    async (argv) => {
      generate({
        ...(await getProjectContext()),
        pglite: argv.pglite === true ? true : undefined,
      })
    },
  )
  .parse()
