import { getRuntime } from "@astrojs/cloudflare/runtime";
import type { D1Database } from "@cloudflare/workers-types";

export async function setNonce(request: Request): Promise<string> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const nonce = crypto.randomUUID();
  const expirationTimestamp = Date.now() + 60 * 1000; // Current timestamp + 1 minute
  await SITE_DB.prepare(
    "INSERT INTO nonces (nonce, expiration_timestamp) VALUES (?1, ?2)"
  )
    .bind(nonce, expirationTimestamp)
    .run();
  return nonce;
}

export async function getNonce(
  request: Request,
  nonce: string
): Promise<string> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const expirationTimestamp = Date.now(); // Current timestamp
  const stmt = SITE_DB.prepare(
    "SELECT nonce FROM nonces WHERE nonce = ?1 AND expiration_timestamp > ?2"
  ).bind(nonce, expirationTimestamp);
  const foundNonce: string = await stmt.first("nonce");
  await SITE_DB.prepare("DELETE FROM nonces WHERE nonce = ?1")
    .bind(nonce)
    .run();
  return foundNonce;
}

// ============================================
// 敏感词（数据库词表，后台批量增减）
// ============================================

// 隔离实例内短缓存，避免每次渲染都读 D1；增删后立即失效
let sensitiveCache: { words: string[]; at: number } | null = null;
const SENSITIVE_CACHE_TTL = 60 * 1000;

export async function getSensitiveWords(request: Request): Promise<string[]> {
  if (sensitiveCache && Date.now() - sensitiveCache.at < SENSITIVE_CACHE_TTL) {
    return sensitiveCache.words;
  }
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const result = await SITE_DB.prepare(
    "SELECT word FROM sensitive_words ORDER BY id ASC"
  ).all<{ word: string }>();
  const words = (result.results || []).map((r) => r.word).filter(Boolean);
  sensitiveCache = { words, at: Date.now() };
  return words;
}

// 批量新增；自动去重、去空白，已存在的忽略
export async function addSensitiveWords(
  request: Request,
  rawWords: string[]
): Promise<{ added: number; skipped: number }> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const cleaned = [...new Set(rawWords.map((w) => w.trim()).filter(Boolean))];
  let added = 0;
  let skipped = 0;
  for (const word of cleaned) {
    try {
      await SITE_DB.prepare(
        "INSERT OR IGNORE INTO sensitive_words (word) VALUES (?1)"
      )
        .bind(word)
        .run();
      added++;
    } catch {
      skipped++;
    }
  }
  sensitiveCache = null;
  return { added, skipped };
}

// 按 id 批量删除
export async function deleteSensitiveWords(
  request: Request,
  ids: number[]
): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  for (const id of ids) {
    await SITE_DB.prepare("DELETE FROM sensitive_words WHERE id = ?1")
      .bind(id)
      .run();
  }
  sensitiveCache = null;
}


export async function getUser(
  request: Request,
  cred_id: string
): Promise<string> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
    SELECT username
    FROM users
    JOIN creds ON creds.user_id = users.id
    WHERE json_extract(creds.cred, '$.id') = ?1;`;
  const stmt = SITE_DB.prepare(query).bind(cred_id);
  const username: string = await stmt.first("username");
  return username;
}


export async function userFromSession(
  request: Request,
  sid: string | undefined
): Promise<string | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  if (!sid) {
    return null;
  }
  const query = `
    SELECT username FROM sessions
    JOIN users ON sessions.user_id = users.id
    WHERE session_id = ?1 AND expires_at > DATETIME('now')
    `;
  const stmt = SITE_DB.prepare(query).bind(sid);
  const username: string = await stmt.first("username");
  return username;
}

export async function logout(
  request: Request,
  sid: string | undefined
): Promise<void> {
  if (!sid) {
    return; // no user was logged in anyway. Can happen if the client clears cookies.
  }
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
    DELETE FROM sessions
    WHERE session_id = ?1;
    `;
  await SITE_DB.prepare(query).bind(sid).run();
  return;
}

export async function getNotes(request: Request): Promise<string[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
    SELECT * FROM notes
    ORDER BY created_at DESC`;
  const stmt = SITE_DB.prepare(query);
  const result = await stmt.all();
  if (!result.success) {
    return [];
  }
  if (!result.results) {
    return [];
  }
  let notes: string[] = [];
  result.results.forEach(function (row) {
    // @ts-ignore
    notes.push(row.content);
  });
  return notes;
}

export async function getMessages(request: Request): Promise<any[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
    SELECT * FROM messages
    ORDER BY time_created DESC`;
  const stmt = SITE_DB.prepare(query);
  const result = await stmt.all();
  if (!result.success) {
    return [];
  }
  if (!result.results) {
    return [];
  }
  return result.results;
}

