// ==============================================================================
// 장면별 9개 촬영 조건 항목 및 AI 분석·매칭 공용 타입/상수 모듈
// ==============================================================================
// 클라이언트(Hero, 장면 편집 UI)와 서버(API 라우트, Gemini 엔진)가 동일한
// 데이터 구조를 공유하도록 한곳에 정의합니다.
// ==============================================================================

// 입력에서 확인되지 않거나 추측에 해당하는 항목을 표기하는 표준 상수입니다.
export const UNSPECIFIED_VALUE = "미지정" as const;

// 분석 입력 모드 ("search": 장면·조건 텍스트 중심 / "analyze": 참고 사진 업로드 중심)
export type AnalysisMode = "search" | "analyze";

// 장면마다 반드시 추출·편집하는 9개 표준 촬영 조건 키 목록입니다.
export type SceneConditionKey =
  | "spaceType"
  | "indoorOutdoor"
  | "region"
  | "timeOfDay"
  | "parking"
  | "equipmentAccess"
  | "power"
  | "noise"
  | "shootingPermit";

// 각 9개 항목의 화면 라벨, 입력 placeholder, 설명 메타데이터입니다.
export interface SceneConditionMeta {
  key: SceneConditionKey;
  label: string;
  placeholder: string;
  hint: string;
}

// 화면 렌더링과 서버 정규화에서 일관된 순서를 보장하는 9개 항목 정의 배열입니다.
export const SCENE_CONDITION_FIELDS: readonly SceneConditionMeta[] = [
  {
    key: "spaceType",
    label: "공간 유형",
    placeholder: "예: 폐공장, 한옥, 도심 카페, 편의점, 해변 도로",
    hint: "장면의 핵심 배경 공간 종류",
  },
  {
    key: "indoorOutdoor",
    label: "실내·외",
    placeholder: "예: 실내, 실외, 실내+실외",
    hint: "실내·실외·복합 구분",
  },
  {
    key: "region",
    label: "지역",
    placeholder: "예: 서울 성수동, 경기 파주, 부산",
    hint: "선호 지역 또는 도시권",
  },
  {
    key: "timeOfDay",
    label: "시간대",
    placeholder: "예: 새벽, 주간, 황혼/매직아워, 야간",
    hint: "촬영 시간대 및 채광 조건",
  },
  {
    key: "parking",
    label: "주차",
    placeholder: "예: 대형 트럭/버스 가능, 5대 이상, 인근 공영주차장",
    hint: "스태프 차량·장비차 주차 조건",
  },
  {
    key: "equipmentAccess",
    label: "장비 진입",
    placeholder: "예: 지미집/크레인/레일 진입 가능, 계단 협소",
    hint: "대형 장비 반입 및 동선 조건",
  },
  {
    key: "power",
    label: "전력",
    placeholder: "예: 발전차 필요, 3상 전력 가능, 일반 가정용 전력",
    hint: "조명·촬영 장비 전력 용량",
  },
  {
    key: "noise",
    label: "소음",
    placeholder: "예: 통제 가능/조용함, 도로·철도·공사 소음 주의",
    hint: "동시녹음 가능 여부 및 주변 소음",
  },
  {
    key: "shootingPermit",
    label: "촬영 허가",
    placeholder: "예: 지자체/사유지/관리사무소 허가 필요, 주민 동의 필요",
    hint: "섭외 및 사전 인허가 요구사항",
  },
] as const;

// 키로 한국어 라벨을 빠르게 찾기 위한 조회 맵입니다.
export const SCENE_CONDITION_LABEL_MAP: Record<SceneConditionKey, string> =
  SCENE_CONDITION_FIELDS.reduce(
    (acc, item) => {
      acc[item.key] = item.label;
      return acc;
    },
    {} as Record<SceneConditionKey, string>
  );

// 장면의 개별 조건 항목 상태 (값 + 사용자 지정 필수 여부)
export interface SceneConditionField {
  // 조건 값 (확인되지 않은 항목은 반드시 "미지정")
  value: string;
  // 사용자가 지정한 필수 조건 여부 (true: 필수, false: 선택)
  required: boolean;
}

// 9개 조건 항목 전체 맵
export type SceneConditionsMap = Record<SceneConditionKey, SceneConditionField>;

// 1단계 Gemini 분석으로 추출되고 사용자가 수정·필수 지정하는 장면 단위 모델입니다.
export interface AnalyzedScene {
  sceneId: string;
  sceneLabel: string;
  sceneTitle: string;
  sceneSummary: string;
  conditions: SceneConditionsMap;
}

