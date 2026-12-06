"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import AuthModal from "@/components/auth-modal";

// 상단 주 메뉴 항목을 배열로 관리합니다.
// 실제 페이지가 생성되면 href 경로를 연결해 주면 자동으로 페이지 이동 및 활성화 표시가 동작합니다.
const NAV_ITEMS = [
  { id: "explore", label: "AI 분석 · 둘러보기", href: "/" },
  { id: "archive", label: "로케이션 아카이브", href: "/archive" },
  { id: "register", label: "장소 등록하기", href: "/register" },
  { id: "myloca", label: "My Loca", href: "/myloca" },
  { id: "pricing", label: "요금제", href: "/pricing" },
] as const;

// 좌측 브랜드 마크(카메라 뷰파인더 모양 로고) SVG 아이콘입니다.
function BrandLogoIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M3 7V4.5C3 3.67157 3.67157 3 4.5 3H7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      <path
        d="M13 3H15.5C16.3284 3 17 3.67157 17 4.5V7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      <path
        d="M17 13V15.5C17 16.3284 16.3284 17 15.5 17H13"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      <path
        d="M7 17H4.5C3.67157 17 3 16.3284 3 15.5V13"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      <rect
        x="7"
        y="7"
        width="6"
        height="6"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

// 모바일 화면에서 메뉴를 열고 닫는 햄버거 / 닫기(X) SVG 아이콘입니다.
function MobileMenuIcon({ isOpen }: { isOpen: boolean }) {
  if (isOpen) {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </svg>
    );
  }

  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </svg>
  );
}

// 상단 내비게이션 헤더 바 컴포넌트입니다. (현재 URL 경로와 로그인 상태에 따라 자동 반영됩니다)
export default function Header() {
  // 현재 브라우저 주소 경로(예: "/", "/archive")를 읽어와 활성 메뉴를 자동으로 표시합니다.
  const pathname = usePathname();
  // 로그아웃 후 메인 페이지("/")로 이동시키기 위한 Next.js 라우터 객체입니다.
  const router = useRouter();
  // AuthProvider에서 현재 로그인 사용자 정보, 로딩 상태, 로그아웃 함수를 가져옵니다.
  const { user, loading, logout } = useAuth();

  // 모바일 메뉴 드로어가 열려 있는지 여부
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  // 로그인·회원가입 팝업 모달이 열려 있는지 여부
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // 각 메뉴 항목이 현재 접속한 페이지인지 판별하는 함수입니다.
  const isActiveItem = (href: string) => {
    if (href === "#") return false;
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  // 로그아웃 버튼 클릭 시 안전하게 세션을 종료하고 'AI 분석 · 둘러보기' 페이지("/")로 이동합니다.
  const handleLogout = async () => {
    try {
      await logout();
      setIsMobileMenuOpen(false);
      router.push("/");
    } catch {
      // 로그아웃 실패 시에도 앱이 멈추지 않도록 안전하게 처리합니다.
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin">
          <div className="flex items-center justify-between gap-gutter-md min-h-16 py-gutter-sm">
            {/* 1. 좌측 브랜드 로고 및 서비스 소개 영역 */}
            <div className="flex items-center gap-gutter-md shrink-0">
              <Link
                href="/"
                className="flex items-center gap-gutter-sm group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded-sm"
              >
                <span
                  className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-primary text-light-on-primary shrink-0"
                  aria-hidden="true"
                >
                  <BrandLogoIcon />
                </span>

                <div className="flex flex-col">
                  <div className="flex items-baseline gap-gutter-sm">
                    <span className="font-title text-title-md text-light-on-surface tracking-tight">
                      LOCA
                    </span>
                    <span className="hidden sm:inline-block font-mono text-mono-sm uppercase text-light-outline">
                      AI LOCATION DESK
                    </span>
                  </div>
                  <span className="hidden xl:inline-block font-label text-label-sm text-light-on-surface-variant">
                    장소 사진과 기초 정보로 AI가 촬영 스펙을 표준화합니다.
                  </span>
                </div>
              </Link>
            </div>

            {/* 2. 중앙 주 메뉴 영역 (데스크톱: lg 이상에서 표시) */}
            <nav
              aria-label="주 메뉴"
              className="hidden lg:flex items-center gap-gutter-xs"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = isActiveItem(item.href);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`px-gutter-sm py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change ease-state-change ${
                      isActive
                        ? "text-light-on-surface bg-light-surface-container"
                        : "text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* 3. 우측 인증 영역(로그인/로그아웃) 및 모바일 메뉴 토글 버튼 */}
            <div className="flex items-center gap-gutter-sm shrink-0 min-w-0">
              {loading ? (
                /* 최초 로그인 상태 확인 중 표시되는 로딩 플레이스홀더 */
                <div
                  aria-hidden="true"
                  className="h-9 w-28 rounded bg-light-surface-container-low animate-pulse"
                />
              ) : user ? (
                /* 로그인 완료 상태: 사용자 이메일 + 로그아웃 버튼 */
                <div className="flex items-center gap-gutter-sm">
                  <span className="hidden sm:inline-block max-w-44 truncate font-label text-label-sm text-light-on-surface-variant">
                    {user.email}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center justify-center gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-gutter-sm sm:px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer"
                  >
                    <span>로그아웃</span>
                  </button>
                </div>
              ) : (
                /* 비로그인 상태: 클릭 시 로그인·회원가입 팝업을 엽니다 */
                <button
                  type="button"
                  onClick={() => setIsAuthModalOpen(true)}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-gutter-sm sm:px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer"
                >
                  <span>로그인 · 회원가입</span>
                </button>
              )}

              {/* 모바일 화면(lg 미만)에서만 보이는 메뉴 열기/닫기 버튼 */}
              <button
                type="button"
                aria-label={isMobileMenuOpen ? "메뉴 닫기" : "메뉴 열기"}
                aria-expanded={isMobileMenuOpen}
                onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
              >
                <MobileMenuIcon isOpen={isMobileMenuOpen} />
              </button>
            </div>
          </div>

          {/* 4. 모바일 전용 펼쳐지는 메뉴 드로어 (열려 있을 때만 표시) */}
          {isMobileMenuOpen && (
            <nav
              aria-label="모바일 주 메뉴"
              className="lg:hidden pb-gutter-md pt-gutter-xs border-t border-light-outline-variant"
            >
              <p className="font-body text-body-sm text-light-on-surface-variant mb-gutter-sm">
                장소 사진과 기초 정보로 AI가 촬영 스펙을 표준화합니다.
              </p>
              <div className="flex flex-wrap gap-gutter-xs">
                {NAV_ITEMS.map((item) => {
                  const isActive = isActiveItem(item.href);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`px-gutter-sm py-gutter-xs rounded font-label text-label-md transition-colors duration-state-change ease-state-change ${
                        isActive
                          ? "text-light-on-surface bg-light-surface-container"
                          : "text-light-on-surface-variant hover:text-light-on-surface"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </nav>
          )}
        </div>
      </header>

      {/* 이메일/비밀번호 & Google 로그인 · 회원가입 팝업 모달 */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </>
  );
}