export async function getFeaturedPosts(request: Request): Promise<any[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
    SELECT * FROM featured_posts
    ORDER BY created_at DESC`;
  const stmt = SITE_DB.prepare(query);
  const result = await stmt.all();
  if (!result.success) {
    return [];
  }
  if (!result.results) {
    return [];
  }
  return result.results;
}

// 在 src/db.ts 中替换/新增以下函数

// 新增：创建普通密码用户
export async function createUser(
  request: Request,
  username: string,
  passwordHash: string,
  email: string | null = null, // 增加 email 参数
  gender: string | null = null // 新增：注册时确定的性别，之后不再改变
): Promise<number> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  
  // 修改 SQL 语句，插入 email，并默认未验证
  const result = await SITE_DB.prepare(
    "INSERT INTO users (username, password_hash, email, email_verified, is_active, gender) VALUES (?1, ?2, ?3, 0, 0, ?4) RETURNING id"
  ).bind(username, passwordHash, email, gender).first<{ id: number }>();
  
  if (!result) throw new Error("Failed to create user");
  return result.id;
}

// 替换：创建会话（改为直接传入 userId，而不是通过 cred_id 查询）
export async function createSession(
  request: Request,
  userId: number
): Promise<string> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const sid = crypto.randomUUID();
  await SITE_DB.prepare(
    "INSERT INTO sessions (session_id, user_id, expires_at) VALUES (?1, ?2, DATETIME('now', '+24 hours'))"
  ).bind(sid, userId).run();
  return sid;
}

// ============================================
// 交友资料相关（新增）
// ============================================

export interface UserProfile {
  id: number;
  // ... 前面的字段保持不变
  privacy_nickname: number;
  privacy_location: number;
  privacy_bio: number;
  privacy_interests: number;
  privacy_avatar: number;
  privacy_birthdate: number; // 新增
  wechat_name: string | null;
  weibo_name: string | null;
  qq_name: string | null;
  privacy_wechat: number;
  privacy_weibo: number;
  privacy_qq: number;
  privacy_album: number;
  oauth_profile: string | null; // 第三方资料 JSON：{ weibo: {...}, qq: {...} }
}

export async function getProfile(
  request: Request,
  username: string
): Promise<UserProfile | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
  SELECT id, username, nickname, gender, birthdate, location,
         bio, interests, avatar_url, is_active, last_seen, created_at,
         privacy_nickname, privacy_location, privacy_bio, privacy_interests, privacy_avatar, privacy_birthdate,
         wechat_name, weibo_name, qq_name,
         privacy_wechat, privacy_weibo, privacy_qq, privacy_album,
         oauth_profile
  FROM users
  WHERE username = ?1`;
  const stmt = SITE_DB.prepare(query).bind(username);
  const row = await stmt.first<UserProfile>();
  return row ?? null;
}

export async function updateProfile(
  request: Request,
  username: string,
  data: {
    nickname: string | null;
    gender: string | null;
    birthdate: string | null;
    location: string | null;
    bio: string | null;
    interests: string | null;
    privacy_nickname: number;
    privacy_location: number;
    privacy_bio: number;
    privacy_interests: number;
    privacy_avatar: number;
    privacy_birthdate: number; // 新增
    privacy_wechat: number;
    privacy_weibo: number;
    privacy_qq: number;
    privacy_album: number;
  }
): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
    UPDATE users
    SET nickname = ?1,
        gender = ?2,
        birthdate = ?3,
        location = ?4,
        bio = ?5,
        interests = ?6,
        privacy_nickname = ?7,
        privacy_location = ?8,
        privacy_bio = ?9,
        privacy_interests = ?10,
        privacy_avatar = ?11,
        privacy_birthdate = ?12,
        privacy_wechat = ?13,
        privacy_weibo = ?14,
        privacy_qq = ?15,
        privacy_album = ?16,
        last_seen = DATETIME('now')
    WHERE username = ?17`;
  await SITE_DB.prepare(query)
    .bind(
      data.nickname, data.gender, data.birthdate, data.location, data.bio, data.interests,
      data.privacy_nickname, data.privacy_location, data.privacy_bio, data.privacy_interests, data.privacy_avatar, data.privacy_birthdate,
      data.privacy_wechat, data.privacy_weibo, data.privacy_qq, data.privacy_album,
      username
    )
    .run();
}

// ============================================
// 发现与匹配逻辑
// ============================================

export interface DiscoverUser {
  id: number;
  username: string;
  nickname: string | null;
  bio: string | null;
  interests: string | null;
  location: string | null;
  birthdate: string | null;
  avatar_url: string | null;
}

export async function getDiscoverableUser(
  request: Request,
  currentUsername: string
): Promise<DiscoverUser | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
    SELECT u.id, u.username, u.nickname, u.bio, u.interests, u.location, u.birthdate,
      COALESCE(
        NULLIF(u.avatar_url, ''),
        NULLIF(CASE WHEN json_valid(u.oauth_profile) THEN json_extract(u.oauth_profile, '$.weibo.avatar') END, ''),
        NULLIF(CASE WHEN json_valid(u.oauth_profile) THEN json_extract(u.oauth_profile, '$.qq.avatar') END, '')
      ) AS avatar_url
    FROM users u
    WHERE u.username != ?1
      AND u.id NOT IN (
        SELECT l.target_user_id FROM likes l
        WHERE l.user_id = (SELECT id FROM users WHERE username = ?1)
      )
      AND u.is_active = 1 
      AND u.email_verified = 1
    ORDER BY RANDOM()
    LIMIT 1;
  `;
  const stmt = SITE_DB.prepare(query).bind(currentUsername);
  const row = await stmt.first<DiscoverUser>();
  return row ?? null;
}

export async function recordAction(
  request: Request,
  currentUsername: string,
  targetUserId: number,
  action: "like" | "pass"
): Promise<{ matched: boolean }> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  // 获取当前用户 ID
  const currentRow = await SITE_DB.prepare("SELECT id FROM users WHERE username = ?1").bind(currentUsername).first<{ id: number }>();
  if (!currentRow) throw new Error("Current user not found");
  const currentId = currentRow.id;

  // 目标必须是正整数、真实存在，且不能给自己点赞 / 跳过
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    throw new Error("Invalid target user");
  }
  const targetRow = await SITE_DB.prepare("SELECT id FROM users WHERE id = ?1").bind(targetUserId).first<{ id: number }>();
  if (!targetRow) throw new Error("Target user not found");
  if (targetRow.id === currentId) throw new Error("Cannot action yourself");

  // 插入操作记录
  await SITE_DB.prepare(
    "INSERT OR IGNORE INTO likes (user_id, target_user_id, action) VALUES (?1, ?2, ?3)"
  ).bind(currentId, targetUserId, action).run();

  let matched = false;

  // 如果是喜欢，检查是否互相喜欢
  if (action === "like") {
    const checkLike = await SITE_DB.prepare(
      "SELECT id FROM likes WHERE user_id = ?1 AND target_user_id = ?2 AND action = 'like'"
    ).bind(targetUserId, currentId).first();

    if (checkLike) {
      const a = Math.min(currentId, targetUserId);
      const b = Math.max(currentId, targetUserId);
      await SITE_DB.prepare(
        "INSERT OR IGNORE INTO matches (user_a, user_b) VALUES (?1, ?2)"
      ).bind(a, b).run();
      matched = true;
    }
  }

  return { matched };
}

