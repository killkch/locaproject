import type { Metadata } from "next";
import Header from "@/components/header";
import RegisterLoca from "@/components/registerloca";

// 장소 등록하기 페이지 전용 브라우저 탭 제목과 설명입니다.
export const metadata: Metadata = {
  title: "LOCA — 장소 등록하기",
  description:
    "촬영 장소의 사진(400×300 자동 변환)과 기초 촬영 스펙을 등록하는 LOCA 장소 등록 페이지입니다.",
};

// '/register' 주소로 접속했을 때 표시되는 장소 등록 페이지입니다.
// 공통 헤더와 장소 등록 섹션 컴포넌트를 조합하는 역할만 수행합니다.
export default function RegisterPage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* 공통 상단 내비게이션 헤더 바 */}
      <Header />

      {/* 장소 등록하기 메인 섹션 */}
      <RegisterLoca />
    </div>
  );
}
