"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  subscribeAllLocations,
  type StoredLocationItem,
} from "@/lib/location-service";

// 한 페이지에 표시할 최대 로케이션 개수 (요구사항: 최대 30개씩 페이징)
const PAGE_SIZE = 30;

// 입력 시간 정렬 방향 타입 ("desc": 최신 등록순 / "asc": 오래된 등록순)
type SortOrder = "desc" | "asc";

// 1. 상단 4가지 빠른 탐색 방식 카드 목록입니다.
const DISCOVERY_MODES = [
  {
    id: "script",
    title: "대본으로 찾기",
    description: "장면별 공간 후보",
    href: "/",
  },
  {
    id: "condition",
    title: "01 조건으로 찾기",
    description: "지역 · 채광 · 전력 · 주차",
    href: "#collection-filters",
  },
  {
    id: "image",
    title: "02 이미지로 찾기",
    description: "AI 시각 특징 대조",
    href: "/",
  },
  {
    id: "purpose",
    title: "03 목적별 추천",
    description: "영화 · 광고 · 화보 · 유튜브",
    href: "#location-grid",
  },
] as const;

// 2. 공간 유형 필터 카테고리 목록입니다.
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

// 3. 상세 조건 필터(실내·외, 채광, 전력, 주차) 선택지 목록입니다.
const CONDITION_TAGS = [
  "실내",
  "실외",
  "자연광",
  "전력",
  "주차",
] as const;

