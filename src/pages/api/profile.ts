import type { APIRoute } from "astro";
import { updateProfile } from "../../db";

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const form = await request.formData();
  const get = (key: string) => {
    const v = form.get(key);
    return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
  };

  await updateProfile(request, username, {
    nickname: get("nickname"),
    gender: get("gender"),
    birthdate: get("birthdate"),
    location: get("location"),
    bio: get("bio"),
    interests: get("interests"),
  });

  return redirect("/profile?updated=1", 302);
};

export const get: APIRoute = async ({ redirect }) => {
  return redirect("/profile", 302);
};