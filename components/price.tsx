"use client";

import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import AuthModal from "@/components/auth-modal";

// 요금제 카드 하나의 데이터 구조(타입)를 정의합니다.
interface PricingPlan {
  id: string;
  membershipKey: string;
  eyebrow: string;
  name: string;
  badge?: string;
  price: string;
  billingCycle: string;
  features: string[];
  highlighted?: boolean;
  guestCtaLabel: string;
  memberCtaLabel: string;
}

// 4가지 요금제 플랜 데이터를 배열로 관리합니다.
// 추후 가격이나 혜택 문구가 바뀌면 이 배열만 수정하면 화면에 즉시 반영됩니다.
const PRICING_PLANS: PricingPlan[] = [
  {
    id: "free",
    membershipKey: "free",
    eyebrow: "누구나 이용",
    name: "무료",
    price: "0원",
    billingCycle: "· 항상",
    features: [
      "프로젝트 1개",
      "프로젝트당 후보 10개",
      "AI 표준 스펙 열람 · 개인 작업",
      "장면별 비교표 · 메모 · 인쇄",
      "상세 견적 월 5곳 · 계정 기준",
    ],
    guestCtaLabel: "무료로 시작",
    memberCtaLabel: "현재 이용 중",
  },
  {
    id: "single-pass",
    membershipKey: "pass",
    eyebrow: "한 작품부터 시작",
    name: "작품 이용권",
    badge: "POPULAR",
    price: "19,000원",
    billingCycle: "· 1회 · 30일",
    features: [
      "프로젝트 1개 · 기존 프로젝트 확장",
      "프로젝트당 후보 100개",
      "AI 시각 분석 리포트 생성",
      "장면별 비교표 · 메모 · 인쇄",
      "상세 견적 월 5곳 · 계정 기준",
    ],
    highlighted: true,
    guestCtaLabel: "로그인 후 이용",
    memberCtaLabel: "작품 이용권 신청 (테스트)",
  },
  {
    id: "creator-pro",
    membershipKey: "pro",
    eyebrow: "여러 작품을 꾸준히",
    name: "제작자 Pro",
    price: "29,000원",
    billingCycle: "· 월",
    features: [
      "프로젝트 5개",
      "프로젝트당 후보 200개",
      "AI 시각 분석 및 스펙 비교",
      "장면별 비교표 · 메모 · 인쇄",
      "상세 견적 월 50곳 · 계정 기준",
    ],
    guestCtaLabel: "로그인 후 이용",
    memberCtaLabel: "제작자 Pro 신청 (테스트)",
  },
  {
    id: "production-team",
    membershipKey: "team",
    eyebrow: "함께 만드는 작품",
    name: "제작팀",
    price: "79,000원",
    billingCycle: "· 월 · 5인",
    features: [
      "프로젝트 20개",
      "프로젝트당 후보 300개",
      "소유자 포함 5명 협업",
      "장면별 비교표 · 메모 · 인쇄",
      "상세 견적 월 50곳 · 계정 기준",
    ],
    guestCtaLabel: "로그인 후 이용",
    memberCtaLabel: "제작팀 신청 (테스트)",
  },
];

// 과금과 이용 기준 4개 항목입니다.
const BILLING_POLICIES = [
  "기본 대관료와 무료·유료 여부는 누구나 확인합니다. 상세 견적은 무료·작품 이용권 계정 월 5곳, 활성 Pro·제작팀 계정 월 50곳입니다. 견적 미등록은 차감하지 않으며 같은 장소는 매월 한 번 집계하고 한국 시간 매월 1일 초기화합니다.",
  "작품 이용권은 결제 확인 시점부터 30일 동안 선택한 프로젝트에 적용되며 자동 갱신되지 않습니다. Pro·제작팀은 월 정기 결제 상품이며 가격은 원화 기준 테스트안입니다.",
  "만료·해지 후에도 소유자는 기존 프로젝트와 후보를 열람할 수 있습니다. 무료 한도를 초과한 추가 저장은 제한되며, 팀 공동 접근은 활성 팀 구독 기간에만 제공됩니다.",
  "촬영 장소 대여료, 영상 아카이브 구매비, 외부 AI 서비스 이용료는 포함되지 않습니다. 외부 AI 연결 기능은 별도 준비 중이며 요금제 구매로 외부 AI 구독이 제공되지는 않습니다.",
] as const;

