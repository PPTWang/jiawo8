import type { MiddlewareHandler } from "astro";
import { userFromSession, getUserGender } from "./db";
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

  // 5. 第三方注册的账号没有性别时，先强制补全（方案 A）
  //    只拦"页面"请求，API 和静态资源放行，避免打断登录/绑定/回调等流程
  const skipGenderGate =
    !username ||
    username === local_test_user ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_astro/") ||
    pathname.startsWith("/data/") ||
    pathname.startsWith(`/${adminPath}`) ||
    pathname === "/complete-profile" ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/site.webmanifest" ||
    pathname === "/logout";

  if (!skipGenderGate) {
    try {
      const gender = await getUserGender(request, username as string);
      if (gender !== "male" && gender !== "female") {
        return new Response(null, { status: 302, headers: { Location: "/complete-profile" } });
      }
    } catch (err) {
      // 查询失败时不要把人卡死，放行
      console.error("性别校验失败", err);
    }
  }

    const response = await next();

  // 统一安全响应头（页面、API、静态资源一并加上）
  const csp = [
    "default-src 'self'",
    // Astro 的 define:vars 会注入内联引导脚本，需放行 inline；脚本数据经 JSON 序列化并转义 </script>
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https://avatar.jiawo8.com data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "no-referrer-when-downgrade");
  // HSTS 仅在 HTTPS 下生效；本地 http://localhost 不受影响
  response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");

  // 搜索结果是按条件拼出来的页面，不让搜索引擎收录，避免变成一堆低质量重复页
  if (pathname === "/search") {
    const res = new Response(response.body, response);
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  return response;
};
