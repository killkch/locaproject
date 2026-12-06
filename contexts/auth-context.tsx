"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import {
  syncUserProfileToFirestore,
  type UserAccountMeta,
} from "@/lib/user-service";

// 앱 전역에서 공유할 인증 상태의 형태(타입)를 정의합니다.
interface AuthContextValue {
  // 현재 로그인한 Firebase 사용자 정보 (비로그인 시 null)
  user: User | null;
  // Firestore users 컬렉션에 저장된 사용자의 등급(grade)과 멤버십(membership)
  accountMeta: UserAccountMeta | null;
  // 최초 접속 시 Firebase에서 로그인 여부를 확인 중인지 여부
  loading: boolean;
  // 로그아웃을 실행하는 함수
  logout: () => Promise<void>;
}

// React Context 생성 (초기값은 undefined로 두고 useAuth에서 안전하게 검사합니다)
const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// 앱 전체(RootLayout)를 감싸서 모든 컴포넌트가 로그인 상태를 알 수 있게 해주는 Provider입니다.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [accountMeta, setAccountMeta] = useState<UserAccountMeta | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // 같은 세션 내에서 동일 사용자의 Firestore 동기화가 중복 실행되지 않도록 마지막 동기화 uid를 기억합니다.
  const syncedUidRef = useRef<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    // Firebase 인증 상태(로그인, 회원가입, Google 로그인, 로그아웃)가 바뀔 때마다 자동 호출됩니다.
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!isMounted) return;

      setUser(firebaseUser);
      setLoading(false);

      if (!firebaseUser) {
        // 로그아웃된 경우 상태와 동기화 기록을 초기화합니다.
        syncedUidRef.current = null;
        setAccountMeta(null);
        return;
      }

      // 로그인된 사용자가 아직 이번 세션에서 동기화되지 않았다면 Firestore users 컬렉션에 암호화 저장합니다.
      if (syncedUidRef.current !== firebaseUser.uid) {
        syncedUidRef.current = firebaseUser.uid;
        try {
          const meta = await syncUserProfileToFirestore(firebaseUser);
          if (isMounted) {
            setAccountMeta(meta);
          }
        } catch {
          // 동기화에 일시 실패한 경우 다음 재시도가 가능하도록 기록을 되돌립니다.
          syncedUidRef.current = null;
        }
      }
    });

    // 컴포넌트가 사라질 때 구독을 해제하여 메모리 누수를 방지합니다.
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // 로그아웃 함수: Firebase 세션을 안전하게 종료합니다.
  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, accountMeta, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// 어떤 클라이언트 컴포넌트에서든 `const { user, accountMeta, loading, logout } = useAuth();`로
// 현재 로그인 상태와 등급·멤버십 정보를 간편하게 꺼내 쓸 수 있는 커스텀 훅입니다.
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth는 반드시 AuthProvider 내부에서 사용해야 합니다.");
  }
  return context;
}
