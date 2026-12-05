import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwind from '@astrojs/tailwind';

// https://astro.build/config
export default defineConfig({
  // 恢复 SSR 服务端渲染模式
  output: 'server',
  
  // 恢复 Cloudflare 适配器
  adapter: cloudflare(),
  
  // 恢复 Tailwind 集成
  integrations: [tailwind()],
});