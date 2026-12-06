"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import AuthModal from "@/components/auth-modal";

// 공간 유형 카테고리 필터 목록입니다.
const CATEGORIES = [
  "전체",
  "거리·도시",
  "산업",
  "공공·업무",
  "전통",
  "상업",
  "자연",
] as const;

type CategoryType = (typeof CATEGORIES)[number];

// 내가 등록한 지역(로케이션) 카드 한 장의 데이터 구조입니다.
interface MyLocationItem {
  id: string;
  category: Exclude<CategoryType, "전체">;
  title: string;
  specSummary: string;
  statusLabel: string;
  imageUrl: string;
  imageAlt: string;
}

// 첨부해 주신 이미지와 동일한 카드 구성을 확인할 수 있는 내 등록 장소 샘플 데이터입니다.
// 추후 '장소 등록하기' 기능과 Firestore `locations` 컬렉션이 연결되면
// 현재 로그인한 사용자(user.uid)가 등록한 실제 데이터로 교체하면 됩니다.
const SAMPLE_MY_LOCATIONS: MyLocationItem[] = [
  {
    id: "my-european-brick-street",
    category: "거리·도시",
    title: "유럽풍 벽돌 거리",
    specSummary: "실외 · 적벽돌 파사드 · 자연광 확산",
    statusLabel: "AI SPEC READY",
    imageUrl:
      "https://lh3.googleusercontent.com/aida/ALJJyrCqcOmrK-kTCWa0W_j9t990JBj4XYh0egkt8RsiHwYZz0QG1F6lmEHwoCb1NuHUb7PYomBulMiDL78eWzOokuQ9d3W7PHSqnRTeESSjb8adjenniyYFByvTp6309MUGIt_RgjUyE2LVyglYWHfACzcXvUyfDZqCwKRkiyh3OfZQWpQt9bp6lnM7tt-61oPdjWLWK7DwBMLsKECnABH4NbiTF6R_EepIVSh9YIBLK11duDldZZqFOCcGty99",
    imageAlt: "유럽풍 벽돌 거리 전경",
  },
  {
    id: "my-industrial-warehouse",
    category: "산업",
    title: "창고형 산업 공간",
    specSummary: "실내 · 층고 6.5m · 3상 전력 지원",
    statusLabel: "AI SPEC READY",
    imageUrl: "/images/industrial-warehouse.jpg",
    imageAlt: "창고형 산업 공간 내부",
  },
];

