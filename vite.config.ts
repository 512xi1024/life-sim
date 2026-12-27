import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    // 开发服务器只需监听 src/ public/ index.html。根目录其余都是备份/文档/设计/MCP 包/工具目录，
    // 内含被锁定或瞬时占用的文件，chokidar watch 失败会直接抛 EBUSY 把 vite 进程打崩（.backup、docs 已各发生一次）。
    // 显式忽略所有非应用目录根治此问题；node_modules/.git/dist 一并列出以防该配置覆盖 vite 默认忽略。
    watch: {
      ignored: [
        "**/node_modules/**",
        "**/.git/**",
        "**/dist/**",
        "**/.backup/**",
        "**/.corepack-home/**",
        "**/.corepack-shims/**",
        "**/.tmp-rename-test/**",
        // 编辑工具写文件时的临时目录/临时文件（如 .README.md.12345.xxx.tmpdir），
        // 它们出现又消失，被 chokidar 抓到会 EBUSY 打崩 dev server
        "**/*.tmpdir/**",
        "**/.*.tmpdir/**",
        "**/.README.md.*",
        "**/.workbuddy/**",
        "**/acl-recovery/**",
        "**/design/**",
        "**/docs/**",
        "**/figma-mcp-bundle/**",
        "**/mastergo-mcp-bundle/**",
        "**/mastergo-mcp-server/**",
        "**/tools/**",
      ],
    },
  },
  preview: { host: true, port: 4173 },
  build: {
    // 主包已通过路由级分割 + 下面的 vendor 分包降到 500kB 以下；
    // three.js 3D 实验页（Room3DStage）为懒加载、库本身约 1MB（仅访问 /lab/room3d 才加载），属有意保留，
    // 故上调告警阈值，避免该实验页触发误报。
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return;
          if (id.includes("three") || id.includes("@react-three")) return "three";
          if (id.includes("framer-motion")) return "framer";
          if (
            id.includes("/react/") ||
            id.includes("/react-dom/") ||
            id.includes("/react-router") ||
            id.includes("/react-is/") ||
            id.includes("/scheduler/")
          )
            return "react-vendor";
          if (
            id.includes("/zod/") ||
            id.includes("/dexie/") ||
            id.includes("/date-fns/") ||
            id.includes("/fflate/") ||
            id.includes("/zustand/")
          )
            return "data";
          if (id.includes("lucide-react")) return "icons";
          return;
        },
      },
    },
  },
  // 3D 实验页用到的依赖在启动时一次性预打包，避免开发中首次访问时触发二次优化
  optimizeDeps: {
    include: ["@react-three/fiber", "three", "three/examples/jsm/loaders/GLTFLoader.js"],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/test/setup.ts"],
    fileParallelism: false,
  },
});
