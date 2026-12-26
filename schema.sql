-- ============================================
-- jiawo8 数据库结构（Cloudflare D1: site）
-- 数据库 ID：23a9f105-5127-4e52-87f4-4b4237a9040e
-- 更新日期：2026-12-05
--
-- 本文件内容与线上 sqlite_master 逐字对齐（唯一裁掉的是 Cloudflare 内置的 _cf_KV）。
-- 全部使用 CREATE ... IF NOT EXISTS，不含 DROP TABLE：
--   · 空库执行 → 建全表
--   · 已有库执行 → 全部跳过，不动任何数据
-- ============================================


-- ---------- 用户 ----------
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    -- 交友资料
    nickname TEXT,
    gender TEXT,                          -- 注册时必填，之后不可改
    birthdate TEXT,                       -- YYYY-MM-DD
    location TEXT,                        -- "中国 江苏省 苏州市 姑苏区"
    bio TEXT,
    interests TEXT,                       -- 英文逗号分隔
    avatar_url TEXT,
    is_active INTEGER DEFAULT 1,
    last_seen TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    -- 账号
    password_hash TEXT,
    last_avatar_update TIMESTAMP,
    email TEXT,
    email_verified INTEGER DEFAULT 0,
    verification_token TEXT,
    token_expires_at TIMESTAMP,
    last_verification_sent_at TIMESTAMP,
    reset_token TEXT,
    reset_expires_at TIMESTAMP,
    last_reset_sent_at TIMESTAMP,
    -- 资料可见性：0=所有人 1=仅自己 2=仅配对的人
    privacy_nickname INTEGER DEFAULT 0,
    privacy_location INTEGER DEFAULT 0,
    privacy_bio INTEGER DEFAULT 0,
    privacy_interests INTEGER DEFAULT 0,
    privacy_avatar INTEGER DEFAULT 0,
    privacy_birthdate INTEGER DEFAULT 0,
    privacy_wechat INTEGER DEFAULT 0,
    privacy_weibo INTEGER DEFAULT 0,
    privacy_qq INTEGER DEFAULT 0,
    privacy_album INTEGER DEFAULT 0,       -- 相册可见性：0=所有人 1=仅自己 2=仅配对的人
    -- 第三方账号展示名
    wechat_name TEXT,
    weibo_name TEXT,
    qq_name TEXT,
    -- 第三方抓取的完整资料 JSON：{ "weibo": {...}, "qq": {...} }
    oauth_profile TEXT
);


-- ---------- 第三方账号绑定关系 ----------
CREATE TABLE IF NOT EXISTS oauth_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    provider TEXT NOT NULL,               -- weibo / qq / wechat
    provider_user_id TEXT NOT NULL,       -- 微博 uid / QQ openid
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (provider, provider_user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);


-- ---------- 配对关系 ----------
CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_a INTEGER NOT NULL,              -- 恒为较小的 user id
    user_b INTEGER NOT NULL,              -- 恒为较大的 user id
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (user_a < user_b),
    UNIQUE (user_a, user_b),
    FOREIGN KEY (user_a) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (user_b) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_matches_user_a ON matches (user_a);
CREATE INDEX IF NOT EXISTS idx_matches_user_b ON matches (user_b);


-- ---------- 喜欢 / 跳过 ----------
CREATE TABLE IF NOT EXISTS likes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    target_user_id INTEGER NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('like', 'pass')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, target_user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE,
    CHECK (user_id <> target_user_id)
);

CREATE INDEX IF NOT EXISTS idx_likes_user ON likes (user_id, action);
CREATE INDEX IF NOT EXISTS idx_likes_target ON likes (target_user_id, action);


-- ---------- 配对后聊天 ----------
CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP,                 -- 非 NULL 表示已删除，查询时过滤
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_match ON chat_messages (match_id, created_at);


-- ---------- 登录会话 ----------
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT,
    user_id INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 每次请求都按 session_id 查会话，补索引避免全表扫描
