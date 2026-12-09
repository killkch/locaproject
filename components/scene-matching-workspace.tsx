"use client";

import Link from "next/link";
import {
  SCENE_CONDITION_FIELDS,
  UNSPECIFIED_VALUE,
  isUnspecifiedValue,
  type AnalyzedScene,
  type RequiredCheckStatus,
  type SceneConditionKey,
  type SceneLocationMatch,
  type SceneMatchGroup,
} from "@/lib/scene-spec-types";

interface SceneMatchingWorkspaceProps {
  // 1단계 Gemini 분석으로 추출되어 사용자가 편집 중인 장면 목록
  scenes: AnalyzedScene[];
  // 1단계 분석 요약 안내 문구
  analysisNotes: string;
  // 장면별(sceneId 기준) 2단계 매칭 결과 맵
  matchGroupsBySceneId: Record<string, SceneMatchGroup | undefined>;
  // 장면별 조건 수정 여부(true이면 최신 조건 재매칭 안내 표시)
  dirtySceneIds: Record<string, boolean>;
  // 현재 매칭 API 요청 중인 장면 ID 목록 (전체 매칭 시 모든 ID 포함)
  matchingSceneIds: Record<string, boolean>;
  // 장면별(또는 전체) 매칭 오류 메시지 맵
  matchErrorsBySceneId: Record<string, string | undefined>;
  // 조건 값 변경 콜백
  onChangeConditionValue: (
    sceneId: string,
    key: SceneConditionKey,
    nextValue: string
  ) => void;
  // 입력창 포커스 이탈 시 빈 문자열을 "미지정"으로 정리하는 콜백
  onBlurConditionValue: (sceneId: string, key: SceneConditionKey) => void;
  // 조건 필수(required) 여부 토글 콜백
  onToggleConditionRequired: (
    sceneId: string,
    key: SceneConditionKey
  ) => void;
  // 특정 장면 1개에 대해 최신 조건으로 Firestore 매칭 실행
  onMatchSingleScene: (sceneId: string) => void;
  // 분석된 전체 장면에 대해 한 번에 Firestore 매칭 실행
  onMatchAllScenes: () => void;
}

