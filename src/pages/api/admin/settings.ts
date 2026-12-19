import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { saveSiteSettings } from "../../../db";
import { isValidEmail, normalizeEmail } from "../../../utils/email";

const SITE_NAME_MAX = 30;
const TAGLINE_MAX = 100;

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

  const site_name = (form.get("site_name")?.toString() || "")
    .trim()
    .slice(0, SITE_NAME_MAX);
  const tagline = (form.get("tagline")?.toString() || "")
    .trim()
    .slice(0, TAGLINE_MAX);

  const contactEmailRaw = (form.get("contact_email")?.toString() || "").trim();
  let contact_email = contactEmailRaw ? normalizeEmail(contactEmailRaw) : "";
  // 非法邮箱不入库，清空即可
  if (contact_email && !isValidEmail(contact_email)) contact_email = "";

  await saveSiteSettings(request, { site_name, tagline, contact_email });

  return new Response(null, {
    status: 302,
    headers: { Location: `/${adminPath}/settings?saved=1` },
  });
};
