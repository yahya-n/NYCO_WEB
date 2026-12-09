import type { Revision } from './models';

export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface DatabaseResult<T = unknown> {
  meta: { changes: number };
  results: T[];
}

export interface Database {
  prepare(sql: string): Statement;
  batch<T = unknown>(statements: Statement[]): Promise<DatabaseResult<T>[]>;
}

export interface StoreLocals {
  db?: unknown;
  dispositionDb?: unknown;
  retentionDays?: number;
  retentionPolicyRef?: string;
  localPreview?: boolean;
  stagingPreview?: boolean;
  inquiryCaptureBlocked?: boolean;
  attemptSecret?: string;
  cfClientIp?: string;
  fallbackEmail?: string;
  isOwner?: boolean;
  csrfToken?: string;
  requirePublishedTerms?: boolean;
  previewRevision?: Revision;
}

export function database(locals: StoreLocals): Database {
  if (!locals.db) throw new Error('Storage is unavailable');
  return locals.db as Database;
}

export async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

export function toHex(bytes: Uint8Array) {
  return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
}
