---
sidebar_position: 6
title: 보안
description: 안전한 Verum 프로그램 구축 방법과 주의해야 할 사항입니다.
locale: "ko"
canonicalId: "guides/security"
canonicalSha256: "d41fbed87df95440"
slug: "/ko/docs/guides/security"
---

# 보안 {#security}

Verum의 타입 시스템과 검증 파이프라인은 취약점의 전체 범주들을 원천적으로
제거합니다. 이 가이드에서는 관련 도구와 남아 있는 잔여 위험을 살펴봅니다.

:::caution{title="이 가이드에서 권장하는 내용과 현재 빌드의 실행 상태"}

아래 표는 각 원시 연산에 대해 사용 가능한 실행 티어를 나열합니다.

| 여기서 권장하는 기능 | 현재 빌드의 상태 |
|---|---|
| ML-DSA 서명, ML-KEM-768 키 교환 | `core.security.pq`의 순수 Verum FIPS 203 / 204 / 205 구현입니다(알고리즘별로 대상 실행 티어를 확인하세요). |
| X25519 키 교환 | 공개키 파생 및 공유 비밀 계산은 인터프리터에서 실행됩니다. 이러한 공개 호출의 네이티브 컴파일은 고정 배열 로워링 중에 중단될 수 있습니다. |
| HKDF, HMAC, SHA-2 | 순수 Verum이며 인터프리터에서 검증되었습니다. 네이티브 AOT 실행에는 고정 배열 로워링 제한이 있습니다. |
| AES-128 / AES-256 블록 암호 | Tier 0과 Tier 1 AOT 모두에서 FIPS-197 테스트 벡터에 대해 검증되었습니다. |
| ChaCha20, Poly1305, AEAD 계열 | 순수 Verum이며 인터프리터에서 검증되었습니다. 네이티브 AOT 실행에는 고정 배열 로워링 제한이 있습니다. |

따라서 AEAD 관련 권고는 설계상 유효하며, 현재는 `verum run`에서만
실행됩니다. 표의 각 항목을 기준으로 계획을 세우기 전에 [`security/overview`](/ko/docs/stdlib/security/overview)를
확인하세요 — 원시 연산별 측정 결과가 실려 있으며 결함이 해결됨에 따라
업데이트됩니다.

:::

## Verum이 구조적으로 방지하는 취약점 {#what-verum-prevents-by-construction}

| 범주 | 메커니즘 |
|---|---|
| Use-after-free | [CBGR(권한 기반 세대 참조)](/ko/docs/language/cbgr) 세대 검사 |
| 이중 해제(Double-free) | CBGR이 현재 세대를 추적함 |
| 널 역참조 | `null` 없음; `Maybe<T>`가 처리를 강제함 |
| 버퍼 오버플로 | 경계 검사 인덱싱; 범위 내임을 증명하는 정제 타입 |
| 정수 오버플로 | 명시적 `checked_*` / `saturating_*` / `wrapping_*` API |
| 초기화되지 않은 메모리 읽기 | `MaybeUninit<T>` + 이스케이프 검사 |
| 타입 혼동 | 명목적(nominal) 타입; 명시적 변환 |
| 데이터 경합 | `Send` / `Sync`가 컴파일 타임에 스레드 안전성을 강제함 |
| 셸 명령 인젝션 | `sh#"..."`가 보간된 인자를 자동 이스케이프하며, `Command.new(...).arg(...)`는 셸 파싱을 회피함 |
| SQL / HTML 인젝션 | 매개변수화된 쿼리 API(`core.database`) 및 명시적 HTML 인코더(기본 CLI 파이프라인에서는 `json#`과 `sh#`만 파싱 시점 검사를 수행함) |
| 역직렬화 불일치 | 정제 타입과 결합된 명시적 `Deserialize` 구현 |
| 검증되지 않은 사용자 입력 | 정제 타입이 경계에서의 검증을 강제함 |

## 여전히 규율이 필요한 영역 {#what-still-requires-discipline}

