import { maskSensitive } from "./filter";

export interface PrivacySettings {
  privacy_nickname: number;
  privacy_location: number;
  privacy_bio: number;
  privacy_interests: number;
  privacy_avatar: number;
  privacy_birthdate: number;
}

export function processPrivacy(
  data: any, 
  privacy: PrivacySettings, 
  viewerUsername: string | null, 
  targetUsername: string,
  isMatched: boolean
) {
  const isMe = viewerUsername === targetUsername;
  const result = { ...data };

  const canSee = (level: number) => {
    if (isMe) return true;
    if (level === 0) return true;
    if (level === 1) return false;
    if (level === 2) return isMatched;
    return false;
  };

  if (!canSee(privacy.privacy_nickname)) result.nickname = null;
  if (!canSee(privacy.privacy_location)) result.location = null;
  if (!canSee(privacy.privacy_bio)) result.bio = null;
  if (!canSee(privacy.privacy_interests)) result.interests = null;
  if (!canSee(privacy.privacy_avatar)) result.avatar_url = null;

  // 出生日期特殊处理：年份强制可见，完整日期看权限
  if (result.birthdate) {
    result.birth_year = result.birthdate.substring(0, 4);
    if (!canSee(privacy.privacy_birthdate)) {
      result.birthdate = null; // 隐藏完整日期
    }
  }

  // 敏感词处理
  if (result.nickname) result.nickname = maskSensitive(result.nickname);
  if (result.location) result.location = maskSensitive(result.location);
  if (result.bio) result.bio = maskSensitive(result.bio);
  if (result.interests) result.interests = maskSensitive(result.interests);

  result.display_name = result.nickname || (isMe ? targetUsername : "神秘用户");

  return result;
}