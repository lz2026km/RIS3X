/**
 * G005 放射RIS系统 v3.0.0 - Vite 配置
 * Phase T4-W9: 性能优化 + 拆分 + 压缩 + 缓存
 */

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";
import { VitePWA } from "vite-plugin-pwa";

const VERSION = process.env["VITE_RELEASE"] ?? "3.0.0";

// Security headers
const SECURITY_HEADERS = {
  "X-Frame-Options": "SAMEORIGIN",
  "X-Content-Type-Options": "nosniff",
  "X-XSS-Protection": "1; mode=block",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
};

// CSP(生产模式更严格)
const CSP_HEADER = (isDev: boolean) =>
  [
    "default-src 'self'",
    isDev
      ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.sentry.io",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    // Cornerstone3D / dicom-image-loader 使用 Web Worker 解码 (可能为 blob: URL)
    "worker-src 'self' blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.sentry.io https://*.deepseek.com wss: https:",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    isDev ? "" : "upgrade-insecure-requests",
  ]
    .filter(Boolean)
    .join("; ");

export default defineConfig({
  plugins: [
    react(),

    // PWA (v3.0.6.11-53: 恢复 PWA + 危急值 Web Push)
    // Phase 1.5: injectManifest 自定义 src/sw.ts (precache + 离线缓存 + push 监听)
    //  - MSW 仅在 dev 模式启用 (VITE_USE_MSW / VITE_API_MODE), build 产物不含 MSW
    //  - devOptions.enabled=false: dev 模式不注册 SW,避免与 MSW mockServiceWorker 冲突
    //  - injectRegister=false: 由 src/main.tsx 手动 registerSW (virtual:pwa-register,
    //    dev 下该虚拟模块为 no-op, 仅 build 生效)
    VitePWA({
      registerType: "autoUpdate",
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      injectRegister: false,
      disable: false,
      devOptions: { enabled: false },
      injectManifest: {
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024, // 10MB (默认2MB, DICOM worker 较大)
        // [v3.0.6.21-1] 只预缓存首屏 shell + 关键 vendor。
        // 旧口径 `**/*` 会把 614 个 chunk (含 3MB kpiHistory / 2.6MB financeMock /
        // 3MB dicom-vendor / 2MB worker) 全塞进 precache ≈ 34MB, 首访代价过高。
        // 懒加载页面与演示大数据改由下方 SW 的 StaleWhileRevalidate 运行时缓存接管。
        globPatterns: [
          "index.html",
          "404.html",
          "manifest.webmanifest",
          "locales/**/*.json",
          "icons/**/*.{svg,png,ico}",
          "assets/*.css",
          // [v3.0.6.22-1] 首装只缓存入口与 React 栈; 其余 vendor/字典/页面走运行时 SWR
          "assets/index-*.js",
          "assets/react-vendor-*.js",
        ],
        // 排除 MSW / mock 数据,避免污染 precache
        globIgnores: [
          "**/mockServiceWorker.js",
          "**/mock/**",
          "**/mock-images/**",
          "**/data/**",
        ],
      },
      manifest: {
        name: "G005 放射科RIS系统",
        short_name: "G005 RIS",
        description: "放射科放射信息系统",
        theme_color: "#1e3a5f",
        background_color: "#ffffff",
        display: "standalone",
        lang: "zh-CN",
        icons: [
          {
            src: "icons/icon-192x192.svg",
            sizes: "192x192",
            type: "image/svg+xml",
          },
          {
            src: "icons/icon-512x512.svg",
            sizes: "512x512",
            type: "image/svg+xml",
          },
        ],
      },
    }),

    // 版本戳(CDN 缓存友好)
    {
      name: "version-stamp",
      apply: "build",
      writeBundle() {
        const htmlPath = "dist/index.html";
        if (!fs.existsSync(htmlPath)) return;
        const html = fs.readFileSync(htmlPath, "utf-8");
        // [P0 修复] 不再给 /assets/*.js 追加 ?v= 查询串。
        // 原因: Vite 运行时/预加载(chunk 图)以无 query 的 /assets/index-*.js 解析入口,
        // 而 HTML 若写成 index-*.js?v=xxx 会形成第二个模块标识 → 入口被求值两次 →
        // bootstrap() 运行两次 → 创建两个 React root → 第二个 root 的 clearContainer
        // 破坏第一个 root 的 DOM 引用, 触发 "removeChild ... not a child" 崩溃。
        // 资源文件名本身已含内容哈希, 缓存失效由文件名负责, ?v= 纯属冗余。
        fs.writeFileSync(htmlPath, html);
        console.log(
          `[Build] Version ${VERSION} (asset filenames are content-hashed; no ?v= stamp)`,
        );
      },
    },

    // 开发服务器安全头 + MSW
    {
      name: "security-headers",
      apply: "serve",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
            res.setHeader(key, value);
          }
          res.setHeader("Content-Security-Policy", CSP_HEADER(true));
          next();
        });
      },
    },

    // PWA / MSW Service Worker 复制到 dist(避免被 vite 当 worker 编译)
    // 注意: 不再复制 public/sw.js (no-op), 否则会覆盖 vite-plugin-pwa 生成的 dist/sw.js
    {
      name: "copy-service-workers",
      apply: "build",
      closeBundle() {
        const files = ["public/mockServiceWorker.js"];
        for (const f of files) {
          if (fs.existsSync(f)) {
            const dest = "dist/" + f.split("/").pop();
            fs.copyFileSync(f, dest);
            console.log("[Build] copied", f, "->", dest);
          }
        }
      },
    },

    // i18n 命名空间 JSON: src/i18n/locales/{zh-CN|en-US}/*.json
    // → dev:   由 middleware 直接从 src/i18n/locales 提供 /locales/{lng}/{ns}.json
    // → build: 复制到 dist/locales/{lng}/{ns}.json 供 i18next HttpBackend 运行时 fetch
    {
      name: "i18n-locales",
      apply: "serve",
      configureServer(server) {
        server.middlewares.use("/locales", (req, res, next) => {
          const url = req.url || "";
          const segs = url.split("?")[0].split("/").filter(Boolean);
          if (segs.length < 2) return next();
          const [lng, nsFile] = segs;
          const srcPath = path.resolve(
            __dirname,
            "src/i18n/locales",
            lng,
            nsFile,
          );
          if (!fs.existsSync(srcPath)) return next();
          const ext = path.extname(nsFile).toLowerCase();
          const ct =
            ext === ".json"
              ? "application/json; charset=utf-8"
              : "text/plain; charset=utf-8";
          res.setHeader("Content-Type", ct);
          res.setHeader("Cache-Control", "public, max-age=300");
          fs.createReadStream(srcPath).pipe(res);
        });
      },
    },
    {
      name: "i18n-locales-build",
      apply: "build",
      closeBundle() {
        const srcRoot = path.resolve(__dirname, "src/i18n/locales");
        const destRoot = path.resolve(__dirname, "dist/locales");
        for (const lng of ["zh-CN", "en-US"]) {
          const srcDir = path.join(srcRoot, lng);
          const destDir = path.join(destRoot, lng);
          if (!fs.existsSync(srcDir)) continue;
          if (!fs.existsSync(destDir))
            fs.mkdirSync(destDir, { recursive: true });
          for (const file of fs.readdirSync(srcDir)) {
            if (!file.endsWith(".json")) continue;
            fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
          }
          console.log(
            `[Build] copied ${fs.readdirSync(srcDir).length} locale files -> ${destDir}`,
          );
        }
      },
    },
    // 真实 DICOM 样例: dev 由中间件从 backend/dicom-samples 提供; build 复制到 dist
    // (避免把 42MB 样例重复提交进 public/)
    {
      name: "dicom-samples-serve",
      apply: "serve",
      configureServer(server) {
        const root = path.resolve(__dirname, "backend/dicom-samples");
        server.middlewares.use("/dicom-samples", (req, res, next) => {
          const rel = decodeURIComponent(
            (req.url || "").split("?")[0] || "",
          ).replace(/^\/+/, "");
          const file = path.join(root, rel);
          if (
            !file.startsWith(root) ||
            !fs.existsSync(file) ||
            fs.statSync(file).isDirectory()
          )
            return next();
          res.setHeader("Content-Type", "application/dicom");
          res.setHeader("Cache-Control", "public, max-age=3600");
          fs.createReadStream(file).pipe(res);
        });
      },
    },
    {
      name: "dicom-samples-build",
      apply: "build",
      closeBundle() {
        const srcDir = path.resolve(__dirname, "backend/dicom-samples");
        const destDir = path.resolve(__dirname, "dist/dicom-samples");
        if (!fs.existsSync(srcDir)) return;
        fs.cpSync(srcDir, destDir, { recursive: true });
        console.log("[Build] copied dicom-samples -> dist/dicom-samples");
      },
    },
  ],

  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@components": path.resolve(__dirname, "./src/components"),
      "@pages": path.resolve(__dirname, "./src/pages"),
      "@hooks": path.resolve(__dirname, "./src/hooks"),
      "@services": path.resolve(__dirname, "./src/services"),
      "@utils": path.resolve(__dirname, "./src/utils"),
      "@data": path.resolve(__dirname, "./src/data"),
      "@types": path.resolve(__dirname, "./src/types"),
      "@i18n": path.resolve(__dirname, "./src/i18n"),
      "@machines": path.resolve(__dirname, "./src/machines"),
      "@styles": path.resolve(__dirname, "./src/styles"),
      "@a11y": path.resolve(__dirname, "./src/a11y"),
      "@observability": path.resolve(__dirname, "./src/observability"),
      "@security": path.resolve(__dirname, "./src/security"),
      "@store": path.resolve(__dirname, "./src/store"),
    },
  },

  build: {
    target: "es2022",
    cssCodeSplit: true,
    sourcemap: false,
    minify: "esbuild",
    cssMinify: true,
    reportCompressedSize: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      treeshake: true,
      output: {
        format: "es",
        // 手动分包(使用函数形式确保与Rollup解析的模块ID匹配)
        manualChunks(id) {
          // [v3.0.6.23-1] Vite 的 __vitePreload 虚拟模块默认可能被归入 pdf-vendor;
          // 入口与所有懒加载 chunk 都需要它, 结果首屏为拿这个 ~1KB helper 而静态下载
          // 整包 389KB jsPDF。单独成块后 pdf-vendor 只在真正导出 PDF 时加载。
          if (id.includes("vite/preload-helper")) return "vite-preload-helper";
          // [v3.0.6.21-1] 2.9MB 静态字典从入口剥离, 浏览器可与入口并行下载并长期缓存
          const normalizedId = id.replace(/\\/g, "/");
          if (normalizedId.includes("/src/i18n/appI18n.ts")) return "i18n-app";
          // [v3.0.6.21-1] 105 个 <10KB 的 API 微块合并, 降低懒加载请求数
          if (normalizedId.includes("/src/services/api/"))
            return "api-services";
          // node_modules 内的模块按包名分组
          if (id.includes("node_modules")) {
            // 核心 React 栈
            if (
              id.includes("/react/") ||
              id.includes("/react-dom/") ||
              id.includes("/react-router-dom/")
            ) {
              return "react-vendor";
            }
            // antd (~1.1MB, 单独分包避免影响首屏)
            if (id.includes("/antd/") || id.includes("/@ant-design/cssinjs/")) {
              return "antd-vendor";
            }
            if (id.includes("/@ant-design/icons/")) {
              return "antd-icons-vendor";
            }
            // 3D (~734KB)
            if (id.includes("/three/")) {
              return "three-vendor";
            }
            // 协同
            if (
              id.includes("/yjs/") ||
              id.includes("/y-webrtc/") ||
              id.includes("/y-websocket/") ||
              id.includes("/y-protocols/")
            ) {
              return "collab-vendor";
            }
            // 状态机
            if (id.includes("/xstate/")) {
              return "xstate-vendor";
            }
            // 工具(已 tree-shake, zustand/decimal.js 等~346KB)
            if (
              id.includes("/date-fns/") ||
              id.includes("/decimal.js/") ||
              id.includes("/uuid/") ||
              id.includes("/pinyin-pro/") ||
              id.includes("/qrcode/") ||
              id.includes("/dompurify/") ||
              id.includes("/zod/") ||
              id.includes("/zustand/") ||
              id.includes("/date-fns-tz/")
            ) {
              return "utils-vendor";
            }
            // 图表
            if (id.includes("/recharts/")) {
              return "recharts-vendor";
            }
            if (id.includes("/lucide-react/")) {
              return "lucide-vendor";
            }
            if (id.includes("/@dnd-kit/")) {
              return "dnd-kit-vendor";
            }
            // 数据库
            if (id.includes("/dexie/") || id.includes("/dexie-react-hooks/")) {
              return "db-vendor";
            }
            // [v3.0.6.26-1] Cornerstone 工具库单独分包: 原 dicom-vendor 单块 ~3.1MB,
            // 拆分后可并行下载、独立缓存失效, 峰值单块明显下降
            if (id.includes("/@cornerstonejs/tools/")) {
              return "cornerstone-tools-vendor";
            }
            // DICOM (~2MB, cornerstone 核心/解码器 + dcmjs + dicom-parser)
            if (
              id.includes("/@cornerstonejs/") ||
              id.includes("/dcmjs/") ||
              id.includes("/dicom-parser/")
            ) {
              return "dicom-vendor";
            }
            // html2canvas (~198KB)
            if (id.includes("/html2canvas/")) {
              return "html2canvas-vendor";
            }
            // 规则引擎
            if (id.includes("/json-rules-engine/")) {
              return "rules-vendor";
            }
            // PDF (~389KB)
            if (id.includes("/jspdf/")) {
              return "pdf-vendor";
            }
            // i18n
            if (id.includes("/i18next/") || id.includes("/react-i18next/")) {
              return "i18n-vendor";
            }
            // sentry
            if (id.includes("/@sentry/")) {
              return "sentry-vendor";
            }
            // docx (Word 导出, ~800KB)
            if (id.includes("/docx/")) {
              return "docx-vendor";
            }
            // exceljs (Excel 导出, ~400KB)
            if (id.includes("/exceljs/")) {
              return "exceljs-vendor";
            }
            // tiptap (富文本编辑器)
            if (id.includes("/@tiptap/")) {
              return "tiptap-vendor";
            }
          }
        },
        // 文件名 hash
        chunkFileNames: "assets/[name]-[hash].js",
        entryFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },

  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-router-dom",
      "antd",
      "@ant-design/icons",
      "recharts",
      "dayjs",
      // [W1] Cornerstone3D 解码器为 CJS/UMD 子路径导出, 需经 esbuild 预打包
      // 生成 default 导出, 否则 dev 下 `import factory from '.../decodewasmjs'` 报
      // "does not provide an export named 'default'" 导致 wadouri scheme 注册失败。
      "@cornerstonejs/codec-libjpeg-turbo-8bit/decodewasmjs",
      "@cornerstonejs/codec-openjpeg/decodewasmjs",
      "@cornerstonejs/codec-openjph/wasmjs",
      "@cornerstonejs/codec-charls/decodewasmjs",
      // DICOM 解析/解压运行时依赖 (CJS/UMD), 需预打包以提供 ESM 默认导出
      "dicom-parser",
      "pako",
      "comlink",
      "jpeg-lossless-decoder-js",
    ],
    exclude: ["@cornerstonejs/dicom-image-loader"],
  },

  // cornerston3D / dicom-image-loader 的 web worker 默认 iife, code-splitting 不支持
  // 强制所有 worker 输出 ES 模块
  worker: {
    format: "es",
  },

  // GitHub Pages 子路径 (本地开发用"/", 部署用 VITE_BASE_PATH)
  base: process.env["VITE_BASE_PATH"] || "/",

  server: {
    port: 5191,
    host: "0.0.0.0",
    headers: {
      ...SECURITY_HEADERS,
      "Content-Security-Policy": CSP_HEADER(true),
    },
    proxy: {
      // /api/v1 → 后端 NestJS globalPrefix = api (无 /v1), 需要 rewrite
      "/api/v1": {
        target: "http://localhost:3001",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/v1/, "/api"),
      },
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
      // [W4-2] 实时推送: socket.io 握手/升级代理到后端网关 (含 WebSocket upgrade)
      "/socket.io": {
        target: "http://localhost:3001",
        changeOrigin: true,
        ws: true,
      },
    },
  },

  preview: {
    port: 4173,
    host: "0.0.0.0",
    headers: {
      ...SECURITY_HEADERS,
      "Content-Security-Policy": CSP_HEADER(false),
    },
  },
});
