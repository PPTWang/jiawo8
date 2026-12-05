import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwind from '@astrojs/tailwind';

// https://astro.build/config
export default defineConfig({
  // 关键配置：恢复为服务端渲染模式 (SSR)
  output: 'server',
  
  // 云平台适配器
  adapter: cloudflare(),
  
  // 集成 Tailwind CSS
  integrations: [tailwind()],

  // 针对老版本浏览器（如 Safari 12）的兼容性构建配置
  vite: {
    build: {
      target: ['es2015', 'safari12'],
    },
    css: {
      // 如果你已经执行了 npm install -D lightningcss，就可以保留这里
      // 如果构建仍然报错找不到 lightningcss，请把下面三行（包括 css: { 和 transformer）注释掉
      transformer: 'lightningcss',
      lightningcss: {
        targets: { safari: (12 << 16) },
      },
    },
  },
});