// ==============================================================================
// Gemini 멀티모달 장면별 9개 항목 추출 & 필수 조건 반영 Top 3 매칭 엔진 (서버 전용)
// ==============================================================================
// 역할:
// 1. [1단계] 텍스트(복수 장면 대본/조건/키워드)와 참고 장소 이미지를 Gemini API로
//    분석하여 장면(Scene) 단위 9개 촬영 조건을 추출합니다.
//    확인되지 않거나 추측에 불과한 항목은 엄격하게 "미지정"으로 표기합니다.
// 2. [2단계] 사용자가 수정하고 필수(required) 여부를 지정한 최신 장면 조건을
//    Firestore `locaproject/locations` 후보들과 비교해 관련도(0~100%),
//    필수 조건 충족 현황, 일치 항목, 주의/보완점, 매칭 근거를 산출하고
//    관련도 내림차순 Top 3를 반환합니다.
// ==============================================================================

import {
  SCENE_CONDITION_FIELDS,
  SCENE_CONDITION_LABEL_MAP,
  UNSPECIFIED_VALUE,
  createEmptySceneConditions,
  isUnspecifiedValue,
  normalizeConditionValue,
  type AnalysisMode,
  type AnalyzeScenesResponse,
  type AnalyzedScene,
  type MatchScenesResponse,
  type PublicLocationSpec,
  type RequiredCheckStatus,
  type RequiredConditionCheck,
  type SceneConditionKey,
  type SceneConditionsMap,
  type SceneLocationMatch,
  type SceneMatchGroup,
} from "@/lib/scene-spec-types";

// 업로드된 참고 이미지 Base64 타입
export interface UploadedImagePayload {
  base64: string;
  mimeType: string;
  fileName?: string;
}

// Gemini API 오류를 원인별로 구분하기 위한 전용 오류 클래스
export class GeminiApiError extends Error {
  readonly code:
    | "API_KEY_MISSING"
    | "INVALID_API_KEY"
    | "CREDITS_DEPLETED"
    | "RATE_LIMITED"
    | "UPSTREAM_ERROR"
    | "PARSE_ERROR";
  readonly statusCode: number;

  constructor(
    message: string,
    code:
      | "API_KEY_MISSING"
      | "INVALID_API_KEY"
      | "CREDITS_DEPLETED"
      | "RATE_LIMITED"
      | "UPSTREAM_ERROR"
      | "PARSE_ERROR",
    statusCode: number
  ) {
    super(message);
    this.name = "GeminiApiError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

type GeminiPart =
  | { text: string }
  | {
      inline_data: {
        mime_type: string;
        data: string;
      };
    };

// SSRF 방지를 위한 후보 썸네일 허용 호스트 화이트리스트
const ALLOWED_CANDIDATE_IMAGE_HOSTS = new Set([
  "firebasestorage.googleapis.com",
  "storage.googleapis.com",
]);
const MAX_VISUAL_CANDIDATES = 15;
const MAX_CANDIDATE_IMAGE_BYTES = 1024 * 1024;
const MAX_SCENES_COUNT = 5;

// Google이 권장하는 최신 기본 모델 및 404/503 발생 시 자동 폴백 모델 목록입니다.
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

/**
 * 서버 전용 GEMINI_API_KEY와 시도할 모델 목록(우선 모델 + 폴백 모델)을 안전하게 읽어옵니다.
 */
function getGeminiConfig(): { apiKey: string; candidateModels: string[] } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiApiError(
      "서버에 GEMINI_API_KEY가 설정되지 않았습니다. `.env.local`에 GEMINI_API_KEY를 추가한 뒤 서버를 다시 시작해 주세요.",
      "API_KEY_MISSING",
      500
    );
  }
  const primaryModel =
    process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const candidateModels = Array.from(
    new Set([primaryModel, ...FALLBACK_GEMINI_MODELS])
  );
  return { apiKey, candidateModels };
}

/**
 * Gemini JSON 응답에서 혹시 섞여 있을 수 있는 마크다운 코드펜스를 제거하고 파싱합니다.
 */
function parseJsonSafely<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const unwrapped = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(unwrapped) as T;
}

/**
 * 문자열 배열을 중복 없이 깔끔하게 정리합니다.
 */
function sanitizeStringArray(raw: unknown, maxCount: number): string[] {
  if (!Array.isArray(raw)) return [];
  const list = raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(list)).slice(0, maxCount);
}

/**
 * Google Gemini REST API를 `x-goog-api-key` 헤더와 JSON Schema 강제 옵션으로 호출합니다.
 * 특정 모델이 종료(404)되었거나 일시 과부하(503) 상태일 때는 폴백 모델로 자동 전환합니다.
 */
