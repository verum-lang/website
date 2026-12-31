---
sidebar_position: 5
title: 내장 함수
description: "컴파일러 내장 함수 — 산술, 비트 연산, 부동 소수점, 메모리, 원자적 연산, 텐서, GPU, 런타임 및 저수준 하드웨어 연산."
status: partial
status_detail: "인터프리터 및 네이티브 적합성 커버리지는 arithmetic, bitwise, conversion, float, memory, atomic, control, type_info, simd, tensor 및 gpu 인트린직에 걸쳐 있으며, 문서화된 하위 모듈별 Tier-1 AOT 공백은 INVENTORY.md에서 추적됩니다."
locale: "ko"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/ko/docs/stdlib/intrinsics"
---

# `core.intrinsics` — 컴파일러 내장 함수 {#core-intrinsics-compiler-intrinsics}

컴파일러가 제공하는 Verum 코드와 CPU/런타임 연산 간의 브리지입니다. 상위 수준 표준 라이브러리 모듈은 이를 안전한 API로 감싸며, 이 페이지는 런타임 작성자, 드라이버 개발자, 미세 최적화 전문가를 위해 원시 인터페이스를 나열합니다.

## 고수준 표준 라이브러리 API 우선 사용 {#prefer-high-level-apis}

대부분의 애플리케이션 코드는 `core.intrinsics.*`를 직접 호출하기보다 안전한 고수준 래퍼를 마운트해 사용하는 것이 좋습니다:

| 내장 함수 영역 | 대신 사용할 고수준 모듈 |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | [`core.base`](./base)의 `Int`, `Float`, `UInt*`, `Int*` 고유 메서드 |
| `float` (초등 삼각함수, 지수, 제곱근, 반올림) | [`core.math`](./math) |
| `atomic` (로드, 스토어, CAS, 펜스) | [`core.sync`](./sync)의 `AtomicInt`, `AtomicBool`, `AtomicPtr`, `MemoryOrdering` |
| `memory` (할당, 복사, uninit) | [`core.base`](./base) 및 [`core.mem`](./mem)의 `Heap<T>`, `Shared<T>`, `MaybeUninit<T>` |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd), `core.math.tensor` 및 [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) 및 [`core.runtime`](./runtime) |

## 내장 함수 그룹 선택하기 {#choosing-an-intrinsic-group}

고수준 표준 라이브러리 래퍼로 표현할 수 없는 저수준 런타임, 할당자 또는 커널 프리미티브를 구현할 때 이 결정 표를 참고하십시오:

