import type { APIRoute } from "astro";
import { verifyPassword } from "../../utils/auth";
import { getUserByUsername, createSession } from "../../db";

export const post: APIRoute = async ({ request, cookies, redirect }) => {
  const form = await request.formData();
  const username = form.get("username")?.toString().trim();
  const password = form.get("password")?.toString();

  if (!username || !password) {
    return redirect("/login?error=Missing+credentials");
  }

  const user = await getUserByUsername(request, username);
  if (!user || !user.password_hash) {
    return redirect("/login?error=Invalid+credentials");
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return redirect("/login?error=Invalid+credentials");
  }

  const sid = await createSession(request, user.id);
  cookies.set("sid", sid, {
    httpOnly: true,
    secure: true,
    path: "/",
    domain: import.meta.env.PUBLIC_DOMAIN,
    maxAge: 60 * 60 * 24,
  });

  return redirect("/profile");
};

export const get: APIRoute = ({ redirect }) => redirect("/login", 302);