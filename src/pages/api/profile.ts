import type { APIRoute } from "astro";
import { getProfile, updateProfile } from "../../db";

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const current = await getProfile(request, username);
  if (!current) return new Response("Profile not found", { status: 404 });

  const form = await request.formData();

  // 只取表单里真实存在的字段，缺失时回落到当前值，避免把已有资料清空
  const getText = (key: string, fallback: string | null) => {
    if (!form.has(key)) return fallback;
    const v = form.get(key);
    if (typeof v !== "string") return fallback;
    const trimmed = v.trim();
    return trimmed === "" ? null : trimmed;
  };

  const getNum = (key: string, fallback: number) => {
    if (!form.has(key)) return fallback;
    const n = parseInt(form.get(key)?.toString() || "", 10);
    return Number.isFinite(n) ? n : fallback;
  };

  await updateProfile(request, username, {
    nickname: getText("nickname", current.nickname),
    gender: getText("gender", current.gender),
    birthdate: getText("birthdate", current.birthdate),
    location: getText("location", current.location),
    bio: getText("bio", current.bio),
    interests: getText("interests", current.interests),

    privacy_nickname: getNum("privacy_nickname", current.privacy_nickname),
    privacy_location: getNum("privacy_location", current.privacy_location),
    privacy_bio: getNum("privacy_bio", current.privacy_bio),
    privacy_interests: getNum("privacy_interests", current.privacy_interests),
    privacy_avatar: getNum("privacy_avatar", current.privacy_avatar),
    privacy_birthdate: getNum("privacy_birthdate", current.privacy_birthdate),

    privacy_wechat: getNum("privacy_wechat", current.privacy_wechat),
    privacy_weibo: getNum("privacy_weibo", current.privacy_weibo),
    privacy_qq: getNum("privacy_qq", current.privacy_qq),
  });

  return redirect("/profile?updated=1", 302);
};
