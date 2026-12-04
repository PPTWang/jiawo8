import { maskSensitive } from "./filter";

export interface PrivacySettings {
  privacy_location: number;
  privacy_bio: number;
  privacy_interests: number;
  privacy_birthdate: number;
}

export function processPrivacy(
  data: any, 
  privacy: any, // 接收完整的 profile
  viewerUsername: string | null, 
  targetUsername: string,
  isMatched: boolean
) {
  const isMe = viewerUsername === targetUsername;
  const result = { ...data };

  const canSee = (level: number | undefined) => {
    if (isMe) return true;
    if (level === undefined || level === 0) return true; // 0 或 undefined 默认公开
    if (level === 1) return false;
    if (level === 2) return isMatched;
    return true;
  };

  // 1. 头像和昵称强制公开（直接保留，不做隐藏处理）
  // 注意：这里不需要判断 canSee，保留原值即可

  // 2. 其他字段根据隐私设置判断
  if (!canSee(privacy.privacy_location)) result.location = null;
  if (!canSee(privacy.privacy_bio)) result.bio = null;
  if (!canSee(privacy.privacy_interests)) result.interests = null;

  // 3. 生日特殊处理：年份强制可见，完整日期看权限
  if (result.birthdate) {
    result.birth_year = result.birthdate.substring(0, 4);
    if (!canSee(privacy.privacy_birthdate)) {
      result.birthdate = null;
    }
  }

  // 4. 敏感词处理
  if (result.nickname) result.nickname = maskSensitive(result.nickname);
  if (result.location) result.location = maskSensitive(result.location);
  if (result.bio) result.bio = maskSensitive(result.bio);
  if (result.interests) result.interests = maskSensitive(result.interests);

  result.display_name = result.nickname || (isMe ? targetUsername : "神秘用户");

  return result;
}