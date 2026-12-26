import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request, locals }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  
  const site_owner = env?.PUBLIC_SITE_OWNER || import.meta.env.PUBLIC_SITE_OWNER;
  const adminPath = env?.PUBLIC_ADMIN_PATH || import.meta.env.PUBLIC_ADMIN_PATH || "admin-999";
  
  // 安全校验
  if (locals.username !== site_owner) {
    return new Response(null, { status: 302, headers: { Location: "/" } });
  }

  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const form = await request.formData();
  const messageId = Number(form.get("id"));
  const currentStatus = form.get("status");

  if (Number.isInteger(messageId) && messageId > 0) {
    const newStatus = currentStatus === "1" ? 0 : 1;
    await SITE_DB.prepare("UPDATE messages SET is_featured = ?1 WHERE message_id = ?2")
      .bind(newStatus, messageId)
      .run();
  }

  // 关键修复：动态跳转回自定义后台路径
  return new Response(null, { 
    status: 302, 
    headers: { Location: `/${adminPath}/feedback` } 
  });
};