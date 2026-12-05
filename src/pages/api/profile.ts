import type { APIRoute } from "astro";
import { getProfile, updateProfile } from "../../db";

const asNum = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

const asText = (v: unknown): string | null =>
  typeof v === "string" ? v : null;

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const current = (await getProfile(request, username)) as any;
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

  try {
    await updateProfile(request, username, {
      nickname: getText("nickname", asText(current.nickname)),
      // 性别注册后不可修改：忽略表单里的 gender，始终沿用数据库当前值
      gender: asText(current.gender),
      birthdate: getText("birthdate", asText(current.birthdate)),
      location: getText("location", asText(current.location)),
      bio: getText("bio", asText(current.bio)),
      interests: getText("interests", asText(current.interests)),

      privacy_nickname: getNum("privacy_nickname", asNum(current.privacy_nickname)),
      privacy_location: getNum("privacy_location", asNum(current.privacy_location)),
      privacy_bio: getNum("privacy_bio", asNum(current.privacy_bio)),
      privacy_interests: getNum("privacy_interests", asNum(current.privacy_interests)),
      privacy_avatar: getNum("privacy_avatar", asNum(current.privacy_avatar)),
      privacy_birthdate: getNum("privacy_birthdate", asNum(current.privacy_birthdate)),

      privacy_wechat: getNum("privacy_wechat", asNum(current.privacy_wechat)),
      privacy_weibo: getNum("privacy_weibo", asNum(current.privacy_weibo)),
      privacy_qq: getNum("privacy_qq", asNum(current.privacy_qq)),
    });
  } catch (err: any) {
    // 临时把真实原因返回给页面，定位完可以改回通用文案
    console.error("保存资料失败:", err);
    return new Response(`保存资料失败: ${err?.message ?? err}`, { status: 500 });
  }

  return redirect("/profile?updated=1", 302);
};
