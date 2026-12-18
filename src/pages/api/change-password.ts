import type { APIRoute } from "astro";
import { verifyPassword, hashPassword } from "../../utils/auth";
import { getUserByUsername, updateUserPassword } from "../../db";
import { LIMITS } from "../../utils/validation";

export const post: APIRoute = async ({ request, locals }) => {
  if (!locals.username) return new Response(null, { status: 302, headers: { Location: "/login" } });

  const form = await request.formData();
  const oldPassword = form.get("old_password")?.toString();
  const newPassword = form.get("new_password")?.toString();
  const confirmPassword = form.get("confirm_password")?.toString();

  if (
    !oldPassword ||
    !newPassword ||
    newPassword !== confirmPassword ||
    newPassword.length < LIMITS.passwordMin ||
    newPassword.length > LIMITS.passwordMax
  ) {
    return new Response(null, { status: 302, headers: { Location: "/change-password?error=invalid" } });
  }

  const user = await getUserByUsername(request, locals.username);
  if (!user || !user.password_hash || !(await verifyPassword(oldPassword, user.password_hash))) {
    return new Response(null, { status: 302, headers: { Location: "/change-password?error=wrong_old" } });
  }

  await updateUserPassword(request, user.id, await hashPassword(newPassword));
  return new Response(null, { status: 302, headers: { Location: "/profile?updated=1" } });
};
