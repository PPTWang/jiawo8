/// <reference types="astro/client" />

type R2Bucket = import("@cloudflare/workers-types").R2Bucket;
type D1Database = import("@cloudflare/workers-types").D1Database;
type Ai = import("@cloudflare/workers-types").Ai;

interface Env {
  SITE_DB: D1Database;
  AVATAR_BUCKET: R2Bucket;
  AI: Ai;
}