// 검색창 좌측 돋보기 SVG 아이콘입니다.
function SearchIcon() {
  return (
    <svg
      className="w-4 h-4 text-light-outline absolute left-3 pointer-events-none"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

// 비로그인 안내 카드 상단에 표시되는 잠금(인증 필요) SVG 아이콘입니다.
function LockIcon() {
  return (
    <svg
      className="w-6 h-6 text-light-on-surface"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

// 헤더의 'My Loca' 메뉴를 눌렀을 때 내가 등록한 지역 정보를 보여주는 컴포넌트입니다.
export default function MyLoca() {
  // 현재 로그인한 사용자 정보와 Firestore 등급/멤버십 정보를 가져옵니다.
  const { user, accountMeta, loading } = useAuth();

  // 검색어 및 선택된 카테고리 상태
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<CategoryType>("전체");
  // 비로그인 상태에서 로그인 버튼을 눌렀을 때 팝업을 띄우기 위한 상태
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // 검색어와 카테고리에 맞는 내 등록 장소 목록을 실시간으로 필터링합니다.
  const filteredLocations = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return SAMPLE_MY_LOCATIONS.filter((item) => {
      const matchesCategory =
        activeCategory === "전체" || item.category === activeCategory;
      const matchesQuery =
        !normalizedQuery ||
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery) ||
        item.specSummary.toLowerCase().includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [searchQuery, activeCategory]);

  // 필터 초기화 함수
  const handleResetFilters = () => {
    setSearchQuery("");
    setActiveCategory("전체");
  };

  return (
    <>
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin py-gutter-xl md:py-section flex flex-col gap-gutter-xl">
          {/* 1. My Loca 상단 타이틀 및 등록 현황 헤더 */}
          <section
            aria-labelledby="myloca-heading"
            className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg pb-gutter-lg border-b border-light-outline-variant"
          >
            <div className="flex flex-col gap-gutter-sm max-w-2xl">
              <span className="font-mono text-mono-sm uppercase text-accent-amber">
                MY LOCA · REGISTERED SPACES
              </span>
              <h1
                id="myloca-heading"
                className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance"
              >
                내가 등록한
                <br />
                로케이션 공간
              </h1>
              <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                직접 등록한 촬영 장소와 AI가 분석한 표준 스펙 카드를 한곳에서
                확인하고 관리하세요.
              </p>
            </div>

            {user && (
              <div className="flex md:flex-col items-center md:items-end justify-between gap-gutter-md shrink-0">
                <div className="flex flex-col md:items-end">
                  <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                    {SAMPLE_MY_LOCATIONS.length}
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    등록한 공간
                  </span>
                </div>

                <button
                  type="button"
                  className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer"
                >
                  <span>+ 새 장소 등록</span>
                </button>
              </div>
            )}
          </section>

          {/* 2. 로그인 여부에 따른 콘텐츠 분기 */}
          {loading ? (
            /* 로그인 확인 중 스켈레톤 UI */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
              {[0, 1].map((index) => (
                <div
                  key={index}
                  className="h-80 rounded-md border border-light-outline-variant bg-light-surface-container-low animate-pulse"
                />
              ))}
            </div>
          ) : !user ? (
            /* 비로그인 상태 안내 카드 */
            <section
              aria-label="로그인 필요 안내"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest py-section px-gutter-lg flex flex-col items-center text-center gap-gutter-md"
            >
              <div className="w-12 h-12 rounded-full bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center">
                <LockIcon />
              </div>

              <div className="flex flex-col gap-gutter-xs max-w-md">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  로그인 후 내가 등록한 공간을 확인하세요
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                  등록한 장소의 AI 표준 스펙 카드와 대관 정보는 본인 계정으로
                  로그인한 상태에서만 안전하게 열람·관리할 수 있습니다.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="inline-flex items-center justify-center rounded bg-light-primary text-light-on-primary px-gutter-lg py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer"
              >
                로그인 · 회원가입
              </button>
            </section>
          ) : (
            /* 로그인 상태: 계정 요약 바 + 필터 + 내 등록 공간 카드 목록 */
            <>
              {/* 내 계정 요약 & 검색/카테고리 필터 */}
              <section
                aria-label="내 등록 공간 검색 및 필터"
                className="flex flex-col gap-gutter-md"
              >
                {/* 로그인 계정 및 등급/멤버십 표시 스트립 */}
                <div className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-studio-blue shrink-0"
                      aria-hidden="true"
                    />
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      <strong className="font-label text-light-on-surface">
                        {user.email}
                      </strong>{" "}
                      계정에 등록된 공간 목록입니다.
                    </span>
                  </div>

                  <div className="flex items-center gap-gutter-sm font-mono text-mono-sm uppercase text-light-outline">
                    <span>GRADE: {accountMeta?.grade ?? "user"}</span>
                    <span aria-hidden="true">·</span>
                    <span>PLAN: {accountMeta?.membership ?? "free"}</span>
                  </div>
                </div>

                {/* 검색창 및 카테고리 칩 */}
                <div className="flex flex-col lg:flex-row lg:items-center gap-gutter-md">
                  <div className="relative flex items-center w-full lg:max-w-xs shrink-0">
                    <SearchIcon />
                    <input
                      id="myloca-search"
                      type="search"
                      aria-label="내 등록 장소 검색"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder="내 공간 이름, 특징 검색"
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                  </div>

                  <div
                    role="group"
                    aria-label="공간 유형 필터"
                    className="flex flex-wrap items-center gap-gutter-xs"
                  >
                    {CATEGORIES.map((category) => {
                      const isSelected = activeCategory === category;
                      return (
                        <button
                          key={category}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setActiveCategory(category)}
                          className={`rounded-full px-gutter-md py-gutter-xs font-label text-label-sm transition-colors duration-state-change ease-state-change cursor-pointer ${
                            isSelected
                              ? "bg-light-primary text-light-on-primary"
                              : "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:border-light-outline hover:text-light-on-surface"
                          }`}
                        >
                          {category}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 내가 등록한 지역 카드 그리드 (첨부 이미지와 동일한 2열~3열 카드 디자인) */}
              {filteredLocations.length > 0 ? (
                <section
                  aria-label="내가 등록한 로케이션 목록"
                  className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch"
                >
                  {filteredLocations.map((location) => (
                    <article
                      key={location.id}
                      className="h-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col transition-colors duration-state-change ease-state-change hover:border-light-outline"
                    >
                      {/* 상단 16:9 썸네일 이미지 및 카테고리 알약 배지 */}
                      <div className="relative aspect-video bg-light-surface-container-low overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={location.imageUrl}
                          alt={location.imageAlt}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-3 left-3 rounded-full bg-light-surface-container-lowest/95 border border-light-outline-variant px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface">
                          {location.category}
                        </span>
                      </div>

                      {/* 하단 제목, 스펙 요약, AI SPEC READY 상태 및 표준 스펙 보기 링크 */}
                      <div className="p-gutter-md flex-1 flex flex-col justify-between gap-gutter-md">
                        <div className="flex flex-col gap-gutter-xs">
                          <h2 className="font-title text-title-md text-light-on-surface">
                            {location.title}
                          </h2>
                          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {location.specSummary}
                          </p>
                        </div>

                        <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between">
                          <span className="font-mono text-mono-sm text-light-outline uppercase">
                            {location.statusLabel}
                          </span>
                          <Link
                            href="#"
                            className="font-label text-label-sm text-light-on-surface hover:text-studio-blue transition-colors duration-state-change ease-state-change"
                          >
                            표준 스펙 보기 ↗
                          </Link>
                        </div>
                      </div>
                    </article>
                  ))}
                </section>
              ) : (
                /* 필터 결과가 없을 때 표시되는 안내 박스 */
                <div className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low py-section px-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
                  <p className="font-title text-title-md text-light-on-surface">
                    조건에 맞는 등록 공간이 없습니다.
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    다른 검색어나 카테고리를 선택하거나 새 장소를 등록해 보세요.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change ease-state-change cursor-pointer"
                  >
                    필터 초기화
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      {/* 비로그인 상태에서 로그인 버튼 클릭 시 열리는 팝업 모달 */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </>
  );
}
