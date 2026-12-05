"use client";

import { useRef, useState, type FormEvent } from "react";

// 컴포저 카드의 동작 모드를 나타내는 타입입니다.
// - "search": 장면·조건으로 장소 찾기 모드
// - "analyze": 사진·기초 정보로 AI 분석 체험 모드
type ComposerMode = "search" | "analyze";

// 각 모드에 따라 바뀌는 입력창 안내 문구, 하단 설명, 버튼 문구를 한곳에서 관리합니다.
const MODE_CONFIG: Record<
  ComposerMode,
  {
    tabLabel: string;
    placeholder: string;
    helperText: string;
    submitLabel: string;
  }
> = {
  search: {
    tabLabel: "장면·조건으로 찾기",
    placeholder:
      "찾고 싶은 장면·촬영 조건을 입력하거나, 분석할 장소 설명을 적어보세요",
    helperText:
      "로그인 없이도 표준화된 로케이션 스펙과 AI 분석 예시를 바로 확인할 수 있어요.",
    submitLabel: "AI로 장소 찾기 · 분석하기 ↑",
  },
  analyze: {
    tabLabel: "사진 올려 AI 분석 체험",
    placeholder:
      "장소 주소, 면적, 층고 등 기초 정보나 공간 특징을 적어주세요 (사진 업로드는 다음 단계에서 진행)",
    helperText:
      "기초 정보와 사진을 입력하면 AI가 채광·동선·촬영 조건을 표준 스펙으로 변환합니다.",
    submitLabel: "AI 분석 리포트 체험하기 ↑",
  },
};

// 빠른 시작 예시 칩(Starter Chips) 데이터 목록입니다.
// prefix가 있는 항목은 앞쪽에 주황색 모노스페이스 코드(예: S#4)를 함께 표시합니다.
const STARTER_CHIPS: Array<{
  id: string;
  prefix?: string;
  label: string;
  samplePrompt: string;
}> = [
  {
    id: "studio-natural-light",
    label: "남향 통창 · 오후 자연광 · 주차 3대 이상 스튜디오",
    samplePrompt: "남향 통창 · 오후 자연광 · 주차 3대 이상 스튜디오",
  },
  {
    id: "abandoned-factory",
    prefix: "S#4",
    label: "천고 높은 폐공장 / 실외 연결 / 전력 30kW",
    samplePrompt: "S#4. 천고 높은 폐공장 / 실외 연결 / 전력 30kW",
  },
  {
    id: "upload-sample-report",
    label: "내 공간 사진 올리고 AI 표준화 리포트 먼저 보기",
    samplePrompt: "내 공간 사진 올리고 AI 표준화 리포트 먼저 보기",
  },
];

