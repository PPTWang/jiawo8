import type { APIRoute } from "astro";
import type { APIContext } from "astro";
import { logout } from "../../db";

const domain = import.meta.env.PUBLIC_DOMAIN;

export const post: APIRoute = async ({ request, cookies }: APIContext) => {
  // 没有 sid 也要把 cookie 清掉，避免报 500 却仍处于登录态
  try {
    const sid = cookies.get("sid");
    if (sid?.value) {
      await logout(request, sid.value);
    }
  } catch (error) {
    console.error("注销会话失败:", error);
  }

  cookies.delete("sid", {
    domain: domain || undefined,
    path: "/",
  });

  return new Response("{}", {
    headers: {
      "Content-Type": "application/json",
    },
  });
};

// redirect on GET requests. This can happen if the user explicitly navigates to the endpoint.
export const get: APIRoute = async ({ request, redirect }: APIContext) => {
  return redirect("/", 302);
};
