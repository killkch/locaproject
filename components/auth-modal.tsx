"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FirebaseError } from "firebase/app";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { auth } from "@/lib/firebase";

// 모달이 "로그인" 상태인지 "회원가입" 상태인지 나타내는 타입입니다.
type AuthMode = "login" | "signup";

interface AuthModalProps {
  // 모달이 화면에 열려 있는지 여부
  isOpen: boolean;
  // 모달을 닫을 때 부모(Header)에서 전달받는 함수
  onClose: () => void;
}

// Google 공식 4색 로고(SVG) 아이콘입니다.
function GoogleLogoIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

// Firebase 인증 오류 코드를 사용자 친화적이고 안전한 한국어 메시지로 변환합니다.
// 보안상 로그인 실패 시 "가입되지 않은 이메일"과 "틀린 비밀번호"를 구분하지 않고 통합 안내합니다.
function getFirebaseErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/user-not-found":
      case "auth/wrong-password":
        return "이메일 또는 비밀번호가 올바르지 않습니다.";
      case "auth/invalid-email":
        return "올바른 이메일 주소 형식을 입력해 주세요.";
      case "auth/email-already-in-use":
        return "이미 가입된 이메일 주소입니다. 로그인을 시도해 주세요.";
      case "auth/weak-password":
        return "비밀번호는 보안을 위해 최소 6자 이상으로 입력해 주세요.";
      case "auth/too-many-requests":
        return "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.";
      case "auth/network-request-failed":
        return "네트워크 연결이 원활하지 않습니다. 인터넷 상태를 확인해 주세요.";
      case "auth/operation-not-allowed":
        return "해당 로그인 방식이 아직 활성화되지 않았습니다.";
      case "auth/popup-closed-by-user":
        return "Google 로그인 창이 닫혔습니다. 다시 시도해 주세요.";
      case "auth/popup-blocked":
        return "브라우저에서 팝업이 차단되었습니다. 팝업 차단을 해제한 뒤 다시 시도해 주세요.";
      case "auth/cancelled-popup-request":
        return "이전 로그인 요청이 취소되었습니다. 다시 시도해 주세요.";
      case "auth/account-exists-with-different-credential":
        return "이미 다른 로그인 방식으로 가입된 이메일 주소입니다.";
      case "auth/unauthorized-domain":
        return "현재 사이트 도메인이 Firebase 승인된 도메인에 등록되지 않았습니다. Firebase 콘솔 > Authentication > 설정 > 승인된 도메인에 현재 도메인을 추가해 주세요. (auth/unauthorized-domain)";
      case "auth/invalid-api-key":
      case "auth/app-not-authorized":
        return `Firebase 앱 설정 또는 API 키가 올바르지 않습니다. (${error.code})`;
      case "auth/internal-error":
        return "인증 서버 처리 중 일시적인 오류가 발생했습니다. 브라우저 팝업 차단 여부와 승인된 도메인 설정을 확인해 주세요. (auth/internal-error)";
      default:
        return `인증 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요. (${error.code})`;
    }
  }
  return "알 수 없는 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
}

