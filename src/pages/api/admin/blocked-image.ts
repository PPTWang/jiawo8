import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { getBlockedImage, reviewBlockedImage } from "../../../db";
import { parseText } from "../../../utils/validation";

// 人工复核被拦图片：approve（误拦通过，落地为头像）/ reject（维持拦截）
export const post: APIRoute = async ({ request, locals }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const site_owner = env?.PUBLIC_SITE_OWNER || import.meta.env.PUBLIC_SITE_OWNER;
  const adminPath = env?.PUBLIC_ADMIN_PATH || import.meta.env.PUBLIC_ADMIN_PATH || "admin-999";

  // 鉴权口径：仅站点管理员
  if (locals.username !== site_owner) {
    return new Response(null, { status: 302, headers: { Location: "/" } });
  }

  const form = await request.formData();
  const id = Number(form.get("id"));
  const action = form.get("action")?.toString();
  const noteParsed = parseText(form.get("note")?.toString() || "", 300);
  const note = noteParsed.ok ? noteParsed.value : null;

  if (!Number.isInteger(id) || id <= 0 || (action !== "approve" && action !== "reject")) {
    return new Response("Invalid request", { status: 400 });
  }

  const row = await getBlockedImage(request, id);
  if (!row) return new Response("Not found", { status: 404 });

  // 仅待复核的记录允许落地，避免重复操作。
  // 相册来源的误拦不自动落地为头像（也不回写相册），通过后由用户重新上传。
  if (row.review_status === "pending" && action === "approve" && row.source !== "album") {
    const { AVATAR_BUCKET, SITE_DB } = runtime.env as {
      AVATAR_BUCKET: R2Bucket;
      SITE_DB: D1Database;
    };

    const obj = await AVATAR_BUCKET.get(row.storage_path);
    if (obj && row.user_id) {
      const ext = (row.storage_path.split(".").pop() || "jpg").toLowerCase();
      const fileName = `avatars/${row.user_id}-${Date.now()}.${ext}`;
      await AVATAR_BUCKET.put(fileName, await obj.arrayBuffer(), {
        httpMetadata: { contentType: row.content_type || "image/jpeg" },
      });

      const avatarUrl = `https://avatar.jiawo8.com/${fileName}`;
      await SITE_DB.prepare("UPDATE users SET avatar_url = ?1 WHERE id = ?2")
        .bind(avatarUrl, row.user_id)
        .run();
    }
  }

  await reviewBlockedImage(request, id, action === "approve" ? "approve" : "reject", note, locals.username!);

  return new Response(null, {
    status: 302,
    headers: { Location: `/${adminPath}/moderation` },
  });
};
