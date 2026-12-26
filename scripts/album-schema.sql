-- ============================================
-- 相册功能上线：线上 D1（site）需执行的 DDL
-- 可重复执行：建表/索引用 IF NOT EXISTS；补列若已存在会报错，忽略即可
-- ============================================

-- 1. 相册照片表
CREATE TABLE IF NOT EXISTS album_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    storage_path TEXT NOT NULL,
    caption TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    file_size INTEGER,
    content_type TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_album_photos_user
  ON album_photos (user_id, deleted_at, sort_order DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_album_photos_created
  ON album_photos (created_at DESC);

-- 2. 用户表补相册可见性列（0=所有人 1=仅自己 2=仅配对；默认 0）
--    若已报 "duplicate column name" 说明列已存在，跳过即可。
ALTER TABLE users ADD COLUMN privacy_album INTEGER DEFAULT 0;
