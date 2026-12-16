import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// base: './' + singlefile 让构建产物 dist/index.html 可以直接双击打开，
// 同时 public/data/dashboard-data.js 仍以经典脚本方式在页面启动前加载。
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
  },
});
