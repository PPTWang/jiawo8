/// <reference types="astro/client" />

type R2Bucket = import("@cloudflare/workers-types").R2Bucket;
type D1Database = import("@cloudflare/workers-types").D1Database;
type Ai = import("@cloudflare/workers-types").Ai;

interface Env {
  SITE_DB: D1Database;
  AVATAR_BUCKET: R2Bucket;
  AI: Ai;
  // 专用 NSFW 分类器（HTTP 接入；不配则仅用 resnet-50 兜底）
  NSFW_API_ENDPOINT?: string;
  NSFW_API_KEY?: string;
  NSFW_THRESHOLD?: string;
}