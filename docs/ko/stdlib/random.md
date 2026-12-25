---
sidebar_position: 9
title: "random — 보안 난수 vs 결정적 난수"
description: "하나의 이름 아래 두 종류의 난수를 두어, 선택이 mount 줄에서 의도적으로 단 한 번 이루어지도록 합니다."
status: partial
locale: "ko"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
slug: "/ko/docs/stdlib/random"
---

# `core.random` — 보증 수준에 따라 분리된 난수 생성 {#core-random-randomness-split-by-the-guarantee-it-carries}

여기에는 두 종류의 난수가 공존하며, 잘못된 것을 선택하면 조용하고도
치명적인 실패로 이어집니다. 테스트와 디버거에서는 두 출력 모두 똑같이
무작위처럼 보이기 때문입니다. 두 모듈은 하나의 이름 아래 나란히 자리하여
`mount` 줄에서 의도적으로 단 한 번 선택하도록 설계되었습니다.

| 모듈 | 보증 | 용도 |
|---|---|---|
| `core.random.secure` | 이전 출력을 아무리 많이 관찰한 공격자도 예측 불가 | 모든 비밀 관련 난수: 키, 논스(nonce), IV, 솔트(salt), 세션 토큰, 키 공유 블라인딩, 재설정 토큰 |
| `core.random.deterministic` | 시드가 전체 스트림을 정확히 재현 | 몬테카를로, 시뮬레이션, 속성 기반 테스트, 셔플, 텐서 초기화 |

## 선택 규칙 {#the-choice-rule}

공격자가 값을 예측할 수 없어야 한다면 `secure`를 사용하십시오. 시드로부터
실행을 반복 재현할 수 있어야 한다면 `deterministic`을 사용하십시오. 둘 다
필요한 경우는 없습니다. 예측 불가능해야 하는 난수는 결코 재현 가능할 수
없습니다.

속도는 `deterministic`을 선택할 이유가 되지 않습니다. 플랫폼 CSPRNG는
버퍼당 한 번의 시스템 콜 비용으로 상각(amortize)되며, 실제 프로토콜은
해싱하는 양에 비해 훨씬 적은 난수만 추출합니다.

`deterministic`(PCG, XorShift128+, SplitMix64)의 출력을 몇 번 관찰하면
내부 상태가 드러나므로 비밀 데이터에는 전혀 사용할 수 없으며, 바로 그 특성
덕분에 재현 가능한 시뮬레이션에는 유용합니다.

## `core.random.secure` {#core-random-secure}

`core.random.secure`는 런타임 VBC(Verum 바이트코드) 난수 연산(`@intrinsic("random_u64")`로
노출되는 `RandomU64` 및 `RandomFloat`)을 통해 운영 체제의 CSPRNG에서
난수를 추출합니다. Tier 0 인터프리터와 Tier 1 AOT 모두 단일 검증된 OS
CSPRNG 권한을 통해 이 호출을 로어링(lowering)합니다.

- **Linux** → `EINTR`를 재시도하는 직접 `getrandom(2)` 시스템 콜 (libc 비의존).
- **macOS** → `libSystem`을 통한 `getentropy(3)`.
- **Windows** → `BCryptGenRandom` (Tier 0) / `ProcessPrng` (Tier 1 AOT).
- **기타 타겟** → 프로세스 중단 (클록 시드 또는 유저랜드 PRNG 폴백 없음).

부동소수점 추출은 암호학적 64비트 워드의 상위 53비트(`(bits >> 11) * 2^-53`)로부터
`[0.0, 1.0)` 범위의 균등한 IEEE 754 `Float`를 얻으므로 `[0.0, 1.0)` 내의
모든 표현 가능한 이진 분수(dyadic) 값이 동일한 확률로 선택되며 반올림으로
인해 `1.0`이 생성되지 않습니다. 범위 스케일링된 `RandomFloat` 추출은 숫자형
`Float`/`Int` 경계를 검증하고(비숫자 피연산자에 대해서는 타입 불일치로
거부) 인터프리터와 네이티브 코드 생성 양쪽에서 부동소수점 레지스터 타이핑을
보존합니다.

실패 가능한 바이트 슬라이스 추출(`core.mem.init_encoding_keys`의 힙 포인터
인코딩 키 시딩 등)이 필요한 저수준 런타임 및 할당자 코드는
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`를
호출합니다. Linux에서는 직접 `getrandom(2)` 시스템 콜을 발행하고, Windows에서는
`BCryptGenRandom`을 호출하며, macOS에서는 `core.sys.darwin.libsystem.safe_getentropy(buf, len)`를
통해 청크 단위로 처리합니다. 이 함수는 Tier 0과 Tier 1 AOT 모두에서
`@intrinsic("sys_getentropy", buf, len)`로 디스패치합니다(`0 <= len <= 256`과
`len > 0`일 때 `buf`가 null이 아님을 검증). Tier 1 AOT에서 `verum_sys_getentropy`는
타겟 트리플 기반 OS 엔트로피(Darwin `getentropy` + `__error`, `-EINTR`를
재시도하는 Linux 직접 `SYS_GETRANDOM` 인라인 시스템 콜, Windows `ProcessPrng`,
미지원 타겟에서는 `-ENOSYS`)를 사용하며 0으로 채우는 스텁이나 문서화된
OS ABI 외부의 libc를 전혀 사용하지 않습니다.

이러한 OS CSPRNG는 하드웨어 엔트로피(x86의 RDRAND, ARM의
`arch_get_random_*`, PMU 무작위성, 물리적 인터럽트)로부터 재시드되며
`NIST SP 800-90B` 난수 비트 생성기 요구 사항을 충족합니다.

### 무작위 바이트가 필요한 경우 {#when-you-need-random-bytes}

대부분의 경우 직접 추출할 필요가 없으며 고수준 API가 알아서 처리합니다.

- `X25519.generate_secret_key()` — CSPRNG를 사용합니다.
- `ml_kem_keygen(variant)` — CSPRNG를 사용합니다.
- `ml_dsa_sign(...)` — 헤지드(hedged) 서명에 CSPRNG를 사용합니다.

원시 무작위 바이트가 직접 필요한 경우(예: 사용자 정의 프로토콜용 논스
생성)에는 `core.random.secure`의 도우미를 사용하십시오.

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // 고정 크기 형태
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // 동적 크기 제자리(in-place) 형태

let salt: List<Byte> = secure_random_bytes(16); // 할당 편의 형태
```

