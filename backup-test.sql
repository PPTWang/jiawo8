PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE messages (
    message_id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT,
    message TEXT,
    time_created TIMESTAMP DEFAULT CURRENT_TIMESTAMP
, nickname TEXT, is_featured INTEGER DEFAULT 0);
INSERT INTO "messages" ("message_id","email","message","time_created","nickname","is_featured") VALUES(1,NULL,'希望有相册功能，欣赏一下朋友的美照。','2026-12-02 16:09:15','匿名用户_5891',1);
INSERT INTO "messages" ("message_id","email","message","time_created","nickname","is_featured") VALUES(2,NULL,'资料丰富一点。搜索功能强大一点。','2026-12-02 16:54:13','小燕',1);
INSERT INTO "messages" ("message_id","email","message","time_created","nickname","is_featured") VALUES(3,'aliceagito00@gmail.com','New message :https://jiawo8.com/:','2026-12-03 09:48:13','New message :https://jiawo8.com/:',0);
INSERT INTO "messages" ("message_id","email","message","time_created","nickname","is_featured") VALUES(4,NULL,'可以给中意的人留言吗？','2026-12-03 14:25:38','小胆',1);
INSERT INTO "messages" ("message_id","email","message","time_created","nickname","is_featured") VALUES(5,NULL,'可以给中意的人留言吗？','2026-12-03 14:27:10','刚十八',0);
INSERT INTO "messages" ("message_id","email","message","time_created","nickname","is_featured") VALUES(6,'aveyekoha655@gmail.com','Ola, quería saber o seu prezo.','2026-12-03 20:54:55','RobertStege',0);
INSERT INTO "messages" ("message_id","email","message","time_created","nickname","is_featured") VALUES(7,'y8w1bxx0eitl9v@euploading.com','d9o9fw','2026-12-04 19:38:53','3,000 PROMOCODE!. USE ⇨ https://www.google.com/share.google?q=f1AzscdzZkur4qAmS?hs=9e0502d64dde8e2a6d8e1138bb476b3f&',0);
INSERT INTO "messages" ("message_id","email","message","time_created","nickname","is_featured") VALUES(8,'aveyekoha655@gmail.com','Sveiki, aš norėjau sužinoti jūsų kainą.','2026-12-04 22:14:47','RobertStege',0);
CREATE TABLE nonces (
    nonce TEXT PRIMARY KEY,
    expiration_timestamp INTEGER
);
INSERT INTO "nonces" ("nonce","expiration_timestamp") VALUES('36541da3-f842-4555-b905-6c5a96926d46',1795960793593);
INSERT INTO "nonces" ("nonce","expiration_timestamp") VALUES('31e8b200-368e-4f00-82a6-5c7ef368218e',1795960806628);
INSERT INTO "nonces" ("nonce","expiration_timestamp") VALUES('a672a253-aa23-4f30-b256-768aa0a53586',1795960840018);
INSERT INTO "nonces" ("nonce","expiration_timestamp") VALUES('8650a911-7f91-476d-aee4-66c4630e94d9',1795960903840);
CREATE TABLE reg_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT,
    message TEXT,
    cred TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE creds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    cred TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    -- 交友资料字段
    nickname TEXT,
    gender TEXT,
    birthdate TEXT,
    location TEXT,
    bio TEXT,
    interests TEXT,
    avatar_url TEXT,
    is_active INTEGER DEFAULT 1,
    last_seen TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
