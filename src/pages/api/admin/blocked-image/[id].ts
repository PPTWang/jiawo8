import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { getBlockedImage } from "../../../../db";

// 被拦图片字节代理：仅管理员可访问，不挂公开域名，避免误拦图片外泄
export const get: APIRoute = async ({ request, params, locals }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const site_owner = env?.PUBLIC_SITE_OWNER || import.meta.env.PUBLIC_SITE_OWNER;

  if (locals.username !== site_owner) {
    return new Response("404 Not Found", { status: 404 });
  }

  const id = Number(params.id);
  const row = await getBlockedImage(request, id);
  if (!row) return new Response("Not found", { status: 404 });

  const { AVATAR_BUCKET } = runtime.env as { AVATAR_BUCKET: R2Bucket };
  const obj = await AVATAR_BUCKET.get(row.storage_path);
  if (!obj) return new Response("Image missing", { status: 404 });

  const body = await obj.arrayBuffer();
  return new Response(body, {
    headers: {
      "Content-Type": row.content_type || "image/jpeg",
      "Cache-Control": "private, no-store",
    },
  });
};
