import type { MiddlewareHandler } from "astro";
import { userFromSession } from "./db";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const onRequest: MiddlewareHandler<Response> = async function onRequest(
  { cookies, locals, request, redirect },
  next
) {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  
  const site_owner = env?.PUBLIC_SITE_OWNER || import.meta.env.PUBLIC_SITE_OWNER;
  const adminPath = env?.PUBLIC_ADMIN_PATH || import.meta.env.PUBLIC_ADMIN_PATH || "admin-999";
  const local_test_user = env?.LOCAL_TEST_USER || import.meta.env.LOCAL_TEST_USER;

  const { url } = request;
  const { pathname } = new URL(url);

  // ==========================================
  // 1. WordPress 旧链接 301 重定向拦截
  // ==========================================
  const wpPatterns = [
    /^\/wp-/i,                 // /wp-admin, /wp-login.php, /wp-json 等
    /^\/feed\/?$/i,            // /feed
    /^\/comments\/feed\/?$/i,  // /comments/feed
    /^\/\d{4}\/\d{2}(\/\d{2})?\//i, // 日期归档格式，如 /2023/10/01/xxx
    /^\/archives\//i,          // /archives/123
    /^\/category\//i,          // /category/xxx
    /^\/tag\//i,               // /tag/xxx
    /^\/author\//i             // /author/admin
  ];

  if (wpPatterns.some(pattern => pattern.test(pathname))) {
    // 返回 301 永久重定向到首页
    return new Response(null, { 
      status: 301, 
      headers: { Location: "/" } 
    });
  }

  // ==========================================
  // 2. 后台权限验证逻辑
  // ==========================================
  const sid: string | undefined = cookies.get("sid")?.value;
  let username = local_test_user;
  if (!username) {
    username = await userFromSession(request, sid);
  }
  locals.username = username;

  // 拦截未授权的自定义后台路径
  if (pathname.startsWith(`/${adminPath}`) && username !== site_owner) {
    return new Response("404 Not Found", { status: 404 });
  }

  const response = await next();
  return response;
};