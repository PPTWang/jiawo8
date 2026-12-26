import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { getAlbumPhotoOwned, deleteAlbumPhotoOwned } from "../../../db";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export const post: APIRoute = async ({ request, locals }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const runtime = getRuntime(request);
  const env = runtime.env as Env;
  const { SITE_DB, AVATAR_BUCKET } = env;

  const userRecord = await SITE_DB.prepare(
    "SELECT id FROM users WHERE username = ?1"
  )
    .bind(username)
    .first<{ id: number }>();
  if (!userRecord) return json({ error: "用户不存在" }, 404);

  const form = await request.formData();
  const photoId = Number(form.get("photo_id"));

  // 归属校验：查不到 / 不属于本人都按无权处理，防越权删他人图
  const owned = await getAlbumPhotoOwned(request, photoId, userRecord.id);
  if (!owned) return json({ error: "照片不存在或无权删除" }, 403);

  // 先删 R2 对象；失败则不删库行，保留记录以便重试，避免产生孤儿与丢记录
  try {
    await AVATAR_BUCKET.delete(owned.storage_path);
  } catch (err) {
    console.error("相册图片 R2 删除失败:", err);
    return json({ error: "删除失败，请稍后再试" }, 500);
  }

  await deleteAlbumPhotoOwned(request, photoId, userRecord.id);

  return new Response(null, {
    status: 302,
    headers: { Location: "/profile?album=deleted" },
  });
};

export const get: APIRoute = () =>
  new Response(null, { status: 302, headers: { Location: "/profile" } });
