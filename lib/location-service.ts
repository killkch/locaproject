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

// 장소 등록 완료 후 화면에 보여줄 결과 타입입니다.
export interface RegisteredLocationResult {
  id: string;
  title: string;
  category: string;
  specSummary: string;
  imageUrl: string;
  imageStoragePath: string;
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
  imageUrl: string;
  imageStoragePath: string;
  status: string;
  createdAtMillis: number;
}

/**
 * 1) 300x400으로 변환된 JPEG 이미지를 Firebase Storage에 업로드하고,
 * 2) 민감 정보(상세 주소·연락처)를 서버 API에서 AES-256-GCM 암호화한 뒤,
 * 3) 최종 장소 문서를 Firestore `locations` 컬렉션에 저장합니다.
 */
export async function registerLocation(
  user: User,
  input: RegisterLocationInput,
  resizedImage: ResizedImageResult
): Promise<RegisteredLocationResult> {
  // 1. Firebase Storage에 저장할 고유한 경로를 생성합니다. (예: locations/{uid}/1733500000000-a1b2c3d4.jpg)
  const randomSuffix =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);

  const imageStoragePath = `locations/${user.uid}/${Date.now()}-${randomSuffix}.jpg`;
  const storageRef = ref(storage, imageStoragePath);

  // 2. 300x300 변환된 JPEG Blob을 Firebase Storage에 업로드합니다.
  await uploadBytes(storageRef, resizedImage.blob, {
    contentType: "image/jpeg",
    customMetadata: {
      width: String(resizedImage.width),
      height: String(resizedImage.height),
      ownerUid: user.uid,
    },
  });

  // 3. 업로드된 이미지의 다운로드 URL을 발급받습니다.
  const imageUrl = await getDownloadURL(storageRef);

  // 4. 민감한 운영 정보(상세 주소, 연락처)를 서버 API에서 AES-256-GCM 암호화합니다.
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

  // 5. 카드에 표시될 한 줄 스펙 요약 문자열을 자동 조합합니다.
  const summaryParts = [
    input.spaceType.trim(),
    input.region.trim(),
    input.lighting.trim(),
    input.power.trim(),
    input.parking.trim(),
  ].filter(Boolean);
  const specSummary =
    summaryParts.slice(0, 3).join(" · ") || "표준 촬영 스펙 등록 완료";

  // 6. Firestore `locations` 컬렉션에 최종 문서를 저장합니다.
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
    imageUrl,
    imageStoragePath,
    imageWidth: resizedImage.width,
    imageHeight: resizedImage.height,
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
    imageUrl,
    imageStoragePath,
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
      const items: StoredLocationItem[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const createdAt = data.createdAt as Timestamp | undefined;

        return {
          id: docSnap.id,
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
          imageUrl: String(data.imageUrl ?? ""),
          imageStoragePath: String(data.imageStoragePath ?? ""),
          status: String(data.status ?? "AI SPEC READY"),
          createdAtMillis: createdAt ? createdAt.toMillis() : 0,
        };
      });

      // 최신에 등록한 장소가 맨 앞에 오도록 내림차순 정렬합니다.
      items.sort((a, b) => b.createdAtMillis - a.createdAtMillis);
      onData(items);
    },
    (error) => {
      onError(error);
    }
  );
}
