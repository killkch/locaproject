// ==============================================================================
// 서버 API 라우트용 Firebase ID Token 인증 검증 헬퍼 (서버 전용)
// ==============================================================================
// 역할:
// - 클라이언트가 보낸 `Authorization: Bearer <Firebase ID Token>` 헤더를
//   Firebase 공식 REST API(`identitytoolkit`)로 검증하여, 실제 로그인한
//   사용자만 AI 분석·매칭 API를 호출할 수 있도록 보안 장벽을 제공합니다.
// ==============================================================================

interface FirebaseLookupResponse {
  users?: Array<{ localId?: string }>;
}

export class ServerAuthError extends Error {
  readonly code: "UNAUTHENTICATED" | "AUTH_CONFIG_MISSING";
  readonly statusCode: number;

  constructor(
    message: string,
    code: "UNAUTHENTICATED" | "AUTH_CONFIG_MISSING",
    statusCode: number
  ) {
    super(message);
    this.name = "ServerAuthError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

/**
 * 요청 헤더의 Firebase ID Token을 검증하고, 로그인한 사용자의 uid를 반환합니다.
 * 비로그인 또는 유효하지 않은 토큰이면 401 ServerAuthError를 던집니다.
 */
export async function verifyFirebaseRequestUser(
  request: Request
): Promise<{ uid: string }> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new ServerAuthError(
      "AI로 장소 찾기 · 분석하기는 로그인 후 이용할 수 있습니다.",
      "UNAUTHENTICATED",
      401
    );
  }

  const idToken = authHeader.slice("Bearer ".length).trim();
  if (!idToken) {
    throw new ServerAuthError(
      "유효하지 않은 로그인 정보입니다. 다시 로그인해 주세요.",
      "UNAUTHENTICATED",
      401
    );
  }

  const firebaseApiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim();
  if (!firebaseApiKey) {
    throw new ServerAuthError(
      "서버의 Firebase 인증 설정이 누락되었습니다.",
      "AUTH_CONFIG_MISSING",
      500
    );
  }

  let verifyResponse: Response;
  try {
    verifyResponse = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        firebaseApiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );
  } catch {
    throw new ServerAuthError(
      "로그인 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      "UNAUTHENTICATED",
      401
    );
  }

  if (!verifyResponse.ok) {
    throw new ServerAuthError(
      "로그인 세션이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.",
      "UNAUTHENTICATED",
      401
    );
  }

  const lookupData = (await verifyResponse.json()) as FirebaseLookupResponse;
  const uid = lookupData.users?.[0]?.localId;
  if (!uid) {
    throw new ServerAuthError(
      "확인된 사용자 정보가 없습니다. 다시 로그인해 주세요.",
      "UNAUTHENTICATED",
      401
    );
  }

  return { uid };
}
