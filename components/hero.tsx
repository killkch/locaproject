"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import AuthModal from "@/components/auth-modal";
import SceneMatchingWorkspace from "@/components/scene-matching-workspace";
import { useAuth } from "@/contexts/auth-context";
import { formatFileSize } from "@/lib/image-resize";
import {
  normalizeConditionValue,
  type AnalysisMode,
  type AnalyzeScenesResponse,
  type AnalyzedScene,
  type MatchScenesResponse,
  type SceneConditionKey,
  type SceneMatchGroup,
} from "@/lib/scene-spec-types";

// 컴포저 카드의 두 탭별 안내 문구 설정입니다.
// 기존 하단 안내 문구("로그인 없이도...")는 삭제하고, 비로그인 시 로그인 유도 문구만 표시합니다.
const MODE_CONFIG: Record<
  AnalysisMode,
  {
    tabLabel: string;
    inputLabel: string;
    placeholder: string;
  }
> = {
  search: {
    tabLabel: "장면·조건으로 찾기",
    inputLabel: "SCENE SPEC OR LOCATION INPUT",
    placeholder:
      "찾고 싶은 장면·촬영 조건을 입력하거나, 분석할 장소 설명을 적어보세요\n예) S#1 새벽 신사동 편의점 실내에서 두 인물의 대화 장면 / S#2 주간 성수동 카페 통창 앞 미팅",
  },
  analyze: {
    tabLabel: "사진 올려 AI 분석 체험",
    inputLabel: "REFERENCE PHOTO & SCENE NOTES",
    placeholder:
      "참고 사진과 함께 보충 장면 설명이나 촬영 조건을 적어주세요 (선택 · 예: 야간 촬영, 주차 5대 이상, 3상 전력)",
  },
};

// 빠른 시작 예시 칩(단일 장면, 복수 장면 대본, 참고 사진 체험)
const STARTER_CHIPS: Array<{
  id: string;
  targetMode: AnalysisMode;
  prefix?: string;
  label: string;
  samplePrompt: string;
}> = [
  {
    id: "single-convenience",
    targetMode: "search",
    label: "새벽 도심 편의점 실내 대화 장면",
    samplePrompt:
      "S#1. 새벽 2시, 서울 신사동 인근 편의점 실내에서 주인공 두 명이 마주 앉아 조용히 대화하는 현대극 장면.",
  },
  {
    id: "multi-scene-script",
    targetMode: "search",
    prefix: "S#1~2",
    label: "복수 장면 대본 (충무로 공장 + 한강 공원)",
    samplePrompt:
      "S#1. 야간, 충무로 오래된 종이공장 실내. 3상 전력 조명 세팅 필요.\nS#2. 황혼 무렵, 한강 시민공원 실외 산책로에서 주인공이 뛰어가는 장면. 대형 차량 주차 가능 여부 확인 필요.",
  },
  {
    id: "upload-sample-photo",
    targetMode: "analyze",
    label: "참고 사진 올리고 9개 조건 분석 체험",
    samplePrompt: "",
  },
];

// 허용 이미지 형식 및 최대 크기 (서버 제한과 동일하게 5MB)
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// 비로그인 이용 안내 영역에 쓰이는 인증 방패 아이콘(SVG)입니다.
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

// 참고 사진 업로드 영역 아이콘(SVG)입니다.
function PhotoUploadIcon() {
  return (
    <svg
      className="w-6 h-6 text-light-outline"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19" />
    </svg>
  );
}

