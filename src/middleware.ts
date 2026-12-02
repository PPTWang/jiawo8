import type { MiddlewareHandler } from "astro";
import { userFromSession } from "./db";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const onRequest: MiddlewareHandler<Response> = async function onRequest(
  { cookies, locals, request, redirect },
  next
) {
  // 从 Cloudflare 运行时读取环境变量，这是最稳妥的
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  
  const site_owner = env?.PUBLIC_SITE_OWNER || import.meta.env.PUBLIC_SITE_OWNER || "jiawo8";
  const local_test_user = env?.LOCAL_TEST_USER || import.meta.env.LOCAL_TEST_USER;

  const { url } = request;
  const { pathname } = new URL(url);
  const sid: string | undefined = cookies.get("sid")?.value;
  
  let username = local_test_user;
  if (!username) {
    username = await userFromSession(request, sid);
  }
  locals.username = username;

  // 关键修复：使用 startsWith 拦截所有 /admin 开头的路径
  if (username !== site_owner && pathname.startsWith("/admin")) {
    return redirect("/");
  }

  const response = await next();
  return response;
};