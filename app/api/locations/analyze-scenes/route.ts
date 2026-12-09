import { NextResponse } from "next/server";
import {
  GeminiApiError,
  analyzeScenesWithGemini,
  type UploadedImagePayload,
} from "@/lib/gemini-scene-analyzer";
import {
  ServerAuthError,
  verifyFirebaseRequestUser,
} from "@/lib/server-auth";
import type { AnalysisMode } from "@/lib/scene-spec-types";

// 서버 런타임은 Node.js로 명시하여 Buffer 및 표준 fetch를 안정적으로 사용합니다.
export const runtime = "nodejs";

// 업로드 이미지 보안 제한 (허용 MIME 형식 및 최대 파일 크기 5MB)
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;
// 복수 장면 대본을 넉넉히 받을 수 있도록 최대 4,000자까지 허용합니다.
const MAX_PROMPT_LENGTH = 4000;

/**
 * POST /api/locations/analyze-scenes (1단계 API)
 *
 * - 사용자가 입력한 대본 장면 정보(복수 장면 가능), 촬영 조건/키워드, 참고 이미지를
 *   서버 측 Gemini 멀티모달 모델로 분석합니다.
 * - 각 장면별로 9개 항목을 추출하고, 확인되지 않거나 추측에 불과한 항목은
 *   반드시 "미지정"으로 반환합니다.
 */
export async function POST(request: Request) {
  try {
    // 0. 보안 검증: 로그인한 사용자(유효한 Firebase ID Token 보유자)만 AI 분석을 실행할 수 있습니다.
    await verifyFirebaseRequestUser(request);

    const contentType = request.headers.get("content-type") ?? "";
    let mode: AnalysisMode = "search";
    let prompt = "";
    let uploadedImage: UploadedImagePayload | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();

      const rawMode = formData.get("mode");
      if (rawMode === "analyze" || rawMode === "search") {
        mode = rawMode;
      }

      const rawPrompt = formData.get("prompt");
      if (typeof rawPrompt === "string") {
        prompt = rawPrompt.trim();
      }

      const rawFile = formData.get("image");
      if (rawFile instanceof File && rawFile.size > 0) {
        if (!ALLOWED_IMAGE_MIME_TYPES.has(rawFile.type)) {
          return NextResponse.json(
            {
              error:
                "JPG, PNG, WEBP 형식의 이미지 파일만 업로드할 수 있습니다.",
              code: "INVALID_IMAGE_TYPE",
            },
            { status: 400 }
          );
        }

        if (rawFile.size > MAX_UPLOAD_IMAGE_BYTES) {
          return NextResponse.json(
            {
              error: "업로드 이미지는 5MB 이하 크기만 분석할 수 있습니다.",
              code: "IMAGE_TOO_LARGE",
            },
            { status: 400 }
          );
        }

        const buffer = Buffer.from(await rawFile.arrayBuffer());
        uploadedImage = {
          base64: buffer.toString("base64"),
          mimeType: rawFile.type,
          fileName: rawFile.name,
        };
      }
    } else if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        mode?: unknown;
        prompt?: unknown;
      };
      if (body.mode === "analyze" || body.mode === "search") {
        mode = body.mode;
      }
      if (typeof body.prompt === "string") {
        prompt = body.prompt.trim();
      }
    } else {
      return NextResponse.json(
        {
          error: "지원하지 않는 요청 형식입니다.",
          code: "UNSUPPORTED_MEDIA_TYPE",
        },
        { status: 415 }
      );
    }

    // 텍스트와 이미지가 모두 비어 있으면 AI API를 호출하지 않고 즉시 차단합니다.
    if (!prompt && !uploadedImage) {
      return NextResponse.json(
        {
          error:
            "장면 설명·촬영 조건을 입력하거나 참고할 장소 사진을 업로드해 주세요.",
          code: "EMPTY_INPUT",
        },
        { status: 400 }
      );
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json(
        {
          error: `입력 텍스트는 최대 ${MAX_PROMPT_LENGTH.toLocaleString()}자까지 지원합니다.`,
          code: "PROMPT_TOO_LONG",
        },
        { status: 400 }
      );
    }

    const result = await analyzeScenesWithGemini({
      mode,
      prompt,
      uploadedImage,
    });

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
          "장면 분석 중 예기치 않은 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}
