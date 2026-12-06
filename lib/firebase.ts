import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

// .env.local 파일에 안전하게 분리 저장한 Firebase 프로젝트 설정값을 불러옵니다.
// 코드에 키를 직접 적지 않고 환경변수를 사용하는 것이 보안 모범 사례입니다.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Next.js는 개발 모드(Hot Reload)나 서버/클라이언트 전환 시 파일이 여러 번 실행될 수 있습니다.
// getApps().length를 확인하여 이미 초기화된 앱이 있으면 재사용하고, 없을 때만 새로 초기화합니다.
const app: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Firebase Authentication(이메일/비밀번호, Google 로그인 등)을 담당하는 핵심 객체입니다.
export const auth: Auth = getAuth(app);

// Cloud Firestore 데이터베이스(users, locations 컬렉션 등)에 접근하는 핵심 객체입니다.
export const db: Firestore = getFirestore(app);

// Firebase Storage(300x300 변환된 장소 사진 업로드)에 접근하는 핵심 객체입니다.
export const storage: FirebaseStorage = getStorage(app);

export default app;
