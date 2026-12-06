import type { Metadata } from "next";
import Header from "@/components/header";
import MyLoca from "@/components/myloca";

// My Loca 페이지 전용 브라우저 탭 제목과 설명입니다.
export const metadata: Metadata = {
  title: "LOCA — My Loca",
  description:
    "내가 등록한 촬영 장소와 AI 표준화 스펙 카드를 한곳에서 확인하고 관리하는 My Loca 페이지입니다.",
};

// '/myloca' 주소로 접속했을 때 표시되는 페이지입니다.
// 공통 헤더와 My Loca 섹션 컴포넌트를 조합하는 역할만 수행합니다.
export default function MyLocaPage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* 공통 상단 내비게이션 헤더 바 */}
      <Header />

      {/* 내가 등록한 로케이션 목록 섹션 */}
      <MyLoca />
    </div>
  );
}
