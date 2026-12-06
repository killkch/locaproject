import type { Metadata } from "next";
import Header from "@/components/header";
import Pricing from "@/components/price";

// 요금제 페이지 전용 브라우저 탭 제목과 설명입니다.
export const metadata: Metadata = {
  title: "LOCA — 요금제",
  description:
    "장소 탐색과 AI 표준화 스펙 열람부터 팀 협업까지, 작품 준비에 맞는 LOCA 요금제를 확인해 보세요.",
};

// '/pricing' 주소로 접속했을 때 표시되는 요금제 페이지입니다.
// 공통 헤더와 요금제 섹션 컴포넌트를 조합하는 역할만 수행합니다.
export default function PricingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* 공통 상단 내비게이션 헤더 바 */}
      <Header />

      {/* 요금제 메인 섹션 */}
      <Pricing />
    </div>
  );
}