// 요금제 기능 목록 앞에 표시되는 체크(✓) SVG 아이콘입니다.
function CheckIcon({ highlighted }: { highlighted?: boolean }) {
  return (
    <svg
      className={`w-4 h-4 mt-0.5 shrink-0 ${
        highlighted ? "text-light-primary" : "text-light-outline"
      }`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

// '요금제' 메뉴에서 표시되는 메인 요금제 컴포넌트입니다.
export default function Pricing() {
  // 전역 AuthContext에서 현재 로그인 사용자와 Firestore 멤버십 정보를 가져옵니다.
  const { user, accountMeta } = useAuth();
  // 비로그인 사용자가 요금제 버튼을 눌렀을 때 로그인 팝업을 띄우기 위한 상태입니다.
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  // 로그인 상태에서 테스트 요금제 버튼 클릭 시 안내 메시지를 표시하기 위한 상태입니다.
  const [noticeMessage, setNoticeMessage] = useState<string>("");

  // 현재 사용자의 멤버십 플랜 (비로그인 시 null, 로그인 시 기본값 "free")
  const currentMembership = user ? (accountMeta?.membership ?? "free") : null;

  // 요금제 카드 하단 CTA 버튼 클릭 처리 함수입니다.
  const handleSelectPlan = (plan: PricingPlan) => {
    // 비로그인 상태라면 바로 로그인·회원가입 팝업을 열어줍니다.
    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }

    // 이미 이용 중인 플랜인 경우 안내 문구를 표시합니다.
    if (currentMembership === plan.membershipKey) {
      setNoticeMessage(`현재 '${plan.name}' 플랜을 이용 중입니다.`);
      return;
    }

    // 유료 플랜은 테스트 요금안임을 친절하게 안내합니다. (추후 토스페이먼츠 등 결제 연동 자리)
    setNoticeMessage(
      `'${plan.name}'(${plan.price})은 현재 테스트 요금안입니다. 추후 테스트 결제 연동 후 바로 신청할 수 있습니다.`
    );
  };

  return (
    <>
      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin py-gutter-xl md:py-section flex flex-col gap-gutter-xl">
          {/* 1. 요금제 상단 타이틀 및 테스트 안내 배너 */}
          <section
            aria-labelledby="pricing-heading"
            className="flex flex-col gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-sm max-w-2xl">
              <span className="font-mono text-mono-sm uppercase text-accent-amber">
                PLANS FOR YOUR NEXT PRODUCTION
              </span>
              <h1
                id="pricing-heading"
                className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance"
              >
                작품 준비에 맞는 요금제
              </h1>
              <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
                장소 탐색과 AI 표준화 스펙 열람은 무료로, 작품 정리와 팀 협업은
                필요한 만큼.
              </p>
            </div>

            {/* 테스트 요금안 안내 스트립 */}
            <div className="rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm flex items-center gap-gutter-sm">
              <span
                className="w-1.5 h-1.5 rounded-full bg-accent-amber shrink-0"
                aria-hidden="true"
              />
              <p className="font-body text-body-sm text-light-on-surface-variant">
                현재 테스트 요금안입니다. 실제 유료 판매는 아직 시작하지
                않았으며, 결제 연결 시에도 테스트 환경만 사용합니다.
              </p>
            </div>

            {/* 플랜 선택 시 표시되는 인터랙션 피드백 알림 */}
            {noticeMessage && (
              <div
                role="status"
                className="rounded border border-studio-blue/30 bg-studio-blue-soft px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md"
              >
                <p className="font-body text-body-sm text-studio-blue-ink">
                  {noticeMessage}
                </p>
                <button
                  type="button"
                  onClick={() => setNoticeMessage("")}
                  className="font-label text-label-sm text-studio-blue hover:underline shrink-0 cursor-pointer"
                >
                  닫기
                </button>
              </div>
            )}
          </section>

          {/* 2. 4열 요금제 비교 카드 그리드 */}
          <section
            aria-label="요금제 비교"
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
          >
            {PRICING_PLANS.map((plan) => {
              const isCurrentPlan = currentMembership === plan.membershipKey;
              const buttonLabel = !user
                ? plan.guestCtaLabel
                : isCurrentPlan
                  ? "현재 이용 중"
                  : plan.memberCtaLabel;

              return (
                <article
                  key={plan.id}
                  className={`h-full rounded-md bg-light-surface-container-lowest p-gutter-lg flex flex-col justify-between gap-gutter-lg ${
                    plan.highlighted
                      ? "border border-light-primary ring-1 ring-light-primary"
                      : "border border-light-outline-variant"
                  }`}
                >
                  <div className="flex flex-col gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-label text-label-sm text-accent-amber">
                          {plan.eyebrow}
                        </span>
                        {plan.badge && (
                          <span className="font-mono text-mono-sm uppercase text-light-primary bg-light-surface-container px-gutter-sm py-gutter-xs rounded-full">
                            {plan.badge}
                          </span>
                        )}
                      </div>
                      <h2 className="font-headline text-headline-md text-light-on-surface">
                        {plan.name}
                      </h2>
                    </div>

                    <div className="flex items-baseline gap-gutter-xs pb-gutter-md border-b border-light-outline-variant">
                      <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                        {plan.price}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {plan.billingCycle}
                      </span>
                    </div>

                    <ul className="flex flex-col gap-gutter-sm font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {plan.features.map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-gutter-sm"
                        >
                          <CheckIcon highlighted={plan.highlighted} />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectPlan(plan)}
                    className={`w-full inline-flex items-center justify-center gap-gutter-sm rounded px-gutter-md py-gutter-sm font-label text-label-md transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 cursor-pointer ${
                      plan.highlighted
                        ? "bg-light-primary text-light-on-primary hover:bg-light-primary-container"
                        : "border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
                    }`}
                  >
                    <span>{buttonLabel}</span>
                  </button>
                </article>
              );
            })}
          </section>

          {/* 3. 과금과 이용 기준 안내 블록 */}
          <section
            aria-labelledby="policy-heading"
            className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md"
          >
            <h2
              id="policy-heading"
              className="font-headline text-headline-md text-light-on-surface"
            >
              과금과 이용 기준
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg font-body text-body-sm text-light-on-surface-variant">
              {BILLING_POLICIES.map((policyText, index) => (
                <p key={index} className="text-balance">
                  {policyText}
                </p>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* 비로그인 상태에서 요금제 버튼 클릭 시 열리는 로그인 · 회원가입 팝업 */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
      />
    </>
  );
}
