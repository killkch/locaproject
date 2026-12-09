import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import type { ResizedImageResult } from "@/lib/image-resize";

// 한 장소당 업로드할 수 있는 최대 이미지 개수 상수입니다.
export const MAX_LOCATION_IMAGES = 5;

// 장소 등록 폼에서 입력받는 데이터 타입입니다.
export interface RegisterLocationInput {
  title: string;
  category: string;
  region: string;
  spaceType: string;
  lighting: string;
  power: string;
  parking: string;
  description: string;
  // 아래 두 항목은 Firestore 저장 전 서버 API에서 AES-256-GCM으로 암호화됩니다.
  detailAddress: string;
  contact: string;
}

// 서버 암호화 API 응답 타입입니다.
interface EncryptedLocationFieldsResponse {
  encryptedDetailAddress: string | null;
  encryptedContact: string | null;
  encryptionVersion: string;
}

// Firestore `locations/{docId}.images[]` 배열에 저장되는 개별 이미지 정보 타입입니다.
export interface StoredLocationImage {
  url: string;
  storagePath: string;
  width: number;
  height: number;
  bytes: number;
  order: number;
  isPrimary: boolean;
}

// 장소 등록 완료 후 화면에 보여줄 결과 타입입니다.
export interface RegisteredLocationResult {
  id: string;
  title: string;
  category: string;
  specSummary: string;
  imageUrl: string;
  imageStoragePath: string;
  images: StoredLocationImage[];
}

// Firestore `locations` 컬렉션에서 조회한 장소 문서의 타입입니다.
export interface StoredLocationItem {
  id: string;
  ownerUid: string;
  title: string;
  category: string;
  region: string;
  spaceType: string;
  lighting: string;
  power: string;
  parking: string;
  description: string;
  specSummary: string;
  // 가장 먼저 저장된 대표 이미지 URL 및 Storage 경로
  imageUrl: string;
  imageStoragePath: string;
  // 대표 이미지를 포함한 전체 이미지 목록 (0번 인덱스가 대표 이미지)
  images: StoredLocationImage[];
  status: string;
  createdAtMillis: number;
}

/**
 * 1) 400x300으로 변환된 1~5장의 JPEG 이미지를 순서대로 Firebase Storage에 업로드하고,
 * 2) 민감 정보(상세 주소·연락처)를 서버 API에서 AES-256-GCM 암호화한 뒤,
 * 3) 가장 먼저 저장된 1번 이미지를 대표 이미지로, 모든 이미지 정보를 `images` 배열로
 *    Firestore `locations` 컬렉션에 저장합니다.
 */
