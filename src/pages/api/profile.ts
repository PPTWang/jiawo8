---
import Header from "../components/Header.astro";
import Layout from "../layouts/Layout.astro";
import { getProfile, getUserOAuths } from "../db";

const username = Astro.locals.username;
const profile = username ? await getProfile(Astro.request, username) : null;
const boundProviders = username ? await getUserOAuths(Astro.request, username) : [];

const updated = Astro.url.searchParams.get("updated") === "1";
const upload = Astro.url.searchParams.get("upload") === "success";
const boundMsg = Astro.url.searchParams.get("bound") === "success";
const unboundMsg = Astro.url.searchParams.get("unbound") === "success";

const privacyOptions = [
  { value: 0, label: "所有人可见" },
  { value: 1, label: "仅自己可见" },
  { value: 2, label: "仅配对好友可见" }
];

const providers = [
  { id: 'wechat', name: '微信', color: 'bg-green-500' },
  { id: 'weibo', name: '微博', color: 'bg-red-500' },
  { id: 'qq', name: 'QQ', color: 'bg-blue-500' }
];
---

<Layout title="我的资料">
  <Header />
  <main>
    {
      username && profile ? (
        <div>
          <div class="flex justify-between items-center mb-4">
            <h1 class="text-2xl font-bold">我的资料</h1>
            <a href="/change-password" class="text-sm bg-gray-100 hover:bg-gray-200 text-gray-800 px-3 py-1.5 rounded transition-colors">修改密码 &rarr;</a>
          </div>

          {updated && <p class="mb-4 text-green-600 bg-green-50 p-2 rounded">资料已保存。</p>}
          {upload && <p class="mb-4 text-green-600 bg-green-50 p-2 rounded">头像上传成功！</p>}
          {boundMsg && <p class="mb-4 text-green-600 bg-green-50 p-2 rounded">第三方账号绑定成功！</p>}
          {unboundMsg && <p class="mb-4 text-green-600 bg-green-50 p-2 rounded">第三方账号已解绑。</p>}

          <!-- 头像 (强制公开) -->
          <div class="mb-6 flex items-center gap-4 bg-gray-50 p-4 rounded-lg border border-gray-100">
            <div class="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 text-2xl font-bold overflow-hidden shadow-sm flex-shrink-0">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="avatar" class="w-full h-full object-cover" />
              ) : (
                (profile.nickname || profile.username).charAt(0).toUpperCase()
              )}
            </div>
            
            <form method="POST" action="/api/upload-avatar" enctype="multipart/form-data" class="flex flex-col gap-2 w-full">
              <input type="file" name="avatar" accept="image/jpeg, image/png, image/webp" required class="text-sm w-full file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100" />
              <button type="submit" class="bg-gray-800 text-white px-4 py-1.5 rounded text-sm hover:bg-gray-900 w-fit">上传新头像</button>
              <p class="text-xs text-gray-500">最大 2MB，支持 JPG/PNG/WebP。每24小时限换一次。头像强制所有人可见。</p>
            </form>
          </div>

          <!-- 账号绑定模块 -->
          <div class="mb-6 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
            <h2 class="font-bold text-gray-800 mb-3">第三方账号绑定</h2>
            <div class="flex flex-wrap gap-4">
              {providers.map(p => {
                const isBound = boundProviders.includes(p.id);
                return (
                  <div class="flex items-center justify-between border rounded px-3 py-2 w-full sm:w-auto flex-1">
                    <div class="flex items-center gap-2">
                      <div class={`w-3 h-3 rounded-full ${p.color}`}></div>
                      <span class="font-medium text-sm">{p.name}</span>
                    </div>
                    {isBound ? (
                      <form method="POST" action="/api/auth/unbind">
                        <input type="hidden" name="provider" value={p.id} />
                        <button type="submit" class="text-xs text-red-600 hover:underline">解绑</button>
                      </form>
                    ) : (
                      <a href={`/api/auth/login?provider=${p.id}&bind=true`} class="text-xs text-indigo-600 hover:underline">去绑定</a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form method="POST" action="/api/profile" class="space-y-5">
            <!-- 昵称 (强制公开) -->
            <div class="bg-gray-50 p-4 rounded border border-gray-200">
              <label class="block font-medium">昵称</label>
              <p class="text-xs text-gray-500 mt-1 mb-2">昵称强制所有人可见。</p>
              <input name="nickname" type="text" value={profile.nickname ?? ""} class="w-full border rounded px-3 py-2" />
              <input type="hidden" name="privacy_nickname" value="0" />
            </div>

            <!-- 性别 (强制公开) -->
            <div class="bg-gray-50 p-4 rounded border border-gray-200">
              <label class="block font-medium">性别</label>
              <p class="text-xs text-gray-500 mt-1 mb-2">性别强制所有人可见。</p>
              <select name="gender" class="w-full border rounded px-3 py-2">
                <option value="">保密</option>
                <option value="female" selected={profile.gender === "female"}>女</option>
                <option value="male" selected={profile.gender === "male"}>男</option>
                <option value="other" selected={profile.gender === "other"}>其他</option>
              </select>
            </div>

            <!-- 出生日期 (年份公开，月日可隐藏) -->
            <div class="bg-white p-4 rounded border">
              <div class="flex justify-between items-start">
                <div>
                  <label class="block font-medium">出生日期</label>
                  <p class="text-xs text-gray-500 mt-1">年份强制公开，月日根据右侧设置。</p>
                </div>
                <select name="privacy_birthdate" class="text-sm border rounded px-2 py-1">
                  {privacyOptions.map(opt => (
                    <option value={opt.value} selected={String(profile.privacy_birthdate) === String(opt.value)}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <input name="birthdate" type="date" value={profile.birthdate ?? ""} class="mt-2 w-full border rounded px-3 py-2" />
            </div>

            <!-- 所在地 -->
            <div class="bg-white p-4 rounded border">
              <div class="flex justify-between">
                <label class="block font-medium">所在地</label>
                <select name="privacy_location" class="text-sm border rounded px-2 py-1">
                  {privacyOptions.map(opt => (
                    <option value={opt.value} selected={String(profile.privacy_location) === String(opt.value)}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <input name="location" type="text" value={profile.location ?? ""} class="mt-2 w-full border rounded px-3 py-2" />
            </div>

            <!-- 个人简介 -->
            <div class="bg-white p-4 rounded border">
              <div class="flex justify-between">
                <label class="block font-medium">个人简介</label>
                <select name="privacy_bio" class="text-sm border rounded px-2 py-1">
                  {privacyOptions.map(opt => (
                    <option value={opt.value} selected={String(profile.privacy_bio) === String(opt.value)}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <textarea name="bio" rows="3" class="mt-2 w-full border rounded px-3 py-2">{profile.bio ?? ""}</textarea>
            </div>

            <!-- 兴趣爱好 -->
            <div class="bg-white p-4 rounded border">
              <div class="flex justify-between">
                <label class="block font-medium">兴趣爱好</label>
                <select name="privacy_interests" class="text-sm border rounded px-2 py-1">
                  {privacyOptions.map(opt => (
                    <option value={opt.value} selected={String(profile.privacy_interests) === String(opt.value)}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <input name="interests" type="text" value={profile.interests ?? ""} placeholder="用逗号分隔" class="mt-2 w-full border rounded px-3 py-2" />
            </div>

            <!-- 第三方账号展示与隐私 (如果有绑定的昵称) -->
            {['wechat', 'weibo', 'qq'].map((pId) => {
              const pName = providers.find(x => x.id === pId)?.name;
              const dataName = (profile as any)[`${pId}_name`];
              const privacyVal = (profile as any)[`privacy_${pId}`];
              
              if (!dataName) return null; // 没绑定就不显示

              return (
                <div class="bg-white p-4 rounded border">
                  <div class="flex justify-between items-center">
                    <label class="block font-medium">{pName}昵称</label>
                    <select name={`privacy_${pId}`} class="text-sm border rounded px-2 py-1">
                      {privacyOptions.map(opt => (
                        <option value={opt.value} selected={String(privacyVal) === String(opt.value)}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <input name={`${pId}_name`} type="text" value={dataName} readonly class="mt-2 w-full border rounded px-3 py-2 bg-gray-50 text-gray-500 cursor-not-allowed" title="通过绑定自动获取，不可修改" />
                </div>
              );
            })}

            <button type="submit" class="w-full bg-indigo-600 text-white px-6 py-2 rounded hover:bg-indigo-700 font-bold">保存资料与隐私设置</button>
          </form>
        </div>
      ) : (
        <div class="text-center mt-10">
          <p>请 <a href="/login" class="underline font-bold text-indigo-600">登录</a> 后编辑您的资料。</p>
        </div>
      )
    }
  </main>
</Layout>

<style>
  main { margin: auto; padding: 1.5rem; max-width: 60ch; }
</style>