CREATE INDEX IF NOT EXISTS idx_sessions_session_id ON sessions (session_id);
-- 按邮箱查用户（找回密码 / 重发验证）补索引
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
-- 首页 / 发现列表按启用且已验证过滤，补联合索引避免全表扫描
CREATE INDEX IF NOT EXISTS idx_users_active_verified ON users (is_active, email_verified);


-- ---------- 邮件发送日志（60 秒频控） ----------
CREATE TABLE IF NOT EXISTS email_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT,
    action TEXT,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- ---------- 一次性 nonce ----------
CREATE TABLE IF NOT EXISTS nonces (
    nonce TEXT PRIMARY KEY,
    expiration_timestamp INTEGER
);

-- ---------- 敏感词 ----------
CREATE TABLE IF NOT EXISTS sensitive_words (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    word TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ---------- 站点设置（key-value，后台可改） ----------
CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);


-- ---------- 留言板 ----------
CREATE TABLE IF NOT EXISTS messages (
    message_id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT,
    message TEXT,
    time_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    nickname TEXT,
    is_featured INTEGER DEFAULT 0
);

-- 首页精选留言按 is_featured 过滤并按时间倒序，补索引避免全表扫描
CREATE INDEX IF NOT EXISTS idx_messages_featured ON messages (is_featured, time_created DESC);

-- ---------- 写接口限流计数（滑动窗口，按 scope + 标识） ----------
CREATE TABLE IF NOT EXISTS rate_limits (
    scope TEXT NOT NULL,
    identifier TEXT NOT NULL,
    hits INTEGER DEFAULT 1,
    reset_at INTEGER NOT NULL,
    PRIMARY KEY (scope, identifier)
);

-- ---------- 被拦截图片留档（便于申诉 / 人工复核） ----------
CREATE TABLE IF NOT EXISTS blocked_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    username TEXT,
    source TEXT,
    provider TEXT,
    reason TEXT,
    ai_label TEXT,
    ai_score REAL,
    storage_path TEXT,
    file_size INTEGER,
    content_type TEXT,
    review_status TEXT NOT NULL DEFAULT 'pending',  -- pending / approved / rejected
    reviewed_by TEXT,
    reviewed_at TEXT,
    review_note TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 线上已有库（建表时缺复核字段）按需执行：
-- ALTER TABLE blocked_images ADD COLUMN review_status TEXT NOT NULL DEFAULT 'pending';
-- ALTER TABLE blocked_images ADD COLUMN reviewed_by TEXT;
-- ALTER TABLE blocked_images ADD COLUMN reviewed_at TEXT;
-- ALTER TABLE blocked_images ADD COLUMN review_note TEXT;


-- ---------- 个人相册 ----------
CREATE TABLE IF NOT EXISTS album_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,                  -- 归属用户，来自会话，不接受前端传值
    storage_path TEXT NOT NULL,                 -- R2 相对路径，如 albums/12-1735000000000.jpg
    caption TEXT,                               -- 单句说明，可空；展示时再过敏感词
    sort_order INTEGER NOT NULL DEFAULT 0,      -- 站内排序（M1 按上传时间，预留排序位）
    file_size INTEGER,                          -- 字节数，用于容量统计 / 滥用排查
    content_type TEXT,                          -- image/jpeg | image/png | image/webp
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP,                       -- 预留软删除位；M1 以硬删除为准
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 资料页按用户取有效照片，按排序 / 时间倒序
CREATE INDEX IF NOT EXISTS idx_album_photos_user
  ON album_photos (user_id, deleted_at, sort_order DESC, id DESC);
-- 后台按时间倒序排查
CREATE INDEX IF NOT EXISTS idx_album_photos_created
  ON album_photos (created_at DESC);

-- 线上已有库（users 表缺相册隐私列）按需执行：
-- ALTER TABLE users ADD COLUMN privacy_album INTEGER DEFAULT 0;


-- ---------- 模板遗留表（代码里仍有引用，保留） ----------
CREATE TABLE IF NOT EXISTS creds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    cred TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reg_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    message TEXT,
    cred TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS featured_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    url TEXT,
    created_at DATE
);
