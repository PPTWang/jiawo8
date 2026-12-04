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
    nickname: get("nickname"),
    gender: get("gender"),
    birthdate: get("birthdate"),
    location: get("location"),
    bio: get("bio"),
    interests: get("interests"),
    privacy_nickname: getNum("privacy_nickname"),
    privacy_location: getNum("privacy_location"),
    privacy_bio: getNum("privacy_bio"),
    privacy_interests: getNum("privacy_interests"),
    privacy_avatar: getNum("privacy_avatar"),
    privacy_birthdate: getNum("privacy_birthdate"), // 接收生日隐私设置
  });

  return redirect("/profile?updated=1", 302);
};