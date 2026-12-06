"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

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

// 3. 상세 조건 필터(지역, 채광, 전력, 주차) 선택지 목록입니다.
const CONDITION_TAGS = [
  "실내",
  "실외",
  "자연광",
  "전력 지원",
  "대관 협의",
  "화물 엘리베이터",
] as const;

// 로케이션 카드 한 장의 데이터 구조(타입)를 정의합니다.
interface LocationItem {
  id: string;
  category: Exclude<CategoryType, "전체">;
  title: string;
  specSummary: string;
  imageUrl: string;
  imageAlt: string;
  tags: string[];
}

// 4. 시안에 포함된 대표 로케이션 후보 6곳의 샘플 데이터입니다.
// 추후 Firebase Firestore 데이터베이스가 연결되면 이 부분을 DB 조회 결과로 교체하면 됩니다.
const LOCATIONS: LocationItem[] = [
  {
    id: "european-brick-street",
    category: "거리·도시",
    title: "유럽풍 벽돌 거리",
    specSummary: "실외 · 적벽돌 파사드 · 자연광 확산",
    imageUrl:
      "https://lh3.googleusercontent.com/aida/ALJJyrCqcOmrK-kTCWa0W_j9t990JBj4XYh0egkt8RsiHwYZz0QG1F6lmEHwoCb1NuHUb7PYomBulMiDL78eWzOokuQ9d3W7PHSqnRTeESSjb8adjenniyYFByvTp6309MUGIt_RgjUyE2LVyglYWHfACzcXvUyfDZqCwKRkiyh3OfZQWpQt9bp6lnM7tt-61oPdjWLWK7DwBMLsKECnABH4NbiTF6R_EepIVSh9YIBLK11duDldZZqFOCcGty99",
    imageAlt: "유럽풍 벽돌 거리 전경",
    tags: ["실외", "자연광"],
  },
  {
    id: "industrial-warehouse",
    category: "산업",
    title: "창고형 산업 공간",
    specSummary: "실내 · 층고 6.5m · 3상 전력 지원",
    imageUrl:
      "https://lh3.googleusercontent.com/aida/ALJJyrCAsiK7eIeHsw55P8ZxtahH93G9AdHVgQLRn0njzR8h4OGfvRMnHTPSeqRh8T9sp3fWKXLr20X2A0nbfFdzcaf05ZRiQY6jfBdCAd17xUGnaEl8r27hBNdj8Bpu5kZaEpLLa85KzcsnKKfG3IwcppUGcAnA1vW-OPnf4Yua-oXTeOsrNtHUIRFRwM73JiaoG1hRfov_bcYNImA3hww5aEYoI8kreH7Gi5SmRN20ztwj-IW6kSeQGbMd51utqACNleqwBw",
    imageAlt: "창고형 산업 공간 내부",
    tags: ["실내", "전력 지원"],
  },
  {
    id: "glass-ceiling-hall",
    category: "공공·업무",
    title: "유리 천장의 대형 홀",
    specSummary: "실내 · 천창 채광 · 넓은 이동 동선",
    imageUrl:
      "https://lh3.googleusercontent.com/aida/ALJJyrAKa3bEgRzaqdWd6qh0fNNlMLJM97Ru6mdgmyvD-28m4tw3hcGq3IK9FVMJB-wTuv8MgCKULAG3TczHYJ0dTvl4oCqWTlxTT4g1O4IZPF6JXx5X7SzLCm5fGH1lNr_rIzyx7mDShMoNA5cqVPmTe1-CidN0nQVxJfwqgC8IMISZ1fP2ojlYfIij4oIAEj1yG7i-K1Rr8O8BobWv-T8lKRu37spB_LQii4YHfGWj3UW49tsfTba-4aR92hg",
    imageAlt: "유리 천장의 대형 홀",
    tags: ["실내", "자연광"],
  },
  {
    id: "hanok-courtyard",
    category: "전통",
    title: "도심 속 한옥 마당",
    specSummary: "실내·외 연결 · 목조 마루 · 오후 사광",
    imageUrl:
      "https://lh3.googleusercontent.com/aida/ALJJyrBmD_jTP5xxIhabbQ2JcYmGsD8T7AYP0luEWuJ1i1EzFB4Z2n69vCRNALUjB4C0r-NBClnxNi6Io0UAQcdveI-LDZmpcjyCpEytnscU39i9lniqQNq_FO12re-fDo8-Y7mWxF2A9Y3BBhdggt4L-l0JWVQC6cnQiWe9wRS_ssgd4I-ZaIq1bZn1_oyFfHRsEgDrV8cdI8d0siOilx3GnTazs4uaeCXaMgpG95Wjx1kblkgi2E_ui15pGwSZgo9d",
    imageAlt: "도심 속 한옥 마당",
    tags: ["실내", "실외", "자연광"],
  },
  {
    id: "wooden-table-cafe",
    category: "상업",
    title: "창가와 목재 테이블의 카페",
    specSummary: "실내 · 남향 통창 · 대관 협의 가능",
    imageUrl:
      "https://lh3.googleusercontent.com/aida/ALJJyrAVKuqfnmrOP_gQ73tfgOHH3THpcB4DqpEHey3p0C1Jor7-X0l6nIaE5zb1rCwnqm4blTTFn7DHq87tsOykOlR6xlp3u6PWKbPX_IR1wZQSzpHThxtaJzRWH1AKhk_09QCfrRurkMt31PMhAHmqCPm79UFdBuxjQaSWkE7jkSdSOwhQ9hRt5UvI_lP1OqkDuofACgOir_a8-nMiM2CU-w_qUviigq6DJ34NgwQHDWjj8zAVEcUE12OK",
    imageAlt: "창가와 목재 테이블의 카페",
    tags: ["실내", "자연광", "대관 협의"],
  },
  {
    id: "sunset-skyline-rooftop",
    category: "자연",
    title: "노을과 스카이라인의 옥상",
    specSummary: "실외 · 360도 조망 · 화물 엘리베이터",
    imageUrl:
      "https://lh3.googleusercontent.com/aida/ALJJyrAloOah7MHtVjrFsY2Z7fPFka301zw3imkXp1PzBdyMA1Lci0bVwUaKkn94C5mHoa-4cCkB1-g4ujNg9tmHOTnlznC1NfhnpfvG7-pIG7Atx65FZXW0mS-o73X2WOzXVCGQ3RfEvr7T2YM7lmX0tQ_XF6KFRTDdXheVXMgGv7OWM5WPQUzgpOIEzRCIY9C83ZxeGbV1MGwO_UFa9IwEijpdWBjVTxLfRfysA60LMNaczi9H41Kr_l2Nrsak2LFl",
    imageAlt: "노을과 스카이라인의 옥상",
    tags: ["실외", "화물 엘리베이터"],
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

// '표준화 아카이브' 메뉴에서 표시되는 로케이션 컬렉션 컴포넌트입니다.
export default function LocationCollection() {
  // 사용자가 검색창에 입력한 검색어 상태
  const [searchQuery, setSearchQuery] = useState<string>("");
  // 현재 선택된 공간 유형 카테고리 (기본값: "전체")
  const [activeCategory, setActiveCategory] = useState<CategoryType>("전체");
  // '조건 선택' 상세 필터 패널이 열려 있는지 여부
  const [isConditionOpen, setIsConditionOpen] = useState<boolean>(false);
  // 선택된 상세 조건 태그 목록 (예: ["실내", "자연광"])
  const [selectedConditions, setSelectedConditions] = useState<string[]>([]);

  // 상세 조건 태그를 클릭했을 때 추가하거나 해제하는 토글 함수입니다.
  const handleToggleCondition = (tag: string) => {
    setSelectedConditions((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  // 모든 필터(검색어, 카테고리, 상세 조건)를 한 번에 초기화하는 함수입니다.
  const handleResetFilters = () => {
    setSearchQuery("");
    setActiveCategory("전체");
    setSelectedConditions([]);
  };

  // 현재 검색어·카테고리·상세 조건에 맞는 장소 카드 목록을 실시간으로 계산합니다.
  const filteredLocations = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return LOCATIONS.filter((item) => {
      // 1. 카테고리 일치 여부 확인
      const matchesCategory =
        activeCategory === "전체" || item.category === activeCategory;

      // 2. 검색어 일치 여부 확인 (제목, 카테고리, 스펙 요약 모두 검색 대상에 포함)
      const matchesQuery =
        !normalizedQuery ||
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.category.toLowerCase().includes(normalizedQuery) ||
        item.specSummary.toLowerCase().includes(normalizedQuery);

      // 3. 선택한 상세 조건 태그를 모두 포함하는지 확인
      const matchesConditions =
        selectedConditions.length === 0 ||
        selectedConditions.every((cond) => item.tags.includes(cond));

      return matchesCategory && matchesQuery && matchesConditions;
    });
  }, [searchQuery, activeCategory, selectedConditions]);

  // 필터가 하나라도 적용되어 있는지 여부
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

        {/* 2. 로케이션 컬렉션 상단 타이틀 및 등록 버튼 영역 */}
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
            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
              실제 답사 사진과 AI 표준화 스펙으로 살펴보는 공간 후보. 조건을
              비교하고 다음 작품의 장소를 담아보세요.
            </p>
          </div>

          <div className="flex md:flex-col items-center md:items-end justify-between gap-gutter-md shrink-0">
            <div className="flex flex-col md:items-end">
              <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                24
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                공간 후보
              </span>
            </div>

            <button
              type="button"
              className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer"
            >
              <span>+ 나만의 장소 등록</span>
            </button>
          </div>
        </section>

        {/* 3. 장소 검색, 카테고리 칩 및 상세 조건 필터 영역 */}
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
                onChange={(event) => setSearchQuery(event.target.value)}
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
                  지역, 채광, 전력, 주차, 대관 조건 · 24곳
                </span>
                <TogglePlusIcon isOpen={isConditionOpen} />
              </div>
            </button>

            {/* 조건 선택 바를 클릭하면 펼쳐지는 상세 조건 태그 패널 */}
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
                    onClick={() => setSelectedConditions([])}
                    className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface underline underline-offset-2 cursor-pointer"
                  >
                    조건 초기화
                  </button>
                )}
              </div>
            )}
          </div>

          {/* AI 표준 스펙 안내 스트립 및 표시 개수 */}
          <div className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="w-1.5 h-1.5 rounded-full bg-studio-blue shrink-0"
                aria-hidden="true"
              />
              <p className="font-body text-body-sm text-light-on-surface-variant">
                AI가 사진에서 추출한 시각 특징과 현장 촬영 조건은 각 장소의 표준
                스펙 카드에서 함께 확인할 수 있습니다.
              </p>
            </div>
            <span className="hidden sm:inline-block font-mono text-mono-sm text-light-outline tabular-nums shrink-0">
              {isFiltered
                ? `${filteredLocations.length} SHOWN`
                : `${LOCATIONS.length} FEATURED`}
            </span>
          </div>
        </section>

        {/* 4. 로케이션 카드 그리드 목록 */}
        {filteredLocations.length > 0 ? (
          <section
            id="location-grid"
            aria-label="로케이션 후보 목록"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch"
          >
            {filteredLocations.map((location) => (
              <article
                key={location.id}
                className="h-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col transition-colors duration-state-change ease-state-change hover:border-light-outline"
              >
                {/* 상단 16:9 썸네일 이미지 및 카테고리 배지 */}
                <div className="relative aspect-video bg-light-surface-container-low overflow-hidden">
                  {/* 외부 샘플 이미지 URL을 그대로 로드하기 위해 표준 img 태그를 사용합니다 */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={location.imageUrl}
                    alt={location.imageAlt}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 left-3 rounded-full bg-light-surface-container-lowest/95 border border-light-outline-variant px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface">
                    {location.category}
                  </span>
                </div>

                {/* 하단 장소 제목, 스펙 요약 및 상세 링크 */}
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
                      AI SPEC READY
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
          /* 5. 검색/필터 결과가 0건일 때 표시되는 안내 박스 (Empty State) */
          <div className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low py-section px-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
            <p className="font-title text-title-md text-light-on-surface">
              표시할 장소가 없습니다.
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              다른 검색어나 카테고리를 선택하거나 새 장소를 등록할 수 있습니다.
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
      </div>
    </main>
  );
}
