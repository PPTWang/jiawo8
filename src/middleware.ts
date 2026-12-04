import type { MiddlewareHandler } from "astro";
import { userFromSession } from "./db";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const onRequest: MiddlewareHandler<Response> = async function onRequest(
  { cookies, locals, request, redirect },
  next
) {
  const runtime = getRuntime(request);
  
  // 【新增判断】：如果在预渲染（本地构建）阶段没有运行时环境，直接放行，不查数据库
  if (!runtime || !runtime.env) {
    return await next();
  }

  const env = runtime.env as Record<string, string> | undefined;
  const site_owner = env?.PUBLIC_SITE_OWNER || import.meta.env.PUBLIC_SITE_OWNER;
  const adminPath = env?.PUBLIC_ADMIN_PATH || import.meta.env.PUBLIC_ADMIN_PATH || "admin-999";
  const local_test_user = env?.LOCAL_TEST_USER || import.meta.env.LOCAL_TEST_USER;

  const { url } = request;
  const { pathname } = new URL(url);

  // 1. WordPress 旧链接 301 重定向拦截
  const wpPatterns = [
    /^\/wp-/i,                 
    /^\/feed\/?$/i,            
    /^\/comments\/feed\/?$/i,  
    /^\/\d{4}\/\d{2}(\/\d{2})?\//i, 
    /^\/archives\//i,          
    /^\/category\//i,          
    /^\/tag\//i,               
    /^\/author\//i             
  ];

  if (wpPatterns.some(pattern => pattern.test(pathname))) {
    return new Response(null, { 
      status: 301, 
      headers: { Location: "/" } 
    });
  }

  // 2. 拦截缺少参数的无效动态路由 (防止满屏源码)
  if (pathname === "/user" || pathname === "/u") {
    return new Response(null, { status: 404 });
  }

  // 3. 拦截 /admin 旧路径
  if (/^\/admin(\/|$)/i.test(pathname)) {
    return new Response(null, { status: 404 });
  }

  // 4. 后台权限验证逻辑
  const sid: string | undefined = cookies.get("sid")?.value;
  let username = local_test_user;
  if (!username) {
    username = await userFromSession(request, sid);
  }
  locals.username = username;

  if (pathname.startsWith(`/${adminPath}`) && username !== site_owner) {
    return new Response("404 Not Found", { status: 404 });
  }

  const response = await next();
  return response;
};