async function callGeminiStructured<T>(
  parts: GeminiPart[],
  responseSchema: Record<string, unknown>,
  temperature = 0.1
): Promise<{ data: T; model: string }> {
  const { apiKey, candidateModels } = getGeminiConfig();
  let lastError: GeminiApiError | null = null;

  for (let i = 0; i < candidateModels.length; i += 1) {
    const model = candidateModels[i];
    const hasNextFallback = i < candidateModels.length - 1;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature,
            responseMimeType: "application/json",
            responseSchema,
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(35000),
      });
    } catch {
      lastError = new GeminiApiError(
        "Gemini AI 서버에 연결하는 중 시간 초과 또는 네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
        "UPSTREAM_ERROR",
        503
      );
      if (hasNextFallback) continue;
      throw lastError;
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new GeminiApiError(
          "Gemini API 인증에 실패했습니다. 서버의 GEMINI_API_KEY가 유효한지 확인해 주세요.",
          "INVALID_API_KEY",
          502
        );
      }
      if (response.status === 402) {
        throw new GeminiApiError(
          "Gemini API 크레딧이 소진되어 요청을 처리할 수 없습니다. Google AI Studio(https://ai.studio/projects)에서 결제·크레딧 상태를 확인하거나 새 API 키로 교체해 주세요.",
          "CREDITS_DEPLETED",
          402
        );
      }
      if (response.status === 429) {
        throw new GeminiApiError(
          "현재 AI 분석 요청이 많아 잠시 제한되었습니다. 몇 초 뒤에 다시 시도해 주세요.",
          "RATE_LIMITED",
          429
        );
      }

      // 404(모델 미지원/종료) 또는 503(일시 과부하)이면 다음 폴백 모델로 자동 재시도합니다.
      if ((response.status === 404 || response.status === 503) && hasNextFallback) {
        lastError = new GeminiApiError(
          `Gemini AI 처리에 실패했습니다. (HTTP ${response.status})`,
          "UPSTREAM_ERROR",
          502
        );
        continue;
      }

      throw new GeminiApiError(
        `Gemini AI 처리에 실패했습니다. (HTTP ${response.status})`,
        "UPSTREAM_ERROR",
        502
      );
    }

    const rawResult = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const responseText =
      rawResult.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? "")
        .join("")
        .trim() ?? "";

    if (!responseText) {
      throw new GeminiApiError(
        "AI 응답이 비어 있습니다. 장면 설명이나 사진을 확인한 뒤 다시 시도해 주세요.",
        "PARSE_ERROR",
        502
      );
    }

    try {
      return {
        data: parseJsonSafely<T>(responseText),
        model,
      };
    } catch {
      throw new GeminiApiError(
        "AI 응답 형식을 해석하는 중 오류가 발생했습니다. 다시 시도해 주세요.",
        "PARSE_ERROR",
        502
      );
    }
  }

  throw (
    lastError ??
    new GeminiApiError(
      "사용 가능한 Gemini 모델을 찾지 못했습니다. 잠시 후 다시 시도해 주세요.",
      "UPSTREAM_ERROR",
      502
    )
  );
}

/**
 * 후보 로케이션의 대표 이미지(400x300)를 허용된 Firebase Storage 호스트에서만
 * 안전하게 다운로드해 Base64로 반환합니다. 실패 시 null로 조용히 폴백합니다.
 */
async function fetchCandidateThumbnails(
  candidates: PublicLocationSpec[]
): Promise<Map<string, { base64: string; mimeType: string }>> {
  const thumbMap = new Map<string, { base64: string; mimeType: string }>();
  if (candidates.length === 0 || candidates.length > MAX_VISUAL_CANDIDATES) {
    return thumbMap;
  }

  const fetched = await Promise.all(
    candidates.map(async (candidate) => {
      if (!candidate.imageUrl || !candidate.imageUrl.startsWith("https://")) {
        return { id: candidate.id, image: null };
      }

      let parsed: URL;
      try {
        parsed = new URL(candidate.imageUrl);
      } catch {
        return { id: candidate.id, image: null };
      }

      if (!ALLOWED_CANDIDATE_IMAGE_HOSTS.has(parsed.hostname)) {
        return { id: candidate.id, image: null };
      }

      try {
        const res = await fetch(parsed.toString(), {
          method: "GET",
          cache: "force-cache",
          signal: AbortSignal.timeout(3000),
        });
        if (!res.ok) return { id: candidate.id, image: null };

        const contentType =
          res.headers.get("content-type")?.split(";")[0]?.trim() || "";
        if (
          contentType !== "image/jpeg" &&
          contentType !== "image/png" &&
          contentType !== "image/webp"
        ) {
          return { id: candidate.id, image: null };
        }

        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0 || buf.byteLength > MAX_CANDIDATE_IMAGE_BYTES) {
          return { id: candidate.id, image: null };
        }

        return {
          id: candidate.id,
          image: {
            base64: Buffer.from(buf).toString("base64"),
            mimeType: contentType,
          },
        };
      } catch {
        return { id: candidate.id, image: null };
      }
    })
  );

  for (const item of fetched) {
    if (item.image) {
      thumbMap.set(item.id, item.image);
    }
  }

  return thumbMap;
}

