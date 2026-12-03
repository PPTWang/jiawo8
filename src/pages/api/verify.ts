import type { APIRoute } from "astro";
import { verifyEmailByToken } from "../../db";

export const get: APIRoute = async ({ request, redirect }) => {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");

  if (!token) {
    return redirect("/login?verify=missing", 302);
  }

  const success = await verifyEmailByToken(request, token);
  if (success) {
    return redirect("/login?verify=success", 302);
  } else {
    return redirect("/login?verify=invalid", 302);
  }
};