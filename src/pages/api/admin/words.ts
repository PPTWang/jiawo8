import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { addSensitiveWords, deleteSensitiveWords } from "../../../db";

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
  const action = form.get("action")?.toString() || "add";

  if (action === "delete") {
    const ids = form
      .getAll("ids")
      .map((v) => Number(v))
      .filter((n) => Number.isInteger(n) && n > 0);
    await deleteSensitiveWords(request, ids);
  } else {
    // 文本框一行一个词；也兼容逗号、顿号分隔
    const raw = form.get("words")?.toString() || "";
    const words = raw
      .split(/[\n,，、;；]/)
      .map((w) => w.trim())
      .filter(Boolean);
    await addSensitiveWords(request, words);
  }

  return new Response(null, {
    status: 302,
    headers: { Location: `/${adminPath}/words` },
  });
};
