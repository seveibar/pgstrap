#!/usr/bin/env node
import yargs from "yargs"
import { createMigration, generate, initPgstrap, migrate, reset } from "./"
import { getProjectContext } from "./get-project-context"

const cli =
  typeof yargs === "function"
    ? (yargs as any)(process.argv.slice(2))
    : (yargs as any)

cli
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
    await migrate(await getProjectContext())
  })
  .command(
    "generate",
    "generate types and sql documentation from database",
    (yargs) => {
      yargs.option("pglite", {
        type: "boolean",
        describe: "run migrations against an in-memory PGlite instance",
      })
    },
    async (argv) => {
      const ctx = await getProjectContext()
      const usePglite =
        typeof argv.pglite === "boolean" ? argv.pglite : (ctx.pglite ?? true)
      await generate({ ...ctx, pglite: usePglite })
    },
  )
  .parse()
