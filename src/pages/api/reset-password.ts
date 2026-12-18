import type { APIRoute } from "astro";
import { hashPassword } from "../../utils/auth";
import { getUserByResetToken, updateUserPassword } from "../../db";
import { LIMITS } from "../../utils/validation";

export const post: APIRoute = async ({ request }) => {
  const form = await request.formData();
  const token = form.get("token")?.toString();
  const newPassword = form.get("new_password")?.toString();
  const confirmPassword = form.get("confirm_password")?.toString();

  if (
    !token ||
    !newPassword ||
    newPassword !== confirmPassword ||
    newPassword.length < LIMITS.passwordMin ||
    newPassword.length > LIMITS.passwordMax
  ) {
    return new Response(null, { status: 302, headers: { Location: `/reset-password?token=${token}&error=invalid` } });
  }

  const user = await getUserByResetToken(request, token);
  if (!user) {
    return new Response(null, { status: 302, headers: { Location: `/reset-password?error=expired` } });
  }

  await updateUserPassword(request, user.id, await hashPassword(newPassword));
  return new Response(null, { status: 302, headers: { Location: "/login?reset=success" } });
};
