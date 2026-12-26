import { maskSensitive } from "./filter";
import { normalizeWeiboUrl } from "./weibo";

export function processPrivacy(
  data: any,
  privacy: any,
  viewerUsername: string | null,
  targetUsername: string,
  isMatched: boolean,
  words: string[] = []
) {
  const isMe = viewerUsername === targetUsername;
  const result = { ...data };

  const canSee = (level: number | undefined) => {
    if (isMe) return true;
    if (level === undefined || level === 0) return true; // 0 或 未设置 默认公开
    if (level === 1) return false;
    if (level === 2) return isMatched;
    return true;
  };

  // 1. 强制公开字段：username, nickname, avatar_url, gender 
  // （这里不做任何隐藏处理，直接保留原值）

  // 2. 其他字段根据隐私设置判断
  if (!canSee(privacy.privacy_location)) result.location = null;
  if (!canSee(privacy.privacy_bio)) result.bio = null;
  if (!canSee(privacy.privacy_interests)) result.interests = null;

  // 3. 第三方账号昵称脱敏
  if (!canSee(privacy.privacy_wechat)) result.wechat_name = null;
  if (!canSee(privacy.privacy_weibo)) result.weibo_name = null;
  if (!canSee(privacy.privacy_qq)) result.qq_name = null;

  // 3.1 微博主页链接：同样受 privacy_weibo 控制
  result.weibo_url = null;
  try {
    const rawOauth = (data as any)?.oauth_profile;
    const parsed = rawOauth ? JSON.parse(rawOauth) : null;
    const url = parsed?.weibo?.url;
    if (url && canSee(privacy.privacy_weibo)) result.weibo_url = normalizeWeiboUrl(String(url));
  } catch {
    result.weibo_url = null;
  }
  // 整个 oauth_profile 不能带到页面上（里面还有简介、所在地、头像地址）
  delete (result as any).oauth_profile;

  // 4. 出生日期特殊处理：年份强制可见，完整月日看权限
  if (result.birthdate) {
    result.birth_year = result.birthdate.substring(0, 4);
    if (!canSee(privacy.privacy_birthdate)) {
      result.birthdate = null; // 隐藏月日，只保留前面的 birth_year
    }
  }

  // 5. 敏感词处理
  if (result.nickname) result.nickname = maskSensitive(result.nickname, words);
  if (result.location) result.location = maskSensitive(result.location, words);
  if (result.bio) result.bio = maskSensitive(result.bio, words);
  if (result.interests) result.interests = maskSensitive(result.interests, words);

  if (result.wechat_name) result.wechat_name = maskSensitive(result.wechat_name, words);
  if (result.weibo_name) result.weibo_name = maskSensitive(result.weibo_name, words);
  if (result.qq_name) result.qq_name = maskSensitive(result.qq_name, words);

  // 6. 展示名称：强制优先显示昵称，如果没有填昵称，直接显示用户名
  result.display_name = result.nickname || targetUsername;

  return result;
}