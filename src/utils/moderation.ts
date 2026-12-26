// 头像内容审核：两层串联。
// 第一层：Workers AI 内置的 resnet-50 通用图像分类（现有标签兜底）。
// 第二层：专用 NSFW 分类器，通过 HTTP 接入（自托管 HF 推理端点 / 第三方审核 API 等）；
//         未配置 NSFW_API_ENDPOINT 时跳过第二层，仅靠 resnet-50 兜底。
// 审核服务异常时 fail-closed：不放行。

export interface ModerationEnv {
  AI: Ai;
  NSFW_API_ENDPOINT?: string;
  NSFW_API_KEY?: string;
  NSFW_THRESHOLD?: string;
}

export type ModerationSource = "resnet50" | "nsfw_api";

export interface ModerationResult {
  blocked: boolean;
  source: ModerationSource;
  label: string | null;
  score: number | null;
  // ok 通过；resnet50_label 通用标签命中；nsfw_score 专用模型命中；model_error 审核服务异常
  reason: "ok" | "resnet50_label" | "nsfw_score" | "model_error";
}

// resnet-50 里需要拦截的敏感标签（ImageNet 类别）
const RESNET50_BLOCKED = [
  "bikini",
  "brassiere",
  "cleavage",
  "negligee",
  "maillot",
  "swimming trunks",
];
const RESNET50_THRESHOLD = 0.7;

function nsfwThreshold(env: ModerationEnv): number {
  const n = Number(env.NSFW_THRESHOLD);
  return Number.isFinite(n) && n > 0 && n <= 1 ? n : 0.7;
}

/** 从 HF 风格返回（数组 [{label,score}] 或 {probabilities:{nsfw}}）里提取 nsfw 分数 */
function extractNsfwScore(json: unknown): number | null {
  if (Array.isArray(json)) {
    if (!json.length) return null;
    const hit = json.find(
      (x: any) => typeof x?.label === "string" && /nsfw/i.test(x.label)
    );
    if (hit && typeof hit.score === "number") return hit.score;
    const top = json[0];
    return typeof top?.score === "number" ? top.score : null;
  }
  if (json && typeof json === "object") {
    const j = json as Record<string, any>;
    const score = j.nsfw ?? j.probabilities?.nsfw ?? j.score;
    if (typeof score === "number") {
      // 显式 label 不是 nsfw 时，不把分数当成 nsfw 命中
      if (typeof j.label === "string" && !/nsfw/i.test(j.label)) return null;
      return score;
    }
  }
  return null;
}

export async function moderateImage(
  env: ModerationEnv,
  bytes: Uint8Array,
  contentType: string
): Promise<ModerationResult> {
  // 第一层：resnet-50 通用标签
  let resnetHit: { label: string; score: number } | null = null;
  try {
    const aiResponse = (await env.AI.run("@cf/microsoft/resnet-50", {
      image: Array.from(bytes),
    })) as { label: string; score: number }[];
    resnetHit =
      aiResponse?.find(
        (p) =>
          RESNET50_BLOCKED.includes(p.label.toLowerCase()) &&
          p.score > RESNET50_THRESHOLD
      ) ?? null;
  } catch (err) {
    console.error("resnet-50 审核失败:", err);
    return { blocked: true, source: "resnet50", label: null, score: null, reason: "model_error" };
  }

  if (resnetHit) {
    return {
      blocked: true,
      source: "resnet50",
      label: resnetHit.label,
      score: resnetHit.score,
      reason: "resnet50_label",
    };
  }

  // 第二层：专用 NSFW 分类器（未配置地址则跳过）
  const endpoint = env.NSFW_API_ENDPOINT;
  if (!endpoint) {
    return { blocked: false, source: "resnet50", label: null, score: null, reason: "ok" };
  }

  try {
    const headers: Record<string, string> = { "Content-Type": contentType };
    if (env.NSFW_API_KEY) headers.Authorization = `Bearer ${env.NSFW_API_KEY}`;

    const res = await fetch(endpoint, { method: "POST", headers, body: bytes });
    if (!res.ok) throw new Error(`NSFW endpoint HTTP ${res.status}`);

    const json = await res.json();
    const score = extractNsfwScore(json);
    if (score === null) throw new Error("NSFW endpoint 返回格式无法识别");

    const threshold = nsfwThreshold(env);
    if (score >= threshold) {
      return { blocked: true, source: "nsfw_api", label: "nsfw", score, reason: "nsfw_score" };
    }
    return { blocked: false, source: "nsfw_api", label: "normal", score, reason: "ok" };
  } catch (err) {
    console.error("专用 NSFW 审核失败:", err);
    // 已配置专用模型但服务异常：fail-closed
    return { blocked: true, source: "nsfw_api", label: null, score: null, reason: "model_error" };
  }
}