// ==============================================================================
// 1단계: 장면별 9개 촬영 조건 항목 추출 (엄격한 "미지정" 규칙 적용)
// ==============================================================================

interface RawAnalyzeScenesPayload {
  analysisNotes?: unknown;
  scenes?: Array<{
    sceneLabel?: unknown;
    sceneTitle?: unknown;
    sceneSummary?: unknown;
    conditions?: Partial<Record<SceneConditionKey, unknown>>;
  }>;
}

const ANALYZE_SCENES_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    analysisNotes: {
      type: "STRING",
      description:
        "전체 입력 분석 요약 및 '미지정'으로 남긴 항목 안내 (한국어 1~2문장)",
    },
    scenes: {
      type: "ARRAY",
      description:
        "추출된 장면 목록 (단일 장면·키워드·이미지만 있어도 반드시 1개 이상, 최대 5개)",
      items: {
        type: "OBJECT",
        properties: {
          sceneLabel: {
            type: "STRING",
            description: "장면 번호 라벨 (예: S#1, S#2 또는 장면 1)",
          },
          sceneTitle: {
            type: "STRING",
            description: "장면을 대표하는 간결한 제목",
          },
          sceneSummary: {
            type: "STRING",
            description:
              "입력에서 확인된 상황·분위기·시각적 핵심 요약 (1~2문장)",
          },
          conditions: {
            type: "OBJECT",
            properties: {
              spaceType: {
                type: "STRING",
                description:
                  "공간 유형 (명확히 확인되지 않으면 반드시 '미지정')",
              },
              indoorOutdoor: {
                type: "STRING",
                description:
                  "실내·외 구분: 실내 / 실외 / 실내+실외 (불명확하면 반드시 '미지정')",
              },
              region: {
                type: "STRING",
                description: "지역 (입력에 명시되지 않으면 반드시 '미지정')",
              },
              timeOfDay: {
                type: "STRING",
                description:
                  "시간대: 새벽/주간/황혼/매직아워/야간 등 (불명확하면 반드시 '미지정')",
              },
              parking: {
                type: "STRING",
                description:
                  "주차 조건 (입력에 명시되지 않으면 반드시 '미지정')",
              },
              equipmentAccess: {
                type: "STRING",
                description:
                  "장비 진입 조건 (입력에 명시되지 않으면 반드시 '미지정')",
              },
              power: {
                type: "STRING",
                description:
                  "전력 조건 (입력에 명시되지 않으면 반드시 '미지정')",
              },
              noise: {
                type: "STRING",
                description:
                  "소음 조건 (입력에 명시되지 않으면 반드시 '미지정')",
              },
              shootingPermit: {
                type: "STRING",
                description:
                  "촬영 허가 조건 (입력에 명시되지 않으면 반드시 '미지정')",
              },
            },
            required: [
              "spaceType",
              "indoorOutdoor",
              "region",
              "timeOfDay",
              "parking",
              "equipmentAccess",
              "power",
              "noise",
              "shootingPermit",
            ],
          },
        },
        required: ["sceneLabel", "sceneTitle", "sceneSummary", "conditions"],
      },
    },
  },
  required: ["analysisNotes", "scenes"],
};

/**
 * [1단계] 대본 장면 텍스트(단일/복수) 및/또는 참고 장소 이미지를 Gemini 멀티모달로 분석하여
 * 장면별 9개 항목을 추출합니다. 추측·불명확 항목은 반드시 "미지정"으로 표기합니다.
 */
