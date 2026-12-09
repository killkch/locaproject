import { NextResponse } from "next/server";
import {
  GeminiApiError,
  matchScenesWithLocations,
} from "@/lib/gemini-scene-analyzer";
import {
  FirestoreFetchError,
  fetchAllPublicLocations,
} from "@/lib/location-adapter";
import {
  ServerAuthError,
  verifyFirebaseRequestUser,
} from "@/lib/server-auth";
import {
  SCENE_CONDITION_FIELDS,
  createEmptySceneConditions,
  normalizeConditionValue,
  type AnalyzedScene,
  type MatchScenesRequest,
  type SceneConditionsMap,
} from "@/lib/scene-spec-types";

export const runtime = "nodejs";

/**
 * 클라이언트가 보낸 수정된 장면 배열을 안전하게 검증·정규화합니다.
 */
function sanitizeIncomingScenes(rawScenes: unknown): AnalyzedScene[] {
  if (!Array.isArray(rawScenes)) return [];

  return rawScenes
    .slice(0, 5)
    .map((entry, idx): AnalyzedScene | null => {
      if (!entry || typeof entry !== "object") return null;
      const obj = entry as Record<string, unknown>;
      const rawConditions =
        obj.conditions && typeof obj.conditions === "object"
          ? (obj.conditions as Record<string, unknown>)
          : {};

      const conditions: SceneConditionsMap = createEmptySceneConditions();
      for (const meta of SCENE_CONDITION_FIELDS) {
        const fieldRaw = rawConditions[meta.key];
        if (fieldRaw && typeof fieldRaw === "object") {
          const fieldObj = fieldRaw as Record<string, unknown>;
          conditions[meta.key] = {
            value: normalizeConditionValue(fieldObj.value),
            required: Boolean(fieldObj.required),
          };
        } else {
          conditions[meta.key] = {
            value: normalizeConditionValue(fieldRaw),
            required: false,
          };
        }
      }

      const sceneId =
        typeof obj.sceneId === "string" && obj.sceneId.trim()
          ? obj.sceneId.trim()
          : `scene-${idx + 1}`;
      const sceneLabel =
        typeof obj.sceneLabel === "string" && obj.sceneLabel.trim()
          ? obj.sceneLabel.trim()
          : `장면 ${idx + 1}`;
      const sceneTitle =
        typeof obj.sceneTitle === "string" && obj.sceneTitle.trim()
          ? obj.sceneTitle.trim()
          : `${sceneLabel} 촬영 조건`;
      const sceneSummary =
        typeof obj.sceneSummary === "string" ? obj.sceneSummary.trim() : "";

      return {
        sceneId,
        sceneLabel,
        sceneTitle,
        sceneSummary,
        conditions,
      };
    })
    .filter((scene): scene is AnalyzedScene => scene !== null);
}

/**
 * POST /api/locations/match-scenes (2단계 API)
 *
 * - 사용자가 수정하고 필수(required) 여부를 지정한 최신 장면별 9개 조건을 받아
 *   Firestore `locaproject/locations` 컬렉션 문서들과 비교합니다.
 * - 필수 조건 충족 여부를 점수에 반영하고 관련도(%) 내림차순으로 장면별 최대 Top 3를 반환합니다.
 */
export async function POST(request: Request) {
  try {
    // 0. 보안 검증: 로그인한 사용자만 로케이션 매칭 API를 호출할 수 있습니다.
    await verifyFirebaseRequestUser(request);

    const body = (await request.json()) as Partial<MatchScenesRequest>;
    const scenes = sanitizeIncomingScenes(body?.scenes);

    if (scenes.length === 0) {
      return NextResponse.json(
        {
          error: "매칭할 장면 조건이 없습니다. 먼저 장면을 분석해 주세요.",
          code: "EMPTY_SCENES",
        },
        { status: 400 }
      );
    }

    // 1. Firebase `locaproject` 프로젝트의 Firestore `locations` 공개 문서 전체 조회
    const candidates = await fetchAllPublicLocations();

    // 2. 수정된 9개 항목 + 필수(required) 여부 반영 Gemini 매칭 및 Top 3 선정
    const result = await matchScenesWithLocations(scenes, candidates);

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof ServerAuthError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
        },
        { status: error.statusCode }
      );
    }

    if (error instanceof FirestoreFetchError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
        },
        { status: error.statusCode }
      );
    }

    if (error instanceof GeminiApiError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
        },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      {
        error:
          "로케이션 매칭 처리 중 예기치 않은 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}
