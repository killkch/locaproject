import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 개발 중 우측 하단에 뜨는 Next.js 상태 아이콘을 숨깁니다.
  devIndicators: false,

  // Next.js 16 Turbopack 환경에서 Tailwind CSS v4(@theme, @utility 등)를
  // 정상적으로 해석하고 컴파일하기 위한 필수 로더 설정입니다.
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