| 작업 | 내장 함수 하위 모듈 | 링 | 비고 |
| --- | --- | --- | --- |
| 검사, 래핑, 포화 또는 광폭 정수 산술 | `core.intrinsics.arithmetic` | Ring 0 | `Int`/`UInt*` 고유 연산을 뒷받침하는 정확한 비트 폭의 프리미티브 |
| 시프트, 회전, 퍼널 시프트, `clz`/`ctz`/`popcnt`, 바이트 스왑 | `core.intrinsics.bitwise` | Ring 0 | Tier 0과 Tier 1 전반에서 결정적으로 동작 |
| IEEE 754 반올림, FMA/FMS, 분류, 비트 재해석 | `core.intrinsics.float`, `core.intrinsics.conversion` | Ring 0 | 이식 가능한 스칼라 수학에는 `core.math` 우선 사용 |
| 락 프리 로드, 스토어, CAS, RMW 연산, 메모리/컴파일러 펜스 | `core.intrinsics.atomic` | Ring 0 | `core.sync`(`AtomicInt`, `AtomicBool`, `AtomicPtr`) 우선 사용 |
| 원시 포인터 복사, `uninit`/`zeroed`, volatile 블록, 슬라이스 원시 연산 | `core.intrinsics.memory` | Ring 0 | 레이아웃 증거 보존; `core.mem`의 안전한 래퍼 우선 사용 |
| 컴파일 타임 타입 레이아웃(`size`, `alignment`, `stride`, `needs_drop`) | `core.intrinsics.type_info` | Ring 0 | 선언 소유 레이아웃 속성 |
| 분기 힌트, 트랩, `catch_unwind`, 대상 메타데이터, `spin_hint` | `core.intrinsics.control`, `core.intrinsics.platform` | Ring 0 | OS RNG 및 언와인드 경계 |
| 벡터 레인, 불투명 텐서 연산 및 GPU 장치/스트림 커널 | `core.intrinsics.simd`, `core.intrinsics.tensor`, `core.intrinsics.gpu` | Ring 0 | `core.simd` 및 `core.math.tensor` 우선 사용 |
| 직접 런타임 ABI 훅(비동기, CBGR, 원시 메모리, 동기화, TLS, 스크립팅) | `core.intrinsics.runtime.*` | Ring 0 | 내부 런타임 경계; `core.async`/`core.runtime`/`core.sys` 사용 |
| 아키텍처별 레지스터, CPU 기능, 커널 및 MMIO 연산 | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`, `aarch64`, `kernel`은 `@llvm_only`이며 `mmio`는 양쪽 계층에서 실행됨 |

## 빠른 시작 {#quick-start}

검사 산술, 정확한 비트 폭의 비트 계수 및 선언 소유 타입 레이아웃 속성을 직접 호출합니다:

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### 링 계층: Ring 0 대 Ring 1 {#ring-layering-ring-0-vs-ring-1}

| 하위 트리 | 링 | 이유 |
|---|---|---|
| `core.intrinsics` (`arithmetic`, `bitwise`, `float`, `atomic`, `memory`, `type_info`, `conversion`, `control`, `platform`, `simd`, `tensor`, `gpu`, `runtime.*`) | **Ring 0 (`primitive`, cohesive)** | `core.base` (`Maybe`, `Result`) 및 `core.types`와 상호 의존하는 핵심 컴파일러 인식 프리미티브입니다. |
| `core.intrinsics.lowlevel` (`x86_64`, `aarch64`, `kernel`, `mmio`) | **Ring 1 (`platform`, cohesive)** | 하드웨어 기능 프로빙(`lowlevel.aarch64`)은 `core.sys.linux.auxv`를 읽으며, `core.sys`는 이 내장 함수들 위에 직접 구축됩니다. |

| 범주 | 모듈 / 파일 | 역할 |
|---|---|---|
| [산술 연산](#arithmetic) | `arithmetic.vr` | 검사, 래핑, 포화, 오버플로 보고 및 광폭 정수/수치 산술 |
| [비트 연산](#bitwise) | `bitwise.vr` | 비트 조작, 시프트, 회전, 퍼널 시프트, 1/0 비트 계수, 바이트/비트 스왑 |
| [부동 소수점](#float) | `float.vr` | 초등 수학, 반올림, FMA/FMS, IEEE 754 분류 및 비트 재해석 |
| [원자적 연산](#atomic) | `atomic.vr` | 제네릭 및 폭 지정 원자적 로드, 스토어, CAS, RMW 연산 및 메모리/컴파일러 펜스 |
| [메모리](#memory) | `memory.vr` | 일괄/타입 지정 복사, 원시 포인터, 슬라이스, `uninit`/`zeroed`, `list_storage_move`, volatile 블록 |
| [타입 정보](#type-info) | `type_info.vr` | 컴파일 타임 레이아웃 속성(`size`, `alignment`, `stride`, `bits`, `id`, `name`), `needs_drop`, `min_align` |
| [변환](#conversion) | `conversion.vr` | 수치 캐스트, `bitcast`, 엔디안 바이트 변환, IEEE 754 비트 코덱 |
| [제어](#control) | `control.vr` | 분기 힌트(`likely`/`unlikely`/`expect`), `trap`/`abort`/`panic`, `catch_unwind`, OS RNG |
| [플랫폼](#platform) | `platform.vr` | 대상 쿼리(`is_debug`, `target_os`/`arch`, `target_has_atomic`/`feature`), `rdtsc`/`rdtscp`, `spin_hint` |
| [SIMD](#simd) | `simd.vr` | 레인 수준 벡터 스플랫, 추출/삽입, 셔플, 산술, 축소, 마스크 |
| [텐서](#tensor) | `tensor.vr` | 불투명 핸들 텐서 생성, 형상, 선형대수, 축소, 합성곱, 정규화 |
| [GPU](#gpu) | `gpu.vr` | 장치 관리, 할당, 전송, 스트림, 이벤트, 그래프 캡처, 커널 실행 |
| [런타임](#runtime) | `runtime/*.vr` | 비동기 연산, CBGR, I/O 엔진, 원시 메모리, OS 시스템 콜, 스크립팅, 동기화, 텍스트, 계층, 시간, TLS용 런타임 ABI |
| [저수준](#low-level) | `lowlevel/*.vr` | Ring 1 아키텍처별 하드웨어 내장 함수(`x86_64`, `aarch64`, `kernel`, `mmio`) |

내장 함수 선언에서 볼 수 있는 어노테이션은 다음과 같습니다:
- `@intrinsic("…")` — 선언을 등록된 VBC 내장 함수 키에 바인딩합니다.
- `@llvm_only` — LLVM으로 로어링될 때만 사용할 수 있습니다(VBC 인터프리터에서는 지원되지 않음).
- `@inline(always)` — 컴파일러가 항상 인라이닝합니다.
- `@target_feature(enable = "…")` — 특정 대상 CPU 기능이 필요합니다.

---

## 미등록 내장 함수 키 {#unimplemented-intrinsic-keys}

미등록 `@intrinsic` 키로 선언된 함수는 안전 실패(fail-closed) 방식으로 동작합니다. 사용자 코드를 컴파일할 때 알 수 없는 키에 대한 경고가 발생하며, 해당 함수를 호출하면 자리 표시자 값을 반환하는 대신 누락된 키 이름을 알리는 런타임 트랩이 발생합니다.

`core/`에 선언된 모든 네임스페이스 지정 `verum.*` 내장 함수 키(`verum.io.write_stderr`, `verum.process.exit`, `verum.x25519.scalar_mult`)는 VBC 레지스트리에 등록되어 있으므로, 표준 라이브러리에는 구현되지 않은 `verum.*` 키가 전혀 남아 있지 않습니다. 암호화 프리미티브(SHA-2, SHA-3/SHAKE, BLAKE3, Ed25519, NIST P-256 및 양자 내성 스킴), TLS 1.3, QUIC, HTTP/3, 결정적 IEEE 754 부동 소수점 연산(`core.math.ieee754_deterministic`), SPIFFE 신원, Kubernetes, 비밀 저장소 클라이언트(`core.security.secrets`)는 미구현 호스트 내장 함수가 아니라 등록된 VBC 프리미티브 위에 순수 Verum으로 구현되어 있습니다.

언어 및 표준 라이브러리 프리미티브는 프로젝트에서 작성한 C/C++ 심(shim) 없이 인터프리터와 네이티브 LLVM 백엔드가 로어링하는 등록된 VBC 내장 함수로 직접 구현됩니다. 대상 선택과 계층 제한이 적용됩니다(예를 들어 `@llvm_only` 하드웨어 내장 함수는 VBC 인터프리터에서 사용할 수 없습니다). [CLI 도구](/ko/docs/tooling/cli)는 선택한 대상에 대한 빌드별 내장 함수 진단을 보고합니다.

## 하위 모듈별 적합성 상태 {#conformance-status-by-submodule}

상태는 [상태 규칙](./status-convention.md)을 따르며, 적합성 테스트 스위트는 `core-tests/intrinsics/<module>/` 아래에 있습니다.

| 하위 모듈 | 상태 | 적합성 스위트 및 비고 |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — 제네릭 검사 및 포화 정수 연산은 선언된 피연산자 폭을 준수합니다. 다른 연산 계열은 별도의 검증이 필요합니다. |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — 핵심 시프트, 회전, 비트 계수 및 스왑이 다뤄지며, 부분 집합 회귀 항목은 계속 추적됩니다. |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — 초등 함수, 반올림(`RoundEvenF64`를 통한 `roundeven`/`rint`/`nearbyint`), 극값(`minimum`/`maximum`) 및 분류 도우미가 양쪽 계층에서 다뤄집니다. 다형성 부동 소수점 부호 반전(`fneg`/`fms`)은 AOT 로어링에서 여전히 제한적입니다. |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — 값 수준 연산 및 원시 포인터 브리지; `uninit<T>()`와 `zeroed<T>()`는 양쪽 계층에서 제네릭 인스턴스화 전반에 걸쳐 선언된 저장소 레이아웃 메타데이터(`InitMemory`)를 보존합니다. |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — 인터프리터 스위트는 load/store/RMW/CAS/펜스를 테스트하며, AOT 비교-교환 `(observed, succeeded)` 튜플 처리 및 원시 포인터 `List` 기반 원자적 저장소는 여전히 부분 지원입니다. |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — 타입 속성은 양쪽 계층에서 선언 증거를 보존하며, `needs_drop<T>()`는 선언된 소멸 계획을 읽고 불완전한 증거를 거부합니다. |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — [바이트 변환 제한 사항](#byte-conversion-limitations)을 참조하십시오. Float32 비트 재해석에도 AOT 제한이 있습니다. |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — 분기 힌트, no-op 및 OS 난수 도우미는 인터프리터에서 통과합니다. `catch_unwind` 패닉 페이로드 복구 및 산술 연산에서의 제네릭 `expect<T>` 언박싱은 여전히 제한적입니다. |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — 대상 메타데이터, 원자적 연산 기능, CPU 기능 쿼리, `rdtsc`/`rdtscp`, `spin_hint`. |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — 인터프리터는 전체 CPU 커널을 실행하며, AOT는 핵심 그룹을 로어링하고 지원되지 않는 연산에서는 명시적으로 트랩을 발생시킵니다. |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd`는 현재 단일 레인 스칼라 폴백으로 로어링되며, `gpu`는 완전한 백엔드 적합성이 부족합니다. |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio`는 양쪽 계층에서 동작하며, `x86_64`, `aarch64`, `kernel`은 특권/`@llvm_only`로 인터프리터에서는 사용할 수 없습니다. |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — 계층 쿼리, 클록, 원시 메모리, CBGR, futex/스핀락/펜스/waitgroup 및 TLS 슬롯을 다루는 런타임 브리지 스위트가 인터프리터에서 통과합니다. |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — 저수준 UTF-8 및 텍스트 인코딩 런타임 브리지는 인터프리터에서 단위/속성 스위트를 통과하며, 일부 통합 경로는 여전히 부분 지원 상태입니다. |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — 저수준 I/O 엔진 및 OS 시스템 콜 인트린직 브리지는 아직 미검증 상태입니다. |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — 인터프리터는 결과 분류, `last_error_kind`, 전역 변수, 샌드박스 연료 및 `List` 마샬링을 다루며, 컴파일러 훅이 없는 AOT는 오류 종류 `4`를 보고합니다. |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — 원시 ABI 선언입니다. `core.async`와 `core.sys`의 타입 지정 래퍼를 우선 사용하십시오. |
| `mod` umbrellas | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — 와일드카드 중괄호 마운트보다 명시적 재내보내기 목록을 우선 사용하십시오. |

아직 열려 있는 공통 제한 사항은 다음과 같습니다: Tier 0 검사 하의 원시 포인터 역참조, 와일드카드 엄브렐러 중괄호 마운트의 비결정적 해석, 산술 스위트 외의 일부 사전 컴파일된 제네릭 내장 함수 본문, 사전 컴파일된 자유 함수에서 순수 `Int` 리터럴의 `USize`/`ISize` 매개변수 강제 변환, `const` 항목에서의 `@cfg` 폴백 선택, 그리고 고동시성 인터프리터 테스트 실행에서의 테스트 간 상태 격리.

---

## 산술 연산 {#arithmetic}

제약 없는 `<T>` 또는 `<T: Integer>`에 대한 제네릭 산술 연산입니다. 여러 변형이 검사(checked) / 래핑(wrapping) / 포화(saturating) / 오버플로 보고(overflowing) 의미론을 다룹니다.

동일한 타입의 정수 인자에 대해 `checked_add`, `checked_sub`, `checked_mul`은 정확한 결과가 해당 타입의 범위를 벗어나면 `None`을 반환합니다. 이에 대응하는 `saturating_add`, `saturating_sub`, `saturating_mul`은 결과를 가장 가까운 경계값으로 고정합니다. 예를 들어 `UInt8`로서 250과 10을 더하면 검사 덧셈은 `None`을, 포화 덧셈은 255를 반환합니다. `Int64` 피연산자를 사용하면 동일한 호출이 각각 `Some(260)`과 260을 반환합니다.

```verum
// 기본 연산
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// 검사 연산 — 오버플로 시 Maybe<T>의 None 반환
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// 오버플로 보고 — (result, overflowed: Bool) 반환
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// 래핑 연산 — 모듈러 산술, 오버플로 없음
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// 포화 연산 — T.MIN / T.MAX로 고정
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// 비교 연산
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// 광폭(wide) 산술 연산
widening_mul<T: Integer>(a, b) -> (T, T)          // low, high
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// 유틸리티
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul`은 선언된 정수 폭에서 부호 없는 곱의 하위 절반과 상위 절반을 반환합니다. `widening_mul_signed`는 두 피연산자를 해당 폭의 부호 있는 2의 보수 값으로 해석합니다. `carrying_add`와 `borrowing_sub`는 인자가 부호 있는 타입일 때를 포함하여 동일한 폭에서 부호 없는 캐리(carry) 또는 빌림(borrow)을 반환합니다. 예를 들어 두 개의 `255_u8` 값을 곱하면 `(1_u8, 254_u8)`이 생성됩니다. 워드 연산은 `core.base.protocols.Integer`를 통해 원시 정수와 그 투명 별칭을 허용합니다. `T: Integer`일 때 `as T`로 `UInt128` 값을 변환하면 대상의 폭과 부호성을 사용합니다. 예를 들어 `254_u128`은 `Int8`에서는 `-2_i8`이 되고 `UInt8`에서는 `254_u8`이 됩니다. 사용자 정의 레코드 타입은 `Mul`과 같은 연산자 프로토콜로 산술 연산을 제공할 수 있습니다.

핫 패스(hot path)에서 제네릭 인스턴스화를 피할 수 있도록 폭 지정 변형(예: `wrapping_add_u32`, `saturating_mul_u8`)이 제공됩니다.

### 트랩 발생 형식의 패닉 조건 {#panic-conditions-on-the-trapping-forms}

`checked` / `wrapping` / `saturating`이 아닌 연산은 아래 입력에서 패닉을 일으킵니다. 패닉 없이 복구하려면 `checked_*` 계열을 사용하십시오.

| 연산 | 패닉 조건(부호 있는 정수 T) | 부동 소수점 동작 |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | 오버플로 / 언더플로 | IEEE 754 — `±inf`로 포화 |
| `div` | `b == 0`; **또한** `T.MIN / -1`(수학적 결과를 표현할 수 없음) | `x / 0.0 = ±inf`; `0.0 / 0.0 = NaN` |
| `rem` | `b == 0`; `T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN`(수학적 결과 `\|T.MIN\|`을 표현할 수 없음) | 부호 반전 / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0`(`T.MIN / -1` 쌍은 패닉 대신 래핑됨) | 해당 없음 |

`signum`은 전함수(total)입니다. 정수에 대해 `-1` / `0` / `1`을 반환하며, 부동 소수점 NaN에 대해서는 NaN을 반환합니다. 부호 없는 T에 대한 `add` / `sub` / `mul`은 비트 폭 상의 일반적인 모듈러 연산이므로 오버플로로 인해 절대 패닉을 일으키지 않습니다.

### 적합성 상태 — 산술 연산(부분 지원) {#conformance-status-arithmetic-partial}

스위트: `core-tests/intrinsics/arithmetic/`.

**`--interp`에서 지원되는 범위:** `add`, `sub`, `mul`, `div`, `rem`, `neg`, `abs`, `abs_signed`, `signum`; `checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`(및 `_u64`); `add_overflow`, `sub_overflow`, `mul_overflow`, `overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`; `wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`(`Int`) 및 폭 지정 `wrapping_*_u8`/`_i8`/`_u32`; `saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` 및 `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`; `widening_mul`, `widening_mul_signed`, `carrying_add`, `borrowing_sub`; 비교 래퍼(`eq`/`ne`/`lt`/`le`/`gt`/`ge`); 정수 유틸리티(`leading_sign_bits`, `ilog2`, `ilog10`, `is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`). 전용 VBC opcode가 없는 연산(`checked_rem`, `checked_shl`/`shr`, `overflowing_neg`/`shl`/`shr`, `saturating_div`, `widening_mul[_signed]`, `carrying_add`, `borrowing_sub`, `leading_sign_bits`, `ilog10`, `is_power_of_two`, `checked_next_power_of_two`, `wrapping_next_power_of_two`)은 `core/intrinsics/arithmetic.vr`에 순수 Verum 본문으로 직접 구현되어 있습니다. 명시적 `mount X.{name}` 선언은 마운트되지 않은 오버로드와 충돌하지 않고 마운트된 내장 함수 이름을 직접 바인딩합니다. 제네릭 자유 함수 `min`, `max`, `clamp`는 정수 및 부동 소수점 타입 전반에 걸친 정확한 순서 비교를 위해 제네릭 비교 내장 함수(`le` / `ge`)를 통해 로어링됩니다(`x.min(y)`, `x.max(y)`, `x.clamp(lo, hi)`와 일치).

**알려진 제한 사항:**

- **중첩 호출 디스패치:** `mul(a, add(b, c))`와 같은 중첩 제네릭 내장 함수 호출은 외부 호출을 잘못 디스패치할 수 있습니다. 중첩 제네릭 표현식에서는 연산자 형식(`==`, `<`, `+`, `*`, …)과 폭 지정 내장 함수(`saturating_add_u32`, …)를 우선 사용하십시오.

---

## 비트 연산 {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // 퍼널 시프트(funnel shift)

clz<T>(a) -> Int            // 선행 0 비트 개수 세기
ctz<T>(a) -> Int            // 후행 0 비트 개수 세기
popcnt<T>(a) -> Int         // 1 비트 개수 세기(population count)
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

크기 지정 변형: `clz_u32`, `ctz_u64`, `popcnt_u64` 등.

모든 제네릭 형식은 **64비트 폭**에서 동작합니다(VBC 정수 Value는 런타임에 i64이며, [산술 연산](#arithmetic)과 동일한 모델입니다). `_u32` 카운트 변형은 폭에 맞게 정확히 동작합니다. `clz_u32`는 32비트 캐리어 여유분(`clz64(x) - 32`)을 빼고, `ctz_u32`는 가드 비트(`ctz64(x | 1<<32)`)를 설정하여 모든 비트가 0인 워드가 `64`가 아닌 `32`를 산출하도록 합니다.

`byte_swap_bits`는 각 바이트 *내부*의 비트 순서를 뒤집습니다(바이트 위치는 그대로 유지) — 즉 항등식 `byte_swap_bits = bswap ∘ bitreverse`가 성립합니다. `ashr`은 부호 확장(sign-extend)하고, `lshr`은 0으로 채우며(zero-fill), 수식어 없는 `shr`은 산술 시프트입니다.

### 적합성 상태 — 비트 연산(부분 지원) {#conformance-status-bitwise-complete}

스위트: `core-tests/intrinsics/bitwise/`. `verum test --interp`와 `verum test --aot` 모두 불 대수 법칙(교환 법칙, 결합 법칙, 드 모르간 법칙, 분배 법칙, 멱등 법칙), 비트 조작 불변식(대합, popcnt 보존, 회전 역원), 폭이 정확한 `clz_u32`/`ctz_u32`, 논리 및 산술 오른쪽 시프트(`lshr`/`ashr`), `byte_swap_bits`를 포함하여 공개 비트 연산 표면을 테스트합니다. 일부 회귀 항목은 적합성 인벤토리에서 계속 추적됩니다.

일반 AOT 빌드 모드에서는 표준 라이브러리 `core` cog가 내장된 사전 컴파일 아카이브에서 제공되므로 네이티브 코드 생성기는 도달 가능한 함수만 컴파일합니다.

---

## 부동 소수점 {#float}

```verum
// 초등 함수
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// 반올림
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// 융합 연산(Fused)
fma<T>(a, b, c) -> T       // 단일 반올림 a*b+c
fms<T>(a, b, c) -> T       // a*b-c

// 부호 / 크기
copysign<T>(mag, sign) -> T
minnum / maxnum            // NaN 처리 IEEE 754
minimum / maximum          // 부호 있는 0 인식
fmod / remquo              fabs / fneg

// 삼각 함수
sin / cos / tan / asin / acos / atan / atan2 / sincos

// 쌍곡선 함수
sinh / cosh / tanh / asinh / acosh / atanh

// 분류
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

`Float32` 및 `Float64`에서 `exp10(x)`는 10의 `x`제곱을 계산합니다. 부호 있는 두 0(`+0.0`, `-0.0`)은 모두 1을 반환합니다. 음의 무한대는 양의 0을, 양의 무한대는 양의 무한대를 반환합니다.

`remquo(x, y)`는 IEEE 나머지와 `Int`를 반환합니다. 몫은 가장 가까운 정수로 반올림하며, 동점일 때는 짝수 정수로 반올림합니다. 정수 결과는 몫 크기의 하위 7비트와 몫의 부호를 유지합니다. 0인 나머지는 `x`의 부호를 유지합니다. NaN 입력, 무한 피제수 또는 0 제수는 `(NaN, 0)`을 반환합니다. 유한 피제수와 무한 제수의 경우 결과는 `(x, 0)`입니다.

### IEEE 754 비트 연산 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

런타임 모델: VBC 부동 소수점은 IEEE **f64**입니다(`Float32`는 런타임에 f64로 확장됩니다). 제네릭 형식은 f64에 자연스럽게 대응하며 `_f32`/`_f64`는 각각의 폭을 유지합니다. 대부분의 함수는 `MathExtended` opcode를 통해 디스패치됩니다(약 2 ns).

### 적합성 상태 — 부동 소수점(부분 지원) {#conformance-status-float-partial}

스위트: `core-tests/intrinsics/float/`. 양쪽 계층 모두 초등 수학, 짝수 반올림(`MathSubOpcode::RoundEvenF64`를 통한 `roundeven`, `rint`, `nearbyint`), `trunc`(`trunc_f64`를 통함), 극값(`minimum`, `maximum`), 분류 술어(`is_subnormal`, `is_sign_negative`, `is_sign_positive`), `expm1`, `log1p`, `hypot`, `cbrt`, `powi` 및 IEEE-754 상수(`epsilon`, `min_positive`, `max_float`)를 등록하고 로어링합니다.

**알려진 제한 사항 — AOT 전용(인터프리터에서는 통과):** 다형성 부동 소수점 부호 반전(`fneg`/`fms`)은 AOT 로어링에서 부동 소수점의 부호를 반전하지 못합니다.

---

## 원자적 연산 {#atomic}

`MemoryOrder`에는 다섯 가지 배리언트가 있습니다: `Relaxed`, `Acquire`, `Release`, `AcqRel`, `SeqCst`. 모든 연산은 명시적 순서 지정을 받습니다.

| 연산 | 제네릭 제약 | 저장소 및 결과 |
|---|---|---|
| `atomic_load` | `T: Atomic` | `&T`를 읽고 `T`를 반환 |
| `atomic_store` | `T: Atomic` | `&mut T`에 값을 기록 |
| `atomic_xchg` | `T: Atomic` | `&mut T`를 통해 교환하고 이전 값을 반환 |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | `&mut T`를 통해 비교 후 교환하고 `(T, Bool)` 반환 |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | `&mut T`를 통해 갱신하고 이전 값을 반환 |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | 부호 있는 비교를 사용하여 이전 값을 반환 |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | 부호 없는 비교를 사용하여 이전 값을 반환 |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | 비트 단위 갱신을 수행하고 이전 값을 반환 |

비교-교환은 성공 순서 지정과 실패 순서 지정을 별도로 받습니다. 약한(weak) 변형은 거짓 실패(spuriously fail)가 발생할 수 있습니다. `atomic_fence(order)`와 `compiler_fence(order)`는 저장소 피연산자 없이 펜스를 제공합니다.

`Atomic`과 `Integer`는 독립적인 능력(capability)입니다. 정수 산술은 128비트 값을 포함하지만, 표준 원자적 구현은 최대 64비트의 스칼라 폭을 다룹니다. `target_has_atomic<T>()`는 선택한 대상에 대한 지원을 검사하며, 프로토콜 구현만으로는 대상 지원이나 락 프리(lock-free) 여부가 보장되지 않습니다.

11개의 제네릭 RMW 연산(`atomic_xchg`, `atomic_add`, `atomic_sub`, `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor`, `atomic_max`, `atomic_min`, `atomic_umax`, `atomic_umin`)은 폭을 보존하는 직접 레지스트리 항목(`DeclaredAtomicRmw`)을 가지고 있습니다. `atomic_load`, `atomic_store`, `atomic_cmpxchg` 및 `atomic_cmpxchg_weak`는 여전히 64비트 VBC 연산으로 별칭 지정되므로 더 좁은 저장소에는 명시적 폭 지정 프리미티브를 사용하십시오. 제네릭 전달 함수는 검사기가 저장된 참조의 출처를 확립하는 과정에서 `E312`로 거부될 수도 있습니다. 이러한 제한은 대상 기능 쿼리와 무관하게 제네릭 래퍼 경로에 존재합니다. [내장 함수 디스패치 구현](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs)을 참조하십시오.

### VBC 직접 폭 지정 프리미티브 {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Int 크기(플랫폼 포인터 폭) {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

모든 `atomic_cas_*` 내장 함수는 `(T, Bool)` — 즉 `(observed_value, succeeded)`를 반환합니다. 성공 시 `observed == expected`이며 `desired`가 기록되고(`succeeded == true`), 실패 시 `observed`는 현재 셀 값이며 셀은 변경되지 않습니다(`succeeded == false`). `ORDERING_*` 상수는 폭 지정 내장 함수가 소비하는 `UInt8` 강도 단계(`Relaxed` = `0` … `SeqCst` = `4`)이며, `MemoryOrder` ADT는 그 위에 구축된 타입 지정 표면입니다.

### 적합성 상태 — 원자적 연산(부분 지원) {#conformance-status-atomic-partial}

스위트: `core-tests/intrinsics/atomic/`. 단일 스레드 적합성 테스트는 인터프리터에서 load/store, `fetch_add`/`sub`/`and`/`or`/`xor`, `exchange`, compare-and-swap 및 펜스에 대한 값 의미론(읽기-수정-쓰기 결과 및 반환된 이전 값)을 검증합니다. 또한 원자적 load, store, compare-exchange 및 RMW 연산은 Tier 0과 Tier 1 모두에서 호출 경계를 넘어 노출된 지역 스칼라 레지스터와 레코드 필드 양쪽에서 균일하게 동작하며, 메모리 접근 전에 호환되지 않는 캐리어(관리되는 힙 객체 헤더, 불일치 스칼라 폭, 회수된 노출 레지스터 주소, 비정수 피연산자, 읽기 전용 대여를 통한 쓰기)를 깔끔하게 거부합니다.

**알려진 제한 사항 — AOT 전용:** `List.as_mut_ptr()`에서 얻은 원시 포인터로 원자적 연산을 수행하는 동작 테스트는(단순 `store`와 `load` 포함) 원자적 명령어 자체가 아니라 AOT의 `List` 기반 원시 포인터 저장소 경로로 인해 AOT에서 실패합니다. `MemoryOrder` 타입, `ORDERING_*` 상수 및 펜스는 양쪽 계층에서 통과합니다. 스레드 간 순서 지정 의미론은 동시성 스위트에 속합니다(여기서는 범위 밖입니다).

---

## 메모리 {#memory}

```verum
// 일괄 연산
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// 타입 지정 연산
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // 중첩 시 미정의 동작(UB)
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // 누수, 소멸자 호출 없음
transmute<S, D>(value: S) -> D                    // 비트 재해석

// 포인터
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// 슬라이스(unsafe)
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// 원시 초기화
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// core.intrinsics.lowlevel.mmio의 단일 레지스터 연산
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// core.intrinsics.memory의 unsafe 블록 및 리스트 저장소 연산
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// 형제 도우미: list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// 참조 변환
ptr_to_ref<T>(p: *const T) -> &T                   // 널 포인터 시 미정의 동작(UB)
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

`*const Byte`에 대한 원시 슬라이스는 전달된 주소에서 시작하여 연속된 바이트를 읽습니다. 제자리에 바이트를 쓰려면 `slice_from_raw_parts_mut`에 `*mut Byte`를 전달하십시오. 길이는 원소 수를 셉니다. 소유자가 `List<Byte>`인 경우 뷰가 리스트의 저장소 레이아웃을 유지하도록 `as_slice()` 또는 `as_mut_slice()` 메서드를 사용하십시오.

`list_storage_move`는 배타적으로 대여된 하나의 리스트 내에서 `count`개의 원소 슬롯을 이동하고 `()`를 반환합니다. 두 범위 모두 리스트의 용량 내에 들어가야 하며 서로 겹칠 수 있습니다. 이 연산은 길이를 변경하지 않고 그대로 두며 원소 복제나 소멸을 실행하지 않습니다. 호출자는 어느 슬롯이 초기화된 상태로 남아 있는지 추적하고 각 활성 값이 정확히 한 번 소멸되도록 보장해야 합니다. 슬롯 간에 참조를 이동해도 원래 수명은 유지됩니다.

직접 `@intrinsic("replace", slot, replacement)`를 호출하면 `core.base.memory.replace`와 동일한 검사된 슬롯 쓰기 계약을 따릅니다. 타입 검사기는 인자 개수를 검증하고, 배타적 가변 슬롯 참조를 요구하며, 교체 값의 타입을 검사하고, 호출 대여 및 아핀 소비 규칙을 강제하며, 검사 참조 이스케이프를 거부하고, 반환 값에 대한 이전 페이로드 출처 추적을 보존하며, 대상 슬롯에 대한 저장된 대여 쓰기 출처를 유지합니다.

### 초기화 추적 {#tracking-initialization}

슬롯에 값이 들어 있는지 확인해야 할 때는 `Maybe<T>`를 사용하십시오. `is_some()`은 원시 저장소를 읽지 않고 배리언트를 확인합니다. `replace(value)`는 `Some(value)`를 저장하고 이전 옵션을 반환합니다. `take()`는 현재 옵션을 반환하고 `None`을 남깁니다. 0은 유효한 페이로드입니다.

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

`core.intrinsics.memory`에서 unsafe 함수 `uninit<T>()`와 `zeroed<T>()`는 `T`를 직접 반환하며, 양쪽 실행 계층에서 제네릭 인스턴스화 전반에 걸쳐 `T`의 선언된 저장소 레이아웃(`InitMemory`)을 보존합니다. `uninit<T>()`에서 얻은 저장소는 읽거나 소멸하기 전에 초기화하십시오. `zeroed<T>()`의 결과는 모든 비트가 0인 비트 패턴이 `T`에 대해 유효할 때만 값으로 사용하십시오.

수동 초기화를 위해 `core.base.memory.MaybeUninit<T>`는 초기화 태그 없이 단일 `T`를 감쌉니다. `as_mut_ptr()`을 통한 쓰기를 포함하여 성공적인 쓰기를 직접 추적하십시오. 슬롯에 유효한 `T`가 들어 있음을 확립한 후에만 `assume_init()`, `assume_init_ref()` 또는 `assume_init_mut()`를 호출하십시오. 원시 참조만으로는 그 사실을 확립할 수 없습니다.

래퍼의 `write(value)`는 이전 페이로드를 소멸하지 않고 슬롯을 덮어씁니다. 래퍼를 소멸할 때도 페이로드의 소멸자는 건너뜁니다. 저장소를 재사용하거나 해제하기 전에 활성 값을 꺼내거나 정확히 한 번 소멸하십시오.

### 원시 메모리와 정렬 {#raw-memory-and-alignment}

주소가 `T.alignment`를 만족하는지 확인하려면 `ptr_is_aligned<T>`를 사용하십시오. 이 검사는 값을 읽거나 해당 주소가 유효한지 확인하지 않습니다. `T`의 자연 정렬을 따르지 않을 수 있는 주소의 값에는 `ptr_read_unaligned<T>` 또는 `ptr_write_unaligned<T>`를 사용하십시오. 호출자는 전체 값을 포괄하는 살아 있고 읽기 가능하거나 쓰기 가능한 영역이 필요합니다. 저장소에서 읽은 값은 선언된 타입에 유효한 표현을 가져야 합니다. `volatile_copy`와 `volatile_set`은 `unsafe` 블록 안에서 호출하십시오. 개수는 원소 단위입니다. 폭이 8, 16, 32 또는 64비트인 구체 정수, `Float32`, `Float64`, `Bool` 또는 `Char`를 전달하십시오. 열린 타입 매개변수나 크기가 같은 레코드는 원소 타입을 확립할 수 없습니다.

개수가 0이 아닌 경우 정렬된 포인터와 대상에 충분한 쓰기 가능 공간을 제공하십시오. 복사에는 초기화되어 읽기 가능한 소스 원소도 필요합니다. 겹치는 범위도 허용됩니다. 자기 복사는 각 volatile 읽기와 쓰기를 수행합니다. 개수가 0인 경우에는 널 포인터가 허용됩니다. volatile 접근은 원자성이나 동기화를 제공하지 않습니다.

원시 쓰기는 인자의 소유권을 이전하고 이전 내용의 소멸자를 건너뜁니다. 먼저 이전 소유자를 해제하십시오. 아핀 값을 다시 읽은 후에는 해당 소유자를 한 번 소비하고 이전 바이트를 초기화되지 않은 것으로 취급하십시오. 여러 필드가 있는 레코드는 완전한 Verum 값 슬롯을 차지합니다. 외부 와이어 형식의 경우 개별 스칼라 필드를 읽고 바이트 순서를 명시적으로 처리하십시오.

---

## 타입 정보 {#type-info}

저장소 레이아웃과 식별에는 타입 속성을 사용하십시오. 이는 제네릭 호출과 저장된 바이트코드를 거쳐도 정확한 타입 인자를 유지합니다.

| 속성 | 결과 | 의미 |
|----------|--------|---------|
| `T.size` | `Int` | 선언된 저장소 크기(바이트) |
| `T.alignment` | `Int` | 필요한 저장소 정렬 |
| `T.stride` | `Int` | 정렬된 배열 원소 보폭(stride) |
| `T.bits` | `Int` | 선언된 저장소 크기(비트) |
| `T.id` | `UInt64` | 단일 링크된 프로그램 내에서의 검사된 식별자 |
| `T.name` | `Text` | 완전한 타입의 진단용 이름 |

크기는 별칭과 제네릭 인자를 포함하여 해석된 선언에서 가져옵니다. 타입의 철자 자체는 레이아웃을 결정하지 않습니다. 레이아웃 메타데이터가 누락되면 오류이며, 기본 머신 워드 크기를 생성하지 않습니다.

`T.id`는 단일 링크된 프로그램 내에서 완전히 해석된 타입을 식별합니다. 별칭은 대상과 동일한 식별자를 공유하며, 명목적(nominal) 선언과 제네릭 인자는 서로 구별됩니다. 구현은 간결한 식별자를 수락하기 전에 전체 키를 검사합니다. 증거가 누락되거나 충돌이 발생하면 오류가 발생합니다. 이 숫자는 영속 스키마나 빌드 간 식별자가 아닙니다. [타입 속성](/ko/docs/language/type-properties#names-and-identifiers)을 참조하십시오.

`T.name`은 별칭을 해석하며 명목적 소유자와 제네릭 인자를 포함합니다. 이는 진단용 텍스트일 뿐, 고유 키나 값을 캐스팅할 권한이 아닙니다. VBC(Verum 바이트코드)에서 완전한 계산 계약을 사용할 수 없는 호출 가능 타입과 미해석 프로젝션은 소거된 이름을 부여받는 대신 거부됩니다.

`core.intrinsics.type_info`는 두 가지 추가 쿼리를 내보냅니다.

- `needs_drop<T>() -> Bool`은 실제 선언이 소유한 소멸 계획이 정리 작업을 수행하는지 보고합니다. 필드나 소멸자 증거가 누락되면 오류입니다. 소유된 레코드는 필드가 스칼라뿐이더라도 정리가 필요합니다.
- `min_align() -> USize`는 선언된 바이트 레이아웃에서 최소 원시 정렬을 얻습니다.


---

## 변환 {#conversion}

```verum
// 정수 ↔ 부동 소수점
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// 정밀도
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// 비트 수준 재해석
unsafe fn bitcast<S, D>(x: S) -> D   // 같은 폭의 수치 스칼라

// 바이트 레이아웃
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// 폭 지정: 2, 4 또는 8바이트 배열을 사용하는 Int 입출력
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// 엔디안
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// 편의 함수
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

정수 또는 IEEE 부동 소수점 값의 비트를 재해석하려면 `unsafe` 블록 안에서 `bitcast`를 사용하십시오. 두 타입 인자는 모두 동일한 비트 폭의 수치 스칼라로 해석되어야 합니다. 참조, 레코드 또는 핸들은 저장소 크기가 같다는 이유만으로 수치 스칼라 역할을 할 수 없습니다.

고정 IEEE 쌍에는 `f32_to_bits`, `f32_from_bits`, `f64_to_bits`, `f64_from_bits`를 사용하십시오. 인터프리터는 자신의 값 태그와 충돌하는 binary64 NaN 패턴을 거부합니다. 리틀 엔디안 대상에서 `to_le`와 `from_le`는 바이트 순서를 유지하고 `to_be`와 `from_be`는 바이트 순서를 뒤집습니다.

### 적합성 상태 — 변환(부분 지원) {#conformance-status-conversion-partial}

스위트: `core-tests/intrinsics/conversion/`.

바이트 변환 지원은 선택된 수치 선언과 실행 백엔드에 따라 달라집니다. [`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr)의 선언은 결과 형태를 지정하며, 선택된 생성자(producer) 또한 저장소를 결정합니다.

### 바이트 변환 제한 사항 {#byte-conversion-limitations}

macOS arm64의 일반 인터프리터 검사는 다음 형식에 대해 모든 출력 바이트를 검증합니다.

| 호출 및 결과 바인딩 | 인터프리터 |
|---|---|
| `UInt64.to_be_bytes()`, 추론된 결과 타입 | 루프 내 인덱스 읽기를 포함하여 예상 바이트가 통과합니다. |
| `UInt64.to_be_bytes()` 또는 `UInt64.to_le_bytes()`, 명시적 `[Byte; 8]` 결과 | 예상 바이트가 통과합니다. |
| 타입이 지정된 `[Byte; 8]` 리터럴 | 예상 바이트가 통과합니다. |
| `[Byte; 2]`를 사용하는 `UInt16.to_be_bytes()` 또는 `[Byte; 4]`를 사용하는 `UInt32.to_be_bytes()` | 예상 바이트가 통과합니다. |

AOT 검증은 별도입니다. 집중 LLVM/JIT 제어 테스트는 일부 수치 본문과 배열 호출 결과 저장소를 다루지만, 완전한 AOT 프로그램, 역변환 또는 임의의 함수 경계 사용을 입증하지는 못합니다. 저장소가 입증되지 않은 네이티브 소비자는 [문서화된 컴파일 거부](/ko/docs/architecture/codegen#storage-of-array-call-results)를 유지합니다.

고정 크기 바이트 배열은 하나의 보편적인 저장소 레이아웃을 갖지 않습니다. 동일한 배열 시그니처를 가진 일부 함수가 패킹된(packed) 값 또는 리스트 기반 값을 반환할 수 있습니다. 결과를 `[Byte; N]`에 바인딩하는 것만으로는 연속된 바이트 버퍼로 복사되지 않습니다. 선언된 반환 타입이나 원소 검사 통과만으로는 FFI에 안전한 원시 바이트 포인터가 보장되지 않습니다. 대상 백엔드에서 실제 생성자와 소비자에 대해서는 [바이트 버퍼 계약](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)을 따르십시오.

[`Sha256.digest`](/ko/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests) 또한 내부의 빅 엔디안 길이 변환을 포함하여 일반 인터프리터를 통해 기지 답안(known-answer) 입력에 대한 예상 다이제스트를 반환합니다. 다른 해시 및 네이티브 다이제스트 실행은 별도의 검증이 필요합니다.

Float32 비트 재해석에는 별도의 AOT 제한이 있습니다. `f32_to_bits`와 `f32_from_bits`는 예상 비트 패턴 대신 `0`을 반환할 수 있습니다.

---

## 제어 {#control}

```verum
trap() -> !                         // 중단 — "실행되어서는 안 됨"
unsafe fn unreachable() -> !         // 미정의 동작(UB) 힌트
debugtrap()                          // 중단점(breakpoint)
nop()                                 // no-op 자리 표시자
unsafe fn assume(cond: Bool)          // 최적화기 힌트
likely(cond: Bool) -> Bool            // 분기 예측 힌트
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // 즉시 종료; 스택 풀기(unwinding) 없음
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // OS 난수 생성기(RNG)
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind`는 동기 콜백을 실행하고 그 값을 `Result.Ok`로 반환합니다. 패닉을 포착하면 오류는 `IntrinsicPanicInfo`가 됩니다. `message()`를 호출해 텍스트를 대여하고 `location()`을 호출해 선택적 대여 `IntrinsicSourceLocation`을 얻을 수 있습니다. `file()`, `line()`, `column()`, `offset()`으로 위치를 읽으십시오. `panic_impl` 엔트리는 파일, 줄, 열을 공급하고 오프셋은 0으로 기록합니다. [패닉 페이로드 테스트](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### 적합성 상태 — 제어(미검증) {#conformance-status-control-value-surface-both-tiers}

스위트: `core-tests/intrinsics/control/` (`verum test --interp` 및 `--aot`).

**분기 힌트** 내장 함수는 의미론적으로 투명합니다. 즉, 주 피연산자를 변경하지 않고 그대로 반환하면서 최적화기를 유도합니다. `likely(c)` / `unlikely(c)`는 `c`를 반환하고, `expect<T>(v, hint)`는 `v`를 반환합니다(힌트는 권고 사항일 뿐입니다).

`likely`, `unlikely`, `expect`는 등록된 `expect` 내장 함수를 통해 로어링되며, 이 내장 함수는 첫 번째 인자를 변경 없이 반환하고 양쪽 실행 계층에서 힌트 피연산자를 권고 사항으로 취급합니다.

지원되는 연산에는 분기 힌트 항등성(`Int` / `Bool` / `Text`), `nop()` / `assume(true)` / `debug_assert(true)`, `random_float()` ∈ `[0.0, 1.0)`, `random_u64()`, 제어 흐름에 포함된 힌트가 포함됩니다.

**알려진 제한 사항:** 제네릭 `expect<T>`는 박싱된(boxed) 값 표현을 반환할 수 있어 산술 사용(`acc + expect(i * i, 0)`)에서 잘못된 결과를 낼 수 있습니다. 비제네릭 `likely`와 `unlikely` 힌트는 영향을 받지 않습니다.

패닉 페이로드 테스트는 직렬화된 바이트코드에서의 실행을 포함하여 인터프리터에서의 정상 콜백 완료 및 위치가 포함된 패닉 복구를 다룹니다. 발산(diverging) 연산과 프리페치 연산의 테스트 범위는 여전히 부분적입니다.

---

## 플랫폼 {#platform}

대상 및 빌드 모드 상수는 선택된 컴파일 구성을 사용합니다. `is_debug()`는 디버그 단언(debug-assertions) 플래그를 따르며 `is_release()`는 그 여집합입니다. 이러한 쿼리는 컴파일러를 실행하는 머신이 아니라 대상을 설명합니다.

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // 간결한 인코딩, platform.vr 참조
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // pause / yield 명령어
```

x86_64에서 `rdtscp()`는 타임스탬프 카운터와 `IA32_TSC_AUX`를 함께 읽습니다. 보조 값은 운영 체제가 선택하며 프로세서 ID와 다른 의미를 가질 수 있습니다. 실행에는 CPUID 사용 및 카운터 읽기 권한이 필요하며 RDTSCP가 없는 CPU에서는 실패합니다. 이 연산은 코어 간 전체 메모리 펜스나 동기화를 제공하지 않습니다.

`target_has_atomic<T>()`는 별칭을 포함하여 선언된 정수, 불리언 또는 포인터 타입에 대한 원자적 저장소 지원을 보고합니다. 이는 선택된 백엔드의 원자적 폭 제한과 VBC가 구현한 폭을 결합합니다. 크기가 같다고 해서 레코드가 원자적이 되는 것은 아니며, 미해석 타입 인자는 거부됩니다. 제네릭 바이트코드는 타입 증거를 유지하고 실행 대상에 대해 이를 평가합니다.

`target_has_feature(feature: Text)`는 선택된 CPU 기능 카탈로그를 정확한 이름으로 검사합니다. 비활성화된 이름과 알 수 없는 이름은 `false`를 반환하며, 대상 메타데이터를 사용할 수 없으면 오류입니다. CPU 및 기능 옵션은 쿼리와 네이티브 코드 생성 모두를 지배합니다. 잘못된 CPU 이름과 기능 토글은 거부됩니다.

원자적 저장소 지원은 대상의 실행 모델을 따르며 공유 메모리 스레딩을 약속하지 않습니다. 예를 들어 WebAssembly는 `atomics` CPU 기능 없이도 단일 스레드 모델에서 원자적 저장소 연산을 지원할 수 있습니다. 이 구분이 중요할 때는 기능 쿼리를 사용하십시오. 이러한 함수는 지원되는 `@cfg` 술어를 확장하지 않습니다. 독립 실행형 VBC 임베더는 대상 기능을 명시적으로 제공해야 하며, 누락된 기능이 추측된 답으로 대체되는 일은 없습니다.

---

## SIMD {#simd}

레인 수준 프리미티브(`core/intrinsics/simd.vr`)입니다. 상위 수준 API는 [`simd`](/ko/docs/stdlib/simd)에 있습니다.

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// 수평 축약(Horizontal reductions)
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// 원소별 산술 연산
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// 비교 및 마스크 선택
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// 비트 및 시프트 연산
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## 텐서 {#tensor}

**불투명 핸들**(표면상 `Int`)에 대한 런타임 텐서 연산입니다. `math.tensor`와 자동 미분 스택의 기반이 됩니다. 인터프리터는 CPU 커널(`crates/verum_vbc/src/interpreter/tensor.rs`; SVD/QR/eig/einsum/conv2d 포함)을 실행하며, Tier 1은 C/C++ 심 없이 LLVM IR로 직접 로어링됩니다.

**와이어 계약 및 하위 opcode 인코딩.** 모든 텐서 내장 함수는 `[dst][mode?][arg-registers…]` 피연산자와 함께 `Opcode::TensorExtended`(`0xFC`)를 방출합니다. 모든 값은 인라인 즉시값이 아니라 레지스터로 전달되며, 명령어 스트림을 전진시키는 것은 arm의 읽기가 아니라 피연산자 바이트 엔벨로프(envelope)입니다. 이는 이미터, 인터프리터 arm, AOT 로어링이 공유하는 단일 권위입니다. `TensorSubOpcode` 내에서:

- `TensorSubOpcode::BatchNorm`에는 하위 opcode **`0xB9`**가 할당되어 있습니다.
- 하위 opcode 바이트 **`0xFF`**는 확장된 `TensorExtSubOpcode` 이스케이프 엔벨로프(`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`)를 위한 `TENSOR_EXT_ESCAPE_SUB_OP`로 영구 예약되어 있습니다. `TensorSubOpcode::from_byte(0xFF)`는 영구적으로 `None`이므로 `BatchNorm` 피연산자가 이스케이프 엔벨로프와 충돌하지 않습니다.

### 원소 dtype(`DTYPE_*` 상수) {#element-dtypes-dtype-constants}

`tensor_new` / `tensor_fill` / `tensor_from_slice` / `tensor_cast`에 이를 전달하십시오. 이는 런타임 `DType` 바이트 인코딩을 그대로 반영합니다.

| 상수 | Id | | 상수 | Id |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

읽기(`tensor_get_scalar → Float`)와 쓰기(`tensor_set_scalar`, 채우기, `from_slice` 복사)는 F32 및 정수 텐서를 포함하여 양방향으로 **dtype 변환**을 수행합니다. 네이티브 텐서 할당, 슬라이스 초기화 및 할당 해제(`verum_tensor_free`)는 할당 폭과 할당 해제 폭이 항상 일치하도록 텐서 헤더에 저장된 `u8` `dtype`으로부터 백킹 버퍼 바이트 크기를 계산합니다(`DTYPE_COMPLEX128`은 원소당 `16`바이트, 스칼라 dtype은 원소당 `8`바이트).

### op-code 표 {#op-code-tables}

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`: 0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod · 6 min · 7 max.
`tensor_cmp`: 0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge (Bool 텐서).
`tensor_reduce`: 0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** · 5 var (axis &lt; 0이면 전체 축약).
`tensor_cumulative`: 0 sum · 1 prod · 2 max · 3 min.

바이트 값은 VBC 명령어 정의의 `TensorUnaryOp`, `TensorBinaryOp`, `TensorReduceOp`, `CompareOp`에 의해 정의됩니다.

### 그룹별 표면 {#surface-by-group}

```verum
// 생성                            // 팩토리
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// 형상                            // 인덱싱
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // 핸들 List
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // 핸들 List
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// 원소별 연산                     // 선형 대수
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// 축약                            // 정규화
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // 레인별
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // 안정적 LSE
tensor_argmax(t, axis)  // → I64 인덱스 텐서 (axis<0 ⇒ 평탄 전역)
tensor_topk(t, k, axis) // → 값 텐서, 내림차순 정렬
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// 합성곱(valid 패딩, 스트라이드 1)
tensor_conv(input, kernel)     // 1-D 피연산자는 NCHW로 자동 래핑
tensor_conv2d(input, kernel)   // NCHW 입력, OIHW 커널

// 고급
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### 단일 출력 계약 {#single-output-contracts}

`.vr` 표면은 하나의 핸들만 반환하므로 각 분해는 문서화된 **주 인자(primary factor)**를 반환합니다: `tensor_qr → Q`, `tensor_svd → 특잇값`, `tensor_lu → U`, `tensor_eig`/`tensor_eigh → 고윳값`, `tensor_topk → 값`, `tensor_split → handle`(분할 리스트에 대한 핸들을 반환). 다중 인자 반환 튜플은 이 원시 핸들 표면을 통해 노출되지 않으므로, 모든 인자가 필요한 경우 `core.math.linalg` 분해를 사용하십시오.

### 계층 계약 {#tier-contract}

* **인터프리터(Tier 0)** — 전체 표면, CPU 커널; 적합성: `core-tests/intrinsics/tensor`.
* **AOT(Tier 1)** — 핵심 그룹(`new`/`fill`/`from_slice`/원소 접근/`binop`/`unop`/`matmul`/`reduce`/`reshape`/`transpose`/`softmax`/`clone`)은 네이티브 IR 본문으로 로어링됩니다. 그 밖의 모든 연산은 정의되지 않은 extern이 아니라 지원되지 않는 연산 이름을 알리는 런타임 트랩으로 로어링되므로, 지원되지 않는 연산은 링크 시점이 아니라 호출 지점에서 실패합니다. 축을 존중하는 reduce 및 softmax는 Tier 1 로어링이 없는 연산에 포함됩니다.

### 알려진 제한 사항 {#open-defects}

| 제한 사항 | 사용자에게 미치는 영향 |
|---|---|
| 행 타일과 행렬 간의 브로드캐스팅이 아무것도 반환하지 않음 | 연산 전에 피연산자를 명시적으로 확장하십시오. |
| `det`와 `trace`가 잘못된 값 채널을 통해 응답함 | 결과를 사용할 수 없으므로, 대신 분해를 통해 계산하십시오. |
| AOT 컴파일 시 축약(reduce)과 softmax가 `axis`를 무시함 | 전체에 대해 축약을 수행합니다. 인터프리터에서는 `axis`가 반영됩니다. |
| 텐서에 자동 회수와 `Display` 포맷팅이 없음 | 네이티브 텐서는 할당과 `verum_tensor_free`를 위해 내부 `dtype`/형상 헤더 메타데이터를 저장하지만, 긴 루프 전반에 걸쳐 텐서가 자동으로 회수되지 않으며 f-문자열 안에서는 원시 핸들로 렌더링됩니다. |
| 원소 접근이 뷰의 스트라이드를 무시함 | 뷰 대신 기본 텐서를 통해 읽으십시오. |

---

## GPU {#gpu}

`math.gpu`와 `@kernel`에서 사용하는 저수준 오케스트레이션 내장 함수(`core/intrinsics/gpu.vr`)입니다. 이 원시 계층의 모든 함수는 제네릭이 아니며 불투명 `Int` 핸들/상태 코드를 주고받습니다:

```verum
// 디바이스 관리
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// 할당
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// 전송
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// 스트림 및 이벤트
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// 커널 실행 (6개 인자: kernel_id, grid, block, shared_mem, stream, args)
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// 그래프 API(캡처 + 재생)
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// 열거
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// 프로파일링
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## 런타임 {#runtime}

활성 런타임 기능을 뒷받침하는 `core/intrinsics/runtime/` 아래의 런타임 계층 내장 함수입니다. 구성된 변형은 [`runtime`](/ko/docs/stdlib/runtime)을 참조하십시오.

### 비동기(`runtime/async_ops.vr`) {#async-runtime-asyncops-vr}

이 모듈은 원시 런타임 ABI를 선언합니다. 불투명 핸들은 `Future`를 구현하지 않으며, 선언만으로 백엔드 지원이 성립하지 않습니다.

타입 지정 원샷 폴링(one-shot polling) 함수는 `core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`입니다. 이 함수는 호출자의 `&mut Context`로 선택된 `Future.poll` 구현을 한 번 호출하여 `Poll.Ready(value)`에는 `Some(value)`를, `Poll.Pending`에는 `None`을 반환합니다. 대기 중인 future는 이후 알림을 위해 전달된 waker를 복제할 수 있으며, 준비된 값은 future나 컨텍스트가 제공한 모든 참조 수명을 보존합니다. 이 함수는 실행기를 구동하지 않습니다.

원시 `@intrinsic("future_poll_sync")` 및 `@intrinsic("exec_with_recovery")` 연산에는 구현이 없습니다. 이러한 선언에 대한 호출은 VM에 의해 거부되며, AOT 로어링은 도달 가능한 지원되지 않는 선언을 거부합니다. 이러한 원시 연산으로부터 대기 결과나 성공적인 복구를 추론해서는 안 됩니다. 폴링에는 타입 지정 Future 인터페이스를 사용하십시오. 복구 API에는 별도의 구현과 검증이 필요합니다.

`core.intrinsics`에서 재내보내기되는 그 밖의 원시 선언에는
`spawn_with_env`, `executor_spawn`, `executor_block_on`, `default_executor`,
`default_io_driver`, `global_allocator`, `middleware_chain_empty`,
`single_thread_block_on`, `async_sleep_ms`, `async_sleep_ns`,
`spawn_supervised`, `supervisor_log_escalation`, `supervisor_set_parent`가
포함되며, `RecoveryError`(`RawRecoveryError`에서 재내보내기)와 불투명 핸들
래퍼 `RawJoinHandleOpaque`, `RawExecutorHandle`, `RawFutureHandle`,
`RawSupervisorHandleOpaque`, `RawChildSpecOpaque`, `RawExecutionEnvOpaque`,
`RawRecoveryContextOpaque`, `RawCircuitBreakerOpaque`, `RawIODriverHandle`,
`RawMiddlewareChainOpaque`, `RawSingleThreadExecutorOpaque`도 함께 제공됩니다.
타입 지정 API와 그 제한 사항은 [비동기](/ko/docs/stdlib/async) 및
[런타임](/ko/docs/stdlib/runtime)을 참조하십시오.

### TLS(`runtime/tls.vr`) {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### 시스템 콜(`runtime/syscall.vr`) {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### 시간(`runtime/time.vr`) {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()`는 런타임에 실행 호스트를 쿼리합니다. AOT 로어링은 Linux와 macOS용 구현을 제공하며 지원되지 않는 대상은 거부됩니다. 운영 체제 쿼리 실패는 임의로 만든 프로세서 개수가 아니라 오류로 보고됩니다.

### 원시 메모리(`runtime/mem_raw.vr`) {#raw-memory-runtime-memraw-vr}

원시 주소(`Int` 포인터) 메모리 연산으로, `core/intrinsics/memory.vr`의 타입 지정 포인터 아래에 있는 바이트 단위 계층입니다. 주소는 일반 정수(`cbgr_allocate` 또는 FFI에서 획득)이며, 모든 오프셋은 바이트 단위입니다.

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // 비중첩 (@intrinsic("memcpy"))
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // 중첩 안전 (@intrinsic("memmove"))
memset_addr(dst: Int, value: Int, n: Int) -> Int    // value % 256으로 채움 (@intrinsic("memset"))
memzero(dst: Int, n: Int) -> Int                    // memset_addr(dst, 0, n) 래퍼
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0 (@intrinsic("memcmp"))

strlen(s: Int) -> Int                               // 첫 번째 NUL까지
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

`memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`의 `_addr` 접미사는 이 `Int` 주소 함수들을 `core.intrinsics.memory`의 타입 지정 포인터 선언인 `memcpy`, `memmove`, `memset`, `memcmp`와 구분합니다.

### OS 시스템 콜(`runtime/os.vr`) {#os-syscalls-runtime-os-vr}

`core.sys`, `core.io`, `core.net` 및 `core.base.panic`을 뒷받침하는 중앙 집중식 커널 경계 내장 함수입니다. 선언은 `__*_raw` 명명 규칙을 유지하며, Tier 0은 VBC 런타임 핸들러를 통해 디스패치하고 Tier 1은 대상 트리플(target-triple) LLVM IR(Linux에서는 `syscall`/`svc #0`, macOS에서는 `libSystem`, Windows에서는 `kernel32`/`ntdll`)을 방출합니다.

| 그룹 | 함수 |
|---|---|
| **파일 I/O** | `__file_open_raw(path, flags, mode)`, `__file_close_raw(fd)`, `__file_read_raw(fd, buf, len)`, `__file_write_raw(fd, buf, len)`, `__file_seek_raw(fd, offset, whence)`, `__file_size_raw(fd)`, `__file_delete_raw(path)`, `__mkdir_raw(path, mode)`, `__file_read_to_string_raw(path)`, `__file_write_string_raw(path, content)`, `__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`, `__tcp_listen_raw`, `__tcp_listen_v2_raw(host, port, backlog, flags)` (`TCP_LISTEN_FLAG_REUSEPORT = 1`), `__tcp_local_port_raw`, `__tcp_accept_raw`, `__tcp_send_raw`, `__tcp_recv_raw`, `__tcp_close_raw`, `__udp_bind_raw`, `__udp_send_raw`, `__udp_recv_raw`, `__udp_close_raw` |
| **리액터 타임아웃 I/O** | `__io_wait_readable_raw(fd, timeout_ms)`, `__io_wait_writable_raw(fd, timeout_ms)`, `__tcp_accept_timeout_raw`, `__tcp_send_timeout_raw`, `__tcp_recv_timeout_raw`, `__tcp_connect_timeout_raw`, `__udp_recv_timeout_raw` (상태: `>0` 진행, `0` 비어 있음/없음, `-1` EOF, `-2` 타임아웃, `-3` 리액터 오류, `-4` I/O 오류) |
| **시간 및 원시 할당** | `__time_monotonic_nanos_raw`, `__time_sleep_nanos_raw`, `__time_now_ms_raw`, `__alloc_raw(size, align)`, `__alloc_zeroed_raw(size, align)`, `__dealloc_raw(ptr, size, align)` |
| **프로세스 및 환경** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`, `__process_wait_raw(pid)`, `__fd_read_all_raw(fd)`, `__fd_close_raw(fd)`, `__ptr_read_i64(ptr, index)`, `__ptr_free(ptr)`, `__args_count_raw()`, `__arg_bytes_raw(index) -> &[Byte]`, `__environment_bytes_raw() -> List<Byte>` |
| **컨텍스트, defer 및 동기화** | `__ctx_get_raw`, `__ctx_provide_raw`, `__ctx_end_raw`, `__defer_push_raw`, `__defer_pop_raw`, `__defer_run_to_raw`, `__defer_depth_raw`, `__mutex_{new,lock,unlock,trylock}_raw`, `__cond_{new,wait,timedwait,signal,broadcast}_raw`, `__gen_close_raw` |
| **표준 오류 및 종료** | `write_stderr(s: &Text)` (`@intrinsic("verum.io.write_stderr")`), `exit_process(code: Int) -> !` (`@intrinsic("verum.process.exit")`) |

### I/O 엔진 및 소켓(`runtime/io.vr`) {#i-o-engine-and-sockets-runtime-io-vr}

`core.io.engine`(Linux의 `epoll`, macOS의 `kqueue`, Windows의 IOCP + WinSock)을 뒷받침하는 저수준 준비 상태 멀티플렉서 및 소켓 옵션 내장 함수입니다:

```verum
// 준비 상태 멀티플렉서
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// 소켓 옵션
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// 엔진 매개 비동기 소켓 I/O
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### 임베디드 스크립팅(`runtime/scripting.vr`) {#embedded-scripting-runtime-scripting-vr}

인체공학적인 [`core.script`](/ko/docs/stdlib/script) API 아래에 위치한 호스트-스크립트 VBC 인터프리터 바인딩입니다. 애플리케이션 코드에서는 `core.script`를 우선 사용하고, 이 내장 함수들은 사용자 정의 호스트 바인딩을 구축할 때만 사용하십시오. 소스 컴파일에는 설치된 컴파일러 훅(CLI와 REPL에서 사용 가능)이 필요하며, 컴파일러 훅이 제거된 AOT 바이너리는 오류 종류 `4`(`compiler-unavailable`)를 보고합니다.

| 그룹 | 타입 / 함수 |
|---|---|
| **불투명 핸들** | `RawScriptEngine` (`(Int)`), `RawScriptOutcome` (`(*const Byte)`), `RawScriptSession` (`(*const Byte)`), `RawScriptWorld` (`(*const Byte)`) |
| **엔진 및 샌드박스** | `script_engine_new()`, `script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`, `script_engine_free(engine)` |
| **평가 및 링크된 세션** | `script_engine_eval(engine, source)`, `script_engine_call(engine, source, fn_name)`, `script_engine_call_args<T>(engine, source, fn_name, args)`, `script_engine_link2(engine, a, b)`, `script_engine_link(engine, sources)`, `script_session_call(session, fn_name)`, `script_session_free(session)`, `script_engine_stdout`, `script_engine_last_error`, `script_engine_last_error_kind` (`0` 없음, `1` 컴파일, `2` 런타임, `3` 진입점 미발견, `4` 컴파일러 불가, `5` 내부 오류) |
| **결과 검사** | `script_outcome_is_ok`, `script_outcome_kind` (`0` Nil, `1` Bool, `2` Int, `3` Float, `4` Text, `5` List, `6` Map, `7` 불투명), `script_outcome_as_{int,float,bool,text}`, `script_outcome_error`, `script_outcome_stdout`, `script_outcome_free` |
| **컬렉션 마샬링** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`, `script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **전역 변수 및 콜백** | 호스트 측: `script_engine_set_global_{int,text,bool,float,value}`, `script_engine_register(engine, name, f: fn(Int) -> Int)`. 스크립트 측: `script_global_{kind,int,text,bool,float,list,map}`, `script_host_call_int(name, arg)` |
| **공유 월드** | `script_world_new()`, `script_world_eval(world, source)`, `script_world_free(world)`, `script_set_{int,text,bool,float,list,map}` |

### 동기화(`runtime/sync.vr`) {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// 원시 WaitGroup 프리미티브:
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR(`runtime/cbgr.vr`) {#cbgr-runtime-cbgr-vr}

```verum
// 검증 — 트랩 미발생(판정 결과를 반환; ChkRef 방식 트랩은
// 이 API가 아니라 역참조 지점 검사임)
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// 공개 할당 브리지 — 32바이트 AllocationHeader 모델
// (size@0, align@4, generation@8, epoch@12, flags@20) 위의 사용자 포인터 API.
// 양쪽 계층은 동일한 레이아웃을 공유함: AOT는 verum_cbgr_* 런타임을 통해,
// 인터프리터는 비트 단위로 동일한 구현을 통해 동작함.
// 정렬은 최대 32(2의 거듭제곱)까지 준수됨; 0 = 실패.
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // 0에서는 no-op
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // min(old,new) 보존

// 추가 런타임 수명 주기 및 검사 프리미티브:
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### 텍스트(`runtime/text.vr`) {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

복사본은 자체 UTF-8 바이트를 소유하며 내장된 NUL을 보존합니다. 길이는 바이트 수를 셉니다. 두 연산 모두 런타임에 생성된 값을 포함하여 대여된 텍스트를 허용합니다.

| 연산 | 결과 |
| --- | --- |
| `text_capacity(&Text)` | 사용 가능한 저장소 용량(바이트) |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | 원시 바이트 뷰 및 소유 저장소 수명 주기 도우미 |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` 및 `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | 소유된 `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | 바이트 슬라이스에 대한 `Char` 및 `(Char, Int)` |
| `char_encode_utf8(ch, buf)` | 가변 바이트 슬라이스에 기록된 UTF-8 바이트 수 |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | 유니코드 문자 분류 술어 (`Char -> Bool`) |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | 대소문자 매핑, 디버그 이스케이프 및 유니코드 일반 범주 조회 |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | 텍스트 메시지 런타임 패닉 및 디버그 단언 훅 |


### 실행 계층(`runtime/tier.vr`) {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // VBC 인터프리터(Tier 0)에서 true; AOT에서 false
get_tier() -> UInt8             // 0 = VBC 인터프리터, 3 = LLVM AOT
tier_promote(func_id: UInt32)   // 계층 승격 힌트
```

`get_tier()`는 VBC/AOT 실행 계층(`0`은 VBC 인터프리터, `3`은 LLVM AOT)을 보고합니다. Verum은 JIT 없이 VBC 인터프리터 또는 네이티브 AOT로 컴파일합니다. CBGR(권한 기반 세대 참조) 참조 안전성 계층(`ExecutionTier`)은 `core.runtime.env`에 정의된 별도의 타입입니다.

---

## 저수준(Ring 1, `@llvm_only`) {#low-level}

`core.intrinsics.lowlevel`은 하드웨어 감지가 `core.sys`와 상호작용하기 때문에(예: `lowlevel.aarch64`가 `core.sys.linux.auxv`를 검사함) Ring 0이 아닌 **Ring 1(`platform`)**에 위치합니다. `x86_64`, `aarch64`, `kernel`의 아키텍처별 내장 함수는 `@llvm_only`이며 VBC 인터프리터에서는 사용할 수 없고, `lowlevel.mmio`의 volatile 레지스터 프리미티브는 양쪽 계층에서 지원됩니다.

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| 항목 | 시그니처 / 타입 | 설명 |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | 이식 가능한 대상 CPU 기능 스냅샷입니다. |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | 대상의 최대 SIMD 레지스터 폭(비트 단위)입니다. |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | 대상의 권장 SIMD 레지스터 폭(비트 단위)입니다. |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

베어메탈 드라이버(`core.sys.mmio`)와 저수준 동기화 간에 공유되는 volatile 메모리 매핑 I/O(MMIO) 레지스터 접근 및 메모리 배리어입니다. 인터프리터와 네이티브 AOT 모두 레지스터 폭의 volatile 접근을 방출합니다(포인터는 살아 있고 자연 정렬된 저장소를 가리켜야 합니다).

```verum
// Volatile 레지스터 로드 및 스토어
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// 메모리 배리어 (BarrierKind는 core.sys.mmio에서 재내보내기됨)
public type BarrierKind is
    | Compiler    // 컴파일러 재배치만 방지
    | Acquire     // 로드 배리어
    | Release     // 스토어 배리어
    | AcqRel      // Acquire + Release
    | SeqCst;     // 완전 순차 일관성

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // 데이터 동기화 배리어

@intrinsic("isb")
public fn isb();   // 명령어 동기화 배리어
```

호스트 대상(인터프리터 및 AOT)에서 `barrier(kind)`는 현재 no-op 래퍼인 반면, `volatile_load_acquire` / `volatile_store_release` 및 원자적 내장 함수는 명시적인 순서 지정 의미론을 전달합니다. 커널 및 임베디드 빌드에서는 `volatile_*`를 `dsb()` 및 `isb()`와 함께 사용합니다.


### `lowlevel/x86_64.vr` (x86_64 전용) {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// 비트 조작
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// 암호화
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// 특권 및 커널 제어
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// 타이밍 / 직렬화
rdtsc / rdtscp / mfence / lfence / sfence / pause

// 포트 I/O
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr` (aarch64 전용) {#lowlevel-aarch64-vr-aarch64-only}

```verum
// 앞서 축약된 항목을 포함해 모든 기능 필드는 `has_` 접두사를 가지며,
// `sve_width`만 UInt32입니다.
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // 이식 가능 별칭
cpu_features() -> Aarch64CpuFeatures

// NEON 부동 소수점
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON 정수
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// 내적(Dot-product, 누적: acc + dot(a, b))
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// 암호화
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE 원자적 연산
ldadd_i64 / swp_i64 / cas_i64

// 시스템 레지스터 및 예외
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// 메모리 배리어
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// 캐시 및 TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// 힌트
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// 시작 엔트리
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// 인터럽트 프롤로그 / 에필로그 및 인터럽트 제어
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## 상호 참조 {#cross-references}

- **[simd](/ko/docs/stdlib/simd)** — SIMD 내장 함수를 감싸는 상위 수준 래퍼.
- **[math](/ko/docs/stdlib/math)** — 이러한 내장 함수 위에 구축된 libm, 텐서, GPU 계층.
- **[mem](/ko/docs/stdlib/mem)** — CBGR(권한 기반 세대 참조)는 원자적 연산과 메모리 내장 함수를 사용합니다.
- **[sys](/ko/docs/stdlib/sys)** — 시스템 콜 내장 함수가 플랫폼 연산을 구동합니다.
- **[언어 → 어트리뷰트](/ko/docs/language/attributes)** — `@llvm_only`, `@intrinsic`, `@target_feature`.
