// 브라우저에서 사용자가 선택한 원본 이미지를 지정 크기(기본 400x300) JPEG로 변환한 결과 타입입니다.
export interface ResizedImageResult {
  // Firebase Storage에 업로드할 최종 변환 이미지 데이터(Blob)
  blob: Blob;
  // 화면 미리보기에 바로 표시할 수 있는 Data URL 문자열
  previewDataUrl: string;
  // 원본 파일 정보
  originalFileName: string;
  originalWidth: number;
  originalHeight: number;
  originalBytes: number;
  // 변환된 결과 정보 (400 x 300)
  width: number;
  height: number;
  bytes: number;
}

// 허용할 최대 원본 파일 크기 (20MB)
const MAX_ORIGINAL_FILE_BYTES = 20 * 1024 * 1024;

/**
 * 사용자가 선택한 이미지 파일을 목표 비율(기본 400:300 = 4:3)에 맞춰
 * 비율이 찌그러지지 않게 중앙 크롭(Center Crop)한 뒤,
 * 정확히 targetWidth x targetHeight (기본 400 x 300 px) 크기의 JPEG로 변환합니다.
 */
export async function resizeImageToSize(
  file: File,
  targetWidth = 400,
  targetHeight = 300,
  quality = 0.88
): Promise<ResizedImageResult> {
  // 1. 이미지 파일 형식 및 용량 사전 검증
  if (!file.type.startsWith("image/")) {
    throw new Error("이미지 파일(JPG, PNG, WEBP 등)만 업로드할 수 있습니다.");
  }

  if (file.size > MAX_ORIGINAL_FILE_BYTES) {
    throw new Error("원본 이미지 크기는 20MB 이하만 선택할 수 있습니다.");
  }

  // 2. 선택한 파일을 브라우저 메모리 URL로 읽어 HTMLImageElement에 로드합니다.
  const objectUrl = URL.createObjectURL(file);

  try {
    const loadedImage = await new Promise<HTMLImageElement>(
      (resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () =>
          reject(new Error("이미지 파일을 불러오지 못했습니다."));
        image.src = objectUrl;
      }
    );

    const originalWidth = loadedImage.naturalWidth;
    const originalHeight = loadedImage.naturalHeight;

    // 3. 원본과 목표(400x300)의 가로/세로 비율을 비교해 찌그러짐 없이 중앙 크롭 영역을 계산합니다.
    const targetRatio = targetWidth / targetHeight;
    const sourceRatio = originalWidth / originalHeight;

    let cropWidth = originalWidth;
    let cropHeight = originalHeight;
    let sourceX = 0;
    let sourceY = 0;

    if (sourceRatio > targetRatio) {
      // 원본이 목표보다 가로로 더 넓은 경우: 좌우를 균등하게 잘라냅니다.
      cropWidth = Math.round(originalHeight * targetRatio);
      sourceX = Math.floor((originalWidth - cropWidth) / 2);
    } else {
      // 원본이 목표보다 세로로 더 길거나 같은 경우: 상하를 균등하게 잘라냅니다.
      cropHeight = Math.round(originalWidth / targetRatio);
      sourceY = Math.floor((originalHeight - cropHeight) / 2);
    }

    // 4. 400 x 300 크기의 Canvas를 생성하고 고품질 리샘플링으로 이미지를 그립니다.
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("브라우저에서 이미지 변환(Canvas)을 지원하지 않습니다.");
    }

    // PNG처럼 투명 배경이 있는 이미지가 JPEG 변환 시 검정 배경이 되지 않도록 흰색으로 먼저 채웁니다.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, targetWidth, targetHeight);

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(
      loadedImage,
      sourceX,
      sourceY,
      cropWidth,
      cropHeight,
      0,
      0,
      targetWidth,
      targetHeight
    );

    // 5. Canvas 결과물을 업로드용 JPEG Blob과 미리보기용 Data URL로 추출합니다.
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (resultBlob) => {
          if (!resultBlob) {
            reject(
              new Error(
                `이미지를 ${targetWidth}×${targetHeight} JPEG로 변환하지 못했습니다.`
              )
            );
            return;
          }
          resolve(resultBlob);
        },
        "image/jpeg",
        quality
      );
    });

    const previewDataUrl = canvas.toDataURL("image/jpeg", quality);

    return {
      blob,
      previewDataUrl,
      originalFileName: file.name,
      originalWidth,
      originalHeight,
      originalBytes: file.size,
      width: targetWidth,
      height: targetHeight,
      bytes: blob.size,
    };
  } finally {
    // 메모리 누수를 막기 위해 임시 브라우저 URL을 반드시 해제합니다.
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * 바이트(Byte) 크기를 사람이 읽기 쉬운 "KB" 또는 "MB" 문자열로 변환하는 도우미 함수입니다.
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
