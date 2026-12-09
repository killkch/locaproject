// ==============================================================================
// Firestore `locaproject` / `locations` 조회 및 데이터 정규화 어댑터 (서버 전용)
// ==============================================================================
// 역할:
// 1. 기존 Firebase 설정(NEXT_PUBLIC_FIREBASE_PROJECT_ID 등)을 우선 활용해
//    서버 측에서 Firestore `locations` 컬렉션 문서를 안전하게 조회합니다.
// 2. 기존 스키마(`lib/location-service.ts`)는 물론, 확장 필드(장비 진입, 소음,
//    촬영 허가, 시간대 등)나 별칭 필드명이 들어와도 깨지지 않게 정규화합니다.
// 3. 암호화된 민감 정보(`encryptedDetailAddress`, `encryptedContact`,
//    `encryptionVersion`)와 `ownerUid`는 디코딩 단계부터 완전히 차단합니다.
// ==============================================================================

import type { PublicLocationSpec } from "@/lib/scene-spec-types";

// Firestore 조회 오류를 원인별로 구분하는 전용 오류 클래스입니다.
export class FirestoreFetchError extends Error {
  readonly code: "CONFIG_MISSING" | "PERMISSION_DENIED" | "NETWORK_ERROR";
  readonly statusCode: number;

  constructor(
    message: string,
    code: "CONFIG_MISSING" | "PERMISSION_DENIED" | "NETWORK_ERROR",
    statusCode: number
  ) {
    super(message);
    this.name = "FirestoreFetchError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

// Firestore REST API 응답 타입
interface FirestoreRestValue {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  arrayValue?: {
    values?: FirestoreRestValue[];
  };
  mapValue?: {
    fields?: Record<string, FirestoreRestValue>;
  };
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
}

interface FirestoreListResponse {
  documents?: FirestoreRestDocument[];
  nextPageToken?: string;
}

// 보안상 서버에서 절대 읽거나 외부로 노출하지 않을 비공개/암호화 필드 목록입니다.
const BLOCKED_PRIVATE_FIELDS = new Set([
  "encryptedDetailAddress",
  "encryptedContact",
  "encryptionVersion",
  "ownerUid",
  "detailAddress",
  "contact",
  "phone",
  "ownerEmail",
]);

/**
 * Firestore REST API의 타입 래퍼 값을 일반 JavaScript 값으로 안전하게 변환합니다.
 */
function decodeFirestoreValue(value: FirestoreRestValue | undefined): unknown {
  if (!value || typeof value !== "object") return null;
  if ("nullValue" in value) return null;
  if (typeof value.stringValue === "string") return value.stringValue;
  if (typeof value.booleanValue === "boolean") return value.booleanValue;
  if (typeof value.integerValue === "string") {
    const parsed = Number(value.integerValue);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof value.doubleValue === "number") return value.doubleValue;
  if (typeof value.timestampValue === "string") return value.timestampValue;

  if (value.arrayValue) {
    return (value.arrayValue.values ?? []).map((entry) =>
      decodeFirestoreValue(entry)
    );
  }

  if (value.mapValue) {
    const result: Record<string, unknown> = {};
    for (const [key, fieldVal] of Object.entries(value.mapValue.fields ?? {})) {
      if (BLOCKED_PRIVATE_FIELDS.has(key)) continue;
      result[key] = decodeFirestoreValue(fieldVal);
    }
    return result;
  }

  return null;
}

/**
 * 여러 후보 키 중 가장 먼저 비어 있지 않은 문자열 값을 반환합니다.
 */
function pickFirstString(
  record: Record<string, unknown>,
  keys: string[]
): string {
  for (const key of keys) {
    const raw = record[key];
    if (typeof raw === "string" && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return "";
}

/**
 * 문자열 배열 형태의 태그/키워드 필드를 추출합니다.
 */
function pickStringArray(
  record: Record<string, unknown>,
  keys: string[]
): string[] {
  for (const key of keys) {
    const raw = record[key];
    if (Array.isArray(raw)) {
      return raw
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [];
}

/**
 * `images[]` 배열 또는 단일 `imageUrl`에서 안전한 대표 이미지 URL과 이미지 개수를 추출합니다.
 */
function extractPrimaryImage(record: Record<string, unknown>): {
  imageUrl: string | null;
  imageCount: number;
} {
  const isSafeUrl = (url: string): boolean =>
    url.startsWith("https://") || url.startsWith("/images/");

  const rawImages = record.images;
  if (Array.isArray(rawImages) && rawImages.length > 0) {
    const parsed = rawImages
      .map((entry, idx) => {
        if (typeof entry === "string" && isSafeUrl(entry.trim())) {
          return { url: entry.trim(), order: idx, isPrimary: idx === 0 };
        }
        if (entry && typeof entry === "object") {
          const obj = entry as Record<string, unknown>;
          const url = typeof obj.url === "string" ? obj.url.trim() : "";
          if (url && isSafeUrl(url)) {
            return {
              url,
              order: typeof obj.order === "number" ? obj.order : idx,
              isPrimary: Boolean(obj.isPrimary ?? idx === 0),
            };
          }
        }
        return null;
      })
      .filter(
        (item): item is { url: string; order: number; isPrimary: boolean } =>
          item !== null
      );

    if (parsed.length > 0) {
      parsed.sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        return a.order - b.order;
      });
      return {
        imageUrl: parsed[0].url,
        imageCount: parsed.length,
      };
    }
  }

  const singleUrl = pickFirstString(record, [
    "imageUrl",
    "thumbnailUrl",
    "photoUrl",
    "coverImageUrl",
    "image",
  ]);
  if (singleUrl && isSafeUrl(singleUrl)) {
    const count =
      typeof record.imageCount === "number" && record.imageCount > 0
        ? record.imageCount
        : 1;
    return { imageUrl: singleUrl, imageCount: count };
  }

  return { imageUrl: null, imageCount: 0 };
}

/**
 * Firestore 원시 문서 1건을 9개 촬영 조건과 호환되는 공개 타입(`PublicLocationSpec`)으로 정규화합니다.
 */
export function normalizeLocationDocument(
  id: string,
  rawFields: Record<string, unknown>,
  fallbackCreateTimeIso?: string
): PublicLocationSpec {
  const title =
    pickFirstString(rawFields, ["title", "name", "locationName", "placeName"]) ||
    "제목 없는 촬영 공간";
  const category =
    pickFirstString(rawFields, ["category", "type", "genre"]) || "기타";
  const region = pickFirstString(rawFields, [
    "region",
    "location",
    "area",
    "city",
    "district",
    "address",
  ]);
  const spaceType = pickFirstString(rawFields, [
    "spaceType",
    "indoorOutdoor",
    "environment",
  ]);
  const timeOfDay = pickFirstString(rawFields, [
    "timeOfDay",
    "availableTime",
    "shootingTime",
  ]);
  const lighting = pickFirstString(rawFields, [
    "lighting",
    "lightCondition",
    "naturalLight",
  ]);
  const parking = pickFirstString(rawFields, ["parking", "parkingInfo"]);
  const equipmentAccess = pickFirstString(rawFields, [
    "equipmentAccess",
    "access",
    "loadingAccess",
    "vehicleAccess",
  ]);
  const power = pickFirstString(rawFields, ["power", "electricity", "powerSpec"]);
  const noise = pickFirstString(rawFields, [
    "noise",
    "soundCondition",
    "acoustic",
  ]);
  const shootingPermit = pickFirstString(rawFields, [
    "shootingPermit",
    "permit",
    "permission",
    "rentalCondition",
  ]);
  const description = pickFirstString(rawFields, [
    "description",
    "memo",
    "notes",
    "summary",
    "details",
  ]);
  const rawSpecSummary = pickFirstString(rawFields, [
    "specSummary",
    "shortSummary",
  ]);
  const extraTags = pickStringArray(rawFields, ["tags", "keywords", "features"]);
  const status = pickFirstString(rawFields, ["status"]) || "AI SPEC READY";

  const { imageUrl, imageCount } = extractPrimaryImage(rawFields);

  const specSummary =
    rawSpecSummary ||
    [spaceType, region, lighting, power, parking]
      .filter(Boolean)
      .slice(0, 3)
      .join(" · ") ||
    `${category} 로케이션`;

  // 결과 카드에 배지로 표시할 주요 촬영 스펙 목록
  const specTags = Array.from(
    new Set(
      [
        spaceType,
        timeOfDay ? `시간 ${timeOfDay}` : "",
        lighting,
        parking ? `주차 ${parking}` : "",
        equipmentAccess ? `장비 ${equipmentAccess}` : "",
        power ? `전력 ${power}` : "",
        noise ? `소음 ${noise}` : "",
        shootingPermit ? `허가 ${shootingPermit}` : "",
        ...extraTags,
      ]
        .map((item) => item.trim())
        .filter(Boolean)
    )
  ).slice(0, 6);

  const createdAtRaw =
    typeof rawFields.createdAt === "string"
      ? rawFields.createdAt
      : fallbackCreateTimeIso;
  const parsedMillis = createdAtRaw ? Date.parse(createdAtRaw) : NaN;
  const createdAtMillis = Number.isFinite(parsedMillis) ? parsedMillis : 0;

  // 동점 시 안정적 보조 정렬을 위한 스펙 충실도 계산
  const filledCount = [
    region,
    spaceType,
    timeOfDay,
    lighting,
    parking,
    equipmentAccess,
    power,
    noise,
    shootingPermit,
    description,
  ].filter(Boolean).length;

  const metadataRichness =
    filledCount + (imageUrl ? 2 : 0) + Math.min(extraTags.length, 3);

  return {
    id,
    title,
    category,
    region,
    spaceType,
    timeOfDay,
    lighting,
    parking,
    equipmentAccess,
    power,
    noise,
    shootingPermit,
    description,
    specSummary,
    imageUrl,
    imageCount,
    specTags,
    status,
    createdAtMillis,
    metadataRichness,
  };
}

/**
 * Firebase `locaproject` 프로젝트의 Firestore `locations` 컬렉션 문서를 모두 조회합니다.
 */
export async function fetchAllPublicLocations(
  maxDocuments = 100
): Promise<PublicLocationSpec[]> {
  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();

  if (!projectId) {
    throw new FirestoreFetchError(
      "Firebase 프로젝트 ID(NEXT_PUBLIC_FIREBASE_PROJECT_ID)가 설정되지 않았습니다.",
      "CONFIG_MISSING",
      500
    );
  }

  const normalized: PublicLocationSpec[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 3; page += 1) {
    const remaining = maxDocuments - normalized.length;
    if (remaining <= 0) break;

    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/(default)/documents/locations`
    );
    url.searchParams.set("pageSize", String(Math.min(remaining, 100)));
    if (pageToken) {
      url.searchParams.set("pageToken", pageToken);
    }
    if (apiKey) {
      url.searchParams.set("key", apiKey);
    }

    let response: Response;
    try {
      response = await fetch(url.toString(), {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new FirestoreFetchError(
        "Firestore `locations` 데이터베이스에 연결하지 못했습니다. 네트워크 상태를 확인한 뒤 다시 시도해 주세요.",
        "NETWORK_ERROR",
        503
      );
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new FirestoreFetchError(
          "Firestore `locations` 컬렉션 읽기 권한이 거부되었습니다. 보안 규칙을 확인해 주세요.",
          "PERMISSION_DENIED",
          403
        );
      }
      throw new FirestoreFetchError(
        `Firestore 로케이션 데이터를 불러오지 못했습니다. (HTTP ${response.status})`,
        "NETWORK_ERROR",
        502
      );
    }

    const payload = (await response.json()) as FirestoreListResponse;
    const docs = payload.documents ?? [];

    for (const doc of docs) {
      const docId = (doc.name ?? "").split("/").pop() ?? "";
      if (!docId) continue;

      const decodedFields: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(doc.fields ?? {})) {
        if (BLOCKED_PRIVATE_FIELDS.has(key)) continue;
        decodedFields[key] = decodeFirestoreValue(value);
      }

      normalized.push(
        normalizeLocationDocument(docId, decodedFields, doc.createTime)
      );
    }

    if (!payload.nextPageToken) break;
    pageToken = payload.nextPageToken;
  }

  return normalized;
}