export async function analyzeScenesWithGemini(input: {
  mode: AnalysisMode;
  prompt: string;
  uploadedImage: UploadedImagePayload | null;
}): Promise<AnalyzeScenesResponse> {
  const parts: GeminiPart[] = [];

  const modeHint =
    input.mode === "analyze"
      ? "사용자가 참고 장소 사진을 업로드(및 선택적 보충 조건 입력)했습니다."
      : "사용자가 대본의 장면 정보(단일 또는 복수 장면), 분위기, 촬영 조건, 키워드를 입력했습니다.";

  const promptText = [
    "당신은 한국 영화·드라마 로케이션 스카우팅 분석 AI입니다.",
    "반드시 정확한 한국어 JSON으로만 응답하세요.",
    "",
    `[입력 모드] ${modeHint}`,
    `[사용자 텍스트 입력]\n${
      input.prompt.trim()
        ? input.prompt.trim()
        : "(텍스트 입력 없음 — 첨부된 참고 이미지를 기준으로 분석)"
    }`,
    `[참고 이미지 첨부 여부] ${input.uploadedImage ? "예 (아래 이미지 참조)" : "아니오"}`,
    "",
    "[장면(Scene) 분리 규칙]",
    "- 대본에 여러 장면(예: S#1, S#2, 씬 1, 씬 2 등)이 구분되어 있으면 장면별로 나누어 최대 5개까지 배열로 반환하세요.",
    "- 단일 장면, 키워드, 또는 사진 1장만 입력된 경우에도 반드시 1개 장면(sceneLabel: 'S#1' 또는 '장면 1')으로 정규화하세요.",
    "",
    "[9개 항목 추출 및 가장 중요한 엄격한 '미지정' 규칙]",
    "각 장면마다 아래 9개 항목을 추출합니다:",
    "1. spaceType (공간 유형): 예) 폐공장, 한옥, 도심 카페, 편의점, 회의실, 해변 도로",
    "2. indoorOutdoor (실내·외): 예) 실내, 실외, 실내+실외",
    "3. region (지역): 예) 서울, 성수동, 경기 파주, 부산",
    "4. timeOfDay (시간대): 예) 새벽, 주간, 황혼/매직아워, 야간",
    "5. parking (주차): 예) 대형 트럭/버스 가능, 5대 이상, 인근 공영주차장",
    "6. equipmentAccess (장비 진입): 예) 지미집/크레인/레일 진입 가능, 계단 협소",
    "7. power (전력): 예) 발전차 필요, 3상 전력 가능, 일반 가정용 전력",
    "8. noise (소음): 예) 통제 가능/조용함, 도로·철도·공사 소음 주의",
    "9. shootingPermit (촬영 허가): 예) 지자체/사유지/관리사무소 허가 필요, 주민 동의 필요",
    "",
    "!!! 엄격한 '미지정' 규칙 (절대 위반 금지) !!!",
    "- 입력된 대본/키워드/이미지에서 직접 확인되거나 명확하게 시각적으로 판독되는 항목만 구체적인 값을 적으세요.",
    "- 입력에 언급이 없고 이미지에서도 직접 확인할 수 없는 항목을 상식이나 추측으로 절대 채우지 마세요!",
    "  * 예: '새벽 편의점에서 대화하는 장면'만 입력된 경우 -> spaceType='편의점', indoorOutdoor='실내', timeOfDay='새벽'만 채우고, region·parking·equipmentAccess·power·noise·shootingPermit은 모두 정확히 '미지정'으로 적어야 합니다.",
    "  * 예: 공장 내부 사진만 올라온 경우 -> 사진에서 직접 보이는 spaceType('산업 창고/공장'), indoorOutdoor('실내'), 명확한 빛이 있으면 timeOfDay 정도만 적고, 사진으로 알 수 없는 region·parking·power·noise·shootingPermit은 반드시 '미지정'으로 적으세요.",
    "- 불명확한 항목에 '확인 필요', '협의 필요', '보통 ~ 필요' 같은 추측성 문구를 적지 말고 반드시 정확히 두 글자/세 글자 '미지정'만 적으세요.",
  ].join("\n");

  parts.push({ text: promptText });

  if (input.uploadedImage) {
    parts.push({
      text: "[사용자 업로드 참고 이미지 — 이미지에서 직접 확인되는 공간 유형·실내/실외·시간대/채광만 판독하고, 보이지 않는 지역·주차·전력·소음·허가는 '미지정'으로 표기하세요]",
    });
    parts.push({
      inline_data: {
        mime_type: input.uploadedImage.mimeType,
        data: input.uploadedImage.base64,
      },
    });
  }

  const { data, model } = await callGeminiStructured<RawAnalyzeScenesPayload>(
    parts,
    ANALYZE_SCENES_SCHEMA,
    0.1
  );

  const rawScenes = Array.isArray(data.scenes) ? data.scenes : [];
  const normalizedScenes: AnalyzedScene[] = rawScenes
    .slice(0, MAX_SCENES_COUNT)
    .map((raw, idx) => {
      const conditions: SceneConditionsMap = createEmptySceneConditions();
      const rawConditions = raw?.conditions ?? {};

      for (const meta of SCENE_CONDITION_FIELDS) {
        const cleaned = normalizeConditionValue(rawConditions[meta.key]);
        conditions[meta.key] = {
          value: cleaned,
          // 초기 분석 직후에는 사용자가 직접 필수 여부를 고를 수 있도록 기본값을 false로 둡니다.
          required: false,
        };
      }

      const sceneLabel =
        typeof raw?.sceneLabel === "string" && raw.sceneLabel.trim()
          ? raw.sceneLabel.trim()
          : `장면 ${idx + 1}`;
      const sceneTitle =
        typeof raw?.sceneTitle === "string" && raw.sceneTitle.trim()
          ? raw.sceneTitle.trim()
          : `${sceneLabel} 촬영 조건`;
      const sceneSummary =
        typeof raw?.sceneSummary === "string" && raw.sceneSummary.trim()
          ? raw.sceneSummary.trim()
          : "입력 내용을 기반으로 핵심 촬영 조건을 구조화했습니다.";

      return {
        sceneId: `scene-${idx + 1}`,
        sceneLabel,
        sceneTitle,
        sceneSummary,
        conditions,
      };
    });

  // 혹시라도 빈 배열이 돌아오면 최소 1개 장면 단위로 안전하게 보장합니다.
  if (normalizedScenes.length === 0) {
    normalizedScenes.push({
      sceneId: "scene-1",
      sceneLabel: "장면 1",
      sceneTitle: "분석된 촬영 장면",
      sceneSummary:
        "입력에서 명확히 추출된 항목이 적어 기본 9개 항목을 '미지정'으로 준비했습니다. 필요한 조건을 직접 입력해 주세요.",
      conditions: createEmptySceneConditions(),
    });
  }

  const analysisNotes =
    typeof data.analysisNotes === "string" && data.analysisNotes.trim()
      ? data.analysisNotes.trim()
      : "명확히 확인된 조건만 추출하고 나머지 항목은 '미지정'으로 표기했습니다. 조건을 수정하거나 필수 항목을 지정한 뒤 장소를 매칭해 보세요.";

  return {
    scenes: normalizedScenes,
    analysisNotes,
    model,
  };
}