// 로그인 필요 안내 자물쇠 아이콘(SVG)입니다.
function LockIcon() {
  return (
    <svg
      className="w-4 h-4 text-accent-amber shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

// 버튼 로딩 스피너 아이콘입니다.
function SpinnerIcon() {
  return (
    <svg
      className="w-4 h-4 animate-spin"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        className="opacity-90"
        fill="currentColor"
        d="M4 12a8 8 0 0 1 8-8v3a5 5 0 0 0-5 5H4z"
      />
    </svg>
  );
}

// 메인 페이지 Hero 및 AI 장면 분석 → 9개 항목 편집 → Firestore Top 3 매칭 컴포넌트입니다.
export default function Hero() {
  // Firebase 로그인 상태 확인 (AI 분석·매칭은 로그인한 사용자만 이용 가능)
  const { user, loading: authLoading } = useAuth();
  const isLoggedIn = !authLoading && user !== null;
  // 비로그인 상태에서 AI 분석을 시도하거나 로그인 링크를 누를 때 띄울 로그인 팝업 상태
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // 1) 입력 카드 상태
  const [mode, setMode] = useState<AnalysisMode>("search");
  const [prompt, setPrompt] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // 안내 및 검증 메시지 상태
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [validationMessage, setValidationMessage] = useState<string>("");

  // 2) 1단계 AI 장면 분석 상태
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analyzeError, setAnalyzeError] = useState<string>("");
  const [scenes, setScenes] = useState<AnalyzedScene[]>([]);
  const [analysisNotes, setAnalysisNotes] = useState<string>("");

  // 3) 2단계 장면별 조건 수정·필수 지정 및 Firestore 매칭 상태
  const [matchGroupsBySceneId, setMatchGroupsBySceneId] = useState<
    Record<string, SceneMatchGroup | undefined>
  >({});
  const [dirtySceneIds, setDirtySceneIds] = useState<Record<string, boolean>>(
    {}
  );
  const [matchingSceneIds, setMatchingSceneIds] = useState<
    Record<string, boolean>
  >({});
  const [matchErrorsBySceneId, setMatchErrorsBySceneId] = useState<
    Record<string, string | undefined>
  >({});

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLElement>(null);

  const currentConfig = MODE_CONFIG[mode];

  // 브라우저 미리보기 Object URL 메모리 누수 방지
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // 이미지 파일 검증 및 미리보기 반영
  const applySelectedImageFile = (file: File | null) => {
    setValidationMessage("");
    setAnalyzeError("");

    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setValidationMessage(
        "JPG, PNG, WEBP 형식의 이미지 파일만 업로드할 수 있습니다."
      );
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setValidationMessage(
        "업로드 이미지는 5MB 이하 크기만 분석할 수 있습니다."
      );
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setStatusMessage("참고 사진 준비됨");
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    applySelectedImageFile(file);
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isAnalyzing) return;
    const file = event.dataTransfer.files?.[0] ?? null;
    applySelectedImageFile(file);
  };

  const handleRemoveImage = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setStatusMessage("");
    setValidationMessage("");
  };

  const handleModeChange = (nextMode: AnalysisMode) => {
    setMode(nextMode);
    setValidationMessage("");
    setStatusMessage("");
  };

  const handleStarterChipClick = (chip: (typeof STARTER_CHIPS)[number]) => {
    setMode(chip.targetMode);
    setValidationMessage("");
    setAnalyzeError("");

    if (chip.targetMode === "analyze") {
      setStatusMessage("아래 영역에서 참고할 장소 사진을 선택해 주세요");
      return;
    }

    setPrompt(chip.samplePrompt);
    setStatusMessage("예시 장면 입력됨");
    textareaRef.current?.focus();
  };

  // [1단계] 서버 측 Gemini 장면 분석(`/api/locations/analyze-scenes`) 실행
  // 로그인한 사용자만 Firebase ID Token을 첨부해 호출할 수 있습니다.
  const executeSceneAnalysis = async () => {
    if (isAnalyzing || authLoading) return;

    // 비로그인 상태에서는 API를 호출하지 않고 로그인 유도 문구와 로그인 팝업을 표시합니다.
    if (!user) {
      setValidationMessage(
        "AI로 장소 찾기 · 분석하기는 로그인 후 이용할 수 있습니다. 먼저 로그인해 주세요."
      );
      setIsAuthModalOpen(true);
      return;
    }

    const trimmedPrompt = prompt.trim();
    const hasImage = mode === "analyze" && selectedFile !== null;
    const hasText = trimmedPrompt.length > 0;

    // 입력이 비어 있으면 API를 호출하지 않고 사용자 안내 메시지를 표시합니다.
    if (!hasText && !hasImage) {
      setValidationMessage(
        mode === "analyze"
          ? "참고할 장소 사진을 업로드하거나 장면 설명·키워드를 입력해 주세요."
          : "찾고 싶은 장면 설명이나 촬영 조건을 입력해 주세요."
      );
      if (mode === "search") {
        textareaRef.current?.focus();
      }
      return;
    }

    setValidationMessage("");
    setAnalyzeError("");
    setIsAnalyzing(true);
    setStatusMessage("Gemini AI가 장면별 9개 촬영 조건을 분석 중입니다…");

    try {
      // 서버 측 인증 검증을 위해 현재 로그인 사용자의 Firebase ID Token을 발급받습니다.
      const idToken = await user.getIdToken();

      const formData = new FormData();
      formData.append("mode", mode);
      formData.append("prompt", trimmedPrompt);
      if (hasImage && selectedFile) {
        formData.append("image", selectedFile);
      }

      const response = await fetch("/api/locations/analyze-scenes", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        body: formData,
      });

      const payload = (await response.json()) as
        | AnalyzeScenesResponse
        | { error?: string; code?: string };

      if (!response.ok || "error" in payload) {
        const message =
          "error" in payload && typeof payload.error === "string"
            ? payload.error
            : "장면 분석 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.";
        setAnalyzeError(message);
        setStatusMessage("");
        return;
      }

      const data = payload as AnalyzeScenesResponse;
      setScenes(data.scenes);
      setAnalysisNotes(data.analysisNotes);
      // 새 분석 결과를 받으면 이전 매칭 상태는 깔끔히 초기화합니다.
      setMatchGroupsBySceneId({});
      setDirtySceneIds({});
      setMatchingSceneIds({});
      setMatchErrorsBySceneId({});
      setStatusMessage(`장면 ${data.scenes.length}개 분석 완료`);

      requestAnimationFrame(() => {
        workspaceRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } catch {
      setAnalyzeError(
        "서버와 통신하지 못했습니다. 네트워크 연결 상태를 확인한 뒤 다시 시도해 주세요."
      );
      setStatusMessage("");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await executeSceneAnalysis();
  };

  // 사용자가 특정 장면의 9개 항목 중 하나를 수정했을 때 상태에 반영합니다.
  const handleChangeConditionValue = (
    sceneId: string,
    key: SceneConditionKey,
    nextValue: string
  ) => {
    setScenes((prev) =>
      prev.map((scene) =>
        scene.sceneId === sceneId
          ? {
              ...scene,
              conditions: {
                ...scene.conditions,
                [key]: {
                  ...scene.conditions[key],
                  value: nextValue,
                },
              },
            }
          : scene
      )
    );
    setDirtySceneIds((prev) => ({ ...prev, [sceneId]: true }));
  };

  // 입력창에서 포커스가 떠날 때 빈 값이면 엄격한 규칙에 맞춰 "미지정"으로 정리합니다.
  const handleBlurConditionValue = (
    sceneId: string,
    key: SceneConditionKey
  ) => {
    setScenes((prev) =>
      prev.map((scene) => {
        if (scene.sceneId !== sceneId) return scene;
        const normalized = normalizeConditionValue(scene.conditions[key].value);
        if (normalized === scene.conditions[key].value) return scene;
        return {
          ...scene,
          conditions: {
            ...scene.conditions,
            [key]: {
              ...scene.conditions[key],
              value: normalized,
            },
          },
        };
      })
    );
  };

  // 사용자가 특정 항목의 필수(required) 여부를 토글했을 때 상태에 반영합니다.
  const handleToggleConditionRequired = (
    sceneId: string,
    key: SceneConditionKey
  ) => {
    setScenes((prev) =>
      prev.map((scene) =>
        scene.sceneId === sceneId
          ? {
              ...scene,
              conditions: {
                ...scene.conditions,
                [key]: {
                  ...scene.conditions[key],
                  required: !scene.conditions[key].required,
                },
              },
            }
          : scene
      )
    );
    setDirtySceneIds((prev) => ({ ...prev, [sceneId]: true }));
  };

  // [2단계] 수정된 최신 조건 + 필수 여부로 `/api/locations/match-scenes`를 호출합니다.
  const executeMatchForScenes = async (targetScenes: AnalyzedScene[]) => {
    if (targetScenes.length === 0) return;

    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }

    const targetIds = targetScenes.map((s) => s.sceneId);

    // 요청 전 모든 조건 값을 안전하게 정규화(빈 값 -> "미지정")합니다.
    const normalizedPayloadScenes: AnalyzedScene[] = targetScenes.map(
      (scene) => ({
        ...scene,
        conditions: {
          spaceType: {
            ...scene.conditions.spaceType,
            value: normalizeConditionValue(scene.conditions.spaceType.value),
          },
          indoorOutdoor: {
            ...scene.conditions.indoorOutdoor,
            value: normalizeConditionValue(
              scene.conditions.indoorOutdoor.value
            ),
          },
          region: {
            ...scene.conditions.region,
            value: normalizeConditionValue(scene.conditions.region.value),
          },
          timeOfDay: {
            ...scene.conditions.timeOfDay,
            value: normalizeConditionValue(scene.conditions.timeOfDay.value),
          },
          parking: {
            ...scene.conditions.parking,
            value: normalizeConditionValue(scene.conditions.parking.value),
          },
          equipmentAccess: {
            ...scene.conditions.equipmentAccess,
            value: normalizeConditionValue(
              scene.conditions.equipmentAccess.value
            ),
          },
          power: {
            ...scene.conditions.power,
            value: normalizeConditionValue(scene.conditions.power.value),
          },
          noise: {
            ...scene.conditions.noise,
            value: normalizeConditionValue(scene.conditions.noise.value),
          },
          shootingPermit: {
            ...scene.conditions.shootingPermit,
            value: normalizeConditionValue(
              scene.conditions.shootingPermit.value
            ),
          },
        },
      })
    );

    setMatchingSceneIds((prev) => {
      const next = { ...prev };
      for (const id of targetIds) next[id] = true;
      return next;
    });

    setMatchErrorsBySceneId((prev) => {
      const next = { ...prev };
      for (const id of targetIds) next[id] = undefined;
      return next;
    });

    try {
      const idToken = await user.getIdToken();

      const response = await fetch("/api/locations/match-scenes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ scenes: normalizedPayloadScenes }),
      });

      const payload = (await response.json()) as
        | MatchScenesResponse
        | { error?: string; code?: string };

      if (!response.ok || "error" in payload) {
        const message =
          "error" in payload && typeof payload.error === "string"
            ? payload.error
            : "로케이션 매칭 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.";
        setMatchErrorsBySceneId((prev) => {
          const next = { ...prev };
          for (const id of targetIds) next[id] = message;
          return next;
        });
        return;
      }

      const data = payload as MatchScenesResponse;
      setMatchGroupsBySceneId((prev) => {
        const next = { ...prev };
        for (const group of data.results) {
          next[group.sceneId] = group;
        }
        return next;
      });
      setDirtySceneIds((prev) => {
        const next = { ...prev };
        for (const id of targetIds) next[id] = false;
        return next;
      });
    } catch {
      const networkError =
        "로케이션 매칭 서버에 연결하지 못했습니다. 네트워크 상태를 확인한 뒤 다시 시도해 주세요.";
      setMatchErrorsBySceneId((prev) => {
        const next = { ...prev };
        for (const id of targetIds) next[id] = networkError;
        return next;
      });
    } finally {
      setMatchingSceneIds((prev) => {
        const next = { ...prev };
        for (const id of targetIds) next[id] = false;
        return next;
      });
    }
  };

  const handleMatchSingleScene = (sceneId: string) => {
    const found = scenes.find((scene) => scene.sceneId === sceneId);
    if (found) {
      void executeMatchForScenes([found]);
    }
  };

  const handleMatchAllScenes = () => {
    void executeMatchForScenes(scenes);
  };

  return (
    <main className="flex-1 flex flex-col justify-center">
      {/* 상단 Hero 타이틀 & 중앙 인터랙티브 입력 카드 (기존 max-w-3xl 비율 유지) */}
      <div className="w-full max-w-3xl mx-auto px-gutter-md md:px-page-margin pt-section md:pt-16 pb-gutter-xl flex flex-col gap-gutter-xl">
        {/* 1. Hero 메인 타이틀 섹션 */}
        <section
          aria-labelledby="hero-heading"
          className="flex flex-col items-start gap-gutter-md"
        >
          <h1
            id="hero-heading"
            className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance"
          >
            장소의 사진 한 장이
            <br />
            촬영 가능한 스펙이 됩니다.
          </h1>

          <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
            사진과 기초 정보만 등록하면 AI가 시각적 특징을 분석해
            <br />
            업로더와 실수요자 모두를 위한 표준 촬영 정보로 정리합니다.
          </p>
        </section>

        {/* 2. 중앙 인터랙티브 컴포저 카드 (장면·조건 찾기 & 사진 올려 AI 분석 체험) */}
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
                      disabled={isAnalyzing}
                      onClick={() => handleModeChange(tabMode)}
                      className={`px-gutter-sm py-gutter-xs rounded font-label text-label-sm transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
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
                {authLoading
                  ? "CHECKING AUTH"
                  : isLoggedIn
                    ? "MEMBER ACCESS"
                    : "LOGIN REQUIRED"}
              </span>
            </div>

            {/* 중앙 입력 영역 (참고 사진 업로드 + 텍스트 입력창) */}
            <div className="p-gutter-md md:p-gutter-lg pb-gutter-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <label
                  htmlFor="loca-prompt-input"
                  className="font-mono text-mono-sm uppercase text-light-outline"
                >
                  {currentConfig.inputLabel}
                </label>

                {statusMessage && (
                  <span
                    role="status"
                    className="font-label text-label-sm text-studio-blue"
                  >
                    {statusMessage}
                  </span>
                )}
              </div>

              {/* 사진 올려 AI 분석 체험 탭일 때 표시되는 이미지 업로드 UI */}
              {mode === "analyze" && (
                <div className="flex flex-col gap-gutter-xs">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    disabled={isAnalyzing}
                    className="hidden"
                    aria-label="참고 장소 이미지 파일 선택"
                  />

                  {previewUrl && selectedFile ? (
                    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                      <div className="flex items-center gap-gutter-md min-w-0">
                        <div className="w-24 aspect-[4/3] rounded border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={previewUrl}
                            alt="업로드된 참고 장소 미리보기"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="font-label text-label-md text-light-on-surface truncate">
                            {selectedFile.name}
                          </span>
                          <span className="font-mono text-mono-sm text-light-outline tabular-nums">
                            {formatFileSize(selectedFile.size)} · AI 장면 조건
                            분석 대기
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-gutter-xs shrink-0">
                        <button
                          type="button"
                          disabled={isAnalyzing}
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-sm text-light-on-surface hover:bg-light-surface-container transition-colors cursor-pointer disabled:opacity-50"
                        >
                          사진 변경
                        </button>
                        <button
                          type="button"
                          disabled={isAnalyzing}
                          onClick={handleRemoveImage}
                          className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-sm text-light-error hover:bg-light-surface-container transition-colors cursor-pointer disabled:opacity-50"
                        >
                          제거
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (!isAnalyzing) fileInputRef.current?.click();
                      }}
                      onKeyDown={(event) => {
                        if (
                          !isAnalyzing &&
                          (event.key === "Enter" || event.key === " ")
                        ) {
                          event.preventDefault();
                          fileInputRef.current?.click();
                        }
                      }}
                      onDragOver={(event) => {
                        event.preventDefault();
                        if (!isAnalyzing) setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`rounded-md border border-dashed px-gutter-md py-5 flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer ${
                        isDragging
                          ? "border-light-primary bg-light-surface-container"
                          : "border-light-outline-variant bg-light-surface-container-low/70 hover:border-light-outline hover:bg-light-surface-container-low"
                      }`}
                    >
                      <PhotoUploadIcon />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-label-md text-light-on-surface">
                          참고할 장소 사진을 끌어다 놓거나 클릭하여 업로드하세요
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          JPG, PNG, WEBP 지원 · 최대 5MB (확인되지 않은 조건은
                          자동으로 &apos;미지정&apos; 표기)
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <textarea
                ref={textareaRef}
                id="loca-prompt-input"
                name="locaPrompt"
                rows={mode === "analyze" ? 2 : 4}
                disabled={isAnalyzing}
                value={prompt}
                onChange={(event) => {
                  setPrompt(event.target.value);
                  if (validationMessage) setValidationMessage("");
                  if (statusMessage) setStatusMessage("");
                }}
                placeholder={currentConfig.placeholder}
                className="w-full resize-none border-0 bg-transparent p-0 font-body text-body-lg text-light-on-surface placeholder:text-light-outline focus:ring-0 focus:outline-none disabled:opacity-60"
              />

              {/* 빈 입력, 파일 형식 오류 또는 비로그인 시도 안내 */}
              {validationMessage && (
                <div
                  role="alert"
                  className="rounded border border-light-error/30 bg-light-error/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-body text-body-sm text-light-error"
                >
                  <span>{validationMessage}</span>
                  {!isLoggedIn && !authLoading && (
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(true)}
                      className="rounded bg-light-primary text-light-on-primary px-3 py-1 font-label text-label-sm hover:bg-light-primary-container transition-colors cursor-pointer"
                    >
                      로그인하기
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 하단 액션 바: 비로그인 시 로그인 유도 문구 표시, 로그인 시 바로 분석 실행 */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md px-gutter-md md:px-gutter-lg py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low rounded-b-lg">
              {isAnalyzing ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Gemini AI가 입력된 장면에서 9개 표준 촬영 조건을 추출하고
                  있습니다…
                </p>
              ) : !authLoading && !isLoggedIn ? (
                <div className="flex flex-wrap items-center gap-2">
                  <LockIcon />
                  <p className="font-body text-body-sm text-light-on-surface">
                    <strong>AI로 장소 찾기 · 분석하기</strong>는 로그인 후
                    이용할 수 있어요.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsAuthModalOpen(true)}
                    className="font-label text-label-sm text-studio-blue hover:underline underline-offset-2 cursor-pointer"
                  >
                    로그인 · 회원가입 →
                  </button>
                </div>
              ) : (
                <div aria-hidden="true" />
              )}

              <button
                type="submit"
                disabled={isAnalyzing || authLoading}
                aria-busy={isAnalyzing}
                className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary text-light-on-primary px-gutter-lg py-gutter-sm font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isAnalyzing ? (
                  <>
                    <SpinnerIcon />
                    <span>AI 장면 분석 중…</span>
                  </>
                ) : (
                  <span>AI로 장소 찾기 · 분석하기 ↑</span>
                )}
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
                disabled={isAnalyzing}
                onClick={() => handleStarterChipClick(chip)}
                className="inline-flex items-center gap-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm text-light-on-surface transition-colors duration-state-change ease-state-change hover:border-light-outline hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary text-left cursor-pointer disabled:opacity-60"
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
      </div>

      {/* =================================================================== */}
      {/* 4. 1단계 분석 로딩 / 오류 / 2단계 장면별 9개 항목 편집 & Top 3 매칭   */}
      {/* =================================================================== */}
      {(isAnalyzing || analyzeError || scenes.length > 0) && (
        <section
          ref={workspaceRef}
          aria-label="AI 장면별 촬영 조건 편집 및 로케이션 매칭"
          className="w-full max-w-5xl mx-auto px-gutter-md md:px-page-margin pb-gutter-xl flex flex-col gap-gutter-lg"
        >
          {/* 1단계 분석 로딩 상태 */}
          {isAnalyzing && (
            <div
              role="status"
              className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center gap-gutter-sm">
                <SpinnerIcon />
                <span className="font-label text-label-lg text-light-on-surface">
                  Gemini AI가 입력을 장면 단위로 나누고 9개 촬영 조건을 추출하는
                  중입니다…
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 animate-pulse">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((idx) => (
                  <div
                    key={idx}
                    className="h-20 rounded-md border border-light-outline-variant bg-light-surface-container-low"
                  />
                ))}
              </div>
            </div>
          )}

          {/* 1단계 분석 오류 및 재시도 UI */}
          {!isAnalyzing && analyzeError && (
            <div
              role="alert"
              className="rounded-lg border border-light-error/35 bg-light-surface-container-lowest p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-1">
                <span className="font-mono text-mono-sm uppercase text-light-error">
                  SCENE ANALYSIS ERROR
                </span>
                <p className="font-body text-body-md text-light-on-surface">
                  {analyzeError}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void executeSceneAnalysis()}
                className="shrink-0 inline-flex items-center justify-center rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer"
              >
                다시 시도하기
              </button>
            </div>
          )}

          {/* 1단계 완료 후 장면별 9개 항목 편집 · 필수 지정 · Top 3 매칭 워크스페이스 */}
          {!isAnalyzing && !analyzeError && scenes.length > 0 && (
            <SceneMatchingWorkspace
              scenes={scenes}
              analysisNotes={analysisNotes}
              matchGroupsBySceneId={matchGroupsBySceneId}
              dirtySceneIds={dirtySceneIds}
              matchingSceneIds={matchingSceneIds}
              matchErrorsBySceneId={matchErrorsBySceneId}
              onChangeConditionValue={handleChangeConditionValue}
              onBlurConditionValue={handleBlurConditionValue}
              onToggleConditionRequired={handleToggleConditionRequired}
              onMatchSingleScene={handleMatchSingleScene}
              onMatchAllScenes={handleMatchAllScenes}
            />
          )}
        </section>
      )}

      {/* 하단 업로더/실수요자 역할별 가치 안내 & 비로그인 이용 안내 (기존 max-w-3xl 유지) */}
      <div className="w-full max-w-3xl mx-auto px-gutter-md md:px-page-margin pb-section md:pb-16">
        <section
          aria-label="서비스 구조 및 비로그인 이용 안내"
          className="flex flex-col gap-gutter-md"
        >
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

          <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md md:px-gutter-lg py-gutter-md">
            <div className="flex items-start gap-gutter-md">
              <VerifiedShieldIcon />
              <ul className="flex flex-col gap-gutter-xs font-body text-body-sm text-light-on-surface-variant">
                <li>
                  비로그인 상태에서도 공개 아카이브와 AI 표준 스펙 샘플을 열람할
                  수 있습니다.
                </li>
                <li>
                  AI 장소 분석·매칭, 실제 장소 등록, 프로젝트 저장, 섭외 문의는
                  로그인 후 이용할 수 있습니다.
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* 비로그인 상태에서 AI 분석 시도 또는 로그인 유도 버튼 클릭 시 열리는 인증 모달 */}
      <AuthModal
        isOpen={isAuthModalOpen && !isLoggedIn}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </main>
  );
}