// 모달이 열려 있을 때만 마운트되는 실제 팝업 내용 컴포넌트입니다.
// 모달이 닫히면 언마운트되어 입력값과 비밀번호가 메모리에서 자동으로 깔끔하게 초기화됩니다.
function AuthModalContent({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // ESC 키를 누르면 모달이 닫히고, 열려 있는 동안 뒤쪽 스크롤을 잠급니다.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSubmitting, onClose]);

  // 탭 전환(로그인 <-> 회원가입) 시 에러 메시지와 비밀번호 확인란을 초기화합니다.
  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage("");
    setConfirmPassword("");
  };

  // Google 계정으로 로그인(또는 자동 회원가입)하는 함수입니다.
  const handleGoogleSignIn = async () => {
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const provider = new GoogleAuthProvider();
      // 매번 계정 선택 화면을 보여주어 공용 PC 등에서도 안전하게 계정을 고를 수 있게 합니다.
      provider.setCustomParameters({ prompt: "select_account" });

      await signInWithPopup(auth, provider);
      // 인증 성공 시 모달을 닫습니다 (전역 AuthProvider가 자동으로 로그인 상태를 반영합니다).
      onClose();
    } catch (error) {
      setErrorMessage(getFirebaseErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  // 이메일 / 비밀번호 로그인 또는 회원가입 폼 제출 처리 함수입니다.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");

    const trimmedEmail = email.trim();

    // 1. 기본 입력값 사전 검증
    if (!trimmedEmail) {
      setErrorMessage("이메일 주소를 입력해 주세요.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("비밀번호는 최소 6자 이상 입력해 주세요.");
      return;
    }

    // 회원가입 모드일 때는 비밀번호 확인 일치 여부를 검사합니다.
    if (mode === "signup" && password !== confirmPassword) {
      setErrorMessage("비밀번호와 비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    // 2. Firebase Authentication 서버로 암호화(HTTPS) 요청 전송
    setIsSubmitting(true);
    try {
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        await createUserWithEmailAndPassword(auth, trimmedEmail, password);
      }
      // 인증 성공 시 모달을 닫습니다 (전역 AuthProvider가 자동으로 로그인 상태를 반영합니다).
      onClose();
    } catch (error) {
      // 비밀번호 등의 민감한 정보는 로그에 남기지 않고 안전한 에러 메시지만 표시합니다.
      setErrorMessage(getFirebaseErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md"
    >
      {/* 반투명 어두운 배경 (클릭 시 모달 닫기) */}
      <div
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
        aria-hidden="true"
      />

      {/* 중앙 팝업 카드 */}
      <div className="relative z-10 w-full max-w-md rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-xl overflow-hidden">
        {/* 상단 타이틀 및 닫기 버튼 */}
        <div className="flex items-start justify-between gap-gutter-md px-gutter-lg pt-gutter-lg pb-gutter-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-mono-sm uppercase text-light-outline">
              LOCA ACCOUNT · AUTH
            </span>
            <h2
              id="auth-modal-title"
              className="font-headline text-headline-md text-light-on-surface"
            >
              {mode === "login" ? "LOCA 로그인" : "LOCA 회원가입"}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="로그인 팝업 닫기"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change ease-state-change cursor-pointer disabled:opacity-50"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* 로그인 / 회원가입 탭 전환 영역 */}
        <div className="px-gutter-lg pt-gutter-md">
          <div
            role="tablist"
            aria-label="인증 방식 선택"
            className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded bg-light-surface-container-low border border-light-outline-variant"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => handleModeChange("login")}
              className={`py-gutter-sm rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change cursor-pointer ${
                mode === "login"
                  ? "bg-light-surface-container-lowest text-light-on-surface shadow-xs"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              로그인
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => handleModeChange("signup")}
              className={`py-gutter-sm rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change cursor-pointer ${
                mode === "signup"
                  ? "bg-light-surface-container-lowest text-light-on-surface shadow-xs"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              회원가입
            </button>
          </div>
        </div>

        {/* Google 소셜 로그인 영역 및 구분선 */}
        <div className="px-gutter-lg pt-gutter-md flex flex-col gap-gutter-md">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface px-gutter-lg py-2.5 font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <GoogleLogoIcon />
            <span>Google 계정으로 계속하기</span>
          </button>

          <div className="relative flex items-center">
            <div className="flex-1 border-t border-light-outline-variant" />
            <span className="px-gutter-sm font-label text-label-sm text-light-outline">
              또는 이메일로 계속하기
            </span>
            <div className="flex-1 border-t border-light-outline-variant" />
          </div>
        </div>

        {/* 이메일 / 비밀번호 입력 폼 */}
        <form
          onSubmit={handleSubmit}
          className="px-gutter-lg pt-gutter-md pb-gutter-lg flex flex-col gap-gutter-md"
        >
          {/* 이메일 입력 필드 */}
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="auth-email"
              className="font-label text-label-md text-light-on-surface"
            >
              이메일
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
              disabled={isSubmitting}
              className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
            />
          </div>

          {/* 비밀번호 입력 필드 (표시/숨김 버튼 포함) */}
          <div className="flex flex-col gap-gutter-xs">
            <label
              htmlFor="auth-password"
              className="font-label text-label-md text-light-on-surface"
            >
              비밀번호
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                required
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="최소 6자 이상 입력"
                disabled={isSubmitting}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-md pr-16 py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-gutter-sm top-1/2 -translate-y-1/2 px-gutter-xs py-1 font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                {showPassword ? "숨기기" : "보기"}
              </button>
            </div>
          </div>

          {/* 회원가입 모드일 때만 비밀번호 확인 필드 표시 */}
          {mode === "signup" && (
            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="auth-confirm-password"
                className="font-label text-label-md text-light-on-surface"
              >
                비밀번호 확인
              </label>
              <input
                id="auth-confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="비밀번호를 한 번 더 입력해 주세요"
                disabled={isSubmitting}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary disabled:opacity-60"
              />
            </div>
          )}

          {/* 에러 메시지 표시 영역 */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded border border-light-error/30 bg-light-error/5 px-gutter-md py-gutter-sm font-body text-body-sm text-light-error"
            >
              {errorMessage}
            </div>
          )}

          {/* 제출 버튼 */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center rounded bg-light-primary text-light-on-primary px-gutter-lg py-3 font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting
              ? "처리 중..."
              : mode === "login"
                ? "이메일로 로그인"
                : "계정 만들기"}
          </button>

          {/* 보안 안내 문구 */}
          <p className="text-center font-body text-body-sm text-light-on-surface-variant">
            {mode === "login"
              ? "인증 정보는 Firebase 보안 인증을 통해 암호화되어 안전하게 처리됩니다."
              : "가입 즉시 장소 등록, 프로젝트 저장, 섭외 문의 기능을 이용할 수 있습니다."}
          </p>
        </form>
      </div>
    </div>
  );
}

// 우측 상단 '로그인 · 회원가입' 버튼을 눌렀을 때 뜨는 팝업 모달 래퍼 컴포넌트입니다.
export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  if (!isOpen) return null;
  return <AuthModalContent onClose={onClose} />;
}
