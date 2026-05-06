import { Agent, request } from "undici";
import type { DtWriteConfig } from "./config.js";

export class DtApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly method: string,
    public readonly path: string,
    public readonly body: string
  ) {
    super(`[dt-write-mcp ${method} ${path}] HTTP ${status}: ${body.slice(0, 500)}`);
    this.name = "DtApiError";
  }
}

export interface RequestResult<T> {
  status: number;
  path: string;
  data: T;
}

export class DtWriteClient {
  private readonly dispatcher: Agent;
  private readonly base: string;

  constructor(private readonly cfg: DtWriteConfig) {
    this.dispatcher = new Agent({ connect: { rejectUnauthorized: cfg.tlsVerify } });
    this.base = `${cfg.clusterUrl}/e/${cfg.envId}`;
  }

  private buildUrl(path: string, query?: Record<string, string | number | boolean | undefined>): URL {
    const url = new URL(this.base + (path.startsWith("/") ? path : "/" + path));
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined) url.searchParams.set(k, String(v));
      }
    }
    return url;
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Api-Token ${this.cfg.writeToken}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    };
  }

  async post<T = unknown>(
    path: string,
    body: unknown,
    query?: Record<string, string | number | boolean | undefined>
  ): Promise<RequestResult<T>> {
    const url = this.buildUrl(path, query);
    const res = await request(url, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body),
      dispatcher: this.dispatcher,
    });
    const text = await res.body.text();
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw new DtApiError(res.statusCode, "POST", url.pathname + url.search, text);
    }
    const data = text ? tryParse<T>(text) : (undefined as T);
    return { status: res.statusCode, path: url.pathname + url.search, data };
  }

  async put<T = unknown>(
    path: string,
    body: unknown,
    query?: Record<string, string | number | boolean | undefined>
  ): Promise<RequestResult<T>> {
    const url = this.buildUrl(path, query);
    const res = await request(url, {
      method: "PUT",
      headers: this.headers(),
      body: JSON.stringify(body),
      dispatcher: this.dispatcher,
    });
    const text = await res.body.text();
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw new DtApiError(res.statusCode, "PUT", url.pathname + url.search, text);
    }
    const data = text ? tryParse<T>(text) : (undefined as T);
    return { status: res.statusCode, path: url.pathname + url.search, data };
  }

  async close(): Promise<void> {
    await this.dispatcher.close();
  }
}

function tryParse<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}
