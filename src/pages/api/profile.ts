import type { APIRoute } from "astro";
import { updateProfile } from "../../db";

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const form = await request.formData();
  const get = (key: string) => {
    const v = form.get(key);
    return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
  };
  const getNum = (key: string) => parseInt(form.get(key)?.toString() || "0", 10);

  await updateProfile(request, username, {
    // ... 原有的 nickname, gender 等
    privacy_wechat: getNum("privacy_wechat"),
    privacy_weibo: getNum("privacy_weibo"),
    privacy_qq: getNum("privacy_qq"),
    // 注意：updateProfile 的 SQL 也要加上这几个隐私字段的 UPDATE
  });

  return redirect("/profile?updated=1", 302);
};