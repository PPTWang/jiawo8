# 安全开发原则（本仓库强制遵守）

> 新增任何功能前先对照本文件；涉及文字、图片、邮件三类入口时，对应条款必须落地。

## 一、三条强制原则（2026-12-17 确认）

### 1. 用户提交的文字必须过敏感词过滤
- 敏感词表存数据库 `sensitive_words`，后台「敏感词管理」页可批量增删；`src/utils/filter.ts` 只负责按词表脱敏，不再内置固定词表。
- 变体识别：字与字之间插入空格/标点/符号/emoji、全半角混写、大小写混写、leetspeak 数字形近（0↔o、1↔i 等）均可命中；拼音/谐音变体需把拼写录入词表（如 shabi），字母部分同样走归一匹配。
- 现有实现为**展示时过滤**：各展示页面渲染时调用 `maskSensitive(text, words)`（他人主页走 `processPrivacy` 统一过滤）；保存接口入库时未过滤（可选加固项）。
- 新增文字字段时，必须同时处理：长度上限、展示转义，并确认展示面挂上过滤。

### 2. 用户上传的图片必须做不当内容预判
- 凡是图片入口（本地上传、第三方头像落地），上传/落地前必须过：大小限制、MIME 白名单、AI 内容审核。
- 审核服务异常或无法判断时，**默认拒绝（fail-closed）**，不放行。

### 3. 发信必须做频率控制
- 凡是向用户发送邮件的功能，必须走 `src/utils/mailer.ts` 的 `sendMail`，**按收件人默认每分钟最多一封**（60 秒频控）。
- 禁止绕过 mailer 直接调用 Resend；每封邮件记录 `action`（注册/找回密码/重发验证等）便于后台统计与排查。

## 二、现有入口盘点（对照当前代码）

> 现有实现是**展示时过滤**：原始内容入库，各展示页面在渲染时调用 `maskSensitive`（他人主页走 `processPrivacy` 统一过滤）。保存接口（contact/chat/profile/register）入库时未做过滤，属于可选加固项。

### 文字展示面覆盖情况
| 展示面 | 过滤字段 | 位置 | 现状 |
| --- | --- | --- | --- |
| 首页留言板 | nickname、message | `src/pages/index.astro` | 已过滤 |
| 首页成员卡 | nickname、location、bio | `src/pages/index.astro` | 已过滤 |
| 发现页 | nickname、location、bio、interests | `src/pages/discover.astro` | 已过滤 |
| 配对页 | nickname、location、bio | `src/pages/matches.astro` | 已过滤 |
| 搜索页 | nickname、location、bio | `src/pages/search.astro` | 已过滤 |
| 聊天页 | 对方用户名、sender_name、content | `src/pages/chat/[matchId].astro` | 已过滤 |
| 他人主页 | nickname、location、bio、interests、第三方昵称 | `src/utils/privacy.ts`（`processPrivacy`） | 已过滤 |
| 推广页卡片 | nickname、location、bio | `src/components/OAuthPromo.astro` | 已过滤 |
| 本人资料页 | nickname/location/bio/interests | `src/pages/profile.astro` | 仅本人可见、表单原值回显，未过滤 |
| 后台反馈页 | nickname、message | `src/pages/[adminPath]/feedback.astro` | 管理员查看原文，未过滤（预期行为） |

### 文字保存接口（入库时未过滤）
| 入口 | 文件 | 入库字段 |
| --- | --- | --- |
| 留言/意见箱 | `src/pages/api/contact.ts` | nickname、message |
| 配对聊天 | `src/pages/api/chat.ts` | content |
| 个人资料 | `src/pages/api/profile.ts` | nickname、location、bio、interests |
| 注册 | `src/pages/api/register.ts` | username |

### 图片入口
| 入口 | 文件 | 现状 |
| --- | --- | --- |
| 本地上传头像 | `src/pages/api/upload-avatar.ts` | 2MB 限制、magic bytes 文件头校验、EXIF/文本元数据剥离、两层审核（resnet-50 标签 + 可配置专用 NSFW 分类器）、被拦图片 R2/D1 留档并进入后台复核队列 |
| 第三方头像落地（微博/QQ） | `src/pages/api/avatar-from-oauth.ts` | 同上：文件头校验、元数据剥离、两层审核、被拦留档并进入复核队列 |

