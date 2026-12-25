---
sidebar_position: 8
title: "subtle — 상수 시간 연산 및 제로화"
description: "기계가 절대 해서는 안 되는 일 — 타이밍 노출이나 메모리 지우기 생략 방지 — 로 정의되는 연산입니다."
status: partial
locale: "ko"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/ko/docs/stdlib/subtle"
---

# `core.subtle` — 일어나서는 안 되는 일로 정의되는 연산 {#core-subtle-operations-defined-by-what-must-not-happen}

일반 코드는 계산하는 값으로 명세됩니다. 반면 이 모듈의 연산들은 계산하는 동안 **일어나서는 안 되는 일**로 명세되며, 그렇기 때문에 겉보기에 당연해 보이는 재작성(rewrite)도 이를 조용히 망가뜨릴 수 있습니다.

* `constant_time` — 비밀 데이터에 실행 시간이 의존하지 않는 비교 및 선택 연산입니다. 두 바이트 문자열에 대한 `==`는 첫 번째 차이점에서 즉시 종료되므로, 그 실행 시간이 올바른 접두사의 길이를 노출합니다. 이는 MAC 태그를 바이트 단위로 위조하기에 충분한 정보입니다.
* `zeroize` — 최적화 이후에도 살아남는 메모리 지우기 연산입니다. 컴파일러는 이후 다시 읽히지 않는 메모리 쓰기를 삭제할 수 있는데, 이것이 바로 메모리를 해제하기 전에 키를 지우는 코드의 형태입니다.

난수 생성은 [`core.random`](/ko/docs/stdlib/random)에 있으며, 여기서는 CSPRNG(`core.random.secure`)와 재현 가능한 생성기(`core.random.deterministic`) 사이의 선택이 mount 라인에서 명시적으로 이루어집니다.

모든 암호화 프로그램에 필요한 두 가지 작은 프리미티브가 여기에 있습니다. 순진한 대안(일반 `==` 또는 죽은 저장 제거(dead-store elimination)로 지워지는 단순 초기화)을 사용하면 일반 테스트는 통과하지만 프로덕션에서는 비밀이 유출됩니다.

## 왜 이 두 가지인가요? {#why-these-two}

