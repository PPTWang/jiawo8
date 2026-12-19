/* ============================================================
   清理被刷注入用户（用户名含 www.google.com）及其全表关联记录
   执行前务必备份 D1；先跑诊断 SELECT 核对，再执行本文件。
   顺序：先子表、后父表，避免外键悬挂。
   ============================================================ */

/* 1. 聊天消息：目标用户发出的 + 目标用户参与配对下的消息 */
DELETE FROM chat_messages
WHERE sender_id IN (SELECT id FROM users WHERE username LIKE '%www.google.com%')
   OR match_id IN (
        SELECT id FROM matches
        WHERE user_a IN (SELECT id FROM users WHERE username LIKE '%www.google.com%')
           OR user_b IN (SELECT id FROM users WHERE username LIKE '%www.google.com%')
      );

/* 2. 配对关系 */
DELETE FROM matches
WHERE user_a IN (SELECT id FROM users WHERE username LIKE '%www.google.com%')
   OR user_b IN (SELECT id FROM users WHERE username LIKE '%www.google.com%');

/* 3. 点赞 / 喜欢记录 */
DELETE FROM likes
WHERE user_id IN (SELECT id FROM users WHERE username LIKE '%www.google.com%')
   OR target_user_id IN (SELECT id FROM users WHERE username LIKE '%www.google.com%');

/* 4. 第三方平台绑定 */
DELETE FROM oauth_accounts
WHERE user_id IN (SELECT id FROM users WHERE username LIKE '%www.google.com%');

/* 5. 登录会话 */
DELETE FROM sessions
WHERE user_id IN (SELECT id FROM users WHERE username LIKE '%www.google.com%');

/* 6. 被拦图片留档 */
DELETE FROM blocked_images
WHERE user_id IN (SELECT id FROM users WHERE username LIKE '%www.google.com%')
   OR username LIKE '%www.google.com%';

/* 7. creds 遗留表（线上不存在则跳过本条） */
DELETE FROM creds
WHERE user_id IN (SELECT id FROM users WHERE username LIKE '%www.google.com%');

/* 8. 注册遗留请求（线上不存在则跳过本条） */
DELETE FROM reg_requests
WHERE username LIKE '%www.google.com%';

/* 9. 反馈留言（按邮箱匹配） */
DELETE FROM messages
WHERE email IN (
  SELECT email FROM users
  WHERE username LIKE '%www.google.com%' AND email IS NOT NULL AND email <> ''
);

/* 10. 发信日志（按邮箱匹配） */
DELETE FROM email_logs
WHERE email IN (
  SELECT email FROM users
  WHERE username LIKE '%www.google.com%' AND email IS NOT NULL AND email <> ''
);

/* 11. 限流记录（按用户名匹配；IP 类 identifier 不属于被刷用户，保留） */
DELETE FROM rate_limits
WHERE identifier IN (SELECT username FROM users WHERE username LIKE '%www.google.com%');

/* 12. 最后删除用户本体 */
DELETE FROM users
WHERE username LIKE '%www.google.com%';
