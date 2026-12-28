import fs from "fs"
import path from "path"
import { pathToFileURL } from "url"
import { PgstrapConfig } from "./define-config"

export interface Context extends PgstrapConfig {
  cwd: string
}

export const getProjectContext = async (): Promise<Context> => {
  const configPath = path.join(process.cwd(), "pgstrap.config.js")
  if (!fs.existsSync(configPath)) {
    throw new Error(
      `You must have a pgstrap.config.js file in your project root`,
    )
  }

  const config = await import(pathToFileURL(configPath).href)

  return {
    cwd: process.cwd(),
    ...(config.default ?? config),
  }
}
