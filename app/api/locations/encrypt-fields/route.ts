import { NextResponse } from "next/server";
import { encryptNullable } from "@/lib/crypto";

// 클라이언트가 전달하는 민감한 장소 운영 정보(상세 주소, 담당자 연락처) 요청 타입입니다.
interface EncryptLocationFieldsRequest {
  detailAddress?: string;
  contact?: string;
}

interface FirebaseLookupResponse {
  users?: Array<{ localId?: string }>;
}

// POST /api/locations/encrypt-fields
// 1. Firebase ID Token으로 실제 로그인한 사용자인지 검증합니다.
// 2. 장소 등록 시 입력된 상세 주소와 담당자 연락처를 서버 전용 비밀 키(AES-256-GCM)로
//    암호화하여 데이터베이스 저장 전에 평문 노출을 원천 차단합니다.
export async function POST(request: Request) {
  try {
    // 1. Authorization 헤더에서 Firebase ID Token 추출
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
        { error: "서버의 Firebase 설정이 누락되었습니다." },
        { status: 500 }
      );
    }

    // 2. Firebase 공식 REST API로 로그인한 본인 토큰인지 검증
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
        { error: "사용자 인증 검증에 실패했습니다." },
        { status: 401 }
      );
    }

    const lookupData = (await verifyResponse.json()) as FirebaseLookupResponse;
    if (!lookupData.users?.[0]?.localId) {
      return NextResponse.json(
        { error: "확인된 사용자 정보가 없습니다." },
        { status: 401 }
      );
    }

    // 3. 요청 본문의 상세 주소와 담당자 연락처를 AES-256-GCM으로 암호화
    const body = (await request.json()) as EncryptLocationFieldsRequest;
    const encryptedDetailAddress = encryptNullable(body.detailAddress);
    const encryptedContact = encryptNullable(body.contact);

    return NextResponse.json(
      {
        encryptedDetailAddress,
        encryptedContact,
        encryptionVersion: "aes-256-gcm-v1",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "장소 민감 정보 암호화 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