// ==============================================================================
// 2단계: 수정된 장면 조건 + 필수(required) 지정 반영 Firestore `locations` 매칭
// ==============================================================================

interface RawSceneEvaluationPayload {
  evaluations?: Array<{
    locationId?: unknown;
    baseScore?: unknown;
    matchReason?: unknown;
    matchedFields?: unknown;
    cautionNotes?: unknown;
    requiredChecks?: Array<{
      key?: unknown;
      status?: unknown;
      note?: unknown;
    }>;
  }>;
}

const MATCH_SCENE_SCHEMA: Record<string, unknown> = {
  type: "OBJECT",
  properties: {
    evaluations: {
      type: "ARRAY",
      description: "제공된 모든 후보 로케이션에 대한 평가 결과 목록",
      items: {
        type: "OBJECT",
        properties: {
          locationId: {
            type: "STRING",
            description: "후보 로케이션의 정확한 locationId",
          },
          baseScore: {
            type: "INTEGER",
            description: "0~100 정수 기본 적합도 점수",
          },
          matchReason: {
            type: "STRING",
            description:
              "일치 항목, 필수 조건 충족 여부, 현장 보완점을 포함한 종합 매칭 근거 (한국어 2~3문장)",
          },
          matchedFields: {
            type: "ARRAY",
            items: { type: "STRING" },
            description:
              "일치하거나 긍정적으로 평가된 조건 항목 요약 (예: '공간 유형(편의점)', '실내·외(실내)')",
          },
          cautionNotes: {
            type: "ARRAY",
            items: { type: "STRING" },
            description:
              "불일치 항목 또는 현장 확인·보완이 필요한 주의사항 (예: '전력 3상 여부 현장 확인 필요')",
          },
          requiredChecks: {
            type: "ARRAY",
            description: "사용자가 필수로 지정한 각 항목별 충족 판정",
            items: {
              type: "OBJECT",
              properties: {
                key: {
                  type: "STRING",
                  description:
                    "필수 지정된 항목의 정확한 영문 key (spaceType, indoorOutdoor, region, timeOfDay, parking, equipmentAccess, power, noise, shootingPermit)",
                },
                status: {
                  type: "STRING",
                  description:
                    "'met'(충족), 'partial'(부분충족), 'unmet'(미충족/불일치), 'unknown'(DB 정보 미기재) 중 정확히 하나",
                },
                note: {
                  type: "STRING",
                  description: "판정 근거 1문장 이내 요약",
                },
              },
              required: ["key", "status", "note"],
            },
          },
        },
        required: [
          "locationId",
          "baseScore",
          "matchReason",
          "matchedFields",
          "cautionNotes",
          "requiredChecks",
        ],
      },
    },
  },
  required: ["evaluations"],
};

const VALID_REQUIRED_STATUSES = new Set<RequiredCheckStatus>([
  "met",
  "partial",
  "unmet",
  "unknown",
]);

/**
 * 필수(required) 조건 충족 여부에 따라 결정적인 가중치/감점을 적용하고
 * 관련도(%) 내림차순으로 최대 3개의 추천 로케이션을 선정합니다.
 *
 * 필수 조건 점수 보정 규칙:
 * - unmet(명확한 불일치) 1건당 -18점 감점, 미충족 존재 시 최대 점수 상한 적용 (1건: 74%, 2건 이상: 58%)
 * - partial(부분 충족) 1건당 -5점 감점
 * - unknown(DB에 정보 미기재) 1건당 -6점 감점 (현장 확인 필요 안내)
 * - 유효 필수 조건을 모두 met(충족)한 경우 +6점 가산 (최대 100%)
 */
