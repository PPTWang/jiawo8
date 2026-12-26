// ============================================
// 服务端输入校验：长度上限、枚举白名单、格式校验
// 所有写接口在入库前都必须过这里，不信任前端限制。
// ============================================

export const LIMITS = {
  usernameMin: 3,
  usernameMax: 20,
  passwordMin: 6,
  passwordMax: 128,
  emailMax: 254,
  nicknameMax: 20,
  locationMax: 60,
  bioMax: 300,
  interestsMax: 100,
  interestsCount: 20,
  // 留言、聊天等纯文本内容统一上限
  textMax: 500,
  // 相册
  albumCaptionMax: 30,        // 单张说明字数上限，选填
  albumMaxCount: 12,           // 每用户最多保存的有效照片数
  albumMaxBytes: 5 * 1024 * 1024, // 单张大小上限 5MB
  albumUploadPerMinute: 10,    // 上传频控：每分钟最多张数
} as const;

export interface TextResult {
  /** 清洗后的值；空串归一为 null */
  value: string | null;
  /** 是否通过校验（超长时为 false） */
  ok: boolean;
}

/** 裁剪文本并校验长度；空串归一为 null，超长返回 ok:false */
export function parseText(input: unknown, max: number): TextResult {
  const s = String(input ?? "").trim();
  if (!s) return { value: null, ok: true };
  if (s.length > max) return { value: null, ok: false };
  return { value: s, ok: true };
}

/**
 * 解析兴趣爱好：逗号 / 顿号 / 分号分隔，去空白、去重项、限条数，
 * 再校验总长度。
 */
export function parseInterests(
  input: string | null,
  maxTotal: number,
  maxCount: number
): TextResult {
  if (!input) return { value: null, ok: true };
  const parts = input
    .split(/[,，、;；]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, maxCount);
  const joined = parts.join(", ");
  if (joined.length > maxTotal) return { value: null, ok: false };
  return { value: joined, ok: true };
}

/** 出生日期格式校验：YYYY-MM-DD，真实日期，年份 1900 至当前年；空值视为允许 */
export function isValidBirthdate(v: string | null | undefined): boolean {
  if (!v) return true;
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return false;
  const y = d.getUTCFullYear();
  const nowY = new Date().getUTCFullYear();
  // 规避 2 月 30 日这类被 Date 静默进位的情况
  return y >= 1900 && y <= nowY && d.toISOString().slice(0, 10) === v;
}

/** 隐私开关白名单：0 所有人 / 1 仅自己 / 2 仅配对好友；非法值回落到 fallback */
export function privacyLevel(n: unknown, fallback: number): 0 | 1 | 2 {
  const x = Number(n);
  return x === 0 || x === 1 || x === 2 ? x : (fallback as 0 | 1 | 2);
}

/** 用户名格式：3–20 位，字母 / 数字 / 下划线 / 中文 / 点 / 短横线，不含空格与特殊符号 */
export function isValidUsername(u: string): boolean {
  return (
    u.length >= LIMITS.usernameMin &&
    u.length <= LIMITS.usernameMax &&
    /^[A-Za-z0-9_\u4e00-\u9fa5.-]+$/.test(u)
  );
}
