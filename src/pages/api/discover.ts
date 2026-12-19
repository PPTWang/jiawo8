import type { APIRoute } from "astro";
import { recordAction } from "../../db";
import { rateLimit } from "../../utils/rate-limit";

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) return redirect("/login", 302);

  const form = await request.formData();
  const targetUserIdStr = form.get("target_user_id");
  const action = form.get("action");

  if (typeof targetUserIdStr !== "string" || !action || (action !== "like" && action !== "pass")) {
    return redirect("/discover?error=invalid", 302);
  }

  const targetUserId = parseInt(targetUserIdStr, 10);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return redirect("/discover?error=invalid", 302);
  }

  // 限流：按用户名，1 分钟内最多 60 次点赞 / 跳过
  const limit = await rateLimit(request, "discover", username, 60, 60);
  if (!limit.allowed) {
    return redirect("/discover?error=rate_limited", 302);
  }

  try {
    const result = await recordAction(request, username, targetUserId, action as "like" | "pass");
    if (result.matched) {
      return redirect("/discover?matched=1", 302);
    }
    return redirect("/discover", 302);
  } catch (e) {
    console.error("discover action failed");
    return redirect("/discover?error=server", 302);
  }
};

export const get: APIRoute = async ({ redirect }) => {
  return redirect("/discover", 302);
};