- **암호학적 정확성** — [`core.security`](/ko/docs/stdlib/security/overview)
  아래에 검증된 표준 라이브러리 암호 원시 연산을 사용하세요:
  인증 암호화에는 [`aead`](/ko/docs/stdlib/security/aead), X25519에는
  [`ecc`](/ko/docs/stdlib/security/ecc), ML-KEM / ML-DSA에는
  [`pq`](/ko/docs/stdlib/security/pq), HKDF에는 [`kdf`](/ko/docs/stdlib/security/kdf).
  원시 연산을 직접 구현하지 마세요 — 잘못된 운용 모드를 선택하거나 태그를
  잘라내면 보안이 치명적으로 약화됩니다.
- **상수 시간 코드** — 컴파일러는 기본적으로 부채널 공격 저항성을
  보장하지 않습니다. 표준 라이브러리 암호 원시 연산은 구조적으로 상수 시간으로
  동작하며, 모든 비밀 바이트 비교에는 [`core.subtle.constant_time.constant_time_eq`](/ko/docs/stdlib/subtle)를
  반드시 사용해야 합니다. 직접 작성한 코드에서 비밀 바이트에 따라 분기하지 마세요.
- **공급망 신뢰** — cog 서명과 보안 권고에 대해서는
  [신뢰 모델](/ko/docs/tooling/cog-packages#trust-model)을 참고하세요.
- **자원 고갈** — 메모리, 열린 파일 디스크립터(FD), 태스크 큐를 통한 DoS.
  유계 채널(bounded channel), 세마포어, `nursery` 제한을 사용하세요.
- **비즈니스 로직 버그** — 검증은 *작성한 명세*를 증명합니다. 명세 자체가
  틀렸다면 증명은 도움이 되지 않습니다. 검증된 코드를 좋은 테스트와
  함께 사용하세요.

## 실전 체크리스트 {#practical-checklist}

### 입력 {#inputs}

- 모든 외부 입력은 정제 타입이 적용된 명시적 `Deserialize` 구현으로 파싱하거나,
  임의 JSON 형태인 경우 `Data` + 명시적 검증을 통해 파싱합니다.
- 정규표현식은 `core.text.regex`를 통해 명시적으로 검증합니다(기본 CLI
  파이프라인은 `rx#` 검증을 자동으로 실행하지 않습니다).
- 신뢰할 수 없는 텍스트를 SQL 문자열에 보간하지 말고 `core.database`의
  매개변수화된 쿼리를 사용합니다.
- 셸 명령은 `Command.new(...).arg(...)` 또는 `sh#"..."` 태그 리터럴(보간된
  값을 자동 이스케이프함)을 통해 실행합니다 — 절대 문자열을 이어 붙이지
  않습니다.
- HTML을 렌더링하기 전에 신뢰할 수 없는 텍스트를 명시적으로 이스케이프합니다.

### 상수 시간 검사 및 비밀 소거 예제 {#constant-time-and-zeroize-example}

```verum
mount core.subtle.constant_time.constant_time_eq;
mount core.subtle.zeroize.secure_zero;

fn verify_mac(expected: &[Byte], candidate: &[Byte]) -> Bool {
    constant_time_eq(expected, candidate)
}

fn main() {
    let mut key_material: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    let probe: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    assert(verify_mac(&key_material[..], &probe[..]));
    secure_zero(&mut key_material[..]);
    assert_eq(key_material[0], 0_u8);
}
```

### 인증 / 인가 {#authentication-authorisation}

- 민감한 작업에는 `using [Auth]`를 요구합니다 — 전역 인증을 두지 않습니다.
- 권한이 제한된 타입을 사용합니다: 쓰기를 금지해야 하는 뷰에는
  `Database with [Read]`를 사용합니다.
- [`security.labels`](/ko/docs/stdlib/security/labels)는 런타임 분류 태그와
  명시적 비교 기능을 제공합니다. 레이블 비교 결과는 애플리케이션 정책에
  직접 적용해야 합니다. 값을 `Labeled<T>`로 감싼다고 해서 값이 흐를 수
  있는 경로가 자동으로 제한되지는 않습니다.

- 워크로드 신원(K8s / 멀티 클러스터 / 멀티 클라우드) —
  [`security.spiffe`](/ko/docs/stdlib/security/spiffe)는 자동 로테이션을
  지원하는 SPIFFE-ID 기반 mTLS를 제공합니다.

### 비밀 정보 {#secrets}

- 비밀 정보를 로그와 공개 응답에 남기지 마세요. 런타임 `Labeled<T>` 태그는
  로거가 민감 데이터를 거부하도록 만들지 않습니다.
- 키 자료를 보유한 타입의 경우 [`core.subtle.zeroize`](/ko/docs/stdlib/subtle)를
  사용해 해제 전 버퍼를 0으로 채우도록 `Drop`을 구현하세요(바이트 슬라이스에는
  `secure_zero`, `Text`에는 `secure_zero_text`).
- 비밀 정보는 환경 변수가 아니라 전용 저장소에서 가져오세요:
  [`security.secrets`](/ko/docs/stdlib/security/secrets)를 통해 HashiCorp Vault,
  AWS Secrets Manager, 또는 GCP Secret Manager를 사용합니다.
- 전용 저장소를 사용할 수 없는 경우 디스크의 평문 파일보다는 환경 변수를,
  환경 변수보다는 컨테이너 시크릿을 우선합니다.

### 암호 {#crypto}

- **인증 암호화** — AEAD 계층을 사용합니다:
  [AES-128/256-GCM 또는 ChaCha20-Poly1305](/ko/docs/stdlib/security/aead).
  원시 AES나 원시 ChaCha20은 절대 직접 사용하지 마세요 — 인증 기능이 없습니다.
- **서명** — 양자 내성 서명에는 [ML-DSA (양자 내성)](/ko/docs/stdlib/security/pq),
  고전 암호 및 레거시 상호운용성에는 순수 Verum
  [Ed25519 및 ECDSA-P256](/ko/docs/stdlib/security/ecc)을 사용합니다.
- **키 교환** — 양자 내성 하이브리드를 위한 [ML-KEM-768](/ko/docs/stdlib/security/pq)과
  짝지은 [X25519](/ko/docs/stdlib/security/ecc)가 TLS 1.3 / QUIC의 기본값입니다.
- **KDF** — 고엔트로피 IKM으로부터의 키 파생에는
  [HKDF-SHA-256 / -SHA-384 / -SHA-512](/ko/docs/stdlib/security/kdf)를 사용합니다.
  [Argon2id 인터페이스](/ko/docs/stdlib/security/auth-primitives#argon2id-support)는
  프로파일을 검증하지만, 파생 함수는 `PasswordHashError.UnsupportedBackend`를
  반환합니다.
- **MAC** — 쿠키 서명 / 토큰 MAC의 기본값으로는 [HMAC-SHA-256](/ko/docs/stdlib/mac)이
  알맞습니다. 태그는 항상 `==`가 아니라 `constant_time_eq`로 검증하세요.
- 먼저 0으로 초기화(zeroise)하지 않은 채 `[Byte; N]`과 다른 타입 사이에
  `unsafe` 캐스팅을 **절대** 하지 마세요.

### 네트워크 {#network}

- **TLS 1.3 전용.** [`core.net.tls13`](/ko/docs/stdlib/net/tls/)에 있는
  Verum의 순수 Verum TLS 스택은 설계상 1.3 전용이며 `tls12_fallback` 플래그가
  없습니다. 클라이언트는 `ServerHello.random`에서 RFC 8446 §4.1.3 다운그레이드
  센티널(`"DOWNGRD\x01"` / `"DOWNGRD\x00"`)을 탐지하고 `ProtocolVersion`으로
  중단합니다.
- 시스템 신뢰 저장소를 명시적으로 로드합니다:
  `ClientOptions.with_system_trust()` (H3) 또는
  `QuicClientOptions.with_system_trust()` — 둘 다 실패하는 macOS / Windows
  백엔드에서 빈 저장소로 결정적 폴백하는 `TrustStore.system()`을 감쌉니다.
- 인증서 피닝: `TrustStore.from_der(&[...])`로 고정된 DER 체인에서
  `TrustStore`를 구성하고 TLS 1.3 핸드셰이크 `ClientConfig`에 설정합니다
  (`ClientOptions`와 `QuicClientOptions`는 현재 `trust` 및
  `verify_hostname` 필드를 비공개로 유지하고 공개 신뢰 빌더로
  `with_system_trust()`를 노출한다는 점에 유의하세요).
- 호스트 이름 검증 — RFC 6125 §6.4 SAN 매칭을 통해 `ClientOptions` /
  `QuicClientOptions` 내부에서 기본적으로 활성화됩니다(`verify_hostname: true`).
  CN 폴백은 **지원되지 않습니다**(폐기됨).
- [QUIC](/ko/docs/stdlib/net/quic/)은 경로 검증이 완료되기 전까지 증폭 방지(anti-amplification)를
  위해 수신 바이트의 3×로 제한됩니다(§21.1). 별도 설정이 필요 없으며
  이 제한은 `path.vr`에 직접 강제되어 있습니다.
- 인바운드 속도 제한: 동시 연결 수에는 `Semaphore`를, IP별 처리량에는
  리키 버킷(leaky bucket)을 사용합니다.

### 동시성 {#concurrency}

- 태스크 트리를 제한하기 위해 `on_error: cancel_all`과 함께 `nursery`를
  사용합니다.
- 큐 깊이를 제한하기 위해 유계 채널(`bounded(N)`)을 사용합니다.
- 가변 공유 상태를 피하고 메시지 전달 방식을 선호합니다.
- `@verify(static)`은 컴파일 타임에 `Send` / `Sync` 위반을 잡아냅니다.

### FFI {#ffi}

- 모든 `extern "C"` 블록에는 경계 계약(`requires`, `ensures`,
  `memory_effects`, `thread_safe`, `errors_via`, `@ownership`)이 따릅니다.
- 입력 포인터: null이 아닌지 검증하고 길이의 경계를 검사합니다.
- 출력 포인터: 오류를 반환할 경우 반환 전에 0으로 초기화합니다.
- 경계를 넘나드는 문자열: `Text.from_utf8`을 사용합니다 — `Result<Text, Utf8Error>`를
  반환하므로 잘못된 입력을 값으로 직접 처리할 수 있습니다.

### 검증 {#verification}

- 안전이 중요한 코드: `@verify(thorough)`.
- 보안이 중요한 보조정리: 증명 항(proof term)이 포함된 `@verify(certified)`.
- 암호, 인증, 원시 메모리를 다루는 모든 모듈의 CI에는 `@verify(certified)`를
  적용합니다.

## 감사 {#auditing}

```bash
verum audit                      # 보안 권고 DB와 대조하여 의존성 스캔
verum analyze --context          # 함수별 기능 컨텍스트 노출 범위 분석
verum analyze --escape           # 참조 티어 분포 분석
verum analyze --refinement       # 정제 / 검증 커버리지 분석
verum analyze --all              # 한 번에 모두 실행
verum smt-stats                  # 마지막 빌드의 솔버 라우팅 통계
```

## 취약점 제보 {#reporting-vulnerabilities}

Verum 자체의 보안 문제는 PoC와 함께 `security@verum-lang.org`로 이메일을
보내주세요. 팀은 90일 조율 공개(coordinated-disclosure) 정책을 따릅니다.

## 함께 보기 {#see-also}

- **[security 표준 라이브러리](/ko/docs/stdlib/security)** — 레이블, 영역(region).
- **[도구 → cog 패키지 → 신뢰](/ko/docs/tooling/cog-packages#trust-model)** — 공급망 신뢰.
- **[검증 → thorough 전략](/ko/docs/verification/smt-routing#verify-thorough-verify-reliable-portfolio)** — 솔버 교차 검증.
- **[FFI](/ko/docs/language/ffi)** — 경계 계약.
