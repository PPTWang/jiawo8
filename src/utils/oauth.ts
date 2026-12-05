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

    // profile_url 可能是 "weibo.com/abc"、"abc" 或完整地址，统一补成完整链接
    const rawProfileUrl = userData.profile_url ? String(userData.profile_url).trim() : "";
    const homepage = rawProfileUrl
      ? (/^https?:\/\//i.test(rawProfileUrl)
          ? rawProfileUrl
          : rawProfileUrl.includes(".")
            ? `https://${rawProfileUrl}`
            : `https://weibo.com/${rawProfileUrl.replace(/^\/+/, "")}`)
      : `https://weibo.com/u/${uid}`;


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
    const tokenRes = await fetch(`${config.tokenUrl}?grant_type=authorization_code&client_id=${clientId}&client_secret=${clientSecret}&code=${code}&redirect_uri=${redirectUri}&fmt=json`);
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) throw new Error("QQ Token获取失败");

    const meRes = await fetch(`${config.meUrl}?access_token=${tokenData.access_token}&fmt=json`);
    const meData = await meRes.json();
    const openid = meData.openid;

    const userRes = await fetch(`${config.userUrl}?access_token=${tokenData.access_token}&oauth_consumer_key=${clientId}&openid=${openid}`);
    const userData = await userRes.json();
    
    // QQ 互联不提供 QQ 号码，只有 openid + 昵称/性别/省市/头像
    return {
      providerUserId: openid,
      nickname: userData.nickname,
      avatar: userData.figureurl_qq_1,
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
