import type { APIRoute } from "astro";
import { getMatchDetails, sendChatMessage, getUserByUsername } from "../../db";
import { parseText, LIMITS } from "../../utils/validation";
import { rateLimit } from "../../utils/rate-limit";

export const post: APIRoute = async ({ request, locals }) => {
  const username = locals.username;
  if (!username) {
    return new Response(null, { status: 302, headers: { Location: "/login" } });
  }

  // 限流：按用户名，1 分钟内最多 20 条留言
  const limit = await rateLimit(request, "chat", username, 20, 60);
  if (!limit.allowed) {
    return new Response(null, { status: 302, headers: { Location: "/matches?error=rate_limited" } });
  }

  const form = await request.formData();
  const matchIdStr = form.get("match_id")?.toString();
  const content = parseText(form.get("content"), LIMITS.textMax);

  if (!matchIdStr || !content.value || !content.ok) {
    return new Response(null, { status: 302, headers: { Location: `/chat/${matchIdStr || ""}?error=empty` } });
  }

  const matchId = parseInt(matchIdStr, 10);
  if (Number.isNaN(matchId)) {
    return new Response(null, { status: 302, headers: { Location: "/matches" } });
  }

  // 验证权限：确认当前用户属于这个 match
  const match = await getMatchDetails(request, matchId, username);
  if (!match) {
    // 如果没有权限，直接打回首页
    return new Response(null, { status: 302, headers: { Location: "/" } });
  }

  // 获取当前用户的 ID
  const currentUser = await getUserByUsername(request, username);
  if (currentUser) {
    await sendChatMessage(request, matchId, currentUser.id, content.value);
  }

  // 发送成功后，刷新当前聊天页面
  return new Response(null, { status: 302, headers: { Location: `/chat/${matchId}` } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/matches" } });
};
