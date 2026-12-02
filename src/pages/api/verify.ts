import type { APIRoute } from "astro";
import { verifyEmailByToken } from "../../db";

export const get: APIRoute = async ({ request, redirect }) => {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");

  if (!token) {
    return new Response(null, { status: 302, headers: { Location: "/login?verify=missing" } });
  }

  const success = await verifyEmailByToken(request, token);
  if (success) {
    return new Response(null, { status: 302, headers: { Location: "/login?verify=success" } });
  } else {
    return new Response(null, { status: 302, headers: { Location: "/login?verify=invalid" } });
  }
};