export function rankSceneMatchesWithRequiredRules(
  rawEvaluations: NonNullable<RawSceneEvaluationPayload["evaluations"]>,
  candidates: PublicLocationSpec[],
  effectiveRequiredFields: Array<{
    key: SceneConditionKey;
    label: string;
    value: string;
  }>,
  limit = 3
): SceneLocationMatch[] {
  const candidateMap = new Map<string, PublicLocationSpec>();
  for (const loc of candidates) {
    candidateMap.set(loc.id, loc);
  }

  const deduped = new Map<string, Omit<SceneLocationMatch, "rank">>();

  for (const raw of rawEvaluations) {
    const locationId =
      typeof raw?.locationId === "string" ? raw.locationId.trim() : "";
    const location = candidateMap.get(locationId);
    if (!location) continue;

    const rawBaseScore =
      typeof raw.baseScore === "number"
        ? raw.baseScore
        : Number(raw.baseScore ?? 0);
    const clampedBase = Math.max(
      0,
      Math.min(100, Math.round(Number.isFinite(rawBaseScore) ? rawBaseScore : 0))
    );

    // 필수 항목별 체크 결과를 유효 필수 목록 기준으로 누락 없이 매핑합니다.
    const rawCheckMap = new Map<
      string,
      { status: RequiredCheckStatus; note: string }
    >();
    if (Array.isArray(raw.requiredChecks)) {
      for (const check of raw.requiredChecks) {
        const key = typeof check?.key === "string" ? check.key.trim() : "";
        const statusCandidate =
          typeof check?.status === "string"
            ? (check.status.trim() as RequiredCheckStatus)
            : "unknown";
        const status: RequiredCheckStatus = VALID_REQUIRED_STATUSES.has(
          statusCandidate
        )
          ? statusCandidate
          : "unknown";
        const note = typeof check?.note === "string" ? check.note.trim() : "";
        if (key) {
          rawCheckMap.set(key, { status, note });
        }
      }
    }

    const requiredChecks: RequiredConditionCheck[] = effectiveRequiredFields.map(
      (reqField) => {
        const found = rawCheckMap.get(reqField.key);
        const status: RequiredCheckStatus = found?.status ?? "unknown";
        const defaultNote =
          status === "met"
            ? `${reqField.label} 조건을 충족합니다.`
            : status === "partial"
              ? `${reqField.label} 조건이 일부 일치하나 현장 확인이 권장됩니다.`
              : status === "unmet"
                ? `요청한 ${reqField.label}(${reqField.value}) 조건과 맞지 않습니다.`
                : `등록된 장소 스펙에 ${reqField.label} 정보가 기재되어 있지 않습니다.`;

        return {
          key: reqField.key,
          label: reqField.label,
          requestedValue: reqField.value,
          status,
          note: found?.note || defaultNote,
        };
      }
    );

    let met = 0;
    let partial = 0;
    let unmet = 0;
    let unknown = 0;
    for (const check of requiredChecks) {
      if (check.status === "met") met += 1;
      else if (check.status === "partial") partial += 1;
      else if (check.status === "unmet") unmet += 1;
      else unknown += 1;
    }

    // 필수 조건 충족률에 따른 결정적 점수 보정
    let adjustedScore = clampedBase;
    if (effectiveRequiredFields.length > 0) {
      adjustedScore -= unmet * 18;
      adjustedScore -= partial * 5;
      adjustedScore -= unknown * 6;

      if (unmet === 0 && partial === 0 && unknown === 0 && met > 0) {
        adjustedScore += 6;
      }

      if (unmet >= 2) {
        adjustedScore = Math.min(adjustedScore, 58);
      } else if (unmet === 1) {
        adjustedScore = Math.min(adjustedScore, 74);
      }
    }

    const finalScore = Math.max(0, Math.min(100, Math.round(adjustedScore)));
    const matchedFields = sanitizeStringArray(raw.matchedFields, 6);
    const cautionNotes = sanitizeStringArray(raw.cautionNotes, 4);

    // 필수 항목 중 미기재(unknown)가 있는데 주의사항에 빠졌다면 자동 보강합니다.
    const unknownRequiredLabels = requiredChecks
      .filter((c) => c.status === "unknown")
      .map((c) => c.label);
    if (
      unknownRequiredLabels.length > 0 &&
      cautionNotes.length < 4 &&
      !cautionNotes.some((note) => note.includes("현장 확인"))
    ) {
      cautionNotes.push(
        `필수 지정 항목(${unknownRequiredLabels.join(", ")})은 DB 미기재로 현장 확인이 필요합니다.`
      );
    }

    const matchReason =
      typeof raw.matchReason === "string" && raw.matchReason.trim()
        ? raw.matchReason.trim()
        : "장면의 공간 조건과 등록된 로케이션 스펙을 종합 비교해 선정했습니다.";

    const candidateResult: Omit<SceneLocationMatch, "rank"> = {
      relevanceScore: finalScore,
      matchReason,
      matchedFields,
      cautionNotes,
      requiredChecks,
      requiredSummary: {
        total: effectiveRequiredFields.length,
        met,
        partial,
        unmet,
        unknown,
      },
      location,
    };

    const existing = deduped.get(location.id);
    if (!existing || candidateResult.relevanceScore > existing.relevanceScore) {
      deduped.set(location.id, candidateResult);
    }
  }

  // 관련도 내림차순 + 필수 충족 수 우선 + 미충족 수 최소 + 스펙 충실도 + 최신순 + ID순
  const sorted = Array.from(deduped.values()).sort((a, b) => {
    if (b.relevanceScore !== a.relevanceScore) {
      return b.relevanceScore - a.relevanceScore;
    }
    if (b.requiredSummary.met !== a.requiredSummary.met) {
      return b.requiredSummary.met - a.requiredSummary.met;
    }
    if (a.requiredSummary.unmet !== b.requiredSummary.unmet) {
      return a.requiredSummary.unmet - b.requiredSummary.unmet;
    }
    if (b.location.metadataRichness !== a.location.metadataRichness) {
      return b.location.metadataRichness - a.location.metadataRichness;
    }
    if (b.location.createdAtMillis !== a.location.createdAtMillis) {
      return b.location.createdAtMillis - a.location.createdAtMillis;
    }
    return a.location.id.localeCompare(b.location.id);
  });

  return sorted.slice(0, limit).map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

/**
 * 단일 장면에 대해 Firestore `locations` 후보들과 비교하여 Top 3를 산출합니다.
 */
async function matchSingleScene(
  scene: AnalyzedScene,
  candidates: PublicLocationSpec[],
  candidateThumbnails: Map<string, { base64: string; mimeType: string }>
): Promise<{ group: SceneMatchGroup; model: string }> {
  // 지정된 항목과 유효한 필수(required) 항목을 정리합니다.
  const specifiedFields: Array<{
    key: SceneConditionKey;
    label: string;
    value: string;
    required: boolean;
  }> = [];

  for (const meta of SCENE_CONDITION_FIELDS) {
    const field = scene.conditions[meta.key];
    const normalizedValue = normalizeConditionValue(field?.value);
    if (!isUnspecifiedValue(normalizedValue)) {
      specifiedFields.push({
        key: meta.key,
        label: meta.label,
        value: normalizedValue,
        required: Boolean(field?.required),
      });
    }
  }

  const effectiveRequiredFields = specifiedFields
    .filter((item) => item.required)
    .map(({ key, label, value }) => ({ key, label, value }));

  const usedVisualCandidateCheck = candidateThumbnails.size > 0;

  // 등록된 후보가 0건이면 Gemini를 호출하지 않고 안전하게 빈 결과를 반환합니다.
  if (candidates.length === 0) {
    return {
      model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
      group: {
        sceneId: scene.sceneId,
        sceneLabel: scene.sceneLabel,
        sceneTitle: scene.sceneTitle,
        totalCandidates: 0,
        effectiveRequiredCount: effectiveRequiredFields.length,
        specifiedConditionCount: specifiedFields.length,
        usedVisualCandidateCheck: false,
        matches: [],
      },
    };
  }

  // Gemini에게 전달할 9개 항목 조건 요약표와 후보 카탈로그 JSON을 구성합니다.
  const conditionLines = SCENE_CONDITION_FIELDS.map((meta) => {
    const field = scene.conditions[meta.key];
    const value = normalizeConditionValue(field?.value);
    const reqTag =
      field?.required && !isUnspecifiedValue(value)
        ? "[필수 조건 ★]"
        : "[선택 조건]";
    return `- ${meta.label} (${meta.key}) ${reqTag}: ${value}`;
  });

  const candidateCatalog = candidates.map((loc) => ({
    locationId: loc.id,
    title: loc.title,
    category: loc.category,
    region: loc.region || UNSPECIFIED_VALUE,
    indoorOutdoor: loc.spaceType || UNSPECIFIED_VALUE,
    timeOfDay: loc.timeOfDay || UNSPECIFIED_VALUE,
    lighting: loc.lighting || UNSPECIFIED_VALUE,
    parking: loc.parking || UNSPECIFIED_VALUE,
    equipmentAccess: loc.equipmentAccess || UNSPECIFIED_VALUE,
    power: loc.power || UNSPECIFIED_VALUE,
    noise: loc.noise || UNSPECIFIED_VALUE,
    shootingPermit: loc.shootingPermit || UNSPECIFIED_VALUE,
    description: loc.description || UNSPECIFIED_VALUE,
    specSummary: loc.specSummary,
    hasRepresentativePhoto: candidateThumbnails.has(loc.id),
  }));

  const parts: GeminiPart[] = [
    {
      text: [
        "당신은 한국 영화·드라마 로케이션 매칭 심사 AI입니다.",
        "사용자가 확정·수정한 장면별 9개 촬영 조건과 Firestore `locations` 후보 목록을 정밀 비교해 각 후보의 관련도와 근거를 JSON으로 평가하세요.",
        "",
        `[장면 정보] ${scene.sceneLabel} · ${scene.sceneTitle}`,
        `[장면 요약] ${scene.sceneSummary || "(요약 없음)"}`,
        "",
        "[사용자가 확정한 9개 촬영 조건 (필수 여부 포함)]",
        ...conditionLines,
        "",
        effectiveRequiredFields.length > 0
          ? `[필수(required) 지정 항목 목록 (${effectiveRequiredFields.length}개)]: ${effectiveRequiredFields
              .map((f) => `${f.label}(${f.key})=${f.value}`)
              .join(", ")}`
          : "[필수(required) 지정 항목 없음]: 지정된 선택 조건들과 장면 분위기에 가장 잘 어울리는 후보를 종합 비교하세요.",
        "",
        specifiedFields.length === 0
          ? "[특수 안내] 9개 항목이 모두 '미지정'입니다. 장면 제목·요약과 각 후보의 대표 사진·범용 활용도를 바탕으로 가장 유력한 후보들을 현실적인 점수(40~75점대)로 비교하고, 조건을 추가 입력하면 정확도가 올라간다는 점을 cautionNotes에 안내하세요."
          : "[평가 규칙]",
        "- '미지정'으로 남아 있는 항목은 감점하지 말고 평가 대상에서 중립 처리하세요.",
        "- 각 후보에 대해 대표 사진이 함께 제공되면 텍스트가 비어 있더라도 사진 속 실제 공간 유형·실내/실외·분위기·조명 구조를 반드시 함께 판단하세요.",
        "- 필수 지정 항목이 있는 경우, 모든 필수 항목 key에 대해 requiredChecks 배열을 반드시 채우세요:",
        "  * 'met': 후보의 텍스트 스펙 또는 대표 사진에서 조건 충족이 명확히 확인됨",
        "  * 'partial': 부분적으로 맞거나 약간의 연출·세팅으로 대응 가능",
        "  * 'unmet': 후보의 실제 공간/지역/실내·외 등과 명확히 충돌·불일치함",
        "  * 'unknown': 후보 스펙과 사진 모두에서 해당 항목(예: 전력, 주차, 소음, 허가 등)을 확인할 수 없음",
        "- 후보 간 변별력이 뚜렷하게 드러나도록 baseScore(0~100 정수)를 현실적으로 부여하세요.",
        "- matchReason은 반드시 한국어 2~3문장으로, (1) 일치하는 핵심 항목, (2) 필수 조건 충족 여부, (3) 현장 확인 또는 보완이 필요한 점을 구체적으로 작성하세요.",
        "",
        "[Firestore `locations` 후보 목록 (JSON)]",
        JSON.stringify(candidateCatalog, null, 2),
      ].join("\n"),
    },
  ];

  // 후보 대표 썸네일 이미지 첨부
  for (const loc of candidates) {
    const thumb = candidateThumbnails.get(loc.id);
    if (!thumb) continue;
    parts.push({
      text: `[후보 로케이션 대표 사진] locationId=${loc.id} | 장소명=${loc.title} | 카테고리=${loc.category} | 지역=${loc.region || UNSPECIFIED_VALUE}`,
    });
    parts.push({
      inline_data: {
        mime_type: thumb.mimeType,
        data: thumb.base64,
      },
    });
  }

  const { data, model } = await callGeminiStructured<RawSceneEvaluationPayload>(
    parts,
    MATCH_SCENE_SCHEMA,
    0.15
  );

  const rawEvaluations = Array.isArray(data.evaluations) ? data.evaluations : [];
  const matches = rankSceneMatchesWithRequiredRules(
    rawEvaluations,
    candidates,
    effectiveRequiredFields,
    3
  );

  return {
    model,
    group: {
      sceneId: scene.sceneId,
      sceneLabel: scene.sceneLabel,
      sceneTitle: scene.sceneTitle,
      totalCandidates: candidates.length,
      effectiveRequiredCount: effectiveRequiredFields.length,
      specifiedConditionCount: specifiedFields.length,
      usedVisualCandidateCheck,
      matches,
    },
  };
}

/**
 * [2단계] 수정된 장면 배열과 Firestore `locations` 후보들을 비교해
 * 장면별 Top 3 추천 로케이션 목록을 반환합니다.
 */
export async function matchScenesWithLocations(
  scenes: AnalyzedScene[],
  candidates: PublicLocationSpec[]
): Promise<MatchScenesResponse> {
  const limitedScenes = scenes.slice(0, MAX_SCENES_COUNT);

  // 후보 대표 썸네일은 한 번만 병렬 로드해 모든 장면 매칭에서 공유합니다.
  const candidateThumbnails = await fetchCandidateThumbnails(candidates);

  const settled = await Promise.all(
    limitedScenes.map((scene) =>
      matchSingleScene(scene, candidates, candidateThumbnails)
    )
  );

  const model =
    settled[0]?.model ||
    process.env.GEMINI_MODEL?.trim() ||
    DEFAULT_GEMINI_MODEL;

  return {
    results: settled.map((item) => item.group),
    totalCandidates: candidates.length,
    model,
  };
}

// 필수 항목 라벨 조회를 위한 재내보내기 (테스트·디버깅 편의용)
export { SCENE_CONDITION_LABEL_MAP };