// 비로그인 이용 안내 영역에 쓰이는 인증 방패 아이콘(SVG)입니다.
// 외부 아이콘 폰트 로딩 없이 즉시 깔끔하게 표시되도록 직접 SVG로 작성했습니다.
function VerifiedShieldIcon() {
  return (
    <svg
      className="w-5 h-5 text-studio-blue mt-0.5 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

// 처음 접속한 비로그인 사용자에게 표시되는 Hero 섹션 컴포넌트입니다.
export default function Hero() {
  // 현재 선택된 컴포저 탭 상태 ("search"가 기본값)
  const [mode, setMode] = useState<ComposerMode>("search");
  // 사용자가 입력창(textarea)에 작성한 내용 상태
  const [prompt, setPrompt] = useState<string>("");
  // 입력창 우측 상단에 표시할 상태 안내 메시지 (빈 문자열이면 숨김)
  const [statusMessage, setStatusMessage] = useState<string>("");
  // 칩 클릭이나 빈 값 제출 시 입력창으로 커서를 이동시키기 위한 참조(ref)
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 현재 선택된 모드에 해당하는 문구 묶음을 가져옵니다.
  const currentConfig = MODE_CONFIG[mode];

  // 빠른 시작 예시 칩을 클릭했을 때 실행되는 함수입니다.
  const handleStarterChipClick = (samplePrompt: string) => {
    setPrompt(samplePrompt);
    setStatusMessage("예시 입력됨");
    // 사용자가 바로 이어서 수정할 수 있도록 입력창에 포커스를 줍니다.
    textareaRef.current?.focus();
  };

  // 폼 제출(버튼 클릭) 시 실행되는 함수입니다.
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    // 브라우저 기본 새로고침 동작을 막습니다.
    event.preventDefault();

    // 공백만 있거나 비어 있으면 입력창으로 커서를 돌려보냅니다.
    if (!prompt.trim()) {
      textareaRef.current?.focus();
      return;
    }

    // 추후 실제 AI 검색/분석 API와 연결될 자리입니다.
    setStatusMessage("AI 표준 스펙 매칭을 준비합니다…");
  };

  return (
    <main className="flex-1 flex flex-col justify-center">
      <div className="w-full max-w-3xl mx-auto px-gutter-md md:px-page-margin py-section md:py-16 flex flex-col gap-gutter-xl">
        {/* 1. Hero 메인 타이틀 섹션 */}
        <section
          aria-labelledby="hero-heading"
          className="flex flex-col items-start gap-gutter-md"
        >
          {/* 메인 타이틀 (특별한 타이틀 폰트 Dongle을 적용하고 싶다면 font-display를 font-dongle로 바꾸면 됩니다) */}
          <h1
            id="hero-heading"
            className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance"
          >
            장소의 사진 한 장이
            <br />
            촬영 가능한 스펙이 됩니다.
          </h1>

          {/* 서비스 핵심 가치를 설명하는 서브 문구 */}
          <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
            사진과 기초 정보만 등록하면 AI가 시각적 특징을 분석해
            <br />
            업로더와 실수요자 모두를 위한 표준 촬영 정보로 정리합니다.
          </p>
        </section>

        {/* 2. 중앙 인터랙티브 컴포저 카드 (탐색 & AI 분석 체험 전환) */}
        <section
          aria-label="AI 로케이션 탐색 및 분석 시작"
          className="flex flex-col gap-gutter-md"
        >
          <form
            onSubmit={handleSubmit}
            className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-sm transition-colors duration-state-change ease-state-change focus-within:border-light-primary focus-within:ring-1 focus-within:ring-light-primary"
          >
            {/* 상단 모드 전환 탭 바 */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md md:px-gutter-lg py-gutter-sm border-b border-light-outline-variant">
              <div
                role="tablist"
                aria-label="시작 방식 선택"
                className="flex items-center gap-gutter-xs"
              >
                {(["search", "analyze"] as const).map((tabMode) => {
                  const isActive = mode === tabMode;
                  return (
                    <button
                      key={tabMode}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setMode(tabMode)}
                      className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm transition-colors duration-state-change ease-state-change cursor-pointer ${
                        isActive
                          ? "bg-light-surface-container text-light-on-surface"
                          : "text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low"
                      }`}
                    >
                      {MODE_CONFIG[tabMode].tabLabel}
                    </button>
                  );
                })}
              </div>

              <span className="font-mono text-mono-sm uppercase text-light-outline">
                GUEST PREVIEW
              </span>
            </div>

            {/* 중앙 프롬프트 입력 영역 */}
            <div className="p-gutter-md md:p-gutter-lg pb-gutter-sm">
              <div className="flex items-center justify-between mb-gutter-sm">
                <label
                  htmlFor="loca-prompt-input"
                  className="font-mono text-mono-sm uppercase text-light-outline"
                >
                  SCENE SPEC OR LOCATION INPUT
                </label>

                {/* 예시 입력 또는 제출 시에만 상태 메시지를 보여줍니다 */}
                {statusMessage && (
                  <span
                    role="status"
                    className="font-label text-label-sm text-studio-blue"
                  >
                    {statusMessage}
                  </span>
                )}
              </div>

              <textarea
                ref={textareaRef}
                id="loca-prompt-input"
                name="locaPrompt"
                rows={4}
                value={prompt}
                onChange={(event) => {
                  setPrompt(event.target.value);
                  // 사용자가 직접 내용을 수정하기 시작하면 기존 상태 안내를 초기화합니다.
                  if (statusMessage) setStatusMessage("");
                }}
                placeholder={currentConfig.placeholder}
                className="w-full resize-none border-0 bg-transparent p-0 font-body text-body-lg text-light-on-surface placeholder:text-light-outline focus:ring-0 focus:outline-none"
              />
            </div>

            {/* 하단 안내 문구 및 실행 버튼 영역 */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md px-gutter-md md:px-gutter-lg py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low rounded-b-lg">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {currentConfig.helperText}
              </p>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary text-light-on-primary px-gutter-lg py-gutter-sm font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 shrink-0 cursor-pointer"
              >
                <span>{currentConfig.submitLabel}</span>
              </button>
            </div>
          </form>

          {/* 3. 빠른 시작 예시 칩(Starter Chips) 목록 */}
          <div
            aria-label="빠른 시작 예시"
            className="flex flex-wrap items-center gap-gutter-sm"
          >
            {STARTER_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => handleStarterChipClick(chip.samplePrompt)}
                className="inline-flex items-center gap-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-outline hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary text-left cursor-pointer"
              >
                {chip.prefix && (
                  <span
                    className="font-mono text-mono-sm text-accent-amber tabular-nums"
                    aria-hidden="true"
                  >
                    {chip.prefix}
                  </span>
                )}
                <span className="font-label text-label-md">{chip.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 4. 업로더/실수요자 역할별 가치 안내 & 비로그인 이용 안내 */}
        <section
          aria-label="서비스 구조 및 비로그인 이용 안내"
          className="flex flex-col gap-gutter-md"
        >
          {/* 양면(업로더 vs 실수요자) 안내 2열 카드 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-light-on-surface">
                  업로더 · 장소 제공자
                </span>
                <span className="font-mono text-mono-sm text-accent-amber uppercase">
                  UPLOADER
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                사진과 기초 정보만 올리면 AI가 채광·동선·공간 특성을 자동 추출해
                표준 스펙 시트를 생성합니다.
              </p>
            </div>

            <div className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-light-on-surface">
                  실수요자 · 제작 및 섭외팀
                </span>
                <span className="font-mono text-mono-sm text-studio-blue uppercase">
                  PRODUCTION
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                표준화된 촬영 조건과 AI 시각 분석 태그로 현장 답사 전에 섭외
                가능 여부를 빠르게 판단합니다.
              </p>
            </div>
          </div>

          {/* 비로그인 이용 범위 및 인증 안내 배너 */}
          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md md:px-gutter-lg py-gutter-md">
            <div className="flex items-start gap-gutter-md">
              <VerifiedShieldIcon />
              <ul className="flex flex-col gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                <li>
                  비로그인 상태에서도 공개 아카이브와 AI 표준 스펙 샘플을 열람할
                  수 있습니다.
                </li>
                <li>
                  실제 장소 등록, 프로젝트 저장, 섭외 문의는 로그인 후 이용할 수
                  있습니다.
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
