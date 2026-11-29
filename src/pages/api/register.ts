import type { APIRoute } from "astro";
import { hashPassword } from "../../utils/auth";
import { createUser, getUserByUsername } from "../../db";

export const post: APIRoute = async ({ request, redirect }) => {
  const form = await request.formData();
  const username = form.get("username")?.toString().trim();
  const password = form.get("password")?.toString();

  if (!username || !password || password.length < 6) {
    return redirect("/register?error=Invalid+input");
  }

  const existing = await getUserByUsername(request, username);
  if (existing) {
    return redirect("/register?error=Username+already+taken");
  }

  const hash = await hashPassword(password);
  await createUser(request, username, hash);

  return redirect("/login?registered=1");
};

export const get: APIRoute = ({ redirect }) => redirect("/register", 302);