// Unix 밀리초를 "YYYY.MM.DD HH:mm" 형식의 한국어 날짜 문자열로 변환합니다.
function formatCreatedAt(millis: number): string {
  if (!millis) return "등록 시각 정보 없음";
  const date = new Date(millis);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}.${month}.${day} ${hours}:${minutes}`;
}

// Firestore 문서의 실제 필드들을 조합해 상세 조건 태그 일치 여부를 판별합니다.
function matchesConditionTag(item: StoredLocationItem, tag: string): boolean {
  const combined = [
    item.spaceType,
    item.lighting,
    item.power,
    item.parking,
    item.description,
    item.specSummary,
  ]
    .join(" ")
    .toLowerCase();

  switch (tag) {
    case "실내":
      return item.spaceType.includes("실내") || combined.includes("실내");
    case "실외":
      return item.spaceType.includes("실외") || combined.includes("실외");
    case "자연광":
      return (
        item.lighting.includes("자연광") ||
        item.lighting.includes("채광") ||
        combined.includes("자연광")
      );
    case "전력":
      return item.power.trim().length > 0 || combined.includes("전력");
    case "주차":
      return item.parking.trim().length > 0 || combined.includes("주차");
    default:
      return combined.includes(tag.toLowerCase());
  }
}

// 총 페이지 수가 많을 때도 페이징 버튼이 넘치지 않도록 표시할 페이지 번호 목록을 계산합니다.
function getVisiblePageNumbers(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);

  return pages;
}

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

// 조건 선택 바 우측의 펼치기(+) / 접기(-) SVG 아이콘입니다.
function TogglePlusIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      className="w-4 h-4 text-light-on-surface"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      {!isOpen && <path d="M12 5v14" />}
    </svg>
  );
}

// '표준 스펙 보기 ↗' 클릭 시 열리는 로케이션 상세 스펙 모달입니다.
// 민감 정보(암호화된 상세 주소·연락처)는 제외하고 공개 촬영 스펙과 다중 사진만 안전하게 표시합니다.
function ArchiveSpecModal({
  location,
  onClose,
}: {
  location: StoredLocationItem;
  onClose: () => void;
}) {
  // 모달 내부에서 현재 크게 보고 있는 이미지 인덱스 (0번이 대표 이미지)
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);

  // ESC 키로 모달을 닫을 수 있도록 키보드 이벤트를 연결합니다.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const currentImage =
    location.images[activeImageIndex] ?? location.images[0] ?? null;
  const mainImageUrl = currentImage?.url ?? location.imageUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-spec-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md"
    >
      {/* 어두운 반투명 배경 (클릭 시 닫힘) */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-xl overflow-hidden">
        {/* 상단 타이틀 바 */}
        <div className="flex items-start justify-between gap-gutter-md px-gutter-lg py-gutter-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-1">
            <span className="font-mono text-mono-sm uppercase text-accent-amber">
              {location.category} · {location.status}
            </span>
            <h2
              id="archive-spec-modal-title"
              className="font-headline text-headline-md text-light-on-surface"
            >
              {location.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="상세 스펙 닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low transition-colors cursor-pointer"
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

        {/* 본문: 대표 이미지 + 하단 다중 썸네일 갤러리 + 공개 촬영 스펙 */}
        <div className="p-gutter-lg flex flex-col gap-gutter-md max-h-[80vh] overflow-y-auto">
          <div className="flex flex-col sm:flex-row gap-gutter-lg items-start">
            {/* 좌측 이미지 영역 */}
            <div className="w-full sm:w-64 shrink-0 flex flex-col gap-2">
              <div className="relative w-full aspect-[4/3] rounded border border-light-outline-variant bg-light-surface-container-low overflow-hidden">
                {mainImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={mainImageUrl}
                    alt={`${location.title} 사진`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-mono text-mono-sm text-light-outline">
                    NO IMAGE
                  </div>
                )}
                {activeImageIndex === 0 && (
                  <span className="absolute top-2 left-2 rounded-full bg-light-primary/90 px-2 py-0.5 font-label text-[11px] text-light-on-primary">
                    대표
                  </span>
                )}
              </div>

              {/* 이미지가 2장 이상인 경우 썸네일 클릭 전환 */}
              {location.images.length > 1 && (
                <div className="grid grid-cols-5 gap-1.5">
                  {location.images.map((img, idx) => {
                    const isSelected = idx === activeImageIndex;
                    return (
                      <button
                        key={img.storagePath || `${img.url}-${idx}`}
                        type="button"
                        onClick={() => setActiveImageIndex(idx)}
                        aria-label={`${idx + 1}번째 사진 보기`}
                        className={`relative aspect-[4/3] rounded overflow-hidden border transition-colors cursor-pointer ${
                          isSelected
                            ? "border-light-primary ring-1 ring-light-primary"
                            : "border-light-outline-variant opacity-75 hover:opacity-100"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.url}
                          alt={`${location.title} 썸네일 ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 우측 촬영 스펙 항목 */}
            <dl className="flex-1 w-full grid grid-cols-2 gap-3">
              <div className="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-2.5">
                <dt className="font-mono text-mono-sm uppercase text-light-outline">
                  지역
                </dt>
                <dd className="font-body text-body-sm text-light-on-surface mt-0.5">
                  {location.region || "미기재"}
                </dd>
              </div>

              <div className="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-2.5">
                <dt className="font-mono text-mono-sm uppercase text-light-outline">
                  실내 · 외
                </dt>
                <dd className="font-body text-body-sm text-light-on-surface mt-0.5">
                  {location.spaceType || "미기재"}
                </dd>
              </div>

              <div className="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-2.5">
                <dt className="font-mono text-mono-sm uppercase text-light-outline">
                  채광
                </dt>
                <dd className="font-body text-body-sm text-light-on-surface mt-0.5">
                  {location.lighting || "미기재"}
                </dd>
              </div>

              <div className="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-2.5">
                <dt className="font-mono text-mono-sm uppercase text-light-outline">
                  전력
                </dt>
                <dd className="font-body text-body-sm text-light-on-surface mt-0.5">
                  {location.power || "미기재"}
                </dd>
              </div>

              <div className="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-2.5">
                <dt className="font-mono text-mono-sm uppercase text-light-outline">
                  주차
                </dt>
                <dd className="font-body text-body-sm text-light-on-surface mt-0.5">
                  {location.parking || "미기재"}
                </dd>
              </div>

              <div className="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-2.5">
                <dt className="font-mono text-mono-sm uppercase text-light-outline">
                  등록 일시
                </dt>
                <dd className="font-body text-body-sm text-light-on-surface tabular-nums mt-0.5">
                  {formatCreatedAt(location.createdAtMillis)}
                </dd>
              </div>
            </dl>
          </div>

          {location.description && (
            <div className="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-3">
              <span className="font-mono text-mono-sm uppercase text-light-outline">
                장소 설명
              </span>
              <p className="font-body text-body-sm text-light-on-surface whitespace-pre-line mt-1 leading-relaxed">
                {location.description}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// '로케이션 아카이브' 페이지에서 실제 Firestore `locations` 데이터를
// 입력 시간순 + 최대 30개씩 페이징하여 보여주는 메인 컴포넌트입니다.
export default function LocationCollection() {
  // Firestore `locations` 컬렉션에서 실시간으로 받아온 전체 장소 목록
  const [locations, setLocations] = useState<StoredLocationItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");

  // 검색어, 카테고리, 상세 조건, 입력 시간 정렬 방향 상태
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<CategoryType>("전체");
  const [isConditionOpen, setIsConditionOpen] = useState<boolean>(false);
  const [selectedConditions, setSelectedConditions] = useState<string[]>([]);
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  // 페이징 상태 (1페이지부터 시작, 한 페이지당 최대 30개)
  const [currentPage, setCurrentPage] = useState<number>(1);

  // 상세 스펙 모달에 표시할 선택된 장소
  const [selectedLocation, setSelectedLocation] =
    useState<StoredLocationItem | null>(null);

  // 페이지 전환 시 그리드 상단으로 부드럽게 스크롤하기 위한 참조(ref)
  const gridAnchorRef = useRef<HTMLDivElement>(null);

  // 컴포넌트가 마운트되면 Firestore `locations` 컬렉션을 실시간 구독합니다.
  useEffect(() => {
    const unsubscribe = subscribeAllLocations(
      (items) => {
        setLocations(items);
        setLoadError("");
        setIsLoading(false);
      },
      () => {
        setLoadError(
          "Firestore에서 로케이션 목록을 불러오지 못했습니다. 네트워크 상태나 권한을 확인한 뒤 새로고침해 주세요."
        );
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // 검색어·카테고리·상세 조건·정렬 방향이 바뀔 때 1페이지로 자동 복귀시키는 핸들러들입니다.
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleCategoryChange = (category: CategoryType) => {
    setActiveCategory(category);
    setCurrentPage(1);
  };

  const handleToggleCondition = (tag: string) => {
    setSelectedConditions((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
    setCurrentPage(1);
  };

  const handleSortOrderChange = (nextOrder: SortOrder) => {
    setSortOrder(nextOrder);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setActiveCategory("전체");
    setSelectedConditions([]);
    setCurrentPage(1);
  };

  // 필터링 + 입력 시간순 정렬을 적용한 전체 후보 목록을 계산합니다.
  const filteredLocations = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filtered = locations.filter((item) => {
      // 1. 카테고리 일치 여부
      const matchesCategory =
        activeCategory === "전체" || item.category === activeCategory;

      // 2. 검색어 일치 여부 (제목, 카테고리, 지역, 공간 형태, 채광/전력/주차, 설명, 스펙 요약)
      const searchableText = [
        item.title,
        item.category,
        item.region,
        item.spaceType,
        item.lighting,
        item.power,
        item.parking,
        item.description,
        item.specSummary,
      ]
        .join(" ")
        .toLowerCase();
      const matchesQuery =
        !normalizedQuery || searchableText.includes(normalizedQuery);

      // 3. 상세 조건 태그 모두 만족 여부
      const matchesConditions =
        selectedConditions.length === 0 ||
        selectedConditions.every((cond) => matchesConditionTag(item, cond));

      return matchesCategory && matchesQuery && matchesConditions;
    });

    // 입력 시간순 정렬 (desc: 최신 등록순 / asc: 오래된 등록순)
    return [...filtered].sort((a, b) => {
      if (a.createdAtMillis !== b.createdAtMillis) {
        return sortOrder === "desc"
          ? b.createdAtMillis - a.createdAtMillis
          : a.createdAtMillis - b.createdAtMillis;
      }
      return a.id.localeCompare(b.id);
    });
  }, [locations, searchQuery, activeCategory, selectedConditions, sortOrder]);

  // 전체 페이지 수와 현재 유효 페이지 번호(1 이상 totalPages 이하) 계산
  const totalPages = Math.max(
    1,
    Math.ceil(filteredLocations.length / PAGE_SIZE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  // 현재 페이지에 표시할 최대 30개 항목 슬라이스
  const startIndex = (safeCurrentPage - 1) * PAGE_SIZE;
  const pagedLocations = useMemo(
    () => filteredLocations.slice(startIndex, startIndex + PAGE_SIZE),
    [filteredLocations, startIndex]
  );

  // 표시 범위 텍스트 계산 (예: 1–7, 31–60)
  const displayStartNumber =
    filteredLocations.length === 0 ? 0 : startIndex + 1;
  const displayEndNumber = Math.min(
    startIndex + PAGE_SIZE,
    filteredLocations.length
  );

  // 페이지 변경 시 목록 상단으로 부드럽게 스크롤합니다.
  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    gridAnchorRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const visiblePageNumbers = useMemo(
    () => getVisiblePageNumbers(safeCurrentPage, totalPages),
    [safeCurrentPage, totalPages]
  );

  const isFiltered =
    searchQuery.trim().length > 0 ||
    activeCategory !== "전체" ||
    selectedConditions.length > 0;

  return (
    <main className="flex-1">
      <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin py-gutter-xl md:py-section flex flex-col gap-gutter-xl">
        {/* 1. 상단 4가지 빠른 탐색 방식 카드 스트립 */}
        <section
          aria-label="탐색 방식 전환"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm"
        >
          {DISCOVERY_MODES.map((mode) => (
            <Link
              key={mode.id}
              href={mode.href}
              className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs hover:border-light-outline hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change"
            >
              <span className="font-label text-label-md text-light-on-surface tabular-nums">
                {mode.title}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {mode.description}
              </span>
            </Link>
          ))}
        </section>

        {/* 2. 로케이션 컬렉션 상단 타이틀 및 실제 등록 건수 / 등록 버튼 */}
        <section
          aria-labelledby="collection-heading"
          className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg pb-gutter-lg border-b border-light-outline-variant"
        >
          <div className="flex flex-col gap-gutter-sm max-w-2xl">
            <span className="font-mono text-mono-sm uppercase text-accent-amber">
              THE LOCATION COLLECTION
            </span>
            <h1
              id="collection-heading"
              className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance"
            >
              장면이 시작될
              <br />
              공간을 찾습니다.
            </h1>
          </div>

          <div className="flex md:flex-col items-center md:items-end justify-between gap-gutter-md shrink-0">
            <div className="flex flex-col md:items-end">
              <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                {isLoading ? "—" : locations.length.toLocaleString()}
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                등록된 공간 후보
              </span>
            </div>

            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
            >
              <span>+ 나만의 장소 등록</span>
            </Link>
          </div>
        </section>

        {/* 3. 장소 검색, 카테고리 칩, 상세 조건 필터 및 입력 시간순 정렬 */}
        <section
          id="collection-filters"
          aria-label="장소 검색 및 조건 필터"
          className="flex flex-col gap-gutter-md"
        >
          <div className="flex flex-col lg:flex-row lg:items-center gap-gutter-md">
            {/* 검색 입력창 */}
            <div className="relative flex items-center w-full lg:max-w-xs shrink-0">
              <SearchIcon />
              <input
                id="collection-search"
                type="search"
                aria-label="장소 검색"
                value={searchQuery}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="공간 이름, 분위기, 지역"
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              />
            </div>

            {/* 공간 유형 카테고리 필터 칩 */}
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
                    onClick={() => handleCategoryChange(category)}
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

          {/* 조건 선택 토글 바 */}
          <div className="flex flex-col gap-gutter-sm">
            <button
              type="button"
              aria-expanded={isConditionOpen}
              onClick={() => setIsConditionOpen((prev) => !prev)}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md hover:border-light-outline transition-colors duration-state-change ease-state-change cursor-pointer"
            >
              <span className="font-label text-label-md text-light-on-surface">
                조건 선택
                {selectedConditions.length > 0 && (
                  <span className="ml-gutter-xs text-studio-blue tabular-nums">
                    ({selectedConditions.length})
                  </span>
                )}
              </span>
              <div className="flex items-center gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  실내·외, 채광, 전력, 주차 ·{" "}
                  {isLoading
                    ? "불러오는 중…"
                    : `${filteredLocations.length.toLocaleString()}곳`}
                </span>
                <TogglePlusIcon isOpen={isConditionOpen} />
              </div>
            </button>

            {isConditionOpen && (
              <div className="rounded border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  {CONDITION_TAGS.map((tag) => {
                    const isSelected = selectedConditions.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleToggleCondition(tag)}
                        className={`rounded-full px-gutter-md py-gutter-xs font-label text-label-sm transition-colors duration-state-change ease-state-change cursor-pointer ${
                          isSelected
                            ? "bg-studio-blue text-light-on-tertiary"
                            : "border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-on-surface"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                {selectedConditions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedConditions([]);
                      setCurrentPage(1);
                    }}
                    className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface underline underline-offset-2 cursor-pointer"
                  >
                    조건 초기화
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 입력 시간순 정렬 전환 및 현재 페이지/건수 안내 바 */}
          <div
            ref={gridAnchorRef}
            className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <span
                className="w-1.5 h-1.5 rounded-full bg-studio-blue shrink-0"
                aria-hidden="true"
              />
              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {isLoading
                  ? "Firestore에서 등록된 로케이션을 불러오고 있습니다…"
                  : filteredLocations.length > 0
                    ? `전체 ${filteredLocations.length.toLocaleString()}곳 중 ${displayStartNumber}–${displayEndNumber}번째 표시 (페이지당 최대 ${PAGE_SIZE}개)`
                    : "조건에 일치하는 등록 장소가 없습니다."}
              </p>
            </div>

            {/* 입력 시간순 정렬 토글 (최신 등록순 / 오래된순) */}
            <div
              role="group"
              aria-label="입력 시간 정렬 기준"
              className="flex items-center gap-1 shrink-0"
            >
              <button
                type="button"
                aria-pressed={sortOrder === "desc"}
                onClick={() => handleSortOrderChange("desc")}
                className={`rounded px-2.5 py-1 font-label text-label-sm transition-colors cursor-pointer ${
                  sortOrder === "desc"
                    ? "bg-light-surface-container text-light-on-surface"
                    : "text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                최신 등록순
              </button>
              <button
                type="button"
                aria-pressed={sortOrder === "asc"}
                onClick={() => handleSortOrderChange("asc")}
                className={`rounded px-2.5 py-1 font-label text-label-sm transition-colors cursor-pointer ${
                  sortOrder === "asc"
                    ? "bg-light-surface-container text-light-on-surface"
                    : "text-light-on-surface-variant hover:text-light-on-surface"
                }`}
              >
                오래된순
              </button>
            </div>
          </div>
        </section>

        {/* 4. 로딩 상태 / 오류 안내 / 실제 Firestore 로케이션 카드 그리드 */}
        {isLoading ? (
          <section
            aria-label="로케이션 목록 불러오는 중"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg"
          >
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-light-surface-container-low" />
                <div className="p-gutter-md flex flex-col gap-3">
                  <div className="h-5 w-2/3 rounded bg-light-surface-container" />
                  <div className="h-4 w-full rounded bg-light-surface-container-low" />
                  <div className="h-4 w-1/2 rounded bg-light-surface-container-low" />
                </div>
              </div>
            ))}
          </section>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-md border border-light-error/35 bg-light-surface-container-lowest p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
          >
            <div className="flex flex-col gap-1">
              <span className="font-mono text-mono-sm uppercase text-light-error">
                LOAD ERROR
              </span>
              <p className="font-body text-body-sm text-light-on-surface">
                {loadError}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="shrink-0 rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-xs font-label text-label-sm hover:bg-light-primary-container transition-colors cursor-pointer"
            >
              새로고침
            </button>
          </div>
        ) : pagedLocations.length > 0 ? (
          <>
            <section
              id="location-grid"
              aria-label="로케이션 후보 목록"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
            >
              {pagedLocations.map((location) => {
                const summaryLine =
                  location.specSummary ||
                  [location.spaceType, location.region, location.lighting]
                    .filter(Boolean)
                    .join(" · ") ||
                  `${location.category} 로케이션`;

                return (
                  <article
                    key={location.id}
                    className="h-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col transition-colors duration-state-change ease-state-change hover:border-light-outline"
                  >
                    {/* 상단 4:3 대표 이미지 (400×300 저장 비율 일치) 및 배지 */}
                    <div className="relative aspect-[4/3] bg-light-surface-container-low overflow-hidden">
                      {location.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={location.imageUrl}
                          alt={`${location.title} 대표 사진`}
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

                      {location.images.length > 1 && (
                        <span className="absolute bottom-2.5 right-2.5 rounded bg-light-primary/80 text-light-on-primary px-2 py-0.5 font-mono text-mono-sm tabular-nums">
                          +{location.images.length} PHOTOS
                        </span>
                      )}
                    </div>

                    {/* 하단 장소 제목, 스펙 요약, 등록 시각 및 상세 스펙 보기 */}
                    <div className="p-gutter-md flex-1 flex flex-col justify-between gap-gutter-md">
                      <div className="flex flex-col gap-1.5">
                        <h2 className="font-title text-title-md text-light-on-surface">
                          {location.title}
                        </h2>
                        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {summaryLine}
                        </p>
                        <span className="font-mono text-[11px] text-light-outline tabular-nums">
                          등록 {formatCreatedAt(location.createdAtMillis)}
                        </span>
                      </div>

                      <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between">
                        <span className="font-mono text-mono-sm text-light-outline uppercase">
                          {location.status || "AI SPEC READY"}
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
                );
              })}
            </section>

            {/* 5. 페이지당 최대 30개 페이징(Pagination) 컨트롤 바 */}
            <nav
              aria-label="로케이션 목록 페이지 이동"
              className="pt-gutter-md border-t border-light-outline-variant flex flex-col sm:flex-row items-center justify-between gap-gutter-md"
            >
              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                페이지 {safeCurrentPage} / {totalPages} · 총{" "}
                {filteredLocations.length.toLocaleString()}곳
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => handlePageChange(safeCurrentPage - 1)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  이전
                </button>

                {visiblePageNumbers.map((pageEntry, idx) =>
                  pageEntry === "ellipsis" ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-2 font-mono text-mono-sm text-light-outline"
                      aria-hidden="true"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={pageEntry}
                      type="button"
                      aria-current={
                        pageEntry === safeCurrentPage ? "page" : undefined
                      }
                      onClick={() => handlePageChange(pageEntry)}
                      className={`min-w-9 rounded px-2.5 py-1.5 font-mono text-mono-sm tabular-nums transition-colors cursor-pointer ${
                        pageEntry === safeCurrentPage
                          ? "bg-light-primary text-light-on-primary"
                          : "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
                      }`}
                    >
                      {pageEntry}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => handlePageChange(safeCurrentPage + 1)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  다음
                </button>
              </div>
            </nav>
          </>
        ) : (
          /* 6. 검색/필터 결과 또는 등록 장소가 0건일 때 안내 박스 */
          <div className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low py-section px-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
            <p className="font-title text-title-md text-light-on-surface">
              {isFiltered
                ? "조건에 맞는 등록 장소가 없습니다."
                : "아직 등록된 로케이션이 없습니다."}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {isFiltered
                ? "다른 검색어나 카테고리를 선택하거나 필터를 초기화해 보세요."
                : "첫 번째 촬영 장소를 등록하면 로케이션 아카이브에 실시간으로 표시됩니다."}
            </p>
            <div className="mt-gutter-xs flex flex-wrap items-center justify-center gap-gutter-sm">
              {isFiltered && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface hover:bg-light-surface-container transition-colors cursor-pointer"
                >
                  필터 초기화
                </button>
              )}
              <Link
                href="/register"
                className="rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-xs font-label text-label-sm hover:bg-light-primary-container transition-colors"
              >
                + 장소 등록하기
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* 표준 스펙 보기 상세 모달 */}
      {selectedLocation && (
        <ArchiveSpecModal
          key={selectedLocation.id}
          location={selectedLocation}
          onClose={() => setSelectedLocation(null)}
        />
      )}
    </main>
  );
}
