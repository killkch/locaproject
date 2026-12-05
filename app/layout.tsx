import type { Metadata } from "next";
import { Dongle, IBM_Plex_Mono, Noto_Sans_KR } from "next/font/google";
import { AuthProvider } from "@/contexts/auth-context";
import "./globals.css";

// 1. 서비스 전체의 기본 폰트: Google Fonts의 Noto Sans KR (가변 폰트)
// 가변 폰트이므로 굵기(100~900)를 따로 나열하지 않아도 모든 굵기를 가볍게 지원합니다.
const notoSansKR = Noto_Sans_KR({
  subsets: ["latin"],
  variable: "--font-noto-sans-kr",
  display: "swap",
});

// 2. 특별한 타이틀에 사용할 포인트 폰트: Google Fonts의 Dongle
// Dongle은 가변 폰트가 아니므로 지원하는 모든 굵기(300, 400, 700)를 명시합니다.
// globals.css에서 font-dongle 클래스와 연결되며, CSS 변수 이름 충돌을 막기 위해 -google 접미사를 붙였습니다.
const dongle = Dongle({
  subsets: ["latin"],
  weight: ["300", "400", "700"],
  variable: "--font-dongle-google",
  display: "swap",
});

// 3. 영문 라벨 및 스펙 코드용 모노스페이스 폰트: Google Fonts의 IBM Plex Mono
// 예: "GUEST PREVIEW", "S#4", "UPLOADER" 같은 기술 스펙 태그에 사용됩니다.
const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

// 브라우저 탭 제목과 검색엔진 설명(메타데이터)을 설정합니다.
export const metadata: Metadata = {
  title: "LOCA — AI 로케이션 표준화 플랫폼",
  description:
    "장소 사진과 기초 정보로 AI가 촬영 스펙을 표준화하는 로케이션 플랫폼입니다.",
};

// 모든 페이지를 감싸는 최상위 루트 레이아웃 컴포넌트입니다.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      // 불러온 3가지 폰트의 CSS 변수를 html 최상단에 주입하여 앱 전체에서 사용할 수 있게 합니다.
      className={`${notoSansKR.variable} ${dongle.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      {/* 기본 배경색, 글자색, 기본 폰트(font-body), 드래그 선택 색상을 시안과 동일하게 적용합니다. */}
      <body className="min-h-full flex flex-col bg-light-background text-light-on-background font-body antialiased selection:bg-light-primary selection:text-light-on-primary">
        {/* AuthProvider로 전체 앱을 감싸 어느 컴포넌트에서든 로그인 상태를 공유합니다. */}
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
