import type { Metadata } from "next";
import Header from "@/components/header";
import LocationCollection from "@/components/location";

// 표준화 아카이브(로케이션 컬렉션) 페이지 전용 브라우저 탭 제목과 설명입니다.
export const metadata: Metadata = {
  title: "LOCA — 로케이션 컬렉션",
  description:
    "실제 답사 사진과 AI 표준화 스펙으로 촬영 장소를 탐색하는 LOCA 로케이션 컬렉션입니다.",
};

// '/archive' 주소로 접속했을 때 표시되는 표준화 아카이브 페이지입니다.
// 루트 페이지와 동일하게 섹션 컴포넌트들을 조합하는 역할만 수행합니다.
export default function ArchivePage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* 공통 상단 내비게이션 헤더 바 */}
      <Header />

      {/* 로케이션 컬렉션 메인 섹션 */}
      <LocationCollection />
    </div>
  );
}