| 필요 | 실패하는 순진한 대안 | 사용할 항목 |
|---|---|---|
| 비밀 바이트 슬라이스와 사용자 제공 슬라이스 비교 | `==` | [`constant_time_eq`](#constant-time-equality) |
| 드롭 전에 메모리에서 비밀 바이트 또는 `Text` 지우기 | `= 0` / 일반 `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

핵심 주제는 같습니다. 각 대안은 겉보기에 올바르고 테스트에서도 잘 실행되지만, 실제 공격을 받으면 프로덕션 환경에서 비밀을 유출합니다.

---

## 상수 시간 동등성 비교 {#constant-time-equality}

### 문제점 {#the-problem}

요청에 첨부된 HMAC 태그를 검증한다고 가정해 보십시오. 순진한 검사는 다음과 같습니다:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

현대 CPU에서 바이트 슬라이스에 대한 `==`는 첫 번째 불일치에서 단락 평가(short-circuit)로 즉시 반환합니다. 이 함수가 걸리는 시간은 일치하는 접두사의 길이에 비례합니다:

- 일치하는 바이트 0개 → ~1 ns.
- 일치하는 바이트 1개 → ~2 ns.
- 일치하는 바이트 2개 → ~3 ns.
- ...

수많은 프로브에 걸쳐 응답 시간을 측정하는 공격자는 첫 번째 바이트부터 차례로 태그를 바이트 단위로 알아냅니다. 32바이트 MAC(256비트 보안)은 원격 서버에 대한 약 32 × 256 = 8192회의 프로브만으로 뚫리며, 이는 실제로 실행 가능한 수준입니다.

이 공격은 이론에만 머물지 않습니다. [Xbox 360 서명 키 복구](https://www.youtube.com/watch?v=9Jrht_UwA7o), [lucky-13 TLS 공격](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack), [OpenSSL ECDSA 타이밍 공격](https://eprint.iacr.org/2018/367) — 모두 이와 동일한 유형의 타이밍 부채널(side-channel)을 사용했습니다.

### 해결책 {#the-fix}

`constant_time_eq(a, b)`는 첫 번째 불일치가 어디에 있든 관계없이 동일한 시간 동안 실행됩니다. 구현은 다음과 같습니다:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

주요 속성:

1. **단락 평가 없음.** 루프는 어떤 경우에도 `a.len()`번 반복합니다.
2. **`diff`로의 XOR 누적.** 모든 바이트가 일치할 때만 `diff`가 `0`이 됩니다. 마지막에 `diff == 0`을 읽는 지점이 결과가 상수 시간 영역을 벗어나는 유일한 지점입니다.
3. **길이 검사는 비밀이 아닙니다.** 공격자는 자신이 제출한 프로브의 길이를 이미 알고 있으므로, 길이 불일치 시 조기에 반환해도 공격자가 이미 가지고 있지 않은 정보를 누출하지 않습니다.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// 두 슬라이스의 길이가 같고 모든 바이트가 일치할 때만 true를 반환합니다.
/// 입력 내용과 무관하게 실행 시간은 O(n)입니다.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// 3방향 비교(strcmp와 같은 -1 / 0 / +1) — 상수 시간.
/// 큰 정수 암호화 프리미티브의 MPI 비교에 사용됩니다.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

`@verify(constant_time)` 어트리뷰트는 데이터 의존적 분기나 메모리 접근을 다시 도입하는 모든 최적화를 **거부**하도록 코드 생성 백엔드에 요청합니다. 이 애노테이션이 붙은 프로덕션 빌드는 컴파일 타임에 해당 제약을 강제합니다.

### 언제 사용하나요 — 비밀을 비교할 때는 언제나 {#when-to-use-every-time-you-compare-secrets}

다음과 같은 경우에는 항상 `constant_time_eq`를 사용하십시오(`==`는 절대 사용 금지):

- HMAC / Poly1305 / HKDF 출력 태그 검증.
- 계산된 값과 AEAD 태그 비교(AEAD 자체의 `decrypt`는 이를 내부적으로 수행하지만, 직접 조합한 암호화를 작성한 경우에는 직접 수행해야 합니다).
- 예상 패턴과 ECDSA / Ed25519 / ML-DSA 서명의 "정수 성분" 검증.
- 비밀번호 검증(단, 비밀번호에는 HMAC보다 Argon2 같은 *비밀번호 해싱*이 더 적합합니다).
- 인증서 지문(fingerprint) 확인.
- 기타 모든 암호화 비밀(세션 키, 베어러 토큰 등) 비교.

### 사용하지 말아야 할 때 {#when-not-to-use}

- **비밀이 아닌 데이터** — 파일 경로, URL, 헤더 이름, 프로토콜 식별자 등에는 `==`가 적절하고 더 빠릅니다.
- **길이 자체가 비밀인 길이 접두사 검증** 불투명 블롭 — 이 경우 먼저 입력을 공통 크기로 패딩한 다음 비교하십시오.

### 빠른 예제 — 쿠키 서명 {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ `expected == *tag` 사용 금지
}
```

### 예제 — AEAD 태그 검증 (내부 처리됨) {#example-verifying-an-aead-tag-done-for-you}

고수준 AEAD API(`Aes128Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)는 이미 내부적으로 `constant_time_eq`를 사용합니다. AEAD 계층 아래에서 작업하는 경우에만 직접 호출하면 됩니다.

### 알고리즘 — `diff == 0`이 안전한 이유 {#algorithm-why-diff-0-is-safe}

마지막의 `diff == 0` 검사는 32비트 정수로부터 Bool을 생성합니다. 대부분의 CPU 아키텍처에서는 `CMP` + `SETE`가 이를 분기 없는 단일 명령어로 컴파일합니다. 컴파일러가 조건부 점프를 삽입할 수 있는 아키텍처에서는 `@verify(constant_time)` 어트리뷰트가 코드 생성기로 하여금 분기 없는 상태를 유지하도록 비트 조작(`diff |= (diff >> 16); diff |= (diff >> 8); …`)으로 하강(lower)하게 합니다.

---

## 제로화 — 메모리에서 비밀 지우기 {#zeroise-clearing-secrets-from-memory}

### 문제점 {#the-problem-1}

비밀을 담고 있는 값(개인 키, 세션 키, 비밀번호)이 스코프를 벗어나면, 다른 무언가가 덮어쓸 때까지 해당 바이트는 메모리에 남아 있습니다. 페이징된 메모리는 스왑을 통해 디스크에 기록될 수 있고, 코어 덤프가 이를 캡처할 수 있으며, 사후 공격자(압수된 장치에 대한 포렌식 분석)가 이를 복구할 수 있습니다.

순진한 `buf = [0; 32]`는 도움이 되지 않습니다. 영리한 최적화 컴파일러는 `buf`가 다시는 읽히지 않는다는 것을 파악하고 "죽은 저장 제거(dead store elimination)"로서 지우기 동작 전체를 삭제해 버립니다. 이 문제는 모든 언어의 암호화 코드를 괴롭혀 왔습니다. OpenSSL은 `OPENSSL_cleanse`를 도입해야 했고, libsodium에는 `sodium_memzero`가 있으며, Rust에는 `zeroize` 크레이트가 있습니다.

### 해결책 {#the-fix-1}

다음 조건을 만족하는 `zeroise` 함수입니다:

1. 메모리에 0을 씁니다.
2. DSE를 방지하는 컴파일러 가시적 부수 효과를 가집니다.
3. 가능한 경우 플랫폼별 시스템 콜(`explicit_bzero`, `memset_s`, `SecureZeroMemory`)을 이상적으로 사용합니다.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize`는 `secure_zero` 컴파일러 인트린식을 통해 라우팅되며, 이는 volatile LLVM `memset`(`llvm.memset.p0.i64(..., i1 true)`)으로 하강합니다. 쓰기가 volatile이므로 죽은 저장 제거 및 `MemCpyOpt`를 포함한 최적화 패스가 `-O0`부터 `-O3` 및 LTO 전반에서 이를 보존합니다.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// volatile memset을 통해 바이트 슬라이스를 0으로 채웁니다. 빈 슬라이스는 무연산(no-op)입니다.
public fn secure_zero(slice: &mut [Byte]);

/// 바이트 길이를 유지하면서 `text`의 모든 바이트를 NUL로 바꿉니다.
/// 소유된 저장소는 volatile 쓰기로 지워지며, 리터럴 기반이거나 공유된
/// 저장소는 0으로 채워진 새 버퍼로 교체됩니다.
public fn secure_zero_text(text: &mut Text);

/// volatile memset을 통해 `ptr` 위치의 `n`바이트를 0으로 채웁니다.
/// 안전성: `ptr`은 null이 아니어야 하며, 최소 `n`바이트의 쓰기 가능하고
/// 배타적으로 접근되는 영역을 가리켜야 합니다.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### 빠른 예제 — 임시 키 버퍼 지우기 {#quick-example-wiping-a-temporary-key-buffer}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

주요 불변식 및 주의사항:

- **저장소를 해제하지 않습니다.** `secure_zero`는 제자리에서 바이트를 덮어쓰며 컨테이너를 할당 해제하지 않습니다. 지운 후에 값을 드롭하거나 할당 해제하십시오.
- **전달된 버퍼만 다룹니다.** `secure_zero` 또는 `secure_zero_text`를 호출하기 전에 생성된 사본에는 원래 바이트가 그대로 남아 있습니다.
- **상수 시간 덮어쓰기.** 슬라이스의 모든 바이트는 데이터 의존적 분기 없이 기록됩니다.

### 모범 사례 — 심층 방어 {#best-practices-defence-in-depth}

- **수명이 짧은 비밀.** 키가 스코프 내에 머무는 시간을 가능한 한 짧게 유지하십시오. 사용 직전에 키 저장소에서 불러오고, 사용 후에는 즉시 제로화하십시오.
- **디버그 출력 금지.** 비밀 타입에 대한 `Debug` 포맷팅을 거부하십시오. 향후 `@opaque_debug` 어트리뷰트가 이를 정적으로 강제할 예정입니다.
- **하드웨어 키 저장소.** 장기 키의 경우 이상적으로는 프로세스 메모리에 아예 존재하지 않는 것이 좋습니다. 하드웨어 보안 모듈(HSM), 플랫폼 KMS, 또는 사용 시에만 복호화되는 TPM 봉인 블롭을 활용하십시오.
- **패닉 시 Drop 동작의 함정 회피.** 드롭 중 패닉이 발생하면 제로화가 실행되지 않을 수 있습니다. 스코프 종료 시 예외 없이 제로화를 수행하는 [`ScopeGuard`](/ko/docs/stdlib/runtime) 패턴을 우선 사용하십시오.

---

## 다른 모듈과의 관계 {#relationship-to-other-modules}

- [`mac/hmac`](/ko/docs/stdlib/mac) — HMAC-SHA-2 패밀리. 태그는 항상 `constant_time_eq`로 검증하십시오.
- [`aead`](/ko/docs/stdlib/security/aead) — AEAD 복호화는 이미 내부적으로 `constant_time_eq`를 사용합니다.
- [`random`](/ko/docs/stdlib/random) — 암호학적으로 안전한 난수 생성기 및 결정적 난수 생성기(`core.random.secure` / `core.random.deterministic`).

---

## 파일 구성 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/subtle/mod.vr` | `constant_time`과 `zeroize`를 재내보내는 최상위 모듈 |
| `core/subtle/constant_time.vr` | 타이밍 안전한 동등성 비교(`constant_time_eq`) 및 3방향 비교(`constant_time_compare`) |
| `core/subtle/zeroize.vr` | volatile 메모리 지우기(`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## 참고 자료 {#references}

- [Bernstein의 타이밍 공격 논문](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — AES에 대한 대표적인 캐시 타이밍 공격
- [`libsodium` 설계 원칙](https://libsodium.gitbook.io/doc/)
- [Rust `subtle` 크레이트](https://docs.rs/subtle/) — Rust 생태계를 위한 유사한 상수 시간 프리미티브
