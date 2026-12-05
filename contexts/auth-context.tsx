"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

// 앱 전역에서 공유할 인증 상태의 형태(타입)를 정의합니다.
interface AuthContextValue {
  // 현재 로그인한 Firebase 사용자 정보 (비로그인 시 null)
  user: User | null;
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
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    // Firebase 인증 상태(로그인, 로그아웃, 세션 복원)가 바뀔 때마다 자동으로 호출됩니다.
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
    });

    // 컴포넌트가 사라질 때 불필요한 메모리 누수를 막기 위해 구독을 해제합니다.
    return () => unsubscribe();
  }, []);

  // 로그아웃 함수: Firebase 세션을 안전하게 종료합니다.
  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// 어떤 클라이언트 컴포넌트에서든 `const { user, loading, logout } = useAuth();`로
// 현재 로그인 상태를 간편하게 꺼내 쓸 수 있는 커스텀 훅입니다.
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth는 반드시 AuthProvider 내부에서 사용해야 합니다.");
  }
  return context;
}
