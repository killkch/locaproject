import Header from "@/components/header";
import Hero from "@/components/hero";

// 웹사이트의 첫 화면(홈페이지)을 담당하는 루트 페이지 컴포넌트입니다.
// 앞으로 추가될 Footer 등 모든 섹션 컴포넌트를 이곳에서 조합만 합니다.
export default function Home() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* 상단 내비게이션 헤더 바 */}
      <Header />

      {/* 비로그인 메인 Hero 섹션 */}
      <Hero />
    </div>
  );
}