export async function registerLocation(
  user: User,
  input: RegisterLocationInput,
  resizedImages: ResizedImageResult[]
): Promise<RegisteredLocationResult> {
  // 0. 이미지 개수 유효성 검증 (최소 1장, 최대 5장)
  if (resizedImages.length === 0) {
    throw new Error("최소 1장 이상의 이미지를 선택해 주세요.");
  }

  if (resizedImages.length > MAX_LOCATION_IMAGES) {
    throw new Error(
      `이미지는 최대 ${MAX_LOCATION_IMAGES}장까지만 등록할 수 있습니다.`
    );
  }

  // 1. 선택된 모든 이미지를 순서대로 Firebase Storage에 업로드하고 각각의 정보를 수집합니다.
  const uploadedImages: StoredLocationImage[] = [];
  const batchTimestamp = Date.now();

  for (let index = 0; index < resizedImages.length; index += 1) {
    const item = resizedImages[index];
    const randomSuffix =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);

    const storagePath = `locations/${user.uid}/${batchTimestamp}-${index}-${randomSuffix}.jpg`;
    const storageRef = ref(storage, storagePath);

    await uploadBytes(storageRef, item.blob, {
      contentType: "image/jpeg",
      customMetadata: {
        width: String(item.width),
        height: String(item.height),
        order: String(index),
        isPrimary: String(index === 0),
        ownerUid: user.uid,
      },
    });

    const downloadUrl = await getDownloadURL(storageRef);

    uploadedImages.push({
      url: downloadUrl,
      storagePath,
      width: item.width,
      height: item.height,
      bytes: item.bytes,
      order: index,
      isPrimary: index === 0,
    });
  }

  // 가장 먼저 저장된 0번 이미지를 대표 이미지로 지정합니다.
  const primaryImage = uploadedImages[0];

  // 2. 민감한 운영 정보(상세 주소, 연락처)를 서버 API에서 AES-256-GCM 암호화합니다.
  const idToken = await user.getIdToken();
  const encryptResponse = await fetch("/api/locations/encrypt-fields", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      detailAddress: input.detailAddress,
      contact: input.contact,
    }),
  });

  if (!encryptResponse.ok) {
    throw new Error("민감 정보 암호화 처리에 실패했습니다.");
  }

  const encryptedFields =
    (await encryptResponse.json()) as EncryptedLocationFieldsResponse;

  // 3. 카드에 표시될 한 줄 스펙 요약 문자열을 자동 조합합니다.
  const summaryParts = [
    input.spaceType.trim(),
    input.region.trim(),
    input.lighting.trim(),
    input.power.trim(),
    input.parking.trim(),
  ].filter(Boolean);
  const specSummary =
    summaryParts.slice(0, 3).join(" · ") || "표준 촬영 스펙 등록 완료";

  // 4. Firestore `locations` 컬렉션에 대표 이미지 정보와 전체 `images` 배열을 함께 저장합니다.
  const docRef = await addDoc(collection(db, "locations"), {
    ownerUid: user.uid,
    title: input.title.trim(),
    category: input.category,
    region: input.region.trim(),
    spaceType: input.spaceType,
    lighting: input.lighting.trim(),
    power: input.power.trim(),
    parking: input.parking.trim(),
    description: input.description.trim(),
    specSummary,
    imageUrl: primaryImage.url,
    imageStoragePath: primaryImage.storagePath,
    imageWidth: primaryImage.width,
    imageHeight: primaryImage.height,
    imageCount: uploadedImages.length,
    images: uploadedImages,
    status: "AI SPEC READY",
    encryptedDetailAddress: encryptedFields.encryptedDetailAddress,
    encryptedContact: encryptedFields.encryptedContact,
    encryptionVersion: encryptedFields.encryptionVersion,
    createdAt: serverTimestamp(),
  });

  return {
    id: docRef.id,
    title: input.title.trim(),
    category: input.category,
    specSummary,
    imageUrl: primaryImage.url,
    imageStoragePath: primaryImage.storagePath,
    images: uploadedImages,
  };
}

// Firestore 문서에서 `images` 배열을 안전하게 파싱합니다.
// 기존 단일 이미지만 저장된 과거 문서도 호환되도록 1장짜리 배열로 자동 변환합니다.
function parseStoredImages(data: Record<string, unknown>): StoredLocationImage[] {
  const rawImages = data.images;
  if (Array.isArray(rawImages) && rawImages.length > 0) {
    const parsed = rawImages
      .map((entry, idx): StoredLocationImage | null => {
        if (!entry || typeof entry !== "object") return null;
        const record = entry as Record<string, unknown>;
        const url = String(record.url ?? "");
        if (!url) return null;

        return {
          url,
          storagePath: String(record.storagePath ?? ""),
          width: Number(record.width ?? 400),
          height: Number(record.height ?? 300),
          bytes: Number(record.bytes ?? 0),
          order: Number(record.order ?? idx),
          isPrimary: Boolean(record.isPrimary ?? idx === 0),
        };
      })
      .filter((img): img is StoredLocationImage => img !== null);

    if (parsed.length > 0) {
      parsed.sort((a, b) => a.order - b.order);
      return parsed;
    }
  }

  // 과거 단일 이미지 포맷 호환 처리
  const fallbackUrl = String(data.imageUrl ?? "");
  if (!fallbackUrl) return [];

  return [
    {
      url: fallbackUrl,
      storagePath: String(data.imageStoragePath ?? ""),
      width: Number(data.imageWidth ?? 400),
      height: Number(data.imageHeight ?? 300),
      bytes: 0,
      order: 0,
      isPrimary: true,
    },
  ];
}

