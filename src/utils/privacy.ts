import { maskSensitive } from "./filter";

export interface PrivacySettings {
  privacy_location: number;
  privacy_bio: number;
  privacy_interests: number;
  privacy_birthdate: number;
}

export function processPrivacy(
  data: any, 
  privacy: any, 
  viewerUsername: string | null, 
  targetUsername: string,
  isMatched: boolean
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

  // 3. 出生日期特殊处理：年份强制可见，完整月日看权限
  if (result.birthdate) {
    result.birth_year = result.birthdate.substring(0, 4);
    if (!canSee(privacy.privacy_birthdate)) {
      result.birthdate = null; // 隐藏月日，只保留前面的 birth_year
    }
  }

  // 4. 敏感词处理（昵称强制公开，所以也要过一遍敏感词）
  if (result.nickname) result.nickname = maskSensitive(result.nickname);
  if (result.location) result.location = maskSensitive(result.location);
  if (result.bio) result.bio = maskSensitive(result.bio);
  if (result.interests) result.interests = maskSensitive(result.interests);

  // 5. 展示名称：强制优先显示昵称，如果没有填昵称，直接显示用户名
  result.display_name = result.nickname || targetUsername;

  return result;
}