// 버튼·로딩 영역용 경량 스피너 아이콘입니다.
function MiniSpinner() {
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

// 관련도 점수 구간별 색상 스타일을 반환합니다.
function getScoreStyle(score: number): {
  badgeClass: string;
  barClass: string;
  label: string;
} {
  if (score >= 80) {
    return {
      badgeClass:
        "bg-accent-amber-soft text-accent-amber-ink border-accent-amber/25",
      barClass: "bg-accent-amber",
      label: "높은 적합도",
    };
  }
  if (score >= 60) {
    return {
      badgeClass:
        "bg-studio-blue-soft text-studio-blue-ink border-studio-blue/25",
      barClass: "bg-studio-blue",
      label: "우수 적합도",
    };
  }
  return {
    badgeClass:
      "bg-light-surface-container text-light-on-surface-variant border-light-outline-variant",
    barClass: "bg-light-outline",
    label: "부분 적합",
  };
}

// 필수(required) 항목 충족 판정별 배지 라벨 및 스타일을 반환합니다.
function getRequiredStatusStyle(status: RequiredCheckStatus): {
  text: string;
  className: string;
} {
  switch (status) {
    case "met":
      return {
        text: "충족",
        className:
          "bg-studio-blue-soft text-studio-blue-ink border-studio-blue/30",
      };
    case "partial":
      return {
        text: "부분충족",
        className:
          "bg-accent-amber-soft text-accent-amber-ink border-accent-amber/30",
      };
    case "unmet":
      return {
        text: "미충족",
        className: "bg-light-error/10 text-light-error border-light-error/30",
      };
    default:
      return {
        text: "확인필요",
        className:
          "bg-light-surface-container text-light-on-surface-variant border-light-outline-variant",
      };
  }
}

// 개별 Top 3 추천 로케이션 카드 컴포넌트입니다.
function TopLocationCard({ match }: { match: SceneLocationMatch }) {
  const {
    rank,
    relevanceScore,
    matchReason,
    matchedFields,
    cautionNotes,
    requiredChecks,
    requiredSummary,
    location,
  } = match;
  const scoreStyle = getScoreStyle(relevanceScore);

  return (
    <article className="h-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col transition-colors duration-state-change ease-state-change hover:border-light-outline shadow-xs">
      {/* 대표 이미지 영역 (4:3) */}
      <div className="relative aspect-[4/3] bg-light-surface-container-low border-b border-light-outline-variant overflow-hidden">
        {location.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={location.imageUrl}
            alt={`${location.title} 대표 사진`}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center font-mono text-mono-sm text-light-outline uppercase">
            NO IMAGE
          </div>
        )}

        {/* 좌상단 순위 배지 */}
        <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-light-primary/92 text-light-on-primary px-2.5 py-1 shadow-xs">
          <span className="font-mono text-mono-sm tabular-nums">
            TOP {rank}
          </span>
          <span className="font-label text-label-sm">{rank}위</span>
        </div>

        {/* 우상단 카테고리 배지 */}
        <span className="absolute top-3 right-3 rounded-full border border-light-outline-variant/80 bg-light-surface-container-lowest/95 px-2.5 py-0.5 font-label text-label-sm text-light-on-surface">
          {location.category}
        </span>

        {location.imageCount > 1 && (
          <span className="absolute bottom-2.5 right-2.5 rounded bg-light-primary/80 text-light-on-primary px-2 py-0.5 font-mono text-mono-sm tabular-nums">
            +{location.imageCount} PHOTOS
          </span>
        )}
      </div>

      {/* 카드 본문 */}
      <div className="p-gutter-md flex-1 flex flex-col gap-3">
        {/* 장소명 + 관련도(%) 배지 + 위치/유형 */}
        <div className="flex flex-col gap-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-headline text-[18px] leading-[25px] font-semibold text-light-on-surface text-balance">
              {location.title}
            </h4>
            <span
              className={`shrink-0 inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-mono-sm tabular-nums ${scoreStyle.badgeClass}`}
            >
              {relevanceScore}%
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {[location.region, location.spaceType].filter(Boolean).join(" · ") ||
              location.specSummary}
          </p>
        </div>

        {/* 관련도(%) 게이지 바 */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              관련도 ({scoreStyle.label})
            </span>
            <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
              {relevanceScore} / 100%
            </span>
          </div>
          <div
            className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden"
            role="progressbar"
            aria-valuenow={relevanceScore}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${location.title} 관련도 ${relevanceScore}%`}
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${scoreStyle.barClass}`}
              style={{ width: `${relevanceScore}%` }}
            />
          </div>
        </div>

        {/* 필수(required) 지정 항목 충족 여부 요약 */}
        {requiredSummary.total > 0 && (
          <div className="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-2.5 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-mono-sm uppercase text-light-on-surface">
                필수 조건 충족
              </span>
              <span className="font-mono text-mono-sm text-studio-blue tabular-nums">
                {requiredSummary.met} / {requiredSummary.total} 충족
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {requiredChecks.map((check) => {
                const badge = getRequiredStatusStyle(check.status);
                return (
                  <span
                    key={`${location.id}-req-${check.key}`}
                    title={check.note}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-label text-[11px] leading-[15px] ${badge.className}`}
                  >
                    <span>{check.label}</span>
                    <span className="font-mono">· {badge.text}</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* 주요 촬영 스펙(주차·전력·소음·허가·실내외 등) 태그 */}
        {location.specTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {location.specTags.map((tag) => (
              <span
                key={`${location.id}-tag-${tag}`}
                className="rounded border border-light-outline-variant bg-light-surface-container-low px-2 py-0.5 font-label text-label-sm text-light-on-surface-variant"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* 일치 항목 태그 */}
        {matchedFields.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="font-mono text-mono-sm uppercase text-studio-blue mr-1">
              MATCHED
            </span>
            {matchedFields.map((fieldText) => (
              <span
                key={`${location.id}-match-${fieldText}`}
                className="rounded-full bg-studio-blue-soft px-2 py-0.5 font-label text-[11px] text-studio-blue-ink"
              >
                {fieldText}
              </span>
            ))}
          </div>
        )}

        {/* AI 추천·매칭 사유 및 주의/보완점 */}
        <div className="mt-auto rounded border border-light-outline-variant bg-light-surface-container-low/75 p-3 flex flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-mono-sm uppercase text-studio-blue">
              AI MATCH REASON
            </span>
            <p className="font-body text-body-sm text-light-on-surface whitespace-pre-line leading-relaxed">
              {matchReason}
            </p>
          </div>

          {cautionNotes.length > 0 && (
            <div className="pt-2 border-t border-light-outline-variant/80 flex flex-col gap-1">
              <span className="font-mono text-mono-sm uppercase text-accent-amber">
                주의 · 현장 확인
              </span>
              <ul className="flex flex-col gap-0.5 font-body text-[12px] leading-[18px] text-light-on-surface-variant">
                {cautionNotes.map((note) => (
                  <li key={`${location.id}-caution-${note}`}>• {note}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

// 장면별 9개 항목 편집 · 필수 지정 · Firestore Top 3 추천 워크스페이스 컴포넌트입니다.
export default function SceneMatchingWorkspace({
  scenes,
  analysisNotes,
  matchGroupsBySceneId,
  dirtySceneIds,
  matchingSceneIds,
  matchErrorsBySceneId,
  onChangeConditionValue,
  onBlurConditionValue,
  onToggleConditionRequired,
  onMatchSingleScene,
  onMatchAllScenes,
}: SceneMatchingWorkspaceProps) {
  const isAnyMatching = Object.values(matchingSceneIds).some(Boolean);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* 워크스페이스 상단 안내 헤더 */}
      <div className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md md:p-gutter-lg flex flex-col md:flex-row md:items-center justify-between gap-gutter-md shadow-xs">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-mono-sm uppercase text-accent-amber">
              STEP 2 · SCENE SPEC EDITOR &amp; MATCHING
            </span>
            <span className="rounded-full bg-light-surface-container px-2.5 py-0.5 font-mono text-mono-sm text-light-on-surface tabular-nums">
              분석된 장면 {scenes.length}개
            </span>
          </div>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            장면별 9개 촬영 조건 확인 · 필수 지정
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {analysisNotes}
          </p>
        </div>

        {/* 복수 장면일 때 한 번에 매칭할 수 있는 상단 실행 버튼 */}
        {scenes.length > 1 && (
          <button
            type="button"
            disabled={isAnyMatching}
            onClick={onMatchAllScenes}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isAnyMatching ? (
              <>
                <MiniSpinner />
                <span>전체 장면 매칭 중…</span>
              </>
            ) : (
              <span>전체 장면 한 번에 장소 매칭</span>
            )}
          </button>
        )}
      </div>

      {/* 장면별 카드 목록 */}
      {scenes.map((scene) => {
        const matchGroup = matchGroupsBySceneId[scene.sceneId];
        const isMatching = Boolean(matchingSceneIds[scene.sceneId]);
        const isDirty = Boolean(dirtySceneIds[scene.sceneId]);
        const matchError = matchErrorsBySceneId[scene.sceneId];

        // 현재 장면의 지정 항목 수, 미지정 항목 수, 유효 필수 항목 수 계산
        let specifiedCount = 0;
        let requiredTotalCount = 0;
        let effectiveRequiredCount = 0;

        for (const meta of SCENE_CONDITION_FIELDS) {
          const field = scene.conditions[meta.key];
          const unspecified = isUnspecifiedValue(field.value);
          if (!unspecified) specifiedCount += 1;
          if (field.required) {
            requiredTotalCount += 1;
            if (!unspecified) effectiveRequiredCount += 1;
          }
        }
        const unspecifiedCount = SCENE_CONDITION_FIELDS.length - specifiedCount;

        return (
          <section
            key={scene.sceneId}
            aria-label={`${scene.sceneLabel} 조건 편집 및 로케이션 매칭`}
            className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xs flex flex-col"
          >
            {/* 장면 카드 헤더 */}
            <div className="px-gutter-md md:px-gutter-lg py-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/60 flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-light-primary text-light-on-primary px-2 py-0.5 font-mono text-mono-sm tabular-nums">
                    {scene.sceneLabel}
                  </span>
                  <h3 className="font-headline text-[19px] leading-[26px] font-semibold text-light-on-surface">
                    {scene.sceneTitle}
                  </h3>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {scene.sceneSummary}
                </p>
              </div>

              {/* 현재 9개 항목 상태 요약 배지 */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <span className="rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-0.5 font-mono text-mono-sm text-light-on-surface tabular-nums">
                  확인 {specifiedCount}/9
                </span>
                <span className="rounded-full border border-light-outline-variant bg-light-surface-container px-2.5 py-0.5 font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  미지정 {unspecifiedCount}
                </span>
                <span className="rounded-full border border-accent-amber/30 bg-accent-amber-soft px-2.5 py-0.5 font-mono text-mono-sm text-accent-amber-ink tabular-nums">
                  필수 {effectiveRequiredCount}
                </span>
              </div>
            </div>

            {/* 9개 촬영 조건 항목 편집 & 필수 여부 지정 그리드 */}
            <div className="p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
              {/* '미지정' 항목이 많을 때 사용자 친화적 가이드 */}
              {specifiedCount <= 2 && (
                <div className="rounded border border-accent-amber/30 bg-accent-amber-soft/50 px-3 py-2 font-body text-body-sm text-accent-amber-ink">
                  현재 9개 항목 중 대부분이 <strong>{UNSPECIFIED_VALUE}</strong>{" "}
                  상태입니다. 그대로 매칭할 수도 있지만, 중요한 조건(예: 지역,
                  주차, 전력, 실내·외)을 직접 입력하고 <strong>필수</strong>로
                  지정하면 훨씬 정확한 Top 3 추천을 받을 수 있습니다.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {SCENE_CONDITION_FIELDS.map((meta) => {
                  const field = scene.conditions[meta.key];
                  const isUnspecified = isUnspecifiedValue(field.value);
                  const needsValueForRequired = field.required && isUnspecified;

                  return (
                    <div
                      key={`${scene.sceneId}-${meta.key}`}
                      className={`rounded-md border p-3 flex flex-col gap-2 transition-colors ${
                        field.required
                          ? "border-accent-amber/60 bg-accent-amber-soft/20"
                          : "border-light-outline-variant bg-light-surface-container-low/40"
                      }`}
                    >
                      {/* 항목 라벨 + 상태 배지 + 필수/선택 토글 */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <label
                            htmlFor={`${scene.sceneId}-${meta.key}`}
                            className="font-label text-label-md text-light-on-surface truncate"
                          >
                            {meta.label}
                          </label>
                          {isUnspecified && (
                            <span className="shrink-0 rounded bg-light-surface-container px-1.5 py-0.5 font-mono text-[10px] text-light-outline">
                              {UNSPECIFIED_VALUE}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isMatching}
                          aria-pressed={field.required}
                          onClick={() =>
                            onToggleConditionRequired(scene.sceneId, meta.key)
                          }
                          className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-label text-[11px] transition-colors cursor-pointer disabled:opacity-50 ${
                            field.required
                              ? "border-accent-amber bg-accent-amber text-white"
                              : "border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:border-light-outline hover:text-light-on-surface"
                          }`}
                        >
                          <span>{field.required ? "★ 필수" : "선택"}</span>
                        </button>
                      </div>

                      {/* 조건 값 직접 수정 입력창 */}
                      <div className="relative flex items-center">
                        <input
                          id={`${scene.sceneId}-${meta.key}`}
                          type="text"
                          disabled={isMatching}
                          value={field.value}
                          onFocus={(event) => {
                            // '미지정' 상태에서 클릭 시 바로 덮어쓸 수 있도록 전체 선택합니다.
                            if (isUnspecifiedValue(event.currentTarget.value)) {
                              event.currentTarget.select();
                            }
                          }}
                          onChange={(event) =>
                            onChangeConditionValue(
                              scene.sceneId,
                              meta.key,
                              event.target.value
                            )
                          }
                          onBlur={() =>
                            onBlurConditionValue(scene.sceneId, meta.key)
                          }
                          placeholder={meta.placeholder}
                          className={`w-full rounded border bg-light-surface-container-lowest px-2.5 py-1.5 pr-12 font-body text-body-sm transition-colors focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none disabled:opacity-60 ${
                            isUnspecified
                              ? "border-light-outline-variant text-light-outline italic"
                              : "border-light-outline-variant text-light-on-surface"
                          }`}
                        />

                        {!isUnspecified && (
                          <button
                            type="button"
                            disabled={isMatching}
                            onClick={() =>
                              onChangeConditionValue(
                                scene.sceneId,
                                meta.key,
                                UNSPECIFIED_VALUE
                              )
                            }
                            title="미지정으로 초기화"
                            className="absolute right-2 rounded px-1.5 py-0.5 font-label text-[11px] text-light-outline hover:text-light-on-surface hover:bg-light-surface-container transition-colors cursor-pointer"
                          >
                            비우기
                          </button>
                        )}
                      </div>

                      {/* 필수 지정됐지만 아직 '미지정'인 경우 안내 문구 */}
                      {needsValueForRequired ? (
                        <span className="font-body text-[11px] leading-[16px] text-accent-amber-ink">
                          필수 조건으로 반영하려면 원하는 값을 입력해 주세요.
                        </span>
                      ) : (
                        <span className="font-body text-[11px] leading-[16px] text-light-outline">
                          {meta.hint}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 장면별 매칭 실행 액션 바 */}
              <div className="pt-2 border-t border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                <div className="flex flex-col gap-0.5">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {isDirty && matchGroup
                      ? "조건 또는 필수 여부가 변경되었습니다. 버튼을 눌러 최신 조건으로 다시 매칭해 주세요."
                      : requiredTotalCount > effectiveRequiredCount
                        ? "'미지정'으로 남아 있는 필수 항목은 값을 입력한 뒤 매칭하면 정확도가 높아집니다."
                        : "위 9개 항목과 필수 지정 여부를 반영해 Firestore(locaproject) 로케이션을 비교합니다."}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isMatching}
                  aria-busy={isMatching}
                  onClick={() => onMatchSingleScene(scene.sceneId)}
                  className="shrink-0 inline-flex items-center justify-center gap-2 rounded bg-light-primary text-light-on-primary px-gutter-lg py-gutter-sm font-label text-label-md hover:bg-light-primary-container transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isMatching ? (
                    <>
                      <MiniSpinner />
                      <span>로케이션 매칭 중…</span>
                    </>
                  ) : (
                    <span>
                      {matchGroup
                        ? "수정된 조건으로 재매칭"
                        : "수정된 조건으로 장소 매칭"}
                    </span>
                  )}
                </button>
              </div>

              {/* 장면별 매칭 로딩 스켈레톤 */}
              {isMatching && (
                <div
                  role="status"
                  className="pt-2 flex flex-col gap-3"
                >
                  <div className="flex items-center gap-2 font-label text-label-md text-studio-blue">
                    <MiniSpinner />
                    <span>
                      Firestore `locations` 후보와 필수 조건을 비교하고 Top 3를
                      산출하는 중입니다…
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                    {[1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-3 animate-pulse"
                      >
                        <div className="aspect-[4/3] rounded bg-light-surface-container" />
                        <div className="h-4 w-2/3 rounded bg-light-surface-container" />
                        <div className="h-2 w-full rounded bg-light-surface-container" />
                        <div className="h-16 w-full rounded bg-light-surface-container" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 장면별 매칭 오류 및 재시도 UI */}
              {!isMatching && matchError && (
                <div
                  role="alert"
                  className="rounded-md border border-light-error/35 bg-light-error/5 p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-mono-sm uppercase text-light-error">
                      MATCHING ERROR
                    </span>
                    <p className="font-body text-body-sm text-light-on-surface">
                      {matchError}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onMatchSingleScene(scene.sceneId)}
                    className="shrink-0 rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-xs font-label text-label-sm hover:bg-light-primary-container transition-colors cursor-pointer"
                  >
                    다시 시도하기
                  </button>
                </div>
              )}

              {/* 장면별 Firestore Top 3 매칭 결과 영역 */}
              {!isMatching && !matchError && matchGroup && (
                <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-md">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono text-mono-sm uppercase text-studio-blue">
                        TOP {matchGroup.matches.length} RECOMMENDED LOCATIONS
                      </span>
                      <h4 className="font-headline text-headline-md text-light-on-surface">
                        {scene.sceneLabel} 추천 로케이션 TOP{" "}
                        {matchGroup.matches.length}
                      </h4>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-light-outline-variant bg-light-surface-container-low px-2.5 py-0.5 font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        DB 비교 {matchGroup.totalCandidates}곳
                      </span>
                      {matchGroup.effectiveRequiredCount > 0 && (
                        <span className="rounded-full border border-accent-amber/30 bg-accent-amber-soft px-2.5 py-0.5 font-label text-label-sm text-accent-amber-ink tabular-nums">
                          필수 조건 {matchGroup.effectiveRequiredCount}개 반영됨
                        </span>
                      )}
                      {matchGroup.usedVisualCandidateCheck && (
                        <span className="rounded-full border border-studio-blue/25 bg-studio-blue-soft px-2.5 py-0.5 font-label text-label-sm text-studio-blue-ink">
                          대표 사진 시각 비교 포함
                        </span>
                      )}
                    </div>
                  </div>

                  {matchGroup.matches.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
                      {matchGroup.matches.map((match) => (
                        <TopLocationCard
                          key={`${scene.sceneId}-${match.location.id}`}
                          match={match}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low/60 p-gutter-lg text-center flex flex-col items-center gap-3">
                      <div className="flex flex-col gap-1">
                        <h5 className="font-headline text-[18px] font-semibold text-light-on-surface">
                          비교할 등록 로케이션을 찾지 못했습니다
                        </h5>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {matchGroup.totalCandidates === 0
                            ? "현재 Firestore `locations` 컬렉션에 등록된 장소가 없습니다. 새 장소를 먼저 등록해 주세요."
                            : "조건을 일부 완화하거나 다른 촬영 조건으로 다시 매칭해 보세요."}
                        </p>
                      </div>
                      <Link
                        href="/register"
                        className="rounded bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm font-label text-label-md hover:bg-light-primary-container transition-colors"
                      >
                        + 새 장소 등록하기
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