// ============================================
// 获取匹配列表
// ============================================

export interface MatchedUser {
  match_id: number;
  user_id: number;
  username: string;
  nickname: string | null;
  avatar_url: string | null;
  location: string | null;
  bio: string | null;
  matched_at: string;
}

export async function getMatches(
  request: Request,
  currentUsername: string
): Promise<MatchedUser[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  
  // 这个查询逻辑是：找出当前用户的 ID，然后在 matches 表里找对方，再 JOIN users 表拿对方资料
  const query = `
    SELECT 
      m.id AS match_id,
      u.id AS user_id,
      u.username,
      u.nickname,
      COALESCE(
        NULLIF(u.avatar_url, ''),
        NULLIF(CASE WHEN json_valid(u.oauth_profile) THEN json_extract(u.oauth_profile, '$.weibo.avatar') END, ''),
        NULLIF(CASE WHEN json_valid(u.oauth_profile) THEN json_extract(u.oauth_profile, '$.qq.avatar') END, '')
      ) AS avatar_url,
      u.location,
      u.bio,
      m.created_at AS matched_at
    FROM matches m
    JOIN users u ON (
      CASE 
        WHEN m.user_a = (SELECT id FROM users WHERE username = ?1) THEN u.id = m.user_b
        ELSE u.id = m.user_a
      END
    )
    WHERE m.user_a = (SELECT id FROM users WHERE username = ?1)
       OR m.user_b = (SELECT id FROM users WHERE username = ?1)
    ORDER BY m.created_at DESC;
  `;
  
  const stmt = SITE_DB.prepare(query).bind(currentUsername);
  const result = await stmt.all<MatchedUser>();
  
  return result.results || [];
}

// ============================================
// 留言板（聊天）逻辑
// ============================================

export interface ChatMessage {
  id: number;
  sender_id: number;
  content: string;
  created_at: string;
  sender_name: string;
}

// 验证当前用户是否有权访问该 match_id，并返回对方的基本信息
export async function getMatchDetails(
  request: Request,
  matchId: number,
  currentUsername: string
): Promise<{ other_user_id: number; other_username: string } | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  const query = `
    SELECT 
      u.id AS other_user_id, 
      u.username AS other_username
    FROM matches m
    JOIN users u ON (
      CASE 
        WHEN m.user_a = (SELECT id FROM users WHERE username = ?1) THEN u.id = m.user_b
        ELSE u.id = m.user_a
      END
    )
    WHERE m.id = ?2
      AND (m.user_a = (SELECT id FROM users WHERE username = ?1) OR m.user_b = (SELECT id FROM users WHERE username = ?1));
  `;
  const stmt = SITE_DB.prepare(query).bind(currentUsername, matchId);
  return await stmt.first<{ other_user_id: number; other_username: string }>();
}

// 获取历史留言
export async function getChatMessages(
  request: Request,
  matchId: number
): Promise<ChatMessage[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  const query = `
    SELECT 
      cm.id, 
      cm.sender_id, 
      cm.content, 
      cm.created_at,
      u.username AS sender_name
    FROM chat_messages cm
    JOIN users u ON cm.sender_id = u.id
    WHERE cm.match_id = ?1 AND cm.deleted_at IS NULL
    ORDER BY cm.created_at ASC;
  `;
  const stmt = SITE_DB.prepare(query).bind(matchId);
  const result = await stmt.all<ChatMessage>();
  return result.results || [];
}

// 发送留言
export async function sendChatMessage(
  request: Request,
  matchId: number,
  senderId: number,
  content: string
): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  await SITE_DB.prepare(
    "INSERT INTO chat_messages (match_id, sender_id, content) VALUES (?1, ?2, ?3)"
  ).bind(matchId, senderId, content).run();
}

// ============================================
// 获取最新注册用户
// ============================================

export async function getLatestUsers(
  request: Request,
  currentUsername?: string | null
): Promise<DiscoverUser[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  // 首页卡片只展示头像 / 昵称 / 所在地 / 简介，不读取兴趣、生日等未展示列
  let query = `
    SELECT id, username, nickname, bio, location, avatar_url
    FROM users
    WHERE is_active = 1 AND email_verified = 1
  `;

  let stmt;
  if (currentUsername) {
    // 排除自己，只取最新的 6 个
    query += ` AND username != ?1 ORDER BY created_at DESC LIMIT 6`;
    stmt = SITE_DB.prepare(query).bind(currentUsername);
  } else {
    query += ` ORDER BY created_at DESC LIMIT 6`;
    stmt = SITE_DB.prepare(query);
  }

  const result = await stmt.all<DiscoverUser>();
  return result.results || [];
}

// ============================================
// 获取他人公开资料与配对关系检查
// ============================================

export interface PublicProfile {
  id: number;
  username: string;
  nickname: string | null;
  gender: string | null;
  birthdate: string | null;
  location: string | null;
  bio: string | null;
  interests: string | null;
  avatar_url: string | null;
  created_at: string;
  privacy_nickname: number;
  privacy_location: number;
  privacy_bio: number;
  privacy_interests: number;
  privacy_avatar: number;
  privacy_birthdate: number;
  wechat_name: string | null;
  weibo_name: string | null;
  qq_name: string | null;
  privacy_wechat: number;
  privacy_weibo: number;
  privacy_qq: number;
  privacy_album: number;
  oauth_profile: string | null;
}

