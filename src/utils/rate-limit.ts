import { getRuntime } from "@astrojs/cloudflare/runtime";

// 基于 D1 的滑动窗口限流：按 scope（业务）+ identifier（用户名或 IP）计数。
// 登录 / 注册等未登录场景用 IP 做标识；聊天 / 点赞等已登录场景用用户名做标识。

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
}

/** 取客户端 IP：Cloudflare 回源头优先，其次 X-Forwarded-For 第一段 */
export function getClientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}

/**
 * 滑动窗口计数限流。
 * @param scope     业务标识，如 "login" / "chat"
 * @param identifier 用户标识（用户名或 IP）
 * @param limit     窗口内最大次数
 * @param windowSec 窗口长度（秒）
 * @param increment 本次计入的额度，默认 1；批量上传可按张数传入
 */
export async function rateLimit(
  request: Request,
  scope: string,
  identifier: string,
  limit: number,
  windowSec: number,
  increment = 1
): Promise<RateLimitResult> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  const now = Math.floor(Date.now() / 1000);
  const resetAt = now + windowSec;

  await SITE_DB.prepare(
    `INSERT INTO rate_limits (scope, identifier, hits, reset_at)
     VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(scope, identifier) DO UPDATE SET
       hits = CASE WHEN reset_at <= ?5 THEN ?3 ELSE hits + ?3 END,
       reset_at = CASE WHEN reset_at <= ?5 THEN ?4 ELSE reset_at END`
  )
    .bind(scope, identifier, increment, resetAt, now)
    .run();

  const row = await SITE_DB.prepare(
    "SELECT hits FROM rate_limits WHERE scope = ?1 AND identifier = ?2"
  )
    .bind(scope, identifier)
    .first<{ hits: number }>();

  const hits = row?.hits ?? increment;
  return { allowed: hits <= limit, remaining: Math.max(0, limit - hits) };
}
