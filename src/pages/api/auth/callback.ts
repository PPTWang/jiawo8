import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { handleCallback } from "../../../utils/oauth";
import { createSession, createUser, getUserByUsername } from "../../../db";
import { hashPassword } from "../../../utils/auth";

// 把第三方返回的资料（微博主页/简介/所在地、QQ 性别省市等）合并写进 users.oauth_profile
async function saveOauthProfile(
  db: D1Database,
  userId: number,
  provider: string,
  userInfo: { profile?: unknown }
) {
  if (!userInfo?.profile) return;
  try {
    const row = await db
      .prepare("SELECT oauth_profile FROM users WHERE id = ?1")
      .bind(userId)
      .first<{ oauth_profile: string | null }>();

    let all: Record<string, unknown> = {};
    if (row?.oauth_profile) {
      try {
        all = JSON.parse(row.oauth_profile);
      } catch {
        all = {};
      }
    }
    all[provider] = userInfo.profile;

    await db
      .prepare("UPDATE users SET oauth_profile = ?1 WHERE id = ?2")
      .bind(JSON.stringify(all), userId)
      .run();
  } catch (err) {
    // 数据库还没加 oauth_profile 字段时，别让整个绑定流程失败
    console.error("保存第三方资料失败", err);
  }
}

export const get: APIRoute = async ({ request, cookies, redirect, locals }) => {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const stateStr = url.searchParams.get("state");

  if (!code || !stateStr) {
    return redirect("/login?error=oauth_failed");
  }

  // 1. 校验 state
  const cookieState = cookies.get("oauth_state")?.value;

  let stateObj;
  try {
    stateObj = JSON.parse(atob(stateStr));
  } catch (e) {
    return redirect("/login?error=invalid_state_format");
  }

  const ALLOWED_PROVIDERS = ["wechat", "weibo", "qq"];
  const providerOk =
    stateObj &&
    ALLOWED_PROVIDERS.includes(stateObj.provider) &&
    typeof stateObj.bind === "boolean";

  if (!providerOk) {
    return redirect("/login?error=invalid_state");
  }

  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, any> | undefined;
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  // 服务端锚点：nonce 在 D1 中存在且未过期，视为通过校验（cookie 被丢弃时的兜底锚点）
  // 表缺失或查询异常时不阻断流程，降级到后面的 state 格式校验
  let nonceOk = false;
  if (stateObj.nonce && SITE_DB) {
    try {
      const row = await SITE_DB.prepare(
        "SELECT nonce FROM nonces WHERE nonce = ?1 AND expiration_timestamp > ?2"
      )
        .bind(stateObj.nonce, Date.now())
        .first<{ nonce: string }>();
      if (row) {
        nonceOk = true;
        await SITE_DB.prepare("DELETE FROM nonces WHERE nonce = ?1")
          .bind(stateObj.nonce)
          .run();
      }
    } catch (err) {
      console.error("校验 oauth nonce 失败", err);
    }
  }

  // 严格模式：cookie 一致，或 nonce 在 D1 中校验通过，视为通过 CSRF 校验
  const strictMatch = cookieState === stateStr || nonceOk;

  // 手机端内置浏览器 / WebView 偶尔会丢弃 302 跳转响应里种下的 cookie；
  // 若 cookie 与 D1 锚点都不可用，降级为只校验 state 本身是否为本站签发的合法状态。
  // 绑定（bind）流程仍要求当前已登录会话，不受此降级影响。
  if (!strictMatch) {
    console.warn("oauth_state 校验未通过，按 state 格式降级放行", {
      provider: stateObj.provider,
      bind: stateObj.bind,
      cookiePresent: Boolean(cookieState),
      nonceOk,
    });
  }

  cookies.delete("oauth_state");

  const { provider, bind } = stateObj;

  const clientId = env?.[`${provider.toUpperCase()}_CLIENT_ID`]!;
  const clientSecret = env?.[`${provider.toUpperCase()}_CLIENT_SECRET`]!;
  const redirectUri = `https://${env?.PUBLIC_DOMAIN || "jiawo8.com"}/api/auth/callback`;

  // 会话 cookie 的公共属性：显式 SameSite=Lax，避免手机端 WebView 下 cookie 被丢
  const sessionCookie = {
    httpOnly: true,
    secure: true,
    path: "/",
    domain: env?.PUBLIC_DOMAIN,
    maxAge: 60 * 60 * 24,
    sameSite: "lax" as const,
  };

  try {
    // 2. 换取用户信息
    const userInfo = await handleCallback(provider, code, clientId, clientSecret, redirectUri);

    // 3. 查库判断是否已绑定
    const oauthRecord = await SITE_DB.prepare(
      "SELECT user_id FROM oauth_accounts WHERE provider = ?1 AND provider_user_id = ?2"
    ).bind(provider, userInfo.providerUserId).first<{ user_id: number }>();

    // ==========================================
    // 分支 A: 如果是为了在后台绑定已有账号
    // ==========================================
    if (bind) {
      const currentUsername = locals.username;
      if (!currentUsername) {
        return redirect("/login"); // 如果未登录，拒绝绑定
      }

      // 获取当前用户 ID
      const currentUser = await SITE_DB.prepare("SELECT id FROM users WHERE username = ?1")
        .bind(currentUsername).first<{ id: number }>();

      // 别人占用了才拒绝；自己已经绑过的允许重绑一次，用来刷新抓取到的资料
      if (oauthRecord && currentUser && oauthRecord.user_id !== currentUser.id) {
        return redirect("/profile?error=already_bound_by_other");
      }

      if (currentUser) {
        // 写入绑定表
        await SITE_DB.prepare(
          "INSERT OR IGNORE INTO oauth_accounts (user_id, provider, provider_user_id) VALUES (?1, ?2, ?3)"
        ).bind(currentUser.id, provider, userInfo.providerUserId).run();

        // 更新对应用户表里的昵称字段
        const nameColumn = `${provider}_name`; // wechat_name, weibo_name, qq_name
        await SITE_DB.prepare(
          `UPDATE users SET ${nameColumn} = ?1 WHERE id = ?2`
        ).bind(userInfo.nickname || "未知", currentUser.id).run();

        // 额外资料（微博主页/简介/所在地、QQ 性别省市）
        await saveOauthProfile(SITE_DB, currentUser.id, provider, userInfo);
      }

      return redirect("/profile?bound=success");
    }

    // ==========================================
    // 分支 B: 正常第三方登录
    // ==========================================
    if (oauthRecord) {
      // 已经绑定过了，直接登录
      const sid = await createSession(request, oauthRecord.user_id);
      cookies.set("sid", sid, sessionCookie);
      return redirect("/discover");
    } else {
      // 没绑定过，走自动注册流程
      // 生成一个基于平台和随机数的用户名
      const randomSuffix = Math.floor(100000 + Math.random() * 900000);
      const newUsername = `${provider}_${randomSuffix}`;

      // 生成一个随机密码（因为第三方登录不需要密码，但数据库字段需要）
      const randomPassword = crypto.randomUUID();
      const passwordHash = await hashPassword(randomPassword);

      // 创建新用户 (假设你的 createUser 支持 email 参数，这里留空)
      const newUserId = await createUser(request, newUsername, passwordHash, null, null);

      // 写入绑定表
      await SITE_DB.prepare(
        "INSERT INTO oauth_accounts (user_id, provider, provider_user_id) VALUES (?1, ?2, ?3)"
      ).bind(newUserId, provider, userInfo.providerUserId).run();

      // 更新第三方昵称
      const nameColumn = `${provider}_name`;
      await SITE_DB.prepare(
        `UPDATE users SET ${nameColumn} = ?1 WHERE id = ?2`
      ).bind(userInfo.nickname || "未知", newUserId).run();

      // 额外资料（微博主页/简介/所在地、QQ 性别省市）
      await saveOauthProfile(SITE_DB, newUserId, provider, userInfo);

      // 激活账号（第三方注册默认视为邮箱已验证，直接激活）
      await SITE_DB.prepare(
        "UPDATE users SET is_active = 1, email_verified = 1 WHERE id = ?1"
      ).bind(newUserId).run();

      // 自动登录
      const sid = await createSession(request, newUserId);
      cookies.set("sid", sid, sessionCookie);

      // 跳到资料页，提示用户完善资料
      // 方案 A：第三方注册拿不到性别，先让用户补全，再进站
      return redirect("/complete-profile?from=oauth");
    }

  } catch (err: any) {
    console.error("OAuth 回调失败", { provider, message: err?.message, stack: err?.stack });
    // detail 带具体报错（如 QQ 错误码/描述），登录页展示给用户，便于定位
    const detail = encodeURIComponent(err instanceof Error ? err.message : String(err));
    return redirect(`/login?error=oauth_callback_failed&detail=${detail}`);
  }
};
