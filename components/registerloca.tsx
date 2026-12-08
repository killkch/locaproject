"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/auth-context";
import AuthModal from "@/components/auth-modal";
import {
  formatFileSize,
  resizeImageToSize,
  type ResizedImageResult,
} from "@/lib/image-resize";
import {
  MAX_LOCATION_IMAGES,
  registerLocation,
  type RegisteredLocationResult,
} from "@/lib/location-service";

// 선택 가능한 공간 유형 목록입니다.
const LOCATION_CATEGORIES = [
  "거리·도시",
  "산업",
  "공공·업무",
  "전통",
  "상업",
  "자연",
] as const;

// 실내/실외 구분 선택지입니다.
const SPACE_TYPES = ["실내", "실외", "실내·외 연결"] as const;

// 이미지 업로드 영역에 쓰이는 사진 아이콘(SVG)입니다.
function PhotoUploadIcon() {
  return (
    <svg
      className="w-8 h-8 text-light-outline"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}

// 암호화 보안 안내에 쓰이는 방패 체크 아이콘(SVG)입니다.
function ShieldLockIcon() {
  return (
    <svg
      className="w-4 h-4 text-studio-blue shrink-0 mt-0.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

// 비로그인 안내 카드용 잠금 아이콘(SVG)입니다.
function LockIcon() {
  return (
    <svg
      className="w-6 h-6 text-light-on-surface"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

// 개별 이미지 제거 버튼에 쓰이는 닫기(×) 아이콘입니다.
function RemoveBadgeIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

// 헤더의 '장소 등록하기' 메뉴에서 표시되는 로케이션 등록 컴포넌트입니다.
// 최대 5장의 이미지를 다중 선택해 400x300(4:3 비율) JPEG로 변환 후 Firebase Storage에 업로드합니다.
export default function RegisterLoca() {
  const { user, loading } = useAuth();

  // 비로그인 시 로그인 팝업을 열기 위한 상태
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // 장소 입력 폼 필드 상태
  const [title, setTitle] = useState<string>("");
  const [category, setCategory] = useState<string>(LOCATION_CATEGORIES[0]);
  const [region, setRegion] = useState<string>("");
  const [spaceType, setSpaceType] = useState<string>(SPACE_TYPES[0]);
  const [lighting, setLighting] = useState<string>("");
  const [power, setPower] = useState<string>("");
  const [parking, setParking] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  // 민감 정보 (서버 API에서 AES-256-GCM 암호화 후 Firestore 저장)
  const [detailAddress, setDetailAddress] = useState<string>("");
  const [contact, setContact] = useState<string>("");

  // 다중 이미지(최대 5장) 선택 및 400x300 변환 관련 상태
  // 0번 인덱스가 대표 이미지, 1~4번 인덱스가 하단 썸네일로 표시됩니다.
  const [resizedImages, setResizedImages] = useState<ResizedImageResult[]>([]);
  const [imageNotice, setImageNotice] = useState<string>("");
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // 제출 상태, 에러 메시지, 등록 완료 결과
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [registeredResult, setRegisteredResult] =
    useState<RegisteredLocationResult | null>(null);

  // 숨겨진 파일 입력(input type="file" multiple)을 제어하기 위한 참조(ref)
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 0번은 대표 이미지, 나머지는 하단 썸네일 배열로 분리합니다.
  const primaryImage = resizedImages[0] ?? null;
  const thumbnailImages = resizedImages.slice(1);
  const remainingSlots = MAX_LOCATION_IMAGES - resizedImages.length;

  // 선택한 여러 이미지 파일을 최대 5장 한도 내에서 순서대로 400x300 JPEG로 변환합니다.
  const processSelectedFiles = async (fileList: FileList | File[]) => {
    setErrorMessage("");
    setImageNotice("");

    const incomingFiles = Array.from(fileList);
    if (incomingFiles.length === 0) return;

    // 이미 5장이 모두 선택된 경우 추가 선택을 차단합니다.
    if (remainingSlots <= 0) {
      setImageNotice(
        `이미지는 최대 ${MAX_LOCATION_IMAGES}장까지 선택할 수 있습니다. 기존 이미지를 제거한 뒤 추가해 주세요.`
      );
      return;
    }

    // 한 번에 5장(또는 남은 슬롯)을 초과 선택하면 앞쪽 파일만 반영하고 안내 문구를 표시합니다.
    let filesToProcess = incomingFiles;
    if (incomingFiles.length > remainingSlots) {
      filesToProcess = incomingFiles.slice(0, remainingSlots);
      setImageNotice(
        `이미지는 최대 ${MAX_LOCATION_IMAGES}장까지 선택할 수 있습니다. 앞쪽 ${filesToProcess.length}장만 자동 반영되었습니다.`
      );
    }

    setIsResizing(true);
    try {
      const convertedList: ResizedImageResult[] = [];
      for (const file of filesToProcess) {
        const converted = await resizeImageToSize(file, 400, 300, 0.88);
        convertedList.push(converted);
      }

      setResizedImages((prev) =>
        [...prev, ...convertedList].slice(0, MAX_LOCATION_IMAGES)
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "이미지 변환 중 오류가 발생했습니다.";
      setErrorMessage(message);
    } finally {
      setIsResizing(false);
    }
  };

  // 파일 탐색기에서 다수의 이미지를 선택했을 때 실행됩니다.
  const handleFileInputChange = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;
    await processSelectedFiles(files);
    // 같은 파일을 다시 선택해도 onChange가 동작하도록 input 값을 비워둡니다.
    event.target.value = "";
  };

  // 드래그 앤 드롭으로 여러 이미지를 놓았을 때 실행됩니다.
  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);

    const files = event.dataTransfer.files;
    if (!files || files.length === 0) return;
    await processSelectedFiles(files);
  };

  // 특정 순서의 이미지를 목록에서 제거합니다.
  // 0번 대표 이미지를 제거하면 바로 다음 이미지가 자동으로 대표 이미지가 됩니다.
  const handleRemoveImageAt = (indexToRemove: number) => {
    setResizedImages((prev) =>
      prev.filter((_, index) => index !== indexToRemove)
    );
    setImageNotice("");
  };

  // 입력 폼 전체를 초기화해 새 장소를 추가 등록할 수 있게 준비합니다.
  const handleResetForm = () => {
    setTitle("");
    setCategory(LOCATION_CATEGORIES[0]);
    setRegion("");
    setSpaceType(SPACE_TYPES[0]);
    setLighting("");
    setPower("");
    setParking("");
    setDescription("");
    setDetailAddress("");
    setContact("");
    setResizedImages([]);
    setImageNotice("");
    setErrorMessage("");
    setRegisteredResult(null);
  };

  // 최종 '장소 등록하기' 폼 제출 처리 함수입니다.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");

    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }

    if (resizedImages.length === 0) {
      setErrorMessage(
        `장소 이미지를 최소 1장 이상 선택해 주세요. (최대 ${MAX_LOCATION_IMAGES}장, 400×300 자동 변환)`
      );
      return;
    }

    if (!title.trim()) {
      setErrorMessage("공간 이름을 입력해 주세요.");
      return;
    }

    if (!region.trim()) {
      setErrorMessage("공개 지역(예: 서울 성동구)을 입력해 주세요.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await registerLocation(
        user,
        {
          title,
          category,
          region,
          spaceType,
          lighting,
          power,
          parking,
          description,
          detailAddress,
          contact,
        },
        resizedImages
      );
      setRegisteredResult(result);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "장소 등록 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 전체 선택된 이미지들의 총 변환 용량을 계산합니다.
  const totalConvertedBytes = resizedImages.reduce(
    (sum, img) => sum + img.bytes,
    0
  );

  // 미리보기 카드에 표시할 한 줄 스펙 요약 문자열입니다.
  const previewSummary =
    [spaceType, region.trim(), lighting.trim(), power.trim(), parking.trim()]
      .filter(Boolean)
      .slice(0, 3)
      .join(" · ") || "실내 · 지역 · 채광 조건이 여기에 표시됩니다";

  return (
    <>
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin py-gutter-xl md:py-section flex flex-col gap-gutter-xl">
          {/* 1. 상단 타이틀 헤더 */}
          <section
            aria-labelledby="register-heading"
            className="flex flex-col gap-gutter-sm pb-gutter-lg border-b border-light-outline-variant"
          >
            <span className="font-mono text-mono-sm uppercase text-accent-amber">
              REGISTER LOCATION · UP TO {MAX_LOCATION_IMAGES} PHOTOS · 400×300
            </span>
            <h1
              id="register-heading"
              className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance"
            >
              새로운 촬영 장소를
              <br />
              표준 스펙으로 등록합니다.
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant max-w-2xl text-pretty">
              공간 사진(최대 {MAX_LOCATION_IMAGES}장)과 기초 촬영 정보를 입력해
              주세요. 선택한 사진들은 자동으로{" "}
              <strong className="font-label text-light-on-surface">
                400 × 300 px
              </strong>{" "}
              표준 크기로 변환되어 Firebase Storage에 순서대로 저장됩니다.
            </p>
          </section>

          {/* 2. 로그인 상태별 화면 분기 */}
          {loading ? (
            <div className="h-96 rounded-md border border-light-outline-variant bg-light-surface-container-low animate-pulse" />
          ) : !user ? (
            /* 비로그인 안내 카드 */
            <section
              aria-label="로그인 필요 안내"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest py-section px-gutter-lg flex flex-col items-center text-center gap-gutter-md"
            >
              <div className="w-12 h-12 rounded-full bg-light-surface-container-low border border-light-outline-variant flex items-center justify-center">
                <LockIcon />
              </div>

              <div className="flex flex-col gap-gutter-xs max-w-md">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  로그인 후 장소를 등록할 수 있습니다
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                  업로더 본인 인증과 안전한 Storage 저장을 위해 먼저 로그인해
                  주세요.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="inline-flex items-center justify-center rounded bg-light-primary text-light-on-primary px-gutter-lg py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer"
              >
                로그인 · 회원가입
              </button>
            </section>
          ) : registeredResult ? (
            /* 등록 완료 결과 화면: 대표 이미지 + 하단 추가 이미지 썸네일 */
            <section
              aria-label="장소 등록 완료"
              className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg md:p-gutter-xl flex flex-col md:flex-row items-start gap-gutter-xl"
            >
              {/* 좌측: Storage에 실제 저장된 대표 이미지 + 하단 썸네일 */}
              <div className="w-full md:w-[400px] shrink-0 flex flex-col gap-gutter-sm">
                <div className="relative w-full aspect-[4/3] rounded-md border border-light-outline-variant bg-light-surface-container-low overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={registeredResult.imageUrl}
                    alt={registeredResult.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2.5 left-2.5 rounded-full bg-light-primary/90 px-gutter-sm py-0.5 font-label text-label-sm text-light-on-primary">
                    대표 이미지
                  </span>
                </div>

                {/* 대표 이미지 이외의 추가 업로드된 이미지 썸네일 */}
                {registeredResult.images.length > 1 && (
                  <div className="grid grid-cols-4 gap-gutter-sm">
                    {registeredResult.images.slice(1).map((img, idx) => (
                      <div
                        key={img.storagePath}
                        className="relative aspect-[4/3] rounded border border-light-outline-variant bg-light-surface-container-low overflow-hidden"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.url}
                          alt={`${registeredResult.title} 추가 이미지 ${idx + 2}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex-1 flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-mono-sm uppercase text-studio-blue">
                    UPLOADED {registeredResult.images.length} PHOTOS · 400×300
                    PX
                  </span>
                  <h2 className="font-headline text-headline-lg text-light-on-surface">
                    장소 등록이 완료되었습니다!
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    <strong className="font-label text-light-on-surface">
                      {registeredResult.title}
                    </strong>{" "}
                    ({registeredResult.category})의 400×300 변환 이미지 총{" "}
                    <strong className="font-label text-light-on-surface">
                      {registeredResult.images.length}장
                    </strong>
                    이 Firebase Storage에 업로드되었고, 각각의 이미지 정보와
                    스펙이 Firestore에 안전하게 저장되었습니다.
                  </p>
                </div>

                <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-xs font-mono text-mono-sm text-light-on-surface-variant break-all">
                  <span>SPEC: {registeredResult.specSummary}</span>
                  <span>
                    PRIMARY PATH: {registeredResult.imageStoragePath}
                  </span>
                  <span>
                    SAVED IMAGES: {registeredResult.images.length} /{" "}
                    {MAX_LOCATION_IMAGES}
                  </span>
                  <span>DOC ID: {registeredResult.id}</span>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
                  <Link
                    href="/myloca"
                    className="inline-flex items-center justify-center rounded bg-light-primary text-light-on-primary px-gutter-lg py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-primary-container"
                  >
                    My Loca로 이동
                  </Link>
                  <Link
                    href="/archive"
                    className="inline-flex items-center justify-center rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low"
                  >
                    로케이션 아카이브 보기
                  </Link>
                  <button
                    type="button"
                    onClick={handleResetForm}
                    className="inline-flex items-center justify-center rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change hover:bg-light-surface-container cursor-pointer"
                  >
                    + 새 장소 추가 등록
                  </button>
                </div>
              </div>
            </section>
          ) : (
            /* 장소 등록 입력 폼 + 다중(최대 5장) 400x300 이미지 업로더 레이아웃 */
            <form
              onSubmit={handleSubmit}
              className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start"
            >
              {/* 좌측 칼럼 (5/12): 다중 이미지 업로더(대표 + 하단 썸네일) 및 카드 미리보기 */}
              <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
                {/* 대표 사진 및 추가 썸네일 업로더 카드 */}
                <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs">
                      <h2 className="font-title text-title-md text-light-on-surface">
                        장소 이미지 * ({resizedImages.length}/
                        {MAX_LOCATION_IMAGES})
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        최대 {MAX_LOCATION_IMAGES}장까지 선택 가능 · 첫 번째
                        사진이 대표 이미지로 표시됩니다.
                      </p>
                    </div>
                    <span className="font-mono text-mono-sm text-accent-amber uppercase shrink-0">
                      400×300
                    </span>
                  </div>

                  {/* 숨겨진 실제 다중 파일 input (multiple 지원) */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFileInputChange}
                    className="hidden"
                    aria-label="장소 이미지 파일 다중 선택 (최대 5장)"
                  />

                  {/* 5장 초과 선택 안내 배너 */}
                  {imageNotice && (
                    <div
                      role="status"
                      className="rounded border border-accent-amber/30 bg-accent-amber-soft px-gutter-md py-gutter-sm font-body text-body-sm text-accent-amber-ink"
                    >
                      {imageNotice}
                    </div>
                  )}

                  {/* 드래그 앤 드롭 + 대표 이미지(상단) + 썸네일(하단) 영역 */}
                  <div
                    onDragOver={(event) => {
                      event.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`rounded-md border-2 border-dashed p-gutter-md flex flex-col items-center justify-center gap-gutter-md transition-colors duration-state-change ease-state-change ${
                      isDragging
                        ? "border-light-primary bg-light-surface-container"
                        : "border-light-outline-variant bg-light-surface-container-low"
                    }`}
                  >
                    {isResizing ? (
                      <div className="w-full max-w-[400px] aspect-[4/3] flex flex-col items-center justify-center gap-gutter-sm">
                        <span className="font-label text-label-md text-light-on-surface">
                          선택한 이미지를 400 × 300 크기로 변환 중...
                        </span>
                      </div>
                    ) : primaryImage ? (
                      <div className="w-full flex flex-col gap-gutter-md">
                        {/* 1) 가장 먼저 선택된 대표 이미지 (상단 대형 표시) */}
                        <div className="relative w-full max-w-[400px] mx-auto aspect-[4/3] rounded border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-xs">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={primaryImage.previewDataUrl}
                            alt="대표 이미지 (400x300 변환)"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute top-2.5 left-2.5 rounded-full bg-light-primary/90 px-gutter-sm py-0.5 font-label text-label-sm text-light-on-primary">
                            대표 이미지
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveImageAt(0)}
                            disabled={isSubmitting}
                            aria-label="대표 이미지 제거"
                            className="absolute top-2.5 right-2.5 inline-flex items-center justify-center w-7 h-7 rounded-full bg-black/65 text-white hover:bg-black/85 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <RemoveBadgeIcon />
                          </button>
                          <span className="absolute bottom-2 right-2 rounded bg-light-primary/85 px-gutter-sm py-0.5 font-mono text-mono-sm text-light-on-primary tabular-nums">
                            {primaryImage.width}×{primaryImage.height}
                          </span>
                        </div>

                        {/* 2) 대표 이미지 이외의 나머지 이미지들 (하단 썸네일 그리드) */}
                        {thumbnailImages.length > 0 && (
                          <div className="flex flex-col gap-gutter-xs">
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              추가 이미지 썸네일 ({thumbnailImages.length}장)
                            </span>
                            <div className="grid grid-cols-4 gap-gutter-sm">
                              {thumbnailImages.map((img, idx) => {
                                const realIndex = idx + 1;
                                return (
                                  <div
                                    key={`${img.originalFileName}-${realIndex}`}
                                    className="relative aspect-[4/3] rounded border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={img.previewDataUrl}
                                      alt={`추가 이미지 ${realIndex + 1} 썸네일`}
                                      className="w-full h-full object-cover"
                                    />
                                    <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
                                      {realIndex + 1}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveImageAt(realIndex)
                                      }
                                      disabled={isSubmitting}
                                      aria-label={`추가 이미지 ${realIndex + 1} 제거`}
                                      className="absolute top-1 right-1 inline-flex items-center justify-center w-5 h-5 rounded-full bg-black/65 text-white hover:bg-black/85 transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <RemoveBadgeIcon />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* 변환 요약 정보 (장수 및 총 용량) */}
                        <div className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          <div className="flex items-center justify-between gap-gutter-sm">
                            <span>선택된 이미지</span>
                            <span>
                              {resizedImages.length}장 / 최대{" "}
                              {MAX_LOCATION_IMAGES}장
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-gutter-sm text-studio-blue font-label">
                            <span>Storage 저장 규격</span>
                            <span>
                              400×300 px · 총{" "}
                              {formatFileSize(totalConvertedBytes)}
                            </span>
                          </div>
                        </div>

                        {/* 추가 선택 / 전체 제거 버튼 */}
                        <div className="flex items-center justify-center gap-gutter-sm">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isSubmitting || remainingSlots <= 0}
                            className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-label text-label-sm text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {remainingSlots > 0
                              ? `+ 사진 추가 (${remainingSlots}장 가능)`
                              : `최대 ${MAX_LOCATION_IMAGES}장 선택 완료`}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResizedImages([]);
                              setImageNotice("");
                            }}
                            disabled={isSubmitting}
                            className="rounded px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant hover:text-light-error transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
                          >
                            전체 제거
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="py-gutter-xl px-gutter-md flex flex-col items-center text-center gap-gutter-sm">
                        <PhotoUploadIcon />
                        <p className="font-label text-label-md text-light-on-surface">
                          사진을 끌어다 놓거나 버튼을 눌러 여러 장 선택하세요
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          최대 {MAX_LOCATION_IMAGES}장 · JPG, PNG, WEBP 지원 ·
                          중앙 4:3 크롭 후 400×300 JPEG로 자동 변환
                        </p>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="mt-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change ease-state-change cursor-pointer"
                        >
                          이미지 파일 선택
                        </button>
                      </div>
                    )}
                  </div>
                </section>

                {/* 등록 카드 실시간 미리보기 */}
                <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-mono-sm uppercase text-light-outline">
                      CARD PREVIEW
                    </span>
                    {resizedImages.length > 0 && (
                      <span className="font-mono text-mono-sm text-light-outline tabular-nums">
                        {resizedImages.length} PHOTOS
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-gutter-md">
                    <div className="w-[100px] h-[75px] shrink-0 rounded border border-light-outline-variant bg-light-surface-container-low overflow-hidden flex items-center justify-center">
                      {primaryImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={primaryImage.previewDataUrl}
                          alt="미리보기 대표 썸네일"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-mono text-mono-sm text-light-outline">
                          400×300
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col gap-gutter-xs">
                      <span className="self-start rounded-full border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-0.5 font-label text-label-sm text-light-on-surface">
                        {category}
                      </span>
                      <p className="font-title text-title-md text-light-on-surface truncate">
                        {title.trim() || "공간 이름을 입력해 주세요"}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {previewSummary}
                      </p>
                    </div>
                  </div>
                </section>
              </div>

              {/* 우측 칼럼 (7/12): 장소 스펙 & 암호화 운영 정보 입력 폼 */}
              <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
                {/* A. 기본 공간 정보 */}
                <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-title text-title-md text-light-on-surface pb-gutter-sm border-b border-light-outline-variant">
                    1. 기본 공간 정보
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs md:col-span-2">
                      <label
                        htmlFor="loca-title"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        공간 이름 *
                      </label>
                      <input
                        id="loca-title"
                        type="text"
                        required
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        placeholder="예: 성수동 자연광 통창 스튜디오"
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      />
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <label
                        htmlFor="loca-category"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        공간 유형 *
                      </label>
                      <select
                        id="loca-category"
                        value={category}
                        onChange={(event) => setCategory(event.target.value)}
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      >
                        {LOCATION_CATEGORIES.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <label
                        htmlFor="loca-space-type"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        실내·외 구분 *
                      </label>
                      <select
                        id="loca-space-type"
                        value={spaceType}
                        onChange={(event) => setSpaceType(event.target.value)}
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      >
                        {SPACE_TYPES.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col gap-gutter-xs md:col-span-2">
                      <label
                        htmlFor="loca-region"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        공개 지역 (시/구/동) *
                      </label>
                      <input
                        id="loca-region"
                        type="text"
                        required
                        value={region}
                        onChange={(event) => setRegion(event.target.value)}
                        placeholder="예: 서울 성동구 성수동"
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      />
                    </div>
                  </div>
                </section>

                {/* B. 촬영 스펙 정보 */}
                <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
                  <h2 className="font-title text-title-md text-light-on-surface pb-gutter-sm border-b border-light-outline-variant">
                    2. 촬영 스펙 정보
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <label
                        htmlFor="loca-lighting"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        채광 조건
                      </label>
                      <input
                        id="loca-lighting"
                        type="text"
                        value={lighting}
                        onChange={(event) => setLighting(event.target.value)}
                        placeholder="예: 남향 통창 자연광"
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      />
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <label
                        htmlFor="loca-power"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        전력 · 층고
                      </label>
                      <input
                        id="loca-power"
                        type="text"
                        value={power}
                        onChange={(event) => setPower(event.target.value)}
                        placeholder="예: 층고 4.5m / 30kW"
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      />
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <label
                        htmlFor="loca-parking"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        주차 · 동선
                      </label>
                      <input
                        id="loca-parking"
                        type="text"
                        value={parking}
                        onChange={(event) => setParking(event.target.value)}
                        placeholder="예: 주차 3대 · 화물 E/V"
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <label
                      htmlFor="loca-description"
                      className="font-label text-label-md text-light-on-surface"
                    >
                      공간 상세 설명
                    </label>
                    <textarea
                      id="loca-description"
                      rows={3}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="촬영 가능 시간, 소음 환경, 대관 조건 등 제작팀이 알아야 할 특징을 적어주세요."
                      disabled={isSubmitting}
                      className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                    />
                  </div>
                </section>

                {/* C. 비공개 운영 정보 (서버 AES-256-GCM 암호화 저장) */}
                <section className="rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md">
                  <div className="flex items-start justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                    <h2 className="font-title text-title-md text-light-on-surface">
                      3. 비공개 운영 정보 (암호화 보호)
                    </h2>
                    <span className="font-mono text-mono-sm text-studio-blue uppercase shrink-0">
                      AES-256-GCM
                    </span>
                  </div>

                  <div className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm flex items-start gap-gutter-sm">
                    <ShieldLockIcon />
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      상세 주소와 담당자 연락처는 데이터베이스 전달·저장 전 서버
                      전용 비밀 키로 암호화되며 공개 카드에는 노출되지 않습니다.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <label
                        htmlFor="loca-detail-address"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        상세 주소 (선택)
                      </label>
                      <input
                        id="loca-detail-address"
                        type="text"
                        value={detailAddress}
                        onChange={(event) =>
                          setDetailAddress(event.target.value)
                        }
                        placeholder="예: 연무장길 123, 3층"
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      />
                    </div>

                    <div className="flex flex-col gap-gutter-xs">
                      <label
                        htmlFor="loca-contact"
                        className="font-label text-label-md text-light-on-surface"
                      >
                        담당자 연락처 (선택)
                      </label>
                      <input
                        id="loca-contact"
                        type="text"
                        value={contact}
                        onChange={(event) => setContact(event.target.value)}
                        placeholder="예: 010-0000-0000"
                        disabled={isSubmitting}
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
                      />
                    </div>
                  </div>
                </section>

                {/* 에러 메시지 표시 */}
                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded border border-light-error/30 bg-light-error/5 px-gutter-md py-gutter-sm font-body text-body-sm text-light-error"
                  >
                    {errorMessage}
                  </div>
                )}

                {/* 최종 제출 버튼 바 */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    등록 버튼 클릭 시 선택된 모든 이미지(
                    {resizedImages.length}장)가 400×300으로 Firebase Storage에
                    저장됩니다.
                  </p>
                  <button
                    type="submit"
                    disabled={isSubmitting || isResizing}
                    className="inline-flex items-center justify-center rounded bg-light-primary text-light-on-primary px-gutter-xl py-3 font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
                  >
                    {isSubmitting
                      ? `업로드 및 저장 중 (${resizedImages.length}장)...`
                      : "장소 등록하기"}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </main>

      {/* 비로그인 상태에서 로그인 버튼 클릭 시 열리는 팝업 모달 */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </>
  );
}