, password_hash TEXT, last_avatar_update TIMESTAMP, email TEXT, email_verified INTEGER DEFAULT 0, verification_token TEXT, token_expires_at TIMESTAMP, last_verification_sent_at TIMESTAMP, reset_token TEXT, reset_expires_at TIMESTAMP, last_reset_sent_at TIMESTAMP, privacy_nickname INTEGER DEFAULT 0, privacy_location INTEGER DEFAULT 0, privacy_bio INTEGER DEFAULT 0, privacy_interests INTEGER DEFAULT 0, privacy_avatar INTEGER DEFAULT 0, privacy_birthdate INTEGER DEFAULT 0, privacy_wechat INTEGER DEFAULT 0, privacy_weibo INTEGER DEFAULT 0, privacy_qq INTEGER DEFAULT 0, wechat_name TEXT, weibo_name TEXT, qq_name TEXT, oauth_profile TEXT);
INSERT INTO "users" ("id","username","nickname","gender","birthdate","location","bio","interests","avatar_url","is_active","last_seen","created_at","password_hash","last_avatar_update","email","email_verified","verification_token","token_expires_at","last_verification_sent_at","reset_token","reset_expires_at","last_reset_sent_at","privacy_nickname","privacy_location","privacy_bio","privacy_interests","privacy_avatar","privacy_birthdate","privacy_wechat","privacy_weibo","privacy_qq","wechat_name","weibo_name","qq_name","oauth_profile") VALUES(1,'jiawo8','测试账号1','male','1981-11-27','中国 北京市 海淀区','test account','website building','https://avatar.jiawo8.com/avatars/1-1796138404098.jpeg',1,'2026-12-05 14:36:14','2026-11-29 14:24:32','$2b$10$TS38cESDduiqrWgkIfOBFes0FG1KDPmU.1YmX0F9xKLiDX0gMaTw2','2026-12-01 15:20:04',NULL,1,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,0,0,1,0,0,0,NULL,NULL,NULL,NULL);
INSERT INTO "users" ("id","username","nickname","gender","birthdate","location","bio","interests","avatar_url","is_active","last_seen","created_at","password_hash","last_avatar_update","email","email_verified","verification_token","token_expires_at","last_verification_sent_at","reset_token","reset_expires_at","last_reset_sent_at","privacy_nickname","privacy_location","privacy_bio","privacy_interests","privacy_avatar","privacy_birthdate","privacy_wechat","privacy_weibo","privacy_qq","wechat_name","weibo_name","qq_name","oauth_profile") VALUES(2,'jiawo8_1','jiawo8_1','male','1981-11-27','China','test account2','website building. 2','https://avatar.jiawo8.com/avatars/2-1796138703035.jpeg',1,'2026-11-29 14:27:14','2026-11-29 14:26:26','$2b$10$tUaJsu7Wf7ixdLerma2wAOA5aeFKCYeUlGkJ5EWwUN82tlT9idlhe','2026-12-01 15:25:03',NULL,0,NULL,NULL,NULL,NULL,NULL,NULL,0,0,0,0,0,0,0,0,0,NULL,NULL,NULL,NULL);
INSERT INTO "users" ("id","username","nickname","gender","birthdate","location","bio","interests","avatar_url","is_active","last_seen","created_at","password_hash","last_avatar_update","email","email_verified","verification_token","token_expires_at","last_verification_sent_at","reset_token","reset_expires_at","last_reset_sent_at","privacy_nickname","privacy_location","privacy_bio","privacy_interests","privacy_avatar","privacy_birthdate","privacy_wechat","privacy_weibo","privacy_qq","wechat_name","weibo_name","qq_name","oauth_profile") VALUES(7,'pptisbest','XZL','female','1986-04-08','黑龙江','中央戏剧学院进修表演','如懿传,庆余年','https://avatar.jiawo8.com/avatars/7-1796480617862.jpg',1,'2026-12-05 14:24:33','2026-12-03 12:11:09','$2b$10$VP7Fzbg27THtNYRBpSr0B.YdyDXxOMOBnqvJbw321zxBp3kIokdG.','2026-12-05 14:23:38','ppt_is_best@hotmail.com',1,NULL,'2026-12-04 12:11:09',NULL,'54f79b03-54e9-478f-b1e6-82fedb7dc50e','2026-12-03 15:12:03','2026-12-03 13:43:09',0,2,0,0,0,1,0,0,1,NULL,'发图网','Marine','{"qq":{"gender":"男","province":"广东","city":"深圳","avatar":"http://thirdqq.qlogo.cn/ek_qqapp/AQDiapg1myTYdn6ibeWyCbjrtXI5VGib2EOD7lW6qzZCUog6rnuJj9tiaqNM5LjNdSH51sR9JNhf/100"}}');
INSERT INTO "users" ("id","username","nickname","gender","birthdate","location","bio","interests","avatar_url","is_active","last_seen","created_at","password_hash","last_avatar_update","email","email_verified","verification_token","token_expires_at","last_verification_sent_at","reset_token","reset_expires_at","last_reset_sent_at","privacy_nickname","privacy_location","privacy_bio","privacy_interests","privacy_avatar","privacy_birthdate","privacy_wechat","privacy_weibo","privacy_qq","wechat_name","weibo_name","qq_name","oauth_profile") VALUES(9,'ppt2',NULL,'male',NULL,'中国 北京市 海淀区',NULL,NULL,'https://avatar.jiawo8.com/avatars/9-1796478462120.jpg',1,'2026-12-05 14:09:07','2026-12-05 11:35:51','$2b$10$k/D2TP3PLfYK3BZ4J35.2esYb89KT9SSWyd9m46VU9X1C2yolmMPy','2026-12-05 13:47:42','web@sipkt.com',1,NULL,'2026-12-06 11:35:51',NULL,NULL,NULL,NULL,0,0,1,1,0,0,0,0,0,NULL,'发图网',NULL,'{"weibo":{"url":"https://huahua13","avatar":"https://tvax1.sinaimg.cn/crop.0.21.257.257.180/66cabf7fly8h4n3lj2tljj207508c74h.jpg?KID=imgbed,tva&Expires=1796489230&ssig=9pFLswvBHh","location":"江苏 苏州","bio":"发图网 fatu.cn","followers":720,"statuses":7330,"verified":false}}');
CREATE TABLE sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT,
    user_id INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
);
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(5,'747d5232-616f-4d4f-986a-9932f8fe359c',1,'2026-11-29 15:41:47','2026-11-30 15:41:47');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(7,'04cf10ba-f81b-43ac-b5df-6c6d95bc6ee1',1,'2026-11-30 02:38:14','2026-12-01 02:38:14');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(12,'e5155912-5a19-4004-86ad-bd26ad0682f3',1,'2026-12-02 07:03:26','2026-12-03 07:03:26');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(20,'eb67ec08-af33-4932-9cf8-fdf928d66524',1,'2026-12-03 14:28:21','2026-12-04 14:28:21');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(29,'ccf36bee-c5bf-4dca-bd97-07f6c38b651a',1,'2026-12-04 19:06:36','2026-12-05 19:06:36');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(31,'c84a819c-f788-4b3f-b414-07fc096c49ac',7,'2026-12-05 04:52:09','2026-12-06 04:52:09');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(32,'cae1c52f-c2f4-4abb-84a6-5f08edbb89e9',7,'2026-12-05 07:26:12','2026-12-06 07:26:12');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(33,'a0926bc0-1710-4455-9107-bf27daca74bf',7,'2026-12-05 09:19:36','2026-12-06 09:19:36');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(34,'e42d4b43-27e2-49b3-b9e0-774b523c7867',7,'2026-12-05 09:39:16','2026-12-06 09:39:16');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(42,'0760b878-825d-447f-8b33-39688111c8af',7,'2026-12-05 12:34:37','2026-12-06 12:34:37');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(43,'9989ba35-051e-47ec-aa72-cb0de90e947e',7,'2026-12-05 13:08:11','2026-12-06 13:08:11');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(44,'15549b6f-64a9-43e6-a3a0-8aa5e552de7d',7,'2026-12-05 13:08:41','2026-12-06 13:08:41');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(45,'c68c632f-52d4-4c95-bf06-6f8b9aef87df',9,'2026-12-05 13:11:11','2026-12-06 13:11:11');
INSERT INTO "sessions" ("id","session_id","user_id","created_at","expires_at") VALUES(49,'75c8db36-b7cf-450f-b293-1bcf04896e41',1,'2026-12-05 14:35:42','2026-12-06 14:35:42');
CREATE TABLE notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE featured_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    url TEXT,
    created_at DATE
);
CREATE TABLE likes (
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
INSERT INTO "likes" ("id","user_id","target_user_id","action","created_at") VALUES(1,2,1,'like','2026-11-29 14:27:29');
INSERT INTO "likes" ("id","user_id","target_user_id","action","created_at") VALUES(2,1,2,'like','2026-11-29 15:42:03');
CREATE TABLE matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_a INTEGER NOT NULL,
    user_b INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (user_a < user_b),
    UNIQUE (user_a, user_b),
    FOREIGN KEY (user_a) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (user_b) REFERENCES users(id) ON DELETE CASCADE
);
INSERT INTO "matches" ("id","user_a","user_b","created_at") VALUES(1,1,2,'2026-11-29 15:42:03');
CREATE TABLE chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP,
    FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
);
INSERT INTO "chat_messages" ("id","match_id","sender_id","content","created_at","deleted_at") VALUES(1,1,1,'你好','2026-11-30 15:09:12',NULL);
INSERT INTO "chat_messages" ("id","match_id","sender_id","content","created_at","deleted_at") VALUES(2,1,2,'你也好','2026-11-30 15:09:54',NULL);
INSERT INTO "chat_messages" ("id","match_id","sender_id","content","created_at","deleted_at") VALUES(3,1,2,'垃圾','2026-11-30 15:27:42',NULL);
INSERT INTO "chat_messages" ("id","match_id","sender_id","content","created_at","deleted_at") VALUES(4,1,2,'不要说敏感词','2026-11-30 15:27:54',NULL);
INSERT INTO "chat_messages" ("id","match_id","sender_id","content","created_at","deleted_at") VALUES(5,1,2,'垃圾垃圾','2026-11-30 15:28:13',NULL);
INSERT INTO "chat_messages" ("id","match_id","sender_id","content","created_at","deleted_at") VALUES(6,1,1,'挺好的。','2026-11-30 15:42:18',NULL);
CREATE TABLE email_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT, action TEXT, sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);
INSERT INTO "email_logs" ("id","email","action","sent_at") VALUES(1,'ppt_is_best_01@hotmail.com','resend_verify','2026-12-03 14:10:35');
INSERT INTO "email_logs" ("id","email","action","sent_at") VALUES(2,'ppt_is_best@hotmail.com','reset_password','2026-12-03 14:11:52');
INSERT INTO "email_logs" ("id","email","action","sent_at") VALUES(3,'web@sipkt.com','register','2026-12-05 11:35:51');
CREATE TABLE oauth_accounts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, provider TEXT NOT NULL, provider_user_id TEXT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE(provider, provider_user_id), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
INSERT INTO "oauth_accounts" ("id","user_id","provider","provider_user_id","created_at") VALUES(12,9,'weibo','1724563327','2026-12-05 13:47:10');
INSERT INTO "oauth_accounts" ("id","user_id","provider","provider_user_id","created_at") VALUES(13,7,'qq','913202AC16F40B5AF3C51B9E3F1E9B72','2026-12-05 14:23:23');
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('users',9);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('sessions',49);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('likes',3);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('matches',2);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('chat_messages',6);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('messages',8);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('email_logs',3);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('oauth_accounts',13);
CREATE INDEX idx_likes_target ON likes (target_user_id, action);
CREATE INDEX idx_likes_user ON likes (user_id, action);
CREATE INDEX idx_chat_messages_match ON chat_messages (match_id, created_at);
CREATE INDEX idx_matches_user_a ON matches (user_a);
CREATE INDEX idx_matches_user_b ON matches (user_b);
CREATE UNIQUE INDEX idx_users_email ON users(email);
