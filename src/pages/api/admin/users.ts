import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { setAdminUserActive } from "../../../db";

export const post: APIRoute = async ({ request, locals }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;

  const site_owner = env?.PUBLIC_SITE_OWNER || import.meta.env.PUBLIC_SITE_OWNER;
  const adminPath = env?.PUBLIC_ADMIN_PATH || import.meta.env.PUBLIC_ADMIN_PATH || "admin-999";

  // 安全校验：仅站点管理员可操作
  if (locals.username !== site_owner) {
    return new Response(null, { status: 302, headers: { Location: "/" } });
  }

  const form = await request.formData();
  const userId = Number(form.get("user_id"));
  const active = form.get("active")?.toString() === "1";

  if (!Number.isInteger(userId) || userId <= 0) {
    return new Response(null, {
      status: 302,
      headers: { Location: `/${adminPath}/users` },
    });
  }

  // 不允许管理员禁用自己，避免自锁后台
  if (locals.username && form.get("username")?.toString() === locals.username) {
    return new Response(null, {
      status: 302,
      headers: { Location: `/${adminPath}/users` },
    });
  }

  await setAdminUserActive(request, userId, active);

  return new Response(null, {
    status: 302,
    headers: { Location: `/${adminPath}/users` },
  });
};
