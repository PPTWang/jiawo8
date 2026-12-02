import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  const form = await request.formData();
  let nickname = form.get("nickname")?.toString().trim();
  const email = form.get("email")?.toString().trim() || null;
  const message = form.get("message")?.toString().trim();

  if (!message) {
    return new Response(null, { status: 302, headers: { Location: "/?contact=error" } });
  }

  // 如果未填昵称，生成一个随机唯一昵称
  if (!nickname) {
    nickname = `匿名用户_${Date.now().toString().slice(-4)}`;
  }

  try {
    await SITE_DB.prepare(
      "INSERT INTO messages (nickname, email, message) VALUES (?1, ?2, ?3)"
    ).bind(nickname, email, message).run();

    return new Response(null, { status: 302, headers: { Location: "/?contact=success" } });
  } catch (error) {
    console.error("留言保存失败:", error);
    return new Response(null, { status: 302, headers: { Location: "/?contact=error" } });
  }
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/" } });
};