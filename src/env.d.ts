interface NycoBindings {
  DB?: import("@cloudflare/workers-types").D1Database;
  SITE_RELEASE_ENABLED?: string;
  ACCESS_TEAM_ORIGIN?: string;
  ACCESS_AUDIENCE?: string;
  OWNER_SUBJECT?: string;
  OWNER_EMAIL?: string;
  SESSION_SECRET?: string;
  INQUIRY_ATTEMPT_SECRET?: string;
  PUBLIC_FALLBACK_EMAIL?: string;
  GMAIL_SMTP_USERNAME?: string;
  GMAIL_SMTP_APP_PASSWORD?: string;
  GMAIL_SMTP_TO?: string;
  DISPOSITION_DB?: import("@cloudflare/workers-types").D1Database;
  INQUIRY_RETENTION_DAYS?: string;
  INQUIRY_RETENTION_POLICY_REF?: string;
  RECOVERY_MODE?: string;
  RECOVERY_DB?: import("@cloudflare/workers-types").D1Database;
  RECOVERY_TARGET_MARKER?: string;
  MEDIA?: import("@cloudflare/workers-types").R2Bucket;
  TERMS_REQUIRED?: string;
}

declare namespace App {
  interface Locals {
    db?: import("@cloudflare/workers-types").D1Database;
    localPreview: boolean;
    publicOrigin: string;
    ownerBase: string;
    isOwner: boolean;
    owner?: string;
    csrfToken: string;
    cfClientIp?: string;
    attemptSecret?: string;
    fallbackEmail?: string;
    cfContext?: { waitUntil(promise: Promise<unknown>): void };
    dispositionDb?: import("@cloudflare/workers-types").D1Database;
    retentionDays?: number;
    retentionPolicyRef?: string;
    recoveryMode?: boolean;
    requirePublishedTerms?: boolean;
    previewRevision?: import('./lib/server/models').Revision;
    previewFrame?: boolean;
  }
}

declare module 'cloudflare:workers' {
  export const env: NycoBindings;
}

declare module 'cloudflare:sockets' {
  export function connect(
    address: { hostname: string; port: number }, options: { secureTransport: 'on' },
  ): {
    readable: ReadableStream<Uint8Array>;
    writable: WritableStream<Uint8Array>;
    closed: Promise<unknown>;
    close(): Promise<void>;
  };
}
