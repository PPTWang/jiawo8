import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { getAuthUrl } from "../../../utils/oauth";

export const get: APIRoute = async ({ request, cookies, redirect }) => {
  const url = new URL(request.url);
  const provider = url.searchParams.get("provider"); // wechat, weibo, qq
  const bind = url.searchParams.get("bind") === "true"; // 是否是为了绑定

  if (!provider) return redirect("/login");

  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;

  // 动态获取对应平台的 CLIENT_ID
  const clientId = env?.[`${provider.toUpperCase()}_CLIENT_ID`];
  if (!clientId) {
    return new Response(`未配置 ${provider} 的 CLIENT_ID`, { status: 500 });
  }

  const redirectUri = `https://${env?.PUBLIC_DOMAIN || "jiawo8.com"}/api/auth/callback`;

  // 生成 state (用于防 CSRF 和记录绑定状态)
  const stateObj = { provider, bind, nonce: crypto.randomUUID() };
  const stateStr = btoa(JSON.stringify(stateObj));

  // 把 state 存入 cookie；显式 SameSite=Lax，避免手机端 WebView 下 cookie 不落盘
  cookies.set("oauth_state", stateStr, {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 60 * 10, // 10分钟有效
  });

  const authUrl = getAuthUrl(provider, clientId, redirectUri, stateStr);
  return redirect(authUrl);
};
