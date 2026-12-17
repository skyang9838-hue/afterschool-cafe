import { defineConfig } from 'vite';

// 두 쪽: 카페(index.html) + 관리자(admin.html)
export default defineConfig({
  base: './',   // GitHub Pages 하위 주소에서도 돌게
  build: { rollupOptions: { input: { main: 'index.html', admin: 'admin.html' } } },
});
