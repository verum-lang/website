---
sidebar_position: 8
title: "subtle — 상수 시간 연산 및 제로화"
description: "기계가 절대 해서는 안 되는 일 — 타이밍 노출이나 메모리 지우기 생략 방지 — 로 정의되는 연산입니다."
status: partial
status_detail: "core-tests/subtle/constant_time은 인터프리터에서 stable 상태이고 core-tests/subtle/zeroize 및 core-tests/security/util/constant_time은 부분적인(partial) 인터프리터 커버리지를 보유하며(휘발성 memset 보존은 코드 생성 수준에서 고정됨), core-tests/security/util/zeroize는 unverified 상태로 남아 있고 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/ko/docs/stdlib/subtle"
---

# `core.subtle` — 일어나서는 안 되는 일로 정의되는 연산 {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5 (`byte-primitive`) — 부채널을 고려한 비교 및 휘발성 메모리 소거**

일반 코드는 계산하는 값으로 명세됩니다. `core.subtle`의 프리미티브는 계산하는 동안
**일어나서는 안 되는 일**로 명세되며, 그렇기 때문에 순진한 재작성(rewrite)은 단위
테스트는 통과하면서도 프로덕션에서 비밀을 유출하게 됩니다.

- `core.subtle.constant_time` — 단락 평가(short-circuiting) `==` 대신 분기 없는
  비트 마스킹으로 구성된 바이트 슬라이스 동등성, UTF-8 `Text` 동등성 및 3방향
  바이트 슬라이스 비교 연산입니다.
- `core.subtle.zeroize` — 모든 최적화 수준에서 죽은 저장 제거(dead-store elimination)를
  거쳐도 살아남는 휘발성 메모리 지우기(`secure_zero`, `secure_zero_text`,
  `secure_zero_bytes`)입니다.

난수 생성은 [`core.random`](/ko/docs/stdlib/random)에 있으며, 여기서는 CSPRNG(`core.random.secure`)와
재현 가능한 생성기(`core.random.deterministic`) 사이의 선택이 mount 구문에서 명시적으로 이루어집니다.

## 부채널 안전한 프리미티브 선택하기 {#choosing-a-subtle-primitive}

