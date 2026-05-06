import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export interface AuditRecord {
  timestamp: string;
  tool: string;
  method: string;
  path: string;
  validateOnly: boolean;
  schemaId?: string;
  scope?: string;
  objectId?: string;
  status: number | "error";
  requestBody?: unknown;
  responseBody?: unknown;
  error?: string;
}

export class AuditLog {
  constructor(private readonly dir: string) {
    mkdirSync(this.dir, { recursive: true });
  }

  private fileForToday(): string {
    const day = new Date().toISOString().slice(0, 10);
    return join(this.dir, `${day}.jsonl`);
  }

  write(record: AuditRecord): void {
    const line = JSON.stringify(record) + "\n";
    appendFileSync(this.fileForToday(), line, "utf8");
  }
}
