import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// 강력한 대칭키 인증 암호화 표준인 AES-256-GCM을 사용합니다.
// GCM 모드는 암호화뿐만 아니라 데이터가 중간에 위변조되지 않았는지(무결성)까지 함께 검증합니다.
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12; // GCM 권장 초기화 벡터(IV) 길이: 12바이트(96비트)
const ENCRYPTION_PREFIX = "v1"; // 향후 암호화 버전 업그레이드 시 호환성을 위한 접두사

// .env.local의 서버 전용 비밀 키(USER_DATA_ENCRYPTION_KEY)를 32바이트 버퍼로 읽어옵니다.
function getEncryptionKey(): Buffer {
  const hexKey = process.env.USER_DATA_ENCRYPTION_KEY;

  if (!hexKey) {
    throw new Error(
      "서버 환경변수 USER_DATA_ENCRYPTION_KEY가 설정되어 있지 않습니다."
    );
  }

  const keyBuffer = Buffer.from(hexKey, "hex");
  if (keyBuffer.length !== 32) {
    throw new Error(
      "USER_DATA_ENCRYPTION_KEY는 반드시 64자리 16진수(32바이트)여야 합니다."
    );
  }

  return keyBuffer;
}

/**
 * 평문 문자열을 AES-256-GCM으로 암호화하여 "v1:<iv>:<authTag>:<ciphertext>" 형식으로 반환합니다.
 * 매 호출마다 완전히 새로운 무작위 IV를 생성하므로, 같은 이메일이라도 매번 다른 암호문이 생성됩니다.
 */
export function encryptText(plainText: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH_BYTES);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    ENCRYPTION_PREFIX,
    iv.toString("hex"),
    authTag.toString("hex"),
    encrypted.toString("hex"),
  ].join(":");
}

/**
 * encryptText로 암호화된 문자열을 원래 평문으로 안전하게 복호화합니다.
 * 데이터가 1바이트라도 위변조되었으면 인증 태그 검증에서 자동으로 오류가 발생합니다.
 */
export function decryptText(encryptedPayload: string): string {
  const parts = encryptedPayload.split(":");
  if (parts.length !== 4 || parts[0] !== ENCRYPTION_PREFIX) {
    throw new Error("유효하지 않은 암호문 형식입니다.");
  }

  const [, ivHex, authTagHex, cipherHex] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const encrypted = Buffer.from(cipherHex, "hex");

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

/**
 * 값이 존재할 때만 암호화하고, 비어 있거나 null이면 그대로 null을 반환하는 도우미 함수입니다.
 */
export function encryptNullable(
  value: string | null | undefined
): string | null {
  if (!value || value.trim().length === 0) {
    return null;
  }
  return encryptText(value.trim());
}
