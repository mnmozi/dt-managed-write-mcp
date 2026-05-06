import { readFileSync } from "node:fs";
import { join } from "node:path";

export interface DtWriteConfig {
  clusterUrl: string;
  envId: string;
  writeToken: string;
  tlsVerify: boolean;
  auditDir: string;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(`[dt-write-mcp config] ${message}`);
    this.name = "ConfigError";
  }
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) {
    throw new ConfigError(`${name} is not set`);
  }
  return v.trim();
}

function readTokenFile(path: string, label: string): string {
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ConfigError(`cannot read ${label} at ${path}: ${msg}`);
  }
  const token = raw.trim();
  if (!token) {
    throw new ConfigError(`${label} file ${path} is empty`);
  }
  if (token.includes("\n")) {
    throw new ConfigError(`${label} file ${path} contains multiple lines; expected single line`);
  }
  return token;
}

function resolveToken(
  direct: string | undefined,
  file: string | undefined,
  directName: string,
  fileName: string
): string {
  const d = direct?.trim();
  const f = file?.trim();
  if (d && f) throw new ConfigError(`both ${directName} and ${fileName} are set; choose one`);
  if (d) return d;
  if (f) return readTokenFile(f, fileName);
  throw new ConfigError(`neither ${directName} nor ${fileName} is set`);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): DtWriteConfig {
  const clusterUrlRaw = requireEnv("DT_CLUSTER_URL");
  const clusterUrl = clusterUrlRaw.replace(/\/+$/, "");
  if (!/^https?:\/\//.test(clusterUrl)) {
    throw new ConfigError(
      `DT_CLUSTER_URL must start with http:// or https://, got: ${clusterUrlRaw}`
    );
  }

  const envId = requireEnv("DT_ENV_ID");
  if (!/^[a-z0-9-]+$/i.test(envId)) {
    throw new ConfigError(`DT_ENV_ID does not look like a Dynatrace environment id: ${envId}`);
  }

  const writeToken = resolveToken(
    env.DT_WRITE_TOKEN,
    env.DT_WRITE_TOKEN_FILE,
    "DT_WRITE_TOKEN",
    "DT_WRITE_TOKEN_FILE"
  );

  const tlsVerify = env.DT_TLS_VERIFY !== "0";
  const auditDir = env.DT_AUDIT_DIR?.trim() || join(process.cwd(), ".audit");

  return { clusterUrl, envId, writeToken, tlsVerify, auditDir };
}