// 根据用户名获取公开资料（不包含密码等敏感信息）
export async function getPublicProfile(
  request: Request,
  targetUsername: string
): Promise<PublicProfile | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  
  const query = `
    SELECT id, username, nickname, gender, birthdate, location, bio, interests, avatar_url, created_at,
           privacy_nickname, privacy_location, privacy_bio, privacy_interests, privacy_avatar, privacy_birthdate,
           wechat_name, weibo_name, qq_name,
           privacy_wechat, privacy_weibo, privacy_qq, privacy_album,
           oauth_profile
    FROM users
    WHERE username = ?1 AND is_active = 1
  `;
  const stmt = SITE_DB.prepare(query).bind(targetUsername);
  return await stmt.first<PublicProfile>();
}

// 检查当前用户与目标用户是否已配对，如果配对返回 match_id
export async function checkMatchStatus(
  request: Request,
  currentUsername: string,
  targetUserId: number
): Promise<number | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  
  const query = `
    SELECT m.id AS match_id
    FROM matches m
    WHERE (m.user_a = (SELECT id FROM users WHERE username = ?1) AND m.user_b = ?2)
       OR (m.user_b = (SELECT id FROM users WHERE username = ?1) AND m.user_a = ?2)
  `;
  const stmt = SITE_DB.prepare(query).bind(currentUsername, targetUserId);
  const result = await stmt.first<{ match_id: number }>();
  return result ? result.match_id : null;
}

// ============================================
// 获取精选留言
// ============================================
export interface FeaturedMessage {
  id: number;
  nickname: string;
  message: string;
  time_created: string;
}

export async function getFeaturedMessages(request: Request): Promise<FeaturedMessage[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `
    SELECT message_id as id, nickname, message, time_created 
    FROM messages 
    WHERE is_featured = 1 
    ORDER BY time_created DESC 
    LIMIT 20
  `;
  const result = await SITE_DB.prepare(query).all<FeaturedMessage>();
  return result.results || [];
}

// ============================================
// 管理员统计数据
// ============================================
export async function getAdminStats(request: Request) {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  const usersCount = await SITE_DB.prepare("SELECT COUNT(*) as count FROM users").first<{ count: number }>();
  const matchesCount = await SITE_DB.prepare("SELECT COUNT(*) as count FROM matches").first<{ count: number }>();
  const messagesCount = await SITE_DB.prepare("SELECT COUNT(*) as count FROM messages").first<{ count: number }>();

  return {
    users: usersCount?.count || 0,
    matches: matchesCount?.count || 0,
    messages: messagesCount?.count || 0,
  };
}

// 设置验证令牌
export async function setVerificationToken(
  request: Request,
  userId: number,
  token: string
): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  await SITE_DB.prepare(
    "UPDATE users SET verification_token = ?1, token_expires_at = DATETIME('now', '+24 hours') WHERE id = ?2"
  ).bind(token, userId).run();
}

// 通过令牌验证邮箱
export async function verifyEmailByToken(
  request: Request,
  token: string
): Promise<boolean> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  
  // 使用 DATETIME('now') 确保与 token_expires_at 的存储格式和时区一致
  const user = await SITE_DB.prepare(
    "SELECT id FROM users WHERE verification_token = ?1 AND token_expires_at > DATETIME('now')"
  ).bind(token).first<{ id: number }>();

  if (!user) return false;

  await SITE_DB.prepare(
    "UPDATE users SET email_verified = 1, is_active = 1, verification_token = NULL WHERE id = ?1"
  ).bind(user.id).run();
  return true;
}

// 修改 getUserByUsername，使其在验证前也能查到（供登录判断）
export async function getUserByUsername(
  request: Request,
  username: string
): Promise<{ id: number; username: string; password_hash: string | null; email_verified: number } | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `SELECT id, username, password_hash, email_verified FROM users WHERE username = ?1`;
  return await SITE_DB.prepare(query).bind(username).first();
}

// 替换原有的 getUserByEmail
export async function getUserByEmail(
  request: Request,
  email: string
): Promise<{ id: number; username: string; email: string; email_verified: number; last_verification_sent_at: string | null } | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const query = `SELECT id, username, email, email_verified, last_verification_sent_at FROM users WHERE email = ?1`;
  return await SITE_DB.prepare(query).bind(email).first();
}

// ============================================
// 密码重置与修改逻辑
// ============================================

// 设置重置密码的 Token
export async function setResetToken(request: Request, email: string, token: string): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  await SITE_DB.prepare(
    "UPDATE users SET reset_token = ?1, reset_expires_at = DATETIME('now', '+1 hour') WHERE email = ?2"
  ).bind(token, email).run();
}

// 通过 Token 查找用户
export async function getUserByResetToken(request: Request, token: string): Promise<{ id: number } | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  return await SITE_DB.prepare(
    "SELECT id FROM users WHERE reset_token = ?1 AND reset_expires_at > DATETIME('now')"
  ).bind(token).first<{ id: number }>();
}

// 更新用户密码（并清空 Token 和可能存在的锁定状态）
export async function updateUserPassword(request: Request, userId: number, newHash: string): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  await SITE_DB.prepare(
    "UPDATE users SET password_hash = ?1, reset_token = NULL WHERE id = ?2"
  ).bind(newHash, userId).run();
}

// 追加到 src/db.ts 末尾
// ============================================
// 重置密码频控
// ============================================

export async function getUserOAuths(request: Request, username: string) {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const result = await SITE_DB.prepare(
    "SELECT provider FROM oauth_accounts WHERE user_id = (SELECT id FROM users WHERE username = ?1)"
  ).bind(username).all();
  return result.results?.map((r: any) => r.provider) || [];
}




// ============================================
// 第三方注册补全性别（方案 A）
// ============================================

// 只取性别，用于中间件拦截判断（比 getProfile 轻得多）
export async function getUserGender(
  request: Request,
  username: string
): Promise<string | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const row = await SITE_DB.prepare(
    "SELECT gender FROM users WHERE username = ?1"
  ).bind(username).first<{ gender: string | null }>();
  return row?.gender ?? null;
}

// 补写性别：仅当当前为空时才写入，保证"一经设置不可修改"
export async function setGenderIfEmpty(
  request: Request,
  username: string,
  gender: "male" | "female"
): Promise<boolean> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const res = await SITE_DB.prepare(
    "UPDATE users SET gender = ?1 WHERE username = ?2 AND (gender IS NULL OR gender = '')"
  ).bind(gender, username).run();
  return (res.meta?.changes ?? 0) > 0;
}


