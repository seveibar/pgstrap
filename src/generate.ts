import fs from "fs"
import type { Socket } from "node:net"
import path from "path"
import { getConnectionStringFromEnv } from "pg-connection-from-env"
import { dumpTree } from "pg-schema-dump"
import * as zg from "zapatos/generate"
import { Context } from "./get-project-context"
import { migrate } from "./migrate"

const ENV_URI_KEYS = [
  "DATABASE_URL",
  "POSTGRES_URI",
  "PG_URI",
  "DATABASE_URI",
] as const

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`
}

export const generate = async ({
  schemas,
  defaultDatabase,
  dbDir,
  cwd,
  pglite = true,
  migrationsDir,
}: Pick<Context, "schemas" | "defaultDatabase" | "dbDir"> & {
  cwd?: string
  pglite?: boolean
  migrationsDir?: string
}) => {
  const baseDir = cwd ?? process.cwd()
  dbDir = dbDir ?? (cwd ? path.join(cwd, "src", "db") : "./src/db")
  migrationsDir = migrationsDir ?? path.join(dbDir, "migrations")

  if (pglite) {
    const { PGlite } = await import("@electric-sql/pglite")
    const { fromNodeSocket } = await import("pg-gateway/node")
    const net = await import("node:net")

    const db = new PGlite()
    await (db as any).waitReady

    for (const schema of schemas) {
      if (schema !== "public") {
        await db.query(`CREATE SCHEMA IF NOT EXISTS ${quoteIdent(schema)}`)
      }
    }

    const hasMigrationFiles =
      fs.existsSync(migrationsDir) &&
      fs
        .readdirSync(migrationsDir)
        .some(
          (entry) =>
            !entry.startsWith(".") && /\.(js|cjs|mjs|ts|sql)$/i.test(entry),
        )

    if (hasMigrationFiles) {
      await migrate({
        client: db as any,
        migrationsDir,
        defaultDatabase,
        cwd: baseDir,
        schemas,
      })
    }

    const activeSockets = new Set<Socket>()
    const server = net.createServer(async (socket) => {
      activeSockets.add(socket)
      socket.on("close", () => activeSockets.delete(socket))
      await fromNodeSocket(socket, {
        serverVersion: "16.3 (PGlite)",
        auth: {
          method: "password",
          validateCredentials: ({ username, password }: any) =>
            username === "postgres" && password === "postgres",
          getClearTextPassword: () => "postgres",
        },
        async onStartup() {
          await (db as any).waitReady
        },
        async onMessage(data: Uint8Array, { isAuthenticated }: any) {
          if (!isAuthenticated) return
          try {
            const { data: responseData } = await (db as any).execProtocol(data)
            return responseData
          } catch {
            return undefined
          }
        },
      })
    })

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const port = (server.address() as any).port
    const connectionString = `postgres://postgres:postgres@127.0.0.1:${port}/postgres`

    const savedEnv = new Map<string, string | undefined>()
    for (const key of ENV_URI_KEYS) {
      savedEnv.set(key, process.env[key])
      delete process.env[key]
    }
    process.env.DATABASE_URL = connectionString

    try {
      await zg.generate({
        db: {
          connectionString,
        },
        schemas: Object.fromEntries(
          schemas.map((s) => [s, { include: "*", exclude: [] }]),
        ),
        outDir: dbDir,
      })

      await dumpTree({
        targetDir: path.join(dbDir, "structure"),
        defaultDatabase: "postgres",
        schemas,
      })
    } finally {
      for (const key of ENV_URI_KEYS) {
        const prev = savedEnv.get(key)
        if (prev === undefined) {
          delete process.env[key]
        } else {
          process.env[key] = prev
        }
      }
      for (const sock of activeSockets) {
        sock.destroy()
      }
      await new Promise<void>((resolve) => server.close(() => resolve()))
      if (typeof (db as any).close === "function") {
        await (db as any).close()
      }
    }
    return
  }

  await zg.generate({
    db: {
      connectionString: getConnectionStringFromEnv({
        fallbackDefaults: {
          database: defaultDatabase,
        },
      }),
    },
    schemas: Object.fromEntries(
      schemas.map((s) => [
        s,
        {
          include: "*",
          exclude: [],
        },
      ]),
    ),
    outDir: dbDir,
  })

  await dumpTree({
    targetDir: path.join(dbDir, "structure"),
    defaultDatabase,
    schemas,
  })
}