| 필요 | 실패하는 순진한 대안 | 대신 사용할 항목 |
|---|---|---|
| 신뢰할 수 없는 바이트와 비밀 태그 또는 키 비교 | `==` (첫 번째 다른 바이트에서 종료) | [`constant_time_eq`](#constant-time-equality) |
| 비밀 UTF-8 문자열(16진수 다이제스트, 베어러 토큰, base64 MAC) 비교 | `Text`에 대한 `==` (첫 번째 다른 바이트에서 단락 평가) | [`constant_time_eq_text`](#constant-time-equality) |
| 큰 정수 또는 고정 길이 비밀 바이트 배열 비교 | 사전식 `<` / `==` 루프 | [`constant_time_compare`](#constant-time-equality) |
| 드롭 전에 비밀 바이트 슬라이스 또는 버퍼 삭제 | 일반 대입 또는 비휘발성 `memset` (DSE로 삭제됨) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| 드롭 전에 비밀 UTF-8 `Text` 버퍼 삭제 | 지우지 않고 재대입하거나 `Text`를 그대로 드롭 | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| 키가 지정된 HMAC 또는 Poly1305 인증 태그 검증 | 태그를 계산한 뒤 `==`로 확인 | [`core.mac`](/ko/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify`가 `constant_time_eq`에 위임) |

## 빠른 시작 {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## 상수 시간 동등성 비교 {#constant-time-equality}

### 일반 `==`가 실패하는 이유 {#why-ordinary-fails}

두 바이트 슬라이스를 `==`로 비교하면 첫 번째 불일치 지점에서 단락 평가로 즉시 종료됩니다.
실행 시간은 일치하는 접두사의 길이에 비례하므로, 반복 프로브를 전송하는 공격자가
비밀 MAC 태그나 토큰을 한 바이트씩 복구할 수 있습니다.

### 소스 수준의 분기 없는 구현 {#source-level-branchless-implementation}

`core.subtle.constant_time`은 Verum 소스 수준에서 비밀 의존적 분기와 비밀 인덱스
메모리 조회를 피합니다:

- `constant_time_eq(a, b)`는 먼저 공개 길이를 검사한 뒤, 모든 바이트를 순회하며
  `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`를 누적하고 루프가 끝난 뒤
  한 번만 `diff == 0`을 검사합니다.
- `constant_time_eq_text(a, b)`는 기반 UTF-8 바이트 슬라이스에 대해
  `constant_time_eq(a.as_bytes(), b.as_bytes())`에 직접 위임하므로 비밀 문자열
  비교도 동일한 분기 없는 누산기를 공유합니다.
- `constant_time_compare(a, b)`는 길이가 같은 슬라이스의 모든 바이트를 순회하며
  분기 없는 제로 마스크 `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`를
  사용하여 루프 내부 분기 없이 첫 번째 0이 아닌 바이트 차이를 래치(latch)하고,
  마지막에만 최종 공개 반환값(`-1`, `0` 또는 `1`)을 분류합니다.

### API 표면 {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| 함수 | 반환값 | 길이가 다를 때의 동작 |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | 즉시 `false` 반환; 길이는 공개 정보로 취급됨 |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | 즉시 `false` 반환; UTF-8 바이트 길이는 공개 정보로 취급됨 |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | 길이를 즉시 비교함 (`a.len() < b.len()`이면 `-1`, 아니면 `1`) |

:::warning{title="현재 @verify(constant_time)의 코드 생성 경계"}
세 함수 모두 의도를 문서화하기 위해 소스에 `@verify(constant_time)`을 지니며,
소스 수준에서 비밀 의존적 분기를 피하는 순수 Verum 비트 마스크 알고리즘을 사용합니다.
**상수 시간 기계어 로어링(lowering)에 대한 자동 컴파일러/코드 생성 검증은 아직
강제되지 않습니다**: 현재 LLVM 최적화 패스는 어떠한 대상 명령어도 비밀 의존적 분기를
도입하지 않음을 입증하기 위해 `@verify(constant_time)`에 의해 자동으로 게이트되거나
감사되지 않습니다. 하드웨어 수준의 타이밍 보장이 중요한 경우, 사용 중인 플랫폼과
최적화 수준에 대해 생성된 대상 어셈블리를 직접 점검하십시오.
:::

### 사용 시점 {#when-to-use}

다음을 비교할 때는 항상 `==` 대신 `constant_time_eq`(바이트 슬라이스용) 또는 `constant_time_eq_text`(UTF-8 `Text` 값용)를 사용하십시오:

- HMAC, Poly1305 또는 BLAKE3 키 기반 인증 태그(원시 바이트, 16진수 또는 base64).
- 비밀번호 해시, 베어러 토큰, API 키 및 세션 식별자.
- 인증서 지문 및 서명 바이트 구성 요소.

고수준 AEAD 복호화(`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`, `ChaCha20Poly1305.decrypt`)는
이미 내부적으로 `constant_time_eq`를 호출합니다. 길이 자체가 비밀인 경우에는 비교 전에
두 입력을 공통 고정 길이로 패딩하십시오.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Zeroise — 메모리에서 비밀 지우기 {#zeroise-clearing-secrets-from-memory}

### 단순 0 채우기가 실패하는 이유 {#why-plain-zeroing-fails}

버퍼가 스코프를 벗어나기 직전에 0을 쓰는 것은 죽은 저장(dead store)입니다.
최적화 패스(`DeadStoreElimination`, `MemCpyOpt`)는 비휘발성 저장을 완전히 제거하여
프로세스 메모리, 스왑 또는 크래시 덤프에 키나 평문을 남길 수 있습니다.

### API 표면 — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize`는 `secure_zero` VBC 인트린직을 경유하며, 이는 휘발성 LLVM
`memset` (`llvm.memset.p0.i64(..., i1 true)`)으로 로어링됩니다. 쓰기가 휘발성(volatile)이므로
`-O0`부터 `-O3` 및 LTO 전반의 최적화 패스에서도 덮어쓰기가 보존됩니다.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// 휘발성 memset을 통해 바이트 슬라이스를 0으로 채웁니다. 빈 슬라이스에서는 아무 작업도 하지 않습니다.
public fn secure_zero(slice: &mut [Byte]);

/// 바이트 길이를 유지하면서 `text`의 모든 바이트를 NUL로 대체합니다.
/// 소유된 저장소는 휘발성 쓰기로 지워지며, 리터럴 기반이거나 공유된 저장소는
/// 새로 0으로 채워진 버퍼로 대체됩니다.
public fn secure_zero_text(text: &mut Text);

/// 휘발성 memset을 통해 `ptr` 위치의 `n`바이트를 0으로 채웁니다.
/// 안전성: `ptr`은 널이 아니어야 하며 최소 `n`바이트 크기의 쓰기 가능하고
/// 배타적으로 접근되는 영역을 가리켜야 합니다.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### 빠른 예제 — 임시 키 자료 지우기 {#quick-example-wiping-ephemeral-key-material}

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

### 불변식과 함정 {#invariants-and-pitfalls}

- **저장소를 해제하지 않습니다.** `secure_zero`는 컨테이너를 해제하지 않고 제자리에서
  바이트를 덮어씁니다. 지운 후에 드롭하거나 해제하십시오.
- **전달된 버퍼만 다룹니다.** 이전에 복제된 복사본에는 원래 바이트가 남아 있으므로
  비밀 버퍼의 우발적인 복제를 피하십시오.
- **배타적 접근이 필요합니다.** 슬라이스 지우기는 배타적 가변 접근을 강제하며,
  `secure_zero_bytes`는 호출자가 `n`바이트에 대한 유효성과 배타성을 유지할 것을 요구합니다.
- **단명 비밀 및 오류 시 정리.** 키 자료는 필요한 최소 스코프 동안만 로드하고 정상
  반환뿐만 아니라 오류 경로에서도 지우십시오. 로그나 진단에 비밀 버퍼를 출력하지 마십시오.

## 파일 배치 {#file-layout}

| 파일 | 역할 |
|---|---|
| `core/subtle/mod.vr` | `constant_time`과 `zeroize`를 내보내는 통합 모듈 |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` 및 `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` 및 `secure_zero_bytes` |

## 함께 보기 {#see-also}

- [`core.mac`](/ko/docs/stdlib/mac) — HMAC 및 Poly1305 태그 생성(`constant_time_eq`와 함께 검증)
- [`core.security.aead`](/ko/docs/stdlib/security/aead) — 내부적으로 `constant_time_eq`를 사용하는 인증 암호화
- [`core.security.spiffe`](/ko/docs/stdlib/security/spiffe) — `secure_zero`로 지워지는 워크로드 신원 자격 증명
- [`core.random`](/ko/docs/stdlib/random) — `core.random.secure` CSPRNG 및 `core.random.deterministic`
