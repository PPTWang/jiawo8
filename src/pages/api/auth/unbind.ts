import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) return redirect("/login");

  const form = await request.formData();
  const provider = form.get("provider")?.toString();

  if (provider) {
    const runtime = getRuntime(request);
    const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

    // 通过 username 查出 user_id，然后删除绑定记录
    await SITE_DB.prepare(`
      DELETE FROM oauth_accounts 
      WHERE provider = ?1 AND user_id = (SELECT id FROM users WHERE username = ?2)
    `).bind(provider, username).run();
  }

  return redirect("/profile?unbound=success");
};