// Firestore 문서 스냅샷의 데이터 객체를 공개 로케이션 타입(`StoredLocationItem`)으로 안전하게 변환합니다.
// 보안 원칙: 암호화된 상세 주소(`encryptedDetailAddress`), 연락처(`encryptedContact`)는
// 의도적으로 읽지 않으며 화면 상태 객체에 포함하지 않습니다.
function mapDocumentDataToStoredLocation(
  id: string,
  data: Record<string, unknown>
): StoredLocationItem {
  const createdAt = data.createdAt as Timestamp | undefined;
  const parsedImages = parseStoredImages(data);
  const primaryImageUrl = parsedImages[0]?.url ?? String(data.imageUrl ?? "");

  return {
    id,
    ownerUid: String(data.ownerUid ?? ""),
    title: String(data.title ?? "제목 없는 공간"),
    category: String(data.category ?? "기타"),
    region: String(data.region ?? ""),
    spaceType: String(data.spaceType ?? ""),
    lighting: String(data.lighting ?? ""),
    power: String(data.power ?? ""),
    parking: String(data.parking ?? ""),
    description: String(data.description ?? ""),
    specSummary: String(data.specSummary ?? ""),
    imageUrl: primaryImageUrl,
    imageStoragePath:
      parsedImages[0]?.storagePath ?? String(data.imageStoragePath ?? ""),
    images: parsedImages,
    status: String(data.status ?? "AI SPEC READY"),
    createdAtMillis:
      createdAt && typeof createdAt.toMillis === "function"
        ? createdAt.toMillis()
        : 0,
  };
}

/**
 * Firestore `locations` 컬렉션에서 현재 로그인한 사용자(ownerUid)가 등록한 장소만
 * 실시간으로 구독(onSnapshot)하여 최신 등록순으로 반환합니다.
 * 복합 인덱스 오류를 방지하기 위해 where 조건만 Firestore에 맡기고, 최신순 정렬은 메모리에서 수행합니다.
 */
export function subscribeMyLocations(
  ownerUid: string,
  onData: (items: StoredLocationItem[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const myLocationsQuery = query(
    collection(db, "locations"),
    where("ownerUid", "==", ownerUid)
  );

  return onSnapshot(
    myLocationsQuery,
    (snapshot) => {
      const items: StoredLocationItem[] = snapshot.docs.map((docSnap) =>
        mapDocumentDataToStoredLocation(docSnap.id, docSnap.data())
      );

      // 최신에 등록한 장소가 맨 앞에 오도록 입력 시간 내림차순으로 정렬합니다.
      items.sort((a, b) => b.createdAtMillis - a.createdAtMillis);
      onData(items);
    },
    (error) => {
      onError(error);
    }
  );
}

/**
 * Firestore `locations` 컬렉션에 등록된 모든 공개 로케이션을
 * 실시간으로 구독(onSnapshot)하여 입력 시간순(최신 등록순 기본)으로 반환합니다.
 * 로케이션 아카이브(`/archive`) 페이지에서 비로그인/로그인 사용자 모두 열람할 수 있습니다.
 */
export function subscribeAllLocations(
  onData: (items: StoredLocationItem[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const allLocationsRef = collection(db, "locations");

  return onSnapshot(
    allLocationsRef,
    (snapshot) => {
      const items: StoredLocationItem[] = snapshot.docs.map((docSnap) =>
        mapDocumentDataToStoredLocation(docSnap.id, docSnap.data())
      );

      // 기본 정렬: 최근에 입력된 장소가 먼저 보이도록 입력 시간 내림차순(동점 시 ID 안정 정렬)
      items.sort((a, b) => {
        if (b.createdAtMillis !== a.createdAtMillis) {
          return b.createdAtMillis - a.createdAtMillis;
        }
        return a.id.localeCompare(b.id);
      });

      onData(items);
    },
    (error) => {
      onError(error);
    }
  );
}
