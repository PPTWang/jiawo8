import type { APIRoute } from "astro";
import { getProfile, updateProfile } from "../../db";
import {
  parseText,
  parseInterests,
  isValidBirthdate,
  privacyLevel,
  LIMITS,
} from "../../utils/validation";

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const current = (await getProfile(request, username)) as any;
  if (!current) return new Response("Profile not found", { status: 404 });

  const form = await request.formData();

  // 字段缺失时沿用当前值，避免把已有资料清空
  const raw = (key: string, fallback: string | null): string | null => {
    if (!form.has(key)) return fallback;
    const v = form.get(key);
    if (typeof v !== "string") return fallback;
    const t = v.trim();
    return t === "" ? null : t;
  };

  const nickname = parseText(raw("nickname", current.nickname), LIMITS.nicknameMax);
  const location = parseText(raw("location", current.location), LIMITS.locationMax);
  const bio = parseText(raw("bio", current.bio), LIMITS.bioMax);
  const interests = parseInterests(
    raw("interests", current.interests),
    LIMITS.interestsMax,
    LIMITS.interestsCount
  );
  const birthdate = raw("birthdate", current.birthdate);

  // 服务端校验：长度上限 + 出生日期格式；隐私开关非法值回落到当前值
  if (!nickname.ok || !location.ok || !bio.ok || !interests.ok || !isValidBirthdate(birthdate)) {
    return redirect("/profile?error=invalid", 302);
  }

  const privacy = (key: string, fallback: number) => privacyLevel(form.get(key), fallback);

  try {
    await updateProfile(request, username, {
      nickname: nickname.value,
      // 性别注册后不可修改：忽略表单里的 gender，始终沿用数据库当前值
      gender: current.gender,
      birthdate,
      location: location.value,
      bio: bio.value,
      interests: interests.value,

      privacy_nickname: privacy("privacy_nickname", current.privacy_nickname),
      privacy_location: privacy("privacy_location", current.privacy_location),
      privacy_bio: privacy("privacy_bio", current.privacy_bio),
      privacy_interests: privacy("privacy_interests", current.privacy_interests),
      privacy_avatar: privacy("privacy_avatar", current.privacy_avatar),
      privacy_birthdate: privacy("privacy_birthdate", current.privacy_birthdate),

      privacy_wechat: privacy("privacy_wechat", current.privacy_wechat),
      privacy_weibo: privacy("privacy_weibo", current.privacy_weibo),
      privacy_qq: privacy("privacy_qq", current.privacy_qq),
      privacy_album: privacy("privacy_album", current.privacy_album),
    });
  } catch (err: any) {
    console.error("保存资料失败:", err);
    return new Response("保存资料失败", { status: 500 });
  }

  return redirect("/profile?updated=1", 302);
};
