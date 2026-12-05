import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";

const ALLOWED_PROVIDERS = ["weibo", "qq", "wechat"];

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) return redirect("/login");

  const form = await request.formData();
  const provider = form.get("provider")?.toString() || "";

  if (!ALLOWED_PROVIDERS.includes(provider)) {
    return redirect("/profile");
  }

  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  // 1. 删除绑定关系
  await SITE_DB.prepare(`
    DELETE FROM oauth_accounts 
    WHERE provider = ?1 AND user_id = (SELECT id FROM users WHERE username = ?2)
  `).bind(provider, username).run();

  // 2. 清掉这个平台带过来的昵称
  await SITE_DB.prepare(
    `UPDATE users SET ${provider}_name = NULL WHERE username = ?1`
  ).bind(username).run();

  // 3. 从 oauth_profile 里摘掉这个平台抓到的资料（主页/简介/性别/头像地址等）
  try {
    const row = await SITE_DB.prepare(
      "SELECT oauth_profile FROM users WHERE username = ?1"
    ).bind(username).first<{ oauth_profile: string | null }>();

    if (row?.oauth_profile) {
      let all: Record<string, unknown> = {};
      try {
        all = JSON.parse(row.oauth_profile);
      } catch {
        all = {};
      }
      delete all[provider];

      const hasData = Object.keys(all).length > 0;
      await SITE_DB.prepare(
        "UPDATE users SET oauth_profile = ?1 WHERE username = ?2"
      ).bind(hasData ? JSON.stringify(all) : null, username).run();
    }
  } catch (err) {
    console.error("清理第三方资料失败", err);
  }

  return redirect("/profile?unbound=success");
};
