import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // NAS 이미지를 만들 때만 필요한 파일을 따로 모은다. PC에서 쓰는 방식은 그대로다.
  output: process.env.NAS_BUILD === '1' ? 'standalone' : undefined,
  outputFileTracingIncludes: { '/*': ['./node_modules/playwright-core/browsers.json'] },
  cacheComponents: true,
  partialPrefetching: true,
  // 정관 같은 법인서류(20MB까지)를 서버 액션으로 올린다. 프록시도 같은 크기를 받아야 잘리지 않는다.
  experimental: { serverActions: { bodySizeLimit: '22mb' }, proxyClientMaxBodySize: '22mb' },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
