"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import AuthModal from "@/components/auth-modal";
import {
  subscribeMyLocations,
  type StoredLocationItem,
} from "@/lib/location-service";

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

// 카드의 '표준 스펙 보기 ↗'를 눌렀을 때 Firestore에 저장된 상세 정보를 보여주는 모달입니다.
function LocationSpecModal({
  location,
  onClose,
}: {
  location: StoredLocationItem;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="spec-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md"
    >
      {/* 반투명 배경 (클릭 시 닫기) */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-xl overflow-hidden">
        {/* 상단 타이틀 바 */}
        <div className="flex items-start justify-between gap-gutter-md px-gutter-lg py-gutter-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm uppercase text-accent-amber">
              {location.category} · {location.status}
            </span>
            <h2
              id="spec-modal-title"
              className="font-headline text-headline-md text-light-on-surface"
            >
              {location.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="상세 스펙 닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change cursor-pointer"
          >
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
          </button>
        </div>

        {/* 본문: 저장된 400x300 이미지 + 상세 스펙 항목 */}
        <div className="p-gutter-lg flex flex-col gap-gutter-md max-h-[75vh] overflow-y-auto">
          <div className="flex flex-col sm:flex-row gap-gutter-md items-start">
            <div className="w-44 aspect-[4/3] shrink-0 rounded border border-light-outline-variant bg-light-surface-container-low overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={location.imageUrl}
                alt={location.title}
                className="w-full h-full object-cover"
              />
            </div>

            <dl className="flex-1 grid grid-cols-1 gap-gutter-xs font-body text-body-sm">
              <div className="flex justify-between gap-gutter-sm border-b border-light-outline-variant pb-1">
                <dt className="text-light-on-surface-variant">공개 지역</dt>
                <dd className="font-label text-light-on-surface text-right">
                  {location.region || "-"}
                </dd>
              </div>
              <div className="flex justify-between gap-gutter-sm border-b border-light-outline-variant pb-1">
                <dt className="text-light-on-surface-variant">실내·외 구분</dt>
                <dd className="font-label text-light-on-surface text-right">
                  {location.spaceType || "-"}
                </dd>
              </div>
              <div className="flex justify-between gap-gutter-sm border-b border-light-outline-variant pb-1">
                <dt className="text-light-on-surface-variant">채광 조건</dt>
                <dd className="font-label text-light-on-surface text-right">
                  {location.lighting || "-"}
                </dd>
              </div>
              <div className="flex justify-between gap-gutter-sm border-b border-light-outline-variant pb-1">
                <dt className="text-light-on-surface-variant">전력 · 층고</dt>
                <dd className="font-label text-light-on-surface text-right">
                  {location.power || "-"}
                </dd>
              </div>
              <div className="flex justify-between gap-gutter-sm">
                <dt className="text-light-on-surface-variant">주차 · 동선</dt>
                <dd className="font-label text-light-on-surface text-right">
                  {location.parking || "-"}
                </dd>
              </div>
            </dl>
          </div>

          {location.description && (
            <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface">
                공간 상세 설명
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant whitespace-pre-line">
                {location.description}
              </p>
            </div>
          )}

          <p className="font-body text-body-sm text-light-outline">
            상세 주소 및 담당자 연락처는 보안상 AES-256-GCM으로 암호화되어
            데이터베이스에 보관 중입니다.
          </p>
        </div>
      </div>
    </div>
  );
}

// 로그인한 사용자의 Firestore `locations` 컬렉션을 실시간 구독해 보여주는 내부 보드입니다.
function MyLocationsBoard({
  ownerUid,
  userEmail,
  grade,
  membership,
}: {
  ownerUid: string;
  userEmail: string | null;
  grade: string;
  membership: string;
}) {
  // Firestore에서 실시간으로 받아온 내 등록 장소 목록
  const [locations, setLocations] = useState<StoredLocationItem[]>([]);
  // 최초 Firestore 응답을 기다리는 로딩 상태
  const [isFetching, setIsFetching] = useState<boolean>(true);
  // Firestore 조회 중 발생한 오류 메시지
  const [fetchError, setFetchError] = useState<string>("");

  // 검색어, 카테고리 필터, 상세 스펙 모달 대상
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<CategoryType>("전체");
  const [selectedLocation, setSelectedLocation] =
    useState<StoredLocationItem | null>(null);

  // 컴포넌트가 마운트되면 Firestore `locations` 컬렉션에서 내 등록 장소만 실시간 구독합니다.
  useEffect(() => {
    const unsubscribe = subscribeMyLocations(
      ownerUid,
      (items) => {
        setLocations(items);
        setFetchError("");
        setIsFetching(false);
      },
      () => {
        setFetchError(
          "등록된 장소 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."
        );
        setIsFetching(false);
      }
    );

    // 페이지를 벗어날 때 실시간 구독을 깔끔하게 해제합니다.
    return () => unsubscribe();
  }, [ownerUid]);

  // 검색어와 카테고리에 맞는 내 등록 장소 목록을 실시간으로 필터링합니다.
  const filteredLocations = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return locations.filter((item) => {
      const matchesCategory =
        activeCategory === "전체" || item.category === activeCategory;
      const matchesQuery =
        !normalizedQuery ||
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery) ||
        item.region.toLowerCase().includes(normalizedQuery) ||
        item.specSummary.toLowerCase().includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [locations, searchQuery, activeCategory]);

  // 필터 초기화 함수
  const handleResetFilters = () => {
    setSearchQuery("");
    setActiveCategory("전체");
  };

  return (
    <>
      {/* 1. My Loca 상단 타이틀 및 실제 등록 개수 헤더 */}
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
            직접 등록한 촬영 장소와 AI 표준 스펙 카드를 Firestore에서 실시간으로
            확인하고 관리하세요.
          </p>
        </div>

        <div className="flex md:flex-col items-center md:items-end justify-between gap-gutter-md shrink-0">
          <div className="flex flex-col md:items-end">
            <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
              {isFetching ? "-" : locations.length}
            </span>
            <span className="font-label text-label-sm text-light-on-surface-variant">
              등록한 공간
            </span>
          </div>

          <Link
            href="/register"
            className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
          >
            <span>+ 새 장소 등록</span>
          </Link>
        </div>
      </section>

      {/* 2. 내 계정 요약 및 검색/카테고리 필터 */}
      <section
        aria-label="내 등록 공간 검색 및 필터"
        className="flex flex-col gap-gutter-md"
      >
        <div className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span
              className="w-1.5 h-1.5 rounded-full bg-studio-blue shrink-0"
              aria-hidden="true"
            />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              <strong className="font-label text-light-on-surface">
                {userEmail}
              </strong>{" "}
              계정으로 Firestore에 저장된 공간 목록입니다.
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm font-mono text-mono-sm uppercase text-light-outline">
            <span>GRADE: {grade}</span>
            <span aria-hidden="true">·</span>
            <span>PLAN: {membership}</span>
          </div>
        </div>

        {/* 등록된 장소가 1개 이상일 때만 검색 및 카테고리 필터를 표시합니다 */}
        {locations.length > 0 && (
          <div className="flex flex-col lg:flex-row lg:items-center gap-gutter-md">
            <div className="relative flex items-center w-full lg:max-w-xs shrink-0">
              <SearchIcon />
              <input
                id="myloca-search"
                type="search"
                aria-label="내 등록 장소 검색"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="내 공간 이름, 지역, 특징 검색"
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
        )}
      </section>

      {/* 3. Firestore 조회 결과 영역 (로딩 / 에러 / 비어 있음 / 카드 목록) */}
      {fetchError ? (
        <div
          role="alert"
          className="rounded-md border border-light-error/30 bg-light-error/5 p-gutter-lg text-center font-body text-body-sm text-light-error"
        >
          {fetchError}
        </div>
      ) : isFetching ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-80 rounded-md border border-light-outline-variant bg-light-surface-container-low animate-pulse"
            />
          ))}
        </div>
      ) : locations.length === 0 ? (
        /* 아직 Firestore에 등록한 장소가 하나도 없는 경우 */
        <div className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest py-section px-gutter-lg text-center flex flex-col items-center gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs max-w-md">
            <p className="font-headline text-headline-md text-light-on-surface">
              아직 등록한 로케이션이 없습니다
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
              사진과 기초 정보를 입력해 첫 번째 촬영 장소를 등록해 보세요. 등록한
              장소는 이곳에 실시간으로 표시됩니다.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex items-center justify-center rounded bg-light-primary text-light-on-primary px-gutter-lg py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-primary-container"
          >
            + 첫 장소 등록하기
          </Link>
        </div>
      ) : filteredLocations.length > 0 ? (
        /* Firestore에서 불러온 내 등록 장소 카드 그리드 */
        <section
          aria-label="내가 등록한 로케이션 목록"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
        >
          {filteredLocations.map((location) => (
            <article
              key={location.id}
              className="h-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col transition-colors duration-state-change ease-state-change hover:border-light-outline"
            >
              {/* 상단 썸네일 이미지 (Firebase Storage 300x300 저장 URL) 및 카테고리 알약 배지 */}
              <div className="relative aspect-video bg-light-surface-container-low overflow-hidden">
                {location.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={location.imageUrl}
                    alt={location.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-mono text-mono-sm text-light-outline">
                    NO IMAGE
                  </div>
                )}
                <span className="absolute top-3 left-3 rounded-full bg-light-surface-container-lowest/95 border border-light-outline-variant px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface">
                  {location.category}
                </span>
              </div>

              {/* 하단 제목, 스펙 요약, 상태 및 상세 스펙 보기 버튼 */}
              <div className="p-gutter-md flex-1 flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-title text-title-md text-light-on-surface">
                    {location.title}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {location.specSummary ||
                      [location.spaceType, location.region]
                        .filter(Boolean)
                        .join(" · ")}
                  </p>
                </div>

                <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between">
                  <span className="font-mono text-mono-sm text-light-outline uppercase">
                    {location.status}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedLocation(location)}
                    className="font-label text-label-sm text-light-on-surface hover:text-studio-blue transition-colors duration-state-change ease-state-change cursor-pointer"
                  >
                    표준 스펙 보기 ↗
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      ) : (
        /* 검색/카테고리 필터 결과가 0건인 경우 */
        <div className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low py-section px-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
          <p className="font-title text-title-md text-light-on-surface">
            조건에 맞는 등록 공간이 없습니다.
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            다른 검색어나 카테고리를 선택하거나 필터를 초기화해 보세요.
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

      {/* '표준 스펙 보기 ↗' 클릭 시 열리는 상세 정보 모달 */}
      {selectedLocation && (
        <LocationSpecModal
          location={selectedLocation}
          onClose={() => setSelectedLocation(null)}
        />
      )}
    </>
  );
}

// 헤더의 'My Loca' 메뉴를 눌렀을 때 내가 등록한 지역 정보를 보여주는 컴포넌트입니다.
export default function MyLoca() {
  // 현재 로그인한 사용자 정보와 Firestore 등급/멤버십 정보를 가져옵니다.
  const { user, accountMeta, loading } = useAuth();
  // 비로그인 상태에서 로그인 버튼을 눌렀을 때 팝업을 띄우기 위한 상태
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  return (
    <>
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin py-gutter-xl md:py-section flex flex-col gap-gutter-xl">
          {loading ? (
            /* 최초 로그인 여부 확인 중 스켈레톤 UI */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  className="h-80 rounded-md border border-light-outline-variant bg-light-surface-container-low animate-pulse"
                />
              ))}
            </div>
          ) : !user ? (
            /* 비로그인 상태 안내 화면 */
            <>
              <section
                aria-labelledby="myloca-guest-heading"
                className="flex flex-col gap-gutter-sm pb-gutter-lg border-b border-light-outline-variant"
              >
                <span className="font-mono text-mono-sm uppercase text-accent-amber">
                  MY LOCA · REGISTERED SPACES
                </span>
                <h1
                  id="myloca-guest-heading"
                  className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance"
                >
                  내가 등록한
                  <br />
                  로케이션 공간
                </h1>
                <p className="font-body text-body-lg text-light-on-surface-variant text-pretty max-w-2xl">
                  직접 등록한 촬영 장소와 AI 표준 스펙 카드를 한곳에서 확인하고
                  관리하세요.
                </p>
              </section>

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
            </>
          ) : (
            /* 로그인 상태: 계정이 바뀌면 key로 보드를 깔끔하게 초기화하고 Firestore 실시간 구독 시작 */
            <MyLocationsBoard
              key={user.uid}
              ownerUid={user.uid}
              userEmail={user.email}
              grade={accountMeta?.grade ?? "user"}
              membership={accountMeta?.membership ?? "free"}
            />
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
