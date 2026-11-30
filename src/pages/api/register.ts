import type { APIRoute } from "astro";
import { hashPassword } from "../../utils/auth";
import { createUser, getUserByUsername } from "../../db";

export const post: APIRoute = async ({ request }) => {
  const form = await request.formData();
  const username = form.get("username")?.toString().trim();
  const password = form.get("password")?.toString();

  if (!username || !password || password.length < 6) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=invalid" } });
  }

  const existing = await getUserByUsername(request, username);
  if (existing) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=taken" } });
  }

  const hash = await hashPassword(password);
  await createUser(request, username, hash);

  return new Response(null, { status: 302, headers: { Location: "/login?registered=1" } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/register" } });
};