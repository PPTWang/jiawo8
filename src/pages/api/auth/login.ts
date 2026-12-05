import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { getAuthUrl } from "../../../utils/oauth";

export const get: APIRoute = async ({ request, cookies, redirect }) => {
  const url = new URL(request.url);
  const provider = url.searchParams.get("provider");
  const bind = url.searchParams.get("bind") === "true";

  if (!provider) return redirect("/login");

  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;

  // 【调试代码】如果报错，直接在页面上列出你所有的环境变量名
  const clientId = env?.[`${provider.toUpperCase()}_CLIENT_ID`];
  if (!clientId) {
    const availableKeys = env ? Object.keys(env).join(", ") : "未找到 env 对象";
    return new Response(`未配置 ${provider} 的 CLIENT_ID。\n\n当前 Worker 读到的环境变量有：\n${availableKeys}`, { status: 500 });
  }

  // 后面的重定向代码保持不变...
  // ...
};

  const redirectUri = `https://${env?.PUBLIC_DOMAIN || "jiawo8.com"}/api/auth/callback`;
  
  // 生成 state (用于防 CSRF 和记录绑定状态)
  const stateObj = { provider, bind, nonce: crypto.randomUUID() };
  const stateStr = btoa(JSON.stringify(stateObj));
  
  // 把 state 存入 cookie
  cookies.set("oauth_state", stateStr, {
    path: "/",
    httpOnly: true,
    secure: true,
    maxAge: 60 * 10, // 10分钟有效
  });

  const authUrl = getAuthUrl(provider, clientId, redirectUri, stateStr);
  return redirect(authUrl);
};