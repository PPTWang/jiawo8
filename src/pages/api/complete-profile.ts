import type { APIRoute } from "astro";
import { setGenderIfEmpty } from "../../db";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request, locals, redirect }) => {
  const username = locals.username;
  if (!username) {
    return redirect("/login");
  }

  const runtime = getRuntime(request);
  if (!runtime?.env) {
    return redirect("/complete-profile?error=invalid");
  }

  const form = await request.formData();
  const gender = form.get("gender")?.toString().trim();

  if (gender !== "male" && gender !== "female") {
    return redirect("/complete-profile?error=invalid");
  }

  // 只有性别为空才会写入，重复提交不会覆盖已有值
  const ok = await setGenderIfEmpty(request, username, gender);
  if (!ok) {
    // 已经设置过了，直接放行
    return redirect("/discover");
  }

  return redirect("/discover");
};

export const get: APIRoute = ({ redirect }) => {
  return redirect("/complete-profile");
};
