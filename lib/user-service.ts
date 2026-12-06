import type { User } from "firebase/auth";
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

// 신규 가입 사용자에게 기본으로 부여되는 등급 및 멤버십 상수입니다.
export const DEFAULT_USER_GRADE = "user";
export const DEFAULT_USER_MEMBERSHIP = "free";

// 서버 API(/api/users/encrypt-profile)에서 반환받는 암호화된 프로필 응답 타입입니다.
interface EncryptedProfileResponse {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  provider: string;
  encryptionVersion: string;
}

// 앱 전역(AuthContext)에서 활용할 수 있는 사용자의 등급·멤버십 요약 정보 타입입니다.
export interface UserAccountMeta {
  grade: string;
  membership: string;
}

/**
 * 로그인한 사용자의 정보를 서버 API로 AES-256-GCM 암호화한 뒤,
 * Firestore의 `users/{uid}` 문서에 안전하게 저장(최초 가입) 또는 갱신(재로그인)합니다.
 */
export async function syncUserProfileToFirestore(
  user: User
): Promise<UserAccountMeta> {
  // 1. 현재 로그인한 본인의 Firebase ID Token을 발급받습니다.
  const idToken = await user.getIdToken();

  // 2. Next.js 서버 API에 본인 인증 토큰을 전달해 개인정보(이메일·이름·사진 URL)를 암호화합니다.
  const encryptResponse = await fetch("/api/users/encrypt-profile", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!encryptResponse.ok) {
    throw new Error("사용자 정보 암호화 API 호출에 실패했습니다.");
  }

  const encryptedProfile =
    (await encryptResponse.json()) as EncryptedProfileResponse;

  // 3. Firestore의 `users/{uid}` 문서 참조를 가져옵니다.
  const userDocRef = doc(db, "users", user.uid);
  const existingSnapshot = await getDoc(userDocRef);

  if (!existingSnapshot.exists()) {
    // [최초 로그인] 새 문서를 생성하며 grade("user")와 membership("free") 기본값을 함께 저장합니다.
    await setDoc(userDocRef, {
      uid: encryptedProfile.uid,
      email: encryptedProfile.email,
      displayName: encryptedProfile.displayName,
      photoURL: encryptedProfile.photoURL,
      provider: encryptedProfile.provider,
      grade: DEFAULT_USER_GRADE,
      membership: DEFAULT_USER_MEMBERSHIP,
      encryptionVersion: encryptedProfile.encryptionVersion,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    });

    return {
      grade: DEFAULT_USER_GRADE,
      membership: DEFAULT_USER_MEMBERSHIP,
    };
  }

  // [재로그인] 기존 grade, membership, createdAt은 그대로 보존하고
  // 암호화된 최신 프로필 정보와 마지막 로그인 시각(lastLoginAt)만 안전하게 갱신합니다.
  await updateDoc(userDocRef, {
    email: encryptedProfile.email,
    displayName: encryptedProfile.displayName,
    photoURL: encryptedProfile.photoURL,
    provider: encryptedProfile.provider,
    encryptionVersion: encryptedProfile.encryptionVersion,
    lastLoginAt: serverTimestamp(),
  });

  const existingData = existingSnapshot.data();
  return {
    grade:
      typeof existingData.grade === "string"
        ? existingData.grade
        : DEFAULT_USER_GRADE,
    membership:
      typeof existingData.membership === "string"
        ? existingData.membership
        : DEFAULT_USER_MEMBERSHIP,
  };
}