// 1단계 API (`POST /api/locations/analyze-scenes`) 성공 응답 타입입니다.
export interface AnalyzeScenesResponse {
  scenes: AnalyzedScene[];
  analysisNotes: string;
  model: string;
}

// 정규화된 Firestore 공개 로케이션 정보 (클라이언트 카드 표시 및 서버 비교 공용)
export interface PublicLocationSpec {
  id: string;
  title: string;
  category: string;
  region: string;
  spaceType: string;
  timeOfDay: string;
  lighting: string;
  parking: string;
  equipmentAccess: string;
  power: string;
  noise: string;
  shootingPermit: string;
  description: string;
  specSummary: string;
  imageUrl: string | null;
  imageCount: number;
  specTags: string[];
  status: string;
  createdAtMillis: number;
  metadataRichness: number;
}

// 필수(required) 항목 1건에 대한 충족 판정 상태
export type RequiredCheckStatus = "met" | "partial" | "unmet" | "unknown";

// 필수 지정 항목별 상세 검증 결과
export interface RequiredConditionCheck {
  key: SceneConditionKey;
  label: string;
  requestedValue: string;
  status: RequiredCheckStatus;
  note: string;
}

// 장면 1개에 대한 Top 3 추천 로케이션 1건의 결과 타입
export interface SceneLocationMatch {
  rank: number;
  relevanceScore: number;
  matchReason: string;
  matchedFields: string[];
  cautionNotes: string[];
  requiredChecks: RequiredConditionCheck[];
  requiredSummary: {
    total: number;
    met: number;
    partial: number;
    unmet: number;
    unknown: number;
  };
  location: PublicLocationSpec;
}

// 장면 1개의 매칭 응답 묶음
export interface SceneMatchGroup {
  sceneId: string;
  sceneLabel: string;
  sceneTitle: string;
  totalCandidates: number;
  effectiveRequiredCount: number;
  specifiedConditionCount: number;
  usedVisualCandidateCheck: boolean;
  matches: SceneLocationMatch[];
}

// 2단계 API (`POST /api/locations/match-scenes`) 요청 본문 타입
export interface MatchScenesRequest {
  scenes: AnalyzedScene[];
}

// 2단계 API (`POST /api/locations/match-scenes`) 성공 응답 타입
export interface MatchScenesResponse {
  results: SceneMatchGroup[];
  totalCandidates: number;
  model: string;
}

// 불명확·추측 표현을 일관되게 "미지정"으로 치환하기 위한 패턴 목록입니다.
const UNSPECIFIED_ALIASES = new Set([
  "",
  "미지정",
  "없음",
  "정보 없음",
  "정보없음",
  "알 수 없음",
  "알수없음",
  "불명",
  "미확인",
  "확인 불가",
  "확인불가",
  "추정 불가",
  "추정불가",
  "기재 없음",
  "언급 없음",
  "해당 없음",
  "해당없음",
  "n/a",
  "na",
  "none",
  "null",
  "unknown",
  "unspecified",
  "-",
]);

/**
 * 어떤 문자열이든 비어 있거나 불명확한 표현이면 엄격하게 "미지정"으로 정규화합니다.
 */
export function normalizeConditionValue(raw: unknown): string {
  if (typeof raw !== "string") return UNSPECIFIED_VALUE;
  const trimmed = raw.trim();
  if (!trimmed) return UNSPECIFIED_VALUE;

  const lower = trimmed.toLowerCase();
  if (UNSPECIFIED_ALIASES.has(trimmed) || UNSPECIFIED_ALIASES.has(lower)) {
    return UNSPECIFIED_VALUE;
  }

  return trimmed;
}

/**
 * 해당 조건 값이 "미지정" 상태인지 확인하는 도우미 함수입니다.
 */
export function isUnspecifiedValue(value: string): boolean {
  return normalizeConditionValue(value) === UNSPECIFIED_VALUE;
}

/**
 * 모든 9개 항목이 "미지정" / 선택(required: false)으로 채워진 기본 조건 맵을 생성합니다.
 */
export function createEmptySceneConditions(): SceneConditionsMap {
  return {
    spaceType: { value: UNSPECIFIED_VALUE, required: false },
    indoorOutdoor: { value: UNSPECIFIED_VALUE, required: false },
    region: { value: UNSPECIFIED_VALUE, required: false },
    timeOfDay: { value: UNSPECIFIED_VALUE, required: false },
    parking: { value: UNSPECIFIED_VALUE, required: false },
    equipmentAccess: { value: UNSPECIFIED_VALUE, required: false },
    power: { value: UNSPECIFIED_VALUE, required: false },
    noise: { value: UNSPECIFIED_VALUE, required: false },
    shootingPermit: { value: UNSPECIFIED_VALUE, required: false },
  };
}
