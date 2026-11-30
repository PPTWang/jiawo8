import type { APIRoute } from "astro";
import { getMatchDetails, sendChatMessage, getUserByUsername } from "../../db";

export const post: APIRoute = async ({ request, locals }) => {
  const username = locals.username;
  if (!username) {
    return new Response(null, { status: 302, headers: { Location: "/login" } });
  }

  const form = await request.formData();
  const matchIdStr = form.get("match_id");
  const content = form.get("content")?.toString().trim();

  if (!matchIdStr || !content) {
    return new Response(null, { status: 302, headers: { Location: `/chat/${matchIdStr || ""}?error=empty` } });
  }

  const matchId = parseInt(matchIdStr.toString(), 10);
  
  // 验证权限：确认当前用户属于这个 match
  const match = await getMatchDetails(request, matchId, username);
  if (!match) {
    // 如果没有权限，直接打回首页
    return new Response(null, { status: 302, headers: { Location: "/" } });
  }

  // 获取当前用户的 ID
  const currentUser = await getUserByUsername(request, username);
  if (currentUser) {
    await sendChatMessage(request, matchId, currentUser.id, content);
  }

  // 发送成功后，刷新当前聊天页面
  return new Response(null, { status: 302, headers: { Location: `/chat/${matchId}` } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/matches" } });
};