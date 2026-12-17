import { defineConfig } from 'vite';

// 두 쪽: 카페(index.html) + 관리자(admin.html)
export default defineConfig({
  build: { rollupOptions: { input: { main: 'index.html', admin: 'admin.html' } } },
});
