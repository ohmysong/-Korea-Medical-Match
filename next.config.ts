import type { NextConfig } from "next";

// GitHub Pages 배포. 커스텀 도메인(omnihub.co.kr)은 루트에서 서비스되므로 basePath 가 없다.
// 저장소 주소(ohmysong.github.io/-Korea-Medical-Match)로만 볼 때는 PAGES_BASE_PATH 로 지정한다.
const basePath = process.env.PAGES_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  ...(basePath && { basePath }),
};

export default nextConfig;
