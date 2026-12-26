import { normalizeWeiboUrl } from "./weibo";

// QQ 的响应体三种格式混着来：纯 JSON、JSONPB 包裹 callback({...})、表单编码 a=b&c=d
// 统一先取文本，按“去 JSONP 包裹 → JSON.parse → 表单兜底”解析，避免偶发解析失败
// 返回解析后的对象和原始文本（响应体只能读一次，raw 留给错误详情用）
async function parseQqBody(res: Response): Promise<{ data: Record<string, any>; raw: string }> {
  const raw = await res.text();
  if (!raw) return { data: {}, raw };

  let body = raw.trim();
  // 去掉 callback( ... ) 这层包裹
  if (body.startsWith("callback")) {
    const lpos = body.indexOf("(");
    const rpos = body.lastIndexOf(")");
    if (lpos > -1 && rpos > lpos) {
      body = body.slice(lpos + 1, rpos).trim();
    }
  }

  try {
    return { data: JSON.parse(body), raw };
  } catch {
    const params = new URLSearchParams(body);
    const out: Record<string, string> = {};
    params.forEach((v, k) => {
      out[k] = v;
    });
    return { data: out, raw };
  }
}

// QQ 出错时 error_description 是 URL 编码的，安全解码，解码失败就原样返回
function safeDecode(v: unknown): string {
  try {
    return decodeURIComponent(String(v));
  } catch {
    return String(v);
  }
}

// 把 QQ 返回的错误码 / 描述拼成可读字符串，便于在登录页展示
function qqErrorDetail(body: Record<string, any>, status: number, raw: string): string {
  if (body.error !== undefined || body.error_description !== undefined) {
    const code = body.error !== undefined ? `error=${body.error}` : "";
    const desc = body.error_description ? ` (${safeDecode(body.error_description)})` : "";
    return `${code}${desc}`;
  }
  return `HTTP ${status} ${raw.slice(0, 120)}`;
}

// 各平台配置
export const oauthConfigs: Record<string, any> = {
  wechat: {
    authUrl: 'https://open.weixin.qq.com/connect/qrconnect',
    tokenUrl: 'https://api.weixin.qq.com/sns/oauth2/access_token',
    userUrl: 'https://api.weixin.qq.com/sns/userinfo',
    scope: 'snsapi_login',
  },
  weibo: {
    authUrl: 'https://api.weibo.com/oauth2/authorize',
    tokenUrl: 'https://api.weibo.com/oauth2/access_token',
    userUrl: 'https://api.weibo.com/2/users/show.json',
    scope: '',
  },
  qq: {
    authUrl: 'https://graph.qq.com/oauth2.0/authorize',
    tokenUrl: 'https://graph.qq.com/oauth2.0/token',
    meUrl: 'https://graph.qq.com/oauth2.0/me',
    userUrl: 'https://graph.qq.com/user/get_user_info',
    scope: 'get_user_info',
  }
};

// 1. 生成授权链接
export function getAuthUrl(provider: string, clientId: string, redirectUri: string, state: string) {
  const config = oauthConfigs[provider];
  if (!config) throw new Error("不支持的平台");
  
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    state: state,
    scope: config.scope,
  });
  
  if (provider === 'wechat') {
    return `${config.authUrl}?${params.toString()}#wechat_redirect`;
  }
  return `${config.authUrl}?${params.toString()}`;
}

