import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { getAuthUrl } from "../../../utils/oauth";

export const get: APIRoute = async ({ request, cookies, redirect }) => {
  const url = new URL(request.url);
  const provider = url.searchParams.get("provider"); // wechat, weibo, qq
  const bind = url.searchParams.get("bind") === "true"; // 是否是为了绑定

  if (!provider) return redirect("/login");

  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, any> | undefined;

  // 动态获取对应平台的 CLIENT_ID
  const clientId = env?.[`${provider.toUpperCase()}_CLIENT_ID`];
  if (!clientId) {
    return new Response(`未配置 ${provider} 的 CLIENT_ID`, { status: 500 });
  }

  const publicDomain = env?.PUBLIC_DOMAIN || "jiawo8.com";
  const redirectUri = `https://${publicDomain}/api/auth/callback`;

  // 生成 state (用于防 CSRF 和记录绑定状态)
  const nonce = crypto.randomUUID();
  const stateObj = { provider, bind, nonce };
  const stateStr = btoa(JSON.stringify(stateObj));

  // 把 nonce 同时写进 D1 作为服务端锚点：手机端 cookie 被丢弃时，
  // 回调仍可凭 nonce 通过严格校验，不依赖 cookie 能否落盘
  try {
    const SITE_DB = env?.SITE_DB as D1Database | undefined;
    if (SITE_DB) {
      await SITE_DB.prepare(
        "INSERT OR REPLACE INTO nonces (nonce, expiration_timestamp) VALUES (?1, ?2)"
      )
        .bind(nonce, Date.now() + 60 * 10 * 1000)
        .run();
    }
  } catch (err) {
    console.error("写入 oauth nonce 失败", err);
  }

  // 把 state 存入 cookie；显式 SameSite=Lax、Domain 通配主站与 www，
  // 避免手机端 WebView 下 cookie 不落盘，或因 host-only 域名不一致被丢弃
  cookies.set("oauth_state", stateStr, {
    path: "/",
    httpOnly: true,
    secure: true,
    domain: publicDomain,
    sameSite: "lax",
    maxAge: 60 * 10, // 10分钟有效
  });

  const authUrl = getAuthUrl(provider, clientId, redirectUri, stateStr);
  return redirect(authUrl);
};