// ============================================
// 第三方推广页：最新绑定某平台的成员
// ============================================

export interface OAuthMember {
  id: number;
  username: string;
  nickname: string | null;
  location: string | null;
  bio: string | null;
  avatar_url: string | null;
  bound_at: string;
}

// 按 oauth_accounts.created_at 倒序取最近绑定该平台的成员
// 解绑会删除 oauth_accounts 里对应的行，所以这里的结果始终是"当前仍绑定"的人
export async function getLatestOAuthMembers(
  request: Request,
  provider: "weibo" | "qq",
  limit = 10
): Promise<OAuthMember[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const result = await SITE_DB.prepare(`
    SELECT u.id, u.username, u.nickname, u.location, u.bio, u.avatar_url,
           a.created_at AS bound_at
    FROM oauth_accounts a
    JOIN users u ON u.id = a.user_id
    WHERE a.provider = ?1 AND u.is_active = 1 AND u.email_verified = 1
    ORDER BY a.created_at DESC, a.id DESC
    LIMIT ?2
  `).bind(provider, limit).all<OAuthMember>();
  return result.results || [];
}


// ============================================
// 成员搜索
// ============================================

export interface SearchFilters {
  gender: "male" | "female" | null;
  birthYearFrom: number | null;
  birthYearTo: number | null;
  // 所在地按省 / 市 / 区三级分别匹配，任意一级都可以单独使用
  province: string | null;
  city: string | null;
  district: string | null;
  interests: string | null;
  weibo: "yes" | "no" | null;
  qq: "yes" | "no" | null;
}

export interface SearchUser {
  id: number;
  username: string;
  nickname: string | null;
  bio: string | null;
  interests: string | null;
  location: string | null;
  birthdate: string | null;
  avatar_url: string | null;
  has_weibo: number;
  has_qq: number;
}

// 根据条件拼 WHERE，searchUsers 和 countSearchUsers 共用，保证两边口径完全一致
function buildSearchWhere(currentUsername: string | null, filters: SearchFilters) {
  const where: string[] = ["u.is_active = 1", "u.email_verified = 1"];
  const binds: (string | number)[] = [];

  if (currentUsername) {
    where.push("u.username != ?");
    binds.push(currentUsername);
  }

  if (filters.gender) {
    where.push("u.gender = ?");
    binds.push(filters.gender);
  }

  if (filters.birthYearFrom !== null) {
    where.push("u.birthdate IS NOT NULL AND u.birthdate <> '' AND CAST(substr(u.birthdate, 1, 4) AS INTEGER) >= ?");
    binds.push(filters.birthYearFrom);
  }

  if (filters.birthYearTo !== null) {
    where.push("u.birthdate IS NOT NULL AND u.birthdate <> '' AND CAST(substr(u.birthdate, 1, 4) AS INTEGER) <= ?");
    binds.push(filters.birthYearTo);
  }

  // location 存的是「中国 江苏省 苏州市 姑苏区」这种空格拼接串，
  // 因此省 / 市 / 区任意一级都能单独 LIKE 命中，选到哪一级就匹配到哪一级
  if (filters.province) {
    where.push("u.location LIKE ?");
    binds.push(`%${filters.province}%`);
  }

  if (filters.city) {
    where.push("u.location LIKE ?");
    binds.push(`%${filters.city}%`);
  }

  if (filters.district) {
    where.push("u.location LIKE ?");
    binds.push(`%${filters.district}%`);
  }

  if (filters.interests) {
    where.push("u.interests LIKE ?");
    binds.push(`%${filters.interests}%`);
  }

  if (filters.weibo) {
    const not = filters.weibo === "no" ? "NOT " : "";
    where.push(`${not}EXISTS (SELECT 1 FROM oauth_accounts oa WHERE oa.user_id = u.id AND oa.provider = 'weibo')`);
  }

  if (filters.qq) {
    const not = filters.qq === "no" ? "NOT " : "";
    where.push(`${not}EXISTS (SELECT 1 FROM oauth_accounts oa WHERE oa.user_id = u.id AND oa.provider = 'qq')`);
  }

  return { where, binds };
}

// 按任意组合的条件搜索成员。调用方负责保证至少有一个条件
export async function searchUsers(
  request: Request,
  currentUsername: string | null,
  filters: SearchFilters,
  limit = 10,
  offset = 0
): Promise<SearchUser[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  const { where, binds } = buildSearchWhere(currentUsername, filters);

  const sql = `
    SELECT
      u.id, u.username, u.nickname, u.bio, u.interests, u.location, u.birthdate,
      COALESCE(
        NULLIF(u.avatar_url, ''),
        NULLIF(CASE WHEN json_valid(u.oauth_profile) THEN json_extract(u.oauth_profile, '$.weibo.avatar') END, ''),
        NULLIF(CASE WHEN json_valid(u.oauth_profile) THEN json_extract(u.oauth_profile, '$.qq.avatar') END, '')
      ) AS avatar_url,
      EXISTS (SELECT 1 FROM oauth_accounts oa WHERE oa.user_id = u.id AND oa.provider = 'weibo') AS has_weibo,
      EXISTS (SELECT 1 FROM oauth_accounts oa WHERE oa.user_id = u.id AND oa.provider = 'qq') AS has_qq
    FROM users u
    WHERE ${where.join(" AND ")}
    ORDER BY u.created_at DESC
    LIMIT ? OFFSET ?
  `;

  binds.push(limit, offset);
  const result = await SITE_DB.prepare(sql).bind(...binds).all<SearchUser>();
  return result.results || [];
}