// 2. 用 code 换取 Token 和用户信息
export async function handleCallback(provider: string, code: string, clientId: string, clientSecret: string, redirectUri: string) {
  const config = oauthConfigs[provider];
  if (!config) throw new Error("不支持的平台");

  // --- 微信逻辑 ---
  if (provider === 'wechat') {
    const tokenRes = await fetch(`${config.tokenUrl}?appid=${clientId}&secret=${clientSecret}&code=${code}&grant_type=authorization_code`);
    const tokenData = await tokenRes.json();
    
    if (!tokenData.access_token) throw new Error("微信Token获取失败");

    const userRes = await fetch(`${config.userUrl}?access_token=${tokenData.access_token}&openid=${tokenData.openid}`);
    const userData = await userRes.json();
    
    return { providerUserId: tokenData.openid, nickname: userData.nickname, avatar: userData.headimgurl, profile: null };
  }

  // --- 微博逻辑 ---
  if (provider === 'weibo') {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code: code,
      redirect_uri: redirectUri,
    }).toString();

    const tokenRes = await fetch(config.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; jiawo8-oauth/1.0)',
      },
      body,
    });

    const raw = await tokenRes.text();
    let tokenData: any;
    try {
      tokenData = JSON.parse(raw);
    } catch {
      // 微博偶尔会返回 a=b&c=d 这种表单格式，兜底解析
      tokenData = Object.fromEntries(new URLSearchParams(raw));
    }

    if (!tokenData.access_token) {
      const detail = tokenData.error
        ? `${tokenData.error} (error_code=${tokenData.error_code ?? "无"})`
        : `HTTP ${tokenRes.status} ${raw.slice(0, 120)}`;
      throw new Error(`微博Token获取失败: ${detail}`);
    }

    const userRes = await fetch(
      `${config.userUrl}?access_token=${tokenData.access_token}&uid=${tokenData.uid}`,
      { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; jiawo8-oauth/1.0)' } }
    );
    const userData = await userRes.json();

    const uid = String(tokenData.uid || "");
    if (!uid || uid === "undefined" || uid === "null") {
      throw new Error("微博授权没有返回 uid，请重新授权一次");
    }

    const homepage = normalizeWeiboUrl(userData.profile_url, uid);

    return {
      providerUserId: uid,
      nickname: userData.screen_name || userData.name || "微博用户",
      avatar: userData.profile_image_url || userData.avatar_large || null,
      // 主页地址、简介、所在地、粉丝数都来自同一个 users/show 返回体，不需要额外权限
      profile: {
        url: homepage,
        // 存原始头像地址，供“用微博头像”一键设置时下载
        avatar: userData.avatar_large || userData.profile_image_url || "",
        location: userData.location || "",
        bio: userData.description || "",
        followers: typeof userData.followers_count === "number" ? userData.followers_count : null,
        statuses: typeof userData.statuses_count === "number" ? userData.statuses_count : null,
        verified: !!userData.verified,
      },
    };
  }

  // --- QQ 逻辑 ---
  if (provider === 'qq') {
    // 1. 用 code 换 access_token
    const tokenRes = await fetch(`${config.tokenUrl}?grant_type=authorization_code&client_id=${clientId}&client_secret=${clientSecret}&code=${code}&redirect_uri=${redirectUri}&fmt=json`);
    const tokenParsed = await parseQqBody(tokenRes);
    const tokenData = tokenParsed.data;

    if (!tokenData.access_token) {
      throw new Error(`QQ Token获取失败: ${qqErrorDetail(tokenData, tokenRes.status, tokenParsed.raw)}`);
    }

    // 2. 取 openid（me 接口默认 JSONPB，已在 parseQqBody 里兜底）
    const meRes = await fetch(`${config.meUrl}?access_token=${tokenData.access_token}&fmt=json`);
    const meParsed = await parseQqBody(meRes);
    const meData = meParsed.data;

    if (!meData.openid) {
      throw new Error(`QQ openid获取失败: ${qqErrorDetail(meData, meRes.status, meParsed.raw)}`);
    }
    const openid = String(meData.openid);

    // 3. 取用户资料
    const userRes = await fetch(`${config.userUrl}?access_token=${tokenData.access_token}&oauth_consumer_key=${clientId}&openid=${openid}`);
    const userParsed = await parseQqBody(userRes);
    const userData = userParsed.data;

    // get_user_info 失败时 ret != 0，msg 为错误描述
    if (userData.ret !== undefined && Number(userData.ret) !== 0) {
      throw new Error(`QQ用户信息获取失败: ret=${userData.ret} msg=${userData.msg || "未知错误"}`);
    }

    // QQ 互联不提供 QQ 号码，只有 openid + 昵称/性别/省市/头像
    return {
      providerUserId: openid,
      nickname: userData.nickname || "QQ用户",
      avatar: userData.figureurl_qq_1 || "",
      profile: {
        gender: userData.gender || "",
        province: userData.province || "",
        city: userData.city || "",
        avatar: userData.figureurl_qq_2 || userData.figureurl_qq_1 || "",
      },
    };
  }

  throw new Error("处理逻辑异常");
}