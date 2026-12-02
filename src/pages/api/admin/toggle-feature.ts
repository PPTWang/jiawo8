import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request, locals }) => {
  const site_owner = import.meta.env.PUBLIC_SITE_OWNER;
  if (locals.username !== site_owner) {
    return new Response(null, { status: 302, headers: { Location: "/" } });
  }

  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const form = await request.formData();
  const messageId = form.get("id");
  const currentStatus = form.get("status");

  if (messageId) {
    const newStatus = currentStatus === "1" ? 0 : 1;
    await SITE_DB.prepare("UPDATE messages SET is_featured = ?1 WHERE message_id = ?2")
      .bind(newStatus, messageId)
      .run();
  }

  return new Response(null, { status: 302, headers: { Location: "/admin/feedback" } });
};