### 邮件入口
| 入口 | 文件 | 现状 |
| --- | --- | --- |
| 统一发信 | `src/utils/mailer.ts` | 已有按收件人 60 秒频控、日志留痕 |

## 三、后续开发必须遵守的细则

### 文字 / 输入
- 服务端做白名单校验：枚举值（性别、隐私开关位）、数字范围、文本长度上限；不信任前端传来的任何限制。
- 用户内容一律用 Astro 插值 `{value}` 渲染（默认转义）；**禁止**用 `set:html`、`innerHTML`、`insertAdjacentHTML` 拼接用户内容。
- 链接类字段（主页/社交链接）只允许 `http://` / `https://`，拦截 `javascript:`、`data:` 等协议。
- 所有 SQL 继续使用参数绑定（`?1` 占位），不拼接用户输入到 SQL 字符串。

### 图片
- 白名单 MIME：`image/jpeg`、`image/png`、`image/webp`；**禁止 SVG**（可内嵌脚本）。
- 落盘前校验真实文件头（不只信 `file.type`），并剥离 EXIF 等元数据。
- 审核逻辑集中在 `src/utils/moderation.ts`：第一层 resnet-50 通用标签；第二层为专用 NSFW 分类器，经 HTTP 适配器接入（`NSFW_API_ENDPOINT` / `NSFW_API_KEY` / `NSFW_THRESHOLD`），未配置地址时由 resnet-50 兜底。阈值与拦截标签集中维护，新增敏感类别同步更新。
- 审核服务异常时 fail-closed（不放行）；被拦截的图片留档（记录用户、时间、命中标签/分数、模型来源），进入后台「图片复核」队列：人工通过则把留档图落地为该用户头像，驳回则维持拦截；复核结论、复核人、备注落库。被拦图片仅经管理员鉴权的字节代理访问，不挂公开域名。

### 邮件 / 限流
- 频控维度：按收件人 60 秒一封；必要时再加按 IP / 按用户的日上限。
- 留言、聊天、换头像等写接口后续按用户/IP 加频控；Cloudflare Bot Fight Mode 已开启。

### 鉴权与越权
- 所有写接口先校验 `locals.username`；涉及他方资源（聊天、资料、绑定）必须做归属校验，模板参考 `chat.ts` 的 match 归属检查。
- 绑定第三方账号（bind 流程）必须要求已有登录会话。

### 响应头
- 安全头在 `middleware.ts` 统一下发：CSP、`X-Frame-Options: DENY`、`X-Content-Type-Options: nosniff`、`Referrer-Policy`、HSTS；新增外链资源（脚本/样式/图片/字体）必须同步更新 CSP 白名单。
- CSP 暂放行 `script-src 'unsafe-inline'` / `style-src 'unsafe-inline'`，用于兼容 Astro 注入的内联引导脚本；移除该依赖后应收紧为 `'self'`。

### 数据与日志
- 密码、token、完整邮箱等敏感信息不得写进日志；对外报错只给通用文案，细节只落服务端日志。
- 环境密钥（Resend、QQ/微博 Client Secret、D1、R2 等）只放 Worker 环境变量，不进仓库、不进前端代码。
- 用户隐私字段（昵称/所在地/简介/兴趣/头像/社交账号）按隐私开关位决定是否对他人展示。

## 四、后续可考虑的加固项（非阻塞）

- 人工复核队列已落地；resnet-50 是通用图像分类，专用 NSFW 模型经 HTTP 适配器接入，后续可按流量更换更强审核模型。
- 敏感词已覆盖符号插入、全半角、大小写、leetspeak 形近；未覆盖的方向：汉字↔拼音自动转换（需拼音词典）、繁简混写、形近汉字替换，后续可按需补充。
- 邮件频控当前按收件人；可再加按 IP 的防刷维度，避免同一邮箱被反复请求重置邮件。
- 聊天/留言内容除敏感词外，可加外链过滤与内容长度上限，防垃圾信息刷屏。