세 함수 모두 `core.random.secure`의 자유 함수입니다. 길이 `n`인 리스트를
구성할 때는 `List.from_elem(value, n)`을 사용하십시오. `fill_secure`는
`buf.len()`을 읽어 그 길이만큼 채우므로, 길이가 0인 `with_capacity`
리스트를 전달하면 빈 상태로 돌아옵니다.

고정 크기 키나 논스에는 `fill_secure_array<N>`을 사용하고 선언된 길이를
`N`으로 전달하십시오. 기존 리스트를 채우려면 `fill_secure`를, `n`바이트의
보안 무작위 바이트가 담긴 새 `List<Byte>`를 할당하려면 `secure_random_bytes(n)`을
사용하십시오. OS 엔트로피 추출이 실패하면 이 함수들이 호출자에게 반환되기
전에 프로세스가 종료됩니다. 따라서 키 및 논스 생성기는 필요한 모든 추출이
성공한 뒤에만 결과를 외부에 공개합니다.

### 사용하지 말아야 할 것 {#what-not-to-use}

암호학적 목적으로 `core.random.deterministic`이나 기타 유저랜드 PRNG를
**절대 사용하지 마십시오**. 이들은 속도에 최적화된 결정적이고 재현
가능한 생성기이므로 시뮬레이션과 테스트에는 완벽하지만 암호화에는 치명적입니다.

경험 법칙: **출력이 키, 논스, IV, 솔트 또는 서명용 난수로 사용될 가능성이
조금이라도 있다면** 반드시 `core.random.secure`(또는 저수준의 실패 가능한
OS 엔트로피 추출용 `core.sys.common.random_bytes`)에서 가져와야 합니다.

### 침묵하는 실패는 없습니다 {#failure-is-not-silent}

보안 난수 요청은 성공하거나 아니면 프로세스를 중단합니다. PRNG 폴백이나
"최선 노력(best effort)" 경로는 의도적으로 존재하지 않습니다. 호출자가
보안 난수를 요청하는 이유는 키, 논스, 솔트 또는 세션 토큰이 그에 의존하기
때문이며, 추측 가능한 응답은 응답이 없는 것보다 훨씬 나쁩니다. 조용히
실패하여 모든 테스트를 통과한 뒤 우리가 아닌 공격자에게 발견되기 때문입니다.

### 바이트코드 와이어 인코딩 및 검사된 부호 없는 산술 {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **`0xFF` 이스케이프 와이어 엔벨로프.** `RandomU64`와 `RandomFloat`는 길이
  접두사가 붙은 `0xFF` 이스케이프 확장 오퍼코드 엔벨로프 내부에 인코딩되며,
  디코더는 엔벨로프 내의 후행 피연산자 바이트를 거부합니다. 이스케이프되지
  않은 레거시 원시 RNG 오퍼코드는 마이그레이션 목적으로만 디코딩이 허용되며
  재인코딩될 때까지 실행 전 단계에서 거부됩니다.
- **검사된 부호 없는 나눗셈 및 나머지 연산.** VBC 인터프리터와 네이티브
  AOT 로어링 모두에서 부호 없는 정수 나눗셈과 나머지(`UDivI` 및 `UModI`)는
  인라인 정수, 박싱된 64비트 정수, 128비트 정수 전반에 걸쳐 피연산자 타입을
  검사합니다. 좁은 64비트 부호 없는 정수와 128비트 피연산자를 혼합하면
  64비트 비트 패턴을 제로 확장하며(부호 확장 대신 비트 63을 보존), 정수가
  아닌 피연산자는 타입 불일치 오류를, 0으로 나누는 연산은 0으로 나누기
  오류를 깔끔하게 발생시킵니다.

## `core.random.deterministic` {#core-random-deterministic}

재현 가능한 생성기(PCG, XorShift128+, SplitMix64)와 확률 분포(균등, 정규,
지수), 그리고 셔플 및 순열 유틸리티를 제공합니다. 순수 Verum으로 작성되었으며,
`RandomKey`를 사용하면 스트림을 함수형이자 병렬화 가능하게 다룰 수 있습니다.

## 함께 보기 {#see-also}

- [`core.subtle`](/ko/docs/stdlib/subtle) — 상수 시간 비교 및 제로화(zeroization)
- [`core.hash`](/ko/docs/stdlib/hash) — 보증 수준별로 분류된 다이제스트
