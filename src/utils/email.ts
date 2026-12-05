// 邮箱统一规范化：去空格 + 转小写
// 所有接收用户输入邮箱的地方都必须过这个函数，
// 保证入库、查重、发信用的都是同一个形态。
export function normalizeEmail(input: unknown): string {
  return String(input ?? "").trim().toLowerCase();
}

// 规范化后是否像一个合法邮箱（只做最基础的形态校验，不追求 RFC 全量）
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
