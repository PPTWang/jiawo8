import type { APIRoute } from "astro";
import { verifyPassword } from "../../utils/auth";
import { getUserByUsername, createSession } from "../../db";

export const post: APIRoute = async ({ request, cookies }) => {
  const form = await request.formData();
  const username = form.get("username")?.toString().trim();
  const password = form.get("password")?.toString();

  if (!username || !password) {
    return new Response(null, { status: 302, headers: { Location: "/login?error=missing" } });
  }

  const user = await getUserByUsername(request, username);
  if (!user || !user.password_hash) {
    return new Response(null, { status: 302, headers: { Location: "/login?error=wrong" } });
  }

// 在 getUserByUsername 之后
  if (user.email_verified !== 1) {
  return new Response(null, { 
    status: 302, 
    headers: { Location: "/login?error=unverified" } 
  });
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return new Response(null, { status: 302, headers: { Location: "/login?error=wrong" } });
  }

  const sid = await createSession(request, user.id);
  cookies.set("sid", sid, {
    httpOnly: true,
    secure: true,
    path: "/",
    domain: import.meta.env.PUBLIC_DOMAIN,
    maxAge: 60 * 60 * 24,
    sameSite: "lax",
  });

  return new Response(null, { status: 302, headers: { Location: "/profile" } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/login" } });
};
