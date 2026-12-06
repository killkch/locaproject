import { NextResponse } from "next/server";
import { encryptNullable } from "@/lib/crypto";

// Firebase Identity Toolkit(accounts:lookup) 응답에서 필요한 사용자 필드 타입입니다.
interface FirebaseLookupUser {
  localId: string;
  email?: string;
  displayName?: string;
  photoUrl?: string;
  providerUserInfo?: Array<{ providerId?: string }>;
}

interface FirebaseLookupResponse {
  users?: FirebaseLookupUser[];
}

// POST /api/users/encrypt-profile
// 1. 클라이언트가 전달한 Firebase ID Token을 Firebase 공식 서버로 검증합니다.
// 2. 검증된 본인의 개인정보(이메일, 이름, 프로필 사진 URL)를 서버 전용 비밀 키로
//    AES-256-GCM 암호화한 뒤 안전하게 반환합니다.
export async function POST(request: Request) {
  try {
    // 1. Authorization 헤더에서 Bearer 토큰(Firebase ID Token)을 추출합니다.
    const authHeader = request.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "인증 토큰이 필요합니다." },
        { status: 401 }
      );
    }

    const idToken = authHeader.slice("Bearer ".length).trim();
    if (!idToken) {
      return NextResponse.json(
        { error: "유효하지 않은 인증 토큰입니다." },
        { status: 401 }
      );
    }

    const firebaseApiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!firebaseApiKey) {
      return NextResponse.json(
        { error: "서버의 Firebase API 설정이 누락되었습니다." },
        { status: 500 }
      );
    }

    // 2. Firebase 공식 REST API(accounts:lookup)로 ID Token의 진위를 검증합니다.
    // 클라이언트가 보낸 텍스트를 그대로 믿지 않고, Firebase 서버가 확인한 공식 프로필을 사용합니다.
    const verifyResponse = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      }
    );

    if (!verifyResponse.ok) {
      return NextResponse.json(
        { error: "Firebase 사용자 인증에 실패했습니다." },
        { status: 401 }
      );
    }

    const lookupData = (await verifyResponse.json()) as FirebaseLookupResponse;
    const verifiedUser = lookupData.users?.[0];

    if (!verifiedUser?.localId) {
      return NextResponse.json(
        { error: "확인된 사용자 정보가 없습니다." },
        { status: 401 }
      );
    }

    // 3. 로그인 제공자(google.com 또는 password)를 판별합니다.
    const providerIds = (verifiedUser.providerUserInfo ?? [])
      .map((info) => info.providerId)
      .filter((id): id is string => Boolean(id));
    const primaryProvider = providerIds.includes("google.com")
      ? "google.com"
      : providerIds[0] ?? "password";

    // 4. 민감한 개인정보(이메일, 표시 이름, 프로필 사진 URL)를 서버 비밀 키로 암호화합니다.
    const encryptedEmail = encryptNullable(verifiedUser.email);
    const encryptedDisplayName = encryptNullable(verifiedUser.displayName);
    const encryptedPhotoURL = encryptNullable(verifiedUser.photoUrl);

    return NextResponse.json(
      {
        uid: verifiedUser.localId,
        email: encryptedEmail,
        displayName: encryptedDisplayName,
        photoURL: encryptedPhotoURL,
        provider: primaryProvider,
        encryptionVersion: "aes-256-gcm-v1",
      },
      { status: 200 }
    );
  } catch {
    // 내부 오류 세부사항이나 비밀 키 정보가 외부에 노출되지 않도록 일반화된 오류 메시지를 반환합니다.
    return NextResponse.json(
      { error: "사용자 정보 암호화 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
