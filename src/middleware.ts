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
  const sid: string | undefined = cookies.get("sid")?.value;
  
  let username = local_test_user;
  if (!username) {
    username = await userFromSession(request, sid);
  }
  locals.username = username;

  // 如果访问的路径以自定义后台路径开头，但你不是管理员，直接伪装成 404
  if (pathname.startsWith(`/${adminPath}`) && username !== site_owner) {
    return new Response("404 Not Found", { status: 404 });
  }

  const response = await next();
  return response;
};