// 统计符合条件的总人数，供分页使用
export async function countSearchUsers(
  request: Request,
  currentUsername: string | null,
  filters: SearchFilters
): Promise<number> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  const { where, binds } = buildSearchWhere(currentUsername, filters);
  const sql = `SELECT COUNT(*) AS total FROM users u WHERE ${where.join(" AND ")}`;
  const row = await SITE_DB.prepare(sql).bind(...binds).first<{ total: number }>();
  return row?.total ?? 0;
}

// ============================================
// 被拦截图片留档
// ============================================

export interface BlockedImageRecord {
  userId: number | null;
  username: string | null;
  source: "upload" | "oauth" | "album";
  provider: string | null;
  reason: string;
  aiLabel: string | null;
  aiScore: number | null;
  storagePath: string;
  fileSize: number;
  contentType: string;
}

export async function recordBlockedImage(request: Request, record: BlockedImageRecord): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  await SITE_DB.prepare(
    `INSERT INTO blocked_images (user_id, username, source, provider, reason, ai_label, ai_score, storage_path, file_size, content_type)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
  ).bind(
    record.userId,
    record.username,
    record.source,
    record.provider,
    record.reason,
    record.aiLabel,
    record.aiScore,
    record.storagePath,
    record.fileSize,
    record.contentType
  ).run();
}

// ============================================
// 被拦截图片人工复核
// ============================================

export type BlockedReviewStatus = "pending" | "approved" | "rejected";

export interface BlockedImageRow {
  id: number;
  user_id: number | null;
  username: string | null;
  source: string;
  provider: string | null;
  reason: string;
  ai_label: string | null;
  ai_score: number | null;
  storage_path: string;
  file_size: number;
  content_type: string;
  review_status: BlockedReviewStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}

/** 列出被拦图片；status 为 all 时不过滤。按 id 倒序分页。 */
export async function listBlockedImages(
  request: Request,
  status: BlockedReviewStatus | "all",
  limit = 50,
  offset = 0
): Promise<{ rows: BlockedImageRow[]; total: number }> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  const where = status === "all" ? "" : "WHERE review_status = ?1";
  const binds: (string | number)[] = status === "all" ? [] : [status];

  const totalRow = await SITE_DB.prepare(
    `SELECT COUNT(*) AS count FROM blocked_images ${where}`
  )
    .bind(...binds)
    .first<{ count: number }>();

  const rows = await SITE_DB.prepare(
    `SELECT * FROM blocked_images ${where} ORDER BY id DESC LIMIT ?2 OFFSET ?3`
  )
    .bind(...binds, limit, offset)
    .all<BlockedImageRow>();

  return { rows: rows.results || [], total: totalRow?.count || 0 };
}

export async function getBlockedImage(request: Request, id: number): Promise<BlockedImageRow | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  if (!Number.isInteger(id) || id <= 0) return null;
  const row = await SITE_DB.prepare("SELECT * FROM blocked_images WHERE id = ?1")
    .bind(id)
    .first<BlockedImageRow>();
  return row ?? null;
}

/** 写回复核结论；不负责头像落地（落地在 API 层操作 R2）。 */
export async function reviewBlockedImage(
  request: Request,
  id: number,
  action: "approve" | "reject",
  note: string | null,
  reviewer: string
): Promise<BlockedImageRow | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { D1Database };
  const status: BlockedReviewStatus = action === "approve" ? "approved" : "rejected";
  await SITE_DB.prepare(
    `UPDATE blocked_images
       SET review_status = ?1, reviewed_by = ?2, reviewed_at = CURRENT_TIMESTAMP, review_note = ?3
     WHERE id = ?4`
  )
    .bind(status, reviewer, note, id)
    .run();
  return getBlockedImage(request, id);
}

// ============================================
// 后台：用户管理
// ============================================

export interface AdminUserRow {
  id: number;
  username: string;
  nickname: string | null;
  gender: string | null;
  location: string | null;
  email: string | null;
  email_verified: number;
  is_active: number;
  created_at: string;
  has_weibo: number;
  has_qq: number;
}

const ADMIN_USER_PAGE_SIZE = 20;

function adminUserWhere(keyword?: string): {
  where: string;
  binds: (string | number)[];
} {
  const kw = keyword?.trim();
  if (kw) {
    return {
      where: "WHERE u.username LIKE ?1 OR u.nickname LIKE ?1",
      binds: [`%${kw}%`],
    };
  }
  return { where: "", binds: [] };
}

/** 后台用户列表（含禁用 / 未验证），按注册时间倒序分页。 */
export async function listAdminUsers(
  request: Request,
  offset = 0,
  keyword?: string,
  limit = ADMIN_USER_PAGE_SIZE
): Promise<AdminUserRow[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const { where, binds } = adminUserWhere(keyword);
  const sql = `
    SELECT u.id, u.username, u.nickname, u.gender, u.location, u.email,
           u.email_verified, u.is_active, u.created_at,
           EXISTS (SELECT 1 FROM oauth_accounts oa WHERE oa.user_id = u.id AND oa.provider = 'weibo') AS has_weibo,
           EXISTS (SELECT 1 FROM oauth_accounts oa WHERE oa.user_id = u.id AND oa.provider = 'qq') AS has_qq
    FROM users u
    ${where}
    ORDER BY u.created_at DESC
    LIMIT ? OFFSET ?
  `;
  binds.push(limit, offset);
  const result = await SITE_DB.prepare(sql).bind(...binds).all<AdminUserRow>();
  return result.results || [];
}

export async function countAdminUsers(
  request: Request,
  keyword?: string
): Promise<number> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const { where, binds } = adminUserWhere(keyword);
  const row = await SITE_DB.prepare(
    `SELECT COUNT(*) AS total FROM users u ${where}`
  )
    .bind(...binds)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

/** 启用 / 禁用用户；禁用后该账号无法登录。 */
export async function setAdminUserActive(
  request: Request,
  userId: number,
  active: boolean
): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  await SITE_DB.prepare("UPDATE users SET is_active = ?1 WHERE id = ?2")
    .bind(active ? 1 : 0, userId)
    .run();
}

// ============================================
// 后台：站点设置（key-value）
// ============================================

export interface SiteSettings {
  site_name: string;
  tagline: string;
  contact_email: string;
}

function defaultSettings(): SiteSettings {
  return {
    site_name: import.meta.env.PUBLIC_SITE_NAME || "加我吧",
    tagline: import.meta.env.PUBLIC_SITE_TAGLINE || "遇见有趣的人",
    contact_email: "",
  };
}

// 隔离实例内短缓存：设置不常改，避免每个页面请求都查一次 D1；保存后立即失效
let settingsCache: { data: SiteSettings; at: number } | null = null;
const SETTINGS_CACHE_TTL = 60 * 1000;

/** 读取站点设置；表里缺省的项回退到环境变量 / 内置默认值。 */
export async function getSiteSettings(request: Request): Promise<SiteSettings> {
  const fallback = defaultSettings();
  if (settingsCache && Date.now() - settingsCache.at < SETTINGS_CACHE_TTL) {
    return settingsCache.data;
  }
  const runtime = getRuntime(request);
  const env = runtime?.env as { SITE_DB: D1Database } | undefined;
  if (!env?.SITE_DB) return fallback;
  try {
    const rows = await env.SITE_DB.prepare(
      "SELECT key, value FROM site_settings"
    ).all<{ key: string; value: string | null }>();
    const map = new Map((rows.results || []).map((r) => [r.key, r.value]));
    const data: SiteSettings = {
      site_name: map.get("site_name") || fallback.site_name,
      tagline: map.get("tagline") || fallback.tagline,
      contact_email: map.get("contact_email") || fallback.contact_email,
    };
    settingsCache = { data, at: Date.now() };
    return data;
  } catch {
    return fallback;
  }
}

/** UPSERT 站点设置；空串表示清空该项（回退默认）。 */
export async function saveSiteSettings(
  request: Request,
  patch: Partial<SiteSettings>
): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const entries: [string, string][] = [];
  if (patch.site_name !== undefined) entries.push(["site_name", patch.site_name]);
  if (patch.tagline !== undefined) entries.push(["tagline", patch.tagline]);
  if (patch.contact_email !== undefined) entries.push(["contact_email", patch.contact_email]);
  for (const [key, value] of entries) {
    await SITE_DB.prepare(
      `INSERT INTO site_settings (key, value, updated_at) VALUES (?1, ?2, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = CURRENT_TIMESTAMP`
    )
      .bind(key, value)
      .run();
  }
  settingsCache = null;
}

// ============================================
// 个人相册
// ============================================

export interface AlbumPhoto {
  id: number;
  storage_path: string;
  url: string;
  caption: string | null;
  file_size: number | null;
  content_type: string | null;
  created_at: string;
}

const ALBUM_PUBLIC_BASE = "https://avatar.jiawo8.com/";

interface AlbumPhotoRow {
  id: number;
  storage_path: string;
  caption: string | null;
  file_size: number | null;
  content_type: string | null;
  created_at: string;
}

function toAlbumPhoto(row: AlbumPhotoRow): AlbumPhoto {
  return {
    id: row.id,
    storage_path: row.storage_path,
    url: ALBUM_PUBLIC_BASE + row.storage_path,
    caption: row.caption,
    file_size: row.file_size,
    content_type: row.content_type,
    created_at: row.created_at,
  };
}

// 取某用户的有效照片（可见性判定由调用方按 privacy_album + 配对关系完成）
export async function listAlbumPhotos(
  request: Request,
  userId: number
): Promise<AlbumPhoto[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const rows = await SITE_DB.prepare(
    `SELECT id, storage_path, caption, file_size, content_type, created_at
       FROM album_photos
      WHERE user_id = ?1 AND deleted_at IS NULL
      ORDER BY sort_order DESC, id DESC`
  )
    .bind(userId)
    .all<AlbumPhotoRow>();
  return (rows.results || []).map(toAlbumPhoto);
}

// 统计某用户有效照片数（上传前做张数上限兜底）
export async function countAlbumPhotos(
  request: Request,
  userId: number
): Promise<number> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const row = await SITE_DB.prepare(
    `SELECT COUNT(*) AS count FROM album_photos WHERE user_id = ?1 AND deleted_at IS NULL`
  )
    .bind(userId)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

export interface NewAlbumPhoto {
  userId: number;
  storagePath: string;
  caption: string | null;
  fileSize: number;
  contentType: string;
}

export async function insertAlbumPhoto(
  request: Request,
  photo: NewAlbumPhoto
): Promise<void> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  await SITE_DB.prepare(
    `INSERT INTO album_photos (user_id, storage_path, caption, file_size, content_type)
     VALUES (?1, ?2, ?3, ?4, ?5)`
  )
    .bind(photo.userId, photo.storagePath, photo.caption, photo.fileSize, photo.contentType)
    .run();
}

// 按归属取单张（删除前校验归属，防止越权删他人图）
export async function getAlbumPhotoOwned(
  request: Request,
  photoId: number,
  userId: number
): Promise<AlbumPhoto | null> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  if (!Number.isInteger(photoId) || photoId <= 0) return null;
  const row = await SITE_DB.prepare(
    `SELECT id, storage_path, caption, file_size, content_type, created_at
       FROM album_photos
      WHERE id = ?1 AND user_id = ?2 AND deleted_at IS NULL`
  )
    .bind(photoId, userId)
    .first<AlbumPhotoRow>();
  return row ? toAlbumPhoto(row) : null;
}

// 删除归属照片；调用方应先取到 storage_path 删 R2 对象，再调本函数删库行。
// 不存在或不属于本人时返回 null，不删任何数据。
export async function deleteAlbumPhotoOwned(
  request: Request,
  photoId: number,
  userId: number
): Promise<AlbumPhoto | null> {
  const existing = await getAlbumPhotoOwned(request, photoId, userId);
  if (!existing) return null;
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  await SITE_DB.prepare(`DELETE FROM album_photos WHERE id = ?1 AND user_id = ?2`)
    .bind(photoId, userId)
    .run();
  return existing;
}

// ============================================
// 快速匹配（同城 / 同省 / 同生日 / 同龄 / 同爱好）
// 口径：只返回对「对应资料」设为所有人可见（privacy_* = 0）的会员。
// 为此 SELECT 里用 CASE 直接把非公开字段置空，即便调用方遗漏判断也不下发私有值。
// 自己是否具备查看资格由页面层按 getProfile 的隐私设置判定。
// ============================================

export type QuickMatchType = "city" | "province" | "birthday" | "age" | "interests";

export interface QuickMatchUser {
  id: number;
  username: string;
  nickname: string | null;
  avatar_url: string | null;
  /** 仅当对方所在地公开时有值 */
  location: string | null;
  /** 仅当对方生日公开时有值 */
  birthdate: string | null;
  /** 仅当对方爱好公开时有值 */
  interests: string | null;
  has_weibo: number;
  has_qq: number;
}

// 头像取本站头像优先，其次第三方头像；隐私字段按开关脱敏
const QUICK_MATCH_SELECT = `
  SELECT
    u.id, u.username, u.nickname,
    COALESCE(
      NULLIF(u.avatar_url, ''),
      NULLIF(CASE WHEN json_valid(u.oauth_profile) THEN json_extract(u.oauth_profile, '$.weibo.avatar') END, ''),
      NULLIF(CASE WHEN json_valid(u.oauth_profile) THEN json_extract(u.oauth_profile, '$.qq.avatar') END, '')
    ) AS avatar_url,
    CASE WHEN u.privacy_location = 0 THEN u.location END AS location,
    CASE WHEN u.privacy_birthdate = 0 THEN u.birthdate END AS birthdate,
    CASE WHEN u.privacy_interests = 0 THEN u.interests END AS interests,
    EXISTS (SELECT 1 FROM oauth_accounts oa WHERE oa.user_id = u.id AND oa.provider = 'weibo') AS has_weibo,
    EXISTS (SELECT 1 FROM oauth_accounts oa WHERE oa.user_id = u.id AND oa.provider = 'qq') AS has_qq
  FROM users u
`;

// LIKE 包含匹配，先转义 % _ \ 三个通配符（用户自填的爱好里可能出现）
function likeContains(value: string): string {
  return `%${value.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
}

// 统一的候选查询：基础条件 + 各类型专属条件，排除自己与非活跃/未验证账号
async function runQuickMatch(
  request: Request,
  viewerUsername: string,
  extraWhere: string[],
  binds: string[],
  limit: number
): Promise<QuickMatchUser[]> {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };
  const where = [
    "u.is_active = 1",
    "u.email_verified = 1",
    "u.username != ?",
    ...extraWhere,
  ];
  const sql = `${QUICK_MATCH_SELECT} WHERE ${where.join(" AND ")} ORDER BY u.created_at DESC LIMIT ?`;
  const rows = await SITE_DB.prepare(sql)
    .bind(viewerUsername, ...binds, limit)
    .all<QuickMatchUser>();
  return rows.results || [];
}

// 同城：按「市」一级匹配（地点存成「中国 江苏省 苏州市 姑苏区」空格串）
export async function matchUsersSameCity(
  request: Request,
  viewerUsername: string,
  city: string,
  limit = 24
): Promise<QuickMatchUser[]> {
  return runQuickMatch(
    request,
    viewerUsername,
    [
      "u.privacy_location = 0",
      "u.location IS NOT NULL",
      "u.location <> ''",
      "u.location LIKE ? ESCAPE '\\'",
    ],
    [likeContains(city)],
    limit
  );
}

// 同省：按「省 / 直辖市」一级匹配，适合只填到省份的会员
export async function matchUsersSameProvince(
  request: Request,
  viewerUsername: string,
  province: string,
  limit = 24
): Promise<QuickMatchUser[]> {
  return runQuickMatch(
    request,
    viewerUsername,
    [
      "u.privacy_location = 0",
      "u.location IS NOT NULL",
      "u.location <> ''",
      "u.location LIKE ? ESCAPE '\\'",
    ],
    [likeContains(province)],
    limit
  );
}

// 同一天生日：只比对月日，不比对年份
export async function matchUsersSameBirthday(
  request: Request,
  viewerUsername: string,
  monthDay: string,
  limit = 24
): Promise<QuickMatchUser[]> {
  return runQuickMatch(
    request,
    viewerUsername,
    [
      "u.privacy_birthdate = 0",
      "u.birthdate IS NOT NULL",
      "u.birthdate <> ''",
      "substr(u.birthdate, 6, 5) = ?",
    ],
    [monthDay],
    limit
  );
}

// 同龄：出生年份相差不超过 span 年
export async function matchUsersSameAge(
  request: Request,
  viewerUsername: string,
  birthYear: number,
  span = 3,
  limit = 24
): Promise<QuickMatchUser[]> {
  return runQuickMatch(
    request,
    viewerUsername,
    [
      "u.privacy_birthdate = 0",
      "u.birthdate IS NOT NULL",
      "u.birthdate <> ''",
      "CAST(substr(u.birthdate, 1, 4) AS INTEGER) BETWEEN ? AND ?",
    ],
    [String(birthYear - span), String(birthYear + span)],
    limit
  );
}

// 有共同爱好：任一爱好命中即可（interests 存成「电影, 徒步」逗号串）
export async function matchUsersWithInterests(
  request: Request,
  viewerUsername: string,
  interests: string[],
  limit = 24
): Promise<QuickMatchUser[]> {
  if (interests.length === 0) return [];
  const ors = interests.map(() => "u.interests LIKE ? ESCAPE '\\'").join(" OR ");
  return runQuickMatch(
    request,
    viewerUsername,
    [
      "u.privacy_interests = 0",
      "u.interests IS NOT NULL",
      "u.interests <> ''",
      `(${ors})`,
    ],
    interests.map((i) => likeContains(i)),
    limit
  );
}
