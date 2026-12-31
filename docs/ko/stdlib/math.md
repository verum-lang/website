---
sidebar_position: 1
title: "수학"
description: "계층형 수학 스택 — libm, 선형대수, 미적분, 텐서, 자동 미분, 신경망(NN), SSM, 에이전트, 순수 수학."
status: partial
status_detail: "core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata}에 대한 인터프리터 적합성 테스트가 통과(complete)했으며, 과학 계산(advanced, autodiff, checked, complex, internal, tensor 포함), 신경망/SSM/에이전트, 순수 수학 및 ∞-토포스(absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) 및 기초 프레임워크 하위 트리(arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct)는 partial 인터프리터 커버리지를 가집니다. 네이티브 AOT 동등성은 별도로 추적됩니다."
locale: "ko"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/ko/docs/stdlib/math"
---

# `core.math` — 수학 {#core-math-mathematics}

`core.math`는 Verum의 계층형 수학 라이브러리로, 10개 계층의 과학 계산 스택과
순수 수학, ∞-토포스(∞-topos), 기초 프레임워크 분기를 함께 제공합니다.
libm에 의존하지 않으며(libm-free), 모든 스칼라, 초월 함수 및 선형대수 루틴은
CPU 인트린직 위에서 순수 Verum으로 구현됩니다.

- **링 계층** (`core/rings.toml`):
  - **Ring 2 (`data`)**: 핵심 수학 스택(`core.math` 및
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: 런타임 및 벡터 브리징 하위 모듈
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: 외부 프레임워크 공리 카탈로그 및
    자기 인식(`core.math.frameworks`, `core.math.foundations`).
- **마운트 경로:** `core.math`는 계층 0–7에서 자주 쓰이는 항목을 다시
  내보내며, 개별 하위 모듈(`core.math.linalg`, `core.math.calculus`,
  `core.math.big_uint`, `core.math.coding`, `core.math.hott`,
  `core.math.frameworks` 등)을 직접 임포트할 수도 있습니다.
- **`core.math`와 대안 중 선택 기준:** 간편한 텐서/학습 도우미가 필요하면
  `core.math.simple`을, 명시적 타일링·버퍼·사용자 정의 CPU 커널이 필요하면
  `core.math.advanced`를, 원시 이식 가능 SIMD 레인이 필요하면 `core.simd`를,
  스칼라 의사난수 또는 암호학적으로 안전한 난수 생성이 필요하면
  `core.random`을 사용하세요.

## `core.math` 도메인 선택하기 {#choosing-a-math-domain}

| 워크로드 | 시작 모듈 | 링 | 대표 진입점 |
|---|---|---|---|
| 스칼라 수학, 정수 산술, 큰 정수, 비트벡터 | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, 유클리드/내림/올림 나눗셈 |
| 벡터, 행렬, 분해, 수치 미적분 | `linalg`, `calculus`, `complex` | Ring 2 | 행렬 연산, 전치, 수치 적분/미분 |
| 텐서, 자동 미분, 신경망, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, 정방향/역방향 자동 미분, 레이어 |
| 분산 집합 통신 및 벡터 PRNG | `distributed`, `random_vec` | Ring 3 | 집합 통신 메타데이터, 분할 가능 벡터 RNG |
| 순수 수학, HoTT/입방(cubical), ∞-토포스 및 프레임워크 공리 | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | 경로(path), 올뭉치(fibration), 인식론적 이론, OWL 2 FS |

## 빠른 시작 {#quick-start}

필요한 하위 모듈을 직접 마운트할 수 있습니다. 아래 예시는 유클리드/내림 나눗셈과 정수론 연산을 위해 `core.math.integers`를 사용합니다:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## 모듈 상태 {#module-status}

감사된 각 `core.math.*` 모듈은 [공통 상태 규약](./status-convention.md#status-keywords)에
따라 `core-tests/math/`에서 적합성을 추적합니다:

| 모듈 | 상태 | 적합성 스위트 |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — `DivMode` 배리언트, 유클리드/내림/올림 나눗셈, GCD/LCM 및 모듈러 산술 |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — `RandomKey` 생성 및 분할 가능한 PRNG 키 연산 |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` 및 에이전트 상태 프리미티브 |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — `BigUint` 임의 정밀도 부호 없는 산술 |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — 고정 너비 비트벡터 생성자 및 연산 |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — 행렬 전치 및 선형대수 데이터 표면 |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — 관측 타입 이론 `OttType` 표면 |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — MSFS 계층화 `Stratum` 배리언트 및 태그 |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — 인터프리터 및 AOT에서의 바이트 스팬, 정수 캐리어, 저장소 소유권, 캐스트, 스트라이드 뷰 및 경계 검사 |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — `exp`, `exp2`, `expm1`, `ln` 및 `log2`에 대한 비트 단위 정확 비교 |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — 정방향/역방향 자동 미분 부분집합 |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — 집합 통신 타입 및 메타데이터 |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — 인터프리터 및 AOT에서의 부호 있는 극값, 동점 처리 및 크기 |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` 및 검사/포화 `Int64` 연산 |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — 유한 범주, 대상, 사상 및 합성 조회 |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — 미분 가능 캐리어, GPU 디스크립터, 신경망 `Module` 프로토콜, RAG/가드레일/SSM 프리미티브 및 벡터 PRNG |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | 대수/위상/해석 구조, HoTT/입방 경로, 응집 양상, 칸 확장, 데이 합성곱, 양자 논리 밀도 행렬, 단체/모델/∞-범주/∞-토포스 프로토콜, Giry 시그마 대수, 합성 미분 기하학 및 인식론적/Diakrisis/MSFS 캐리어 증인(witness)을 다루는 [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math)의 순수 수학, ∞-토포스 및 범주론 스위트 |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | 파국 분류, 인식론적 태그, OWL 2 FS 정렬(sort)/개수, 표준 프레임워크 레지스트리 유일성 및 범주적/기하학적 증인 프로토콜을 다루는 [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks)의 프레임워크 공리 캐리어 스위트 |

## 계층 개요 {#layer-overview}

`core/math/`의 평탄한(flat) 하위 모듈들은 단일 `.vr` 파일이며(후행 `/` 없음),
`frameworks/`, `foundations/`, `rich_s/`, `s_definable/`만 하위 디렉터리입니다.

```text
계층 9  에이전트, 가드레일 & RAG               agent  guardrails  rag
계층 8  상태 공간 모델 & 분산 처리             ssm  distributed (Ring 3)
계층 7  신경망                                 nn
계층 6  자동 미분                              differentiable  autodiff
계층 5  GPU / 가속기                           gpu
계층 4  텐서 시스템                            tensor
계층 3  수치해석 & 벡터 난수                   calculus  random_vec (Ring 3)  (스칼라 PRNG: core.random.deterministic)
계층 2  선형대수 (BLAS 스타일)                 linalg
계층 1  스칼라 수학                            constants  elementary  hyperbolic  special
계층 0  기초                                   ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**순수 수학:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**∞-토포스 기초:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**기초 및 프레임워크 패키지:** 하위 디렉터리 `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, 그리고 최상위 Diakrisis 및
MSFS 모듈(`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**기타:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## 계층 0 — 기초 {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

분해 함수는 세 개의 공개 필드를 가진 레코드를 반환합니다. `sign`은
부호 비트가 음수일 때 `true`입니다. `exponent`는 부호 없는 바이어스된
지수 필드입니다. `mantissa`는 저장된 소수부(fraction) 비트를 담습니다.
이에 대응하는 합성 함수는 아래 표에 표시된 레코드 타입을 받습니다.

| 형식 | 분해 | 레코드 | 합성 |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify`와 `classify_f32`는 0, 비정규(subnormal), 정규(normal),
무한대 및 NaN 값을 구분합니다. 이 모듈은 또한 해당 서술어(predicate)들과
`signbit`, `copysign`을 제공합니다. binary64의 경우 `next_up`과
`next_down`은 선택한 방향으로 인접한 표현 가능 값을 반환합니다.
`ulp_distance`는 표현 가능한 단계 수를 세며, 부호가 있는 두 0을 서로
같은 것으로 취급하고, 두 입력 중 하나라도 NaN이면 `UInt64.MAX`를
반환합니다.

인트린직 `core.intrinsics.conversion.f64_from_bits`는 `UInt64`를
binary64로 재해석합니다. 네이티브 비트캐스트와 직렬화된 부동소수점 상수는
NaN 페이로드를 포함한 64비트 전체를 보존합니다.

인터프리터 레지스터는 모든 유한 값, 무한대 및 시그널링 NaN(signalling NaN)을
보존합니다. 조용한 NaN(quiet NaN)의 경우 부호와 하위 48개의 소수부 비트는
항상 유지됩니다. 상위 세 개의 페이로드 비트(소수부 비트 50~48)에 따라
어떤 조용한 NaN이 정확히 들어맞는지 결정됩니다. 양수 조용한 NaN은
이 비트들이 0일 때 들어맞습니다. 음수 조용한 NaN은 값이 0부터 6까지일 때
들어맞습니다. 나머지 두 경우 중 하나에서는 명시적 비트캐스트나 부동소수점
상수 로드가 레지스터 한계를 보고합니다. 산술 결과, 스크립트나 외부 호출에서
가져온 부동소수점 수, 그리고 패킹된 저장소에서 읽은 부동소수점 수는
`f64_to_bits`가 값을 관찰할 때 이미 이 세 비트가 지워져 있을 수 있습니다.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

이 모듈은 `sqrt(x: Float) -> Float`와
`sqrtf(x: Float32) -> Float32`를 내보냅니다. 두 함수 모두 0의 부호를
보존합니다. 양의 무한대에 대해서는 양의 무한대를 반환하고, 음의 비영(nonzero)
입력에 대해서는 NaN을 반환합니다. 인터프리터와 네이티브 코드는 선언된
정밀도로 제곱근을 계산합니다.

`hypot(x, y)`와 `hypotf(x, y)`는 2차원 벡터의 길이를 계산합니다. 두 성분
중 하나라도 무한대이면 다른 성분이 NaN이더라도 결과는 양의 무한대입니다.
두 성분이 모두 0이면 양의 0을 반환합니다.

`cbrt(x)`와 `cbrtf(x)`는 실수 세제곱근을 계산합니다. 0과 무한대의 부호를
보존하며 음의 유한 입력도 허용합니다.

이 네 함수는 정수 유효숫자(significand) 위에서 동작하며 가장 가까운
표현 가능 결과로 한 번 반올림하되, 동률일 때는 짝수 유효숫자를 선택합니다.
`f`로 끝나는 이름은 `Float32`를 받아 `Float32`를 반환합니다. 나머지 둘은
`Float`(binary64)을 사용합니다.

자연 지수 함수 `exp(x)`는 *e*의 *x*제곱을 계산합니다. 밑이 2인 지수
함수 `exp2(x)`는 2의 *x*제곱을 계산합니다. 둘 다 binary64를 사용합니다.
이에 대응하는 binary32 함수는 `expf(x)`와 `exp2f(x)`입니다. 네 함수
모두 0의 부호에 관계없이 1을 반환하고, 음의 무한대에 대해서는 0을, 양의
무한대에 대해서는 양의 무한대를 반환합니다. NaN 입력은 NaN을 생성합니다.

*e*의 *x*제곱 빼기 1을 계산하려면 `expm1(x)`를, binary32에서는
`expm1f(x)`를 사용합니다. 이 함수들은 반올림하기 전에 1을 뺍니다. 이를
통해 지수를 먼저 반올림하면 정확히 1이 될 수 있는 0 근처의 작은 결과들을
보존합니다. 두 함수 모두 0의 부호를 보존합니다. 음의 무한대는 −1로, 양의
무한대는 양의 무한대로, NaN은 NaN으로 매핑됩니다.

구현에서는 정수 산술을 사용하여 결과를 구간으로 감쌉니다(bound). 자연
지수 함수의 경우 먼저 ln(2)의 배수를 뺀 뒤의 나머지를 구간으로 감쌉니다.
비정규 결과를 포함해 양 끝점이 같은 값으로 반올림될 때까지 정밀도를
높입니다. 양 끝점이 일치하기 전에 정밀도 예산이 소진되면 연산은 패닉합니다.

나머지 삼각함수(`sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`),
쌍곡선 함수(`sinh`, `cosh`, `tanh`), 로그 함수(`ln`, `log2`, `log10`,
`ln1p`) 및 거듭제곱 함수(`pow`)와 이들의 binary32 `*f` 대응 함수들 역시
등록된 `sqrt_f64`/`sqrt_f32` 및 `f{32,64}_{to,from}_bits` 인트린직만을
기반으로 한 적응형 고정소수점 구간 포위(enclosure)를 사용하여
`core/math/ieee754_deterministic.vr`에 순수 Verum으로 구현되어 있습니다.
엄격한 비트 단위 정확 반올림 없이 더 빠른 범용 초월 함수가 필요한 경우
`core.math.libm` 또는 `core.math.elementary`를 참조하세요.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory에서 mod_pow 제공
```

`gcd`, `gcd_binary`, `lcm`은 음이 아닌 부호 있는 정수를 반환합니다.
결과가 `Int.MAX`를 초과하면 패닉합니다. 검사형(checked) 형태인
`try_gcd`와 `try_lcm`은 `Maybe<Int>`를 반환합니다. 예를 들어
`try_gcd(Int.MIN, -12)`는 `Some(4)`를 반환하고, `lcm(0, Int.MIN)`은
0을 반환합니다.

`gcd_magnitude(a, b)`는 정확한 약수를 `UInt64`로 반환합니다. 이 함수는
`core.math.number_theory.gcd`로도 제공됩니다. `(Int.MIN, 0)`의 경우
약수는 9223372036854775808입니다. `UInt64` 결과로 최소공배수를
계산하려면 `try_lcm_magnitude(a, b)`를 사용하세요. 곱이 `UInt64.MAX`를
초과하면 `None`을 반환합니다.

`core.math.number_theory.prime_factors`는 크기(magnitude)를 소인수분해하고
각 소수를 중복도(multiplicity)만큼 반복합니다. `Int.MIN`에 대해서는 2를
63개 반환합니다. `IntFraction.try_new(p, q)`는 부호 있는 범위를 검사하기
전에 두 성분을 기약분수로 약분합니다. 분모가 0이거나, 양수 분모를 가지면서
두 성분 모두 `Int` 범위에 들어가는 기약분수를 만들 수 없는 경우 `None`을
반환합니다.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

오버플로 안전 산술 래퍼입니다(인트린직 위에 얇은 계층을 두되, 불변식을
문서화하기 위해 정제 타입을 사용합니다).

### `math.big_uint` {#math-biguint}

후행 0 림(limb)이 없는 정규화된 리틀 엔디안 `List<UInt32>` 림으로
저장되는 임의 정밀도 부호 없는 정수(`BigUint`)입니다(`BigUint.zero()`는
림이 0개입니다). 고정 64비트 정수로 부족한 공개키 RSA/DH 검증 및 모듈러
산술을 위해 설계되었습니다.

| 항목 | 시그니처 | 의미 |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | 덧셈 및 곱셈 항등원 |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | 64비트 부호 없는 정수로부터 생성 |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | 빅 엔디안 와이어 바이트 디코딩(선행 0 바이트 제거) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | `target_len`까지 0으로 왼쪽 패딩하여 빅 엔디안 인코딩; 음수이거나 `bit_len()`을 담기에 너무 작으면 `Maybe.None` 반환 |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `self`에 림이 없을 때만 `true` |
| `BigUint.bit_len` | `fn(&self) -> Int` | 최상위 설정 비트의 위치(0인 경우 `0`) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | 3방향 비교(`-1`, `0`, `+1`) 및 값 동등 비교 |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | 정확한 부호 없는 덧셈 |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | 언더플로(`a < b`) 시 `Maybe.None` 반환 |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | 교과서적 `O(n · m)` 림 곱셈 |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | 정규화된 밑 `2^32` 나눗셈(Algorithm D); `m.is_zero()`이면 `BigUint.zero()` 반환 |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | `n`비트 왼쪽 논리 시프트 |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | 각 단계에서 `modulus`로 감축하는 오른쪽-왼쪽 이진 제곱-곱셈법 |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="상수 시간(constant-time)이 아님"}
`core.math.big_uint`는 가변 시간 교과서적 곱셈과 분기 의존적 모듈러
거듭제곱을 수행합니다. 공개키 검증 및 공개 지수에는 적합하지만, 민감한
지수를 다루는 비밀키 서명이나 복호화에는 적합하지 않습니다.
:::

### `math.libm` {#math-libm}

위의 비트 수준 기본 연산들 위에 C 라이브러리 의존성 없이 순수 Verum으로
구현된 스칼라 수학 라이브러리(`sin`, `cos`, `exp`, `log`, `pow` 등)입니다.
`core.math.libm.atan`과 `atan2`는 `|x| = 1` 근처에서 짧은 다항식 급수를
사용합니다. 범위 축소(range-reduced)된 `atan`/`atan2`가 필요하면
`core.math.elementary`를, 정확히 반올림된 결과가 필요하면
`core.math.ieee754_deterministic`을 사용하세요.

---

## 계층 1 — 스칼라 수학 {#layer-1-scalar-math}

### 복소수 곱셈 {#complex-multiplication}

`core.math.complex.Complex<T>`는 성분이 `Copy`를 구현하고 덧셈, 뺄셈,
곱셈이 각각 `T`를 반환할 때 `left * right`를 지원합니다. 예를 들어
`Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)`는
`Complex<Int>.new(-7, 22)`와 같습니다.

성분이 `Clone`을 구현하는 경우 `left.product(&right)`는 두 피연산자를
빌려 복제된 성분들을 곱합니다. 성분 타입이 복제 수신자(receiver)로부터
빌려올 수 있다면 피연산자들을 살아 있는 상태로 유지하세요.
`left.scale(&factor)`는 빌린 `T` 타입의 스칼라로 두 성분을 곱합니다.

:::note{title="스칼라 수학 동작 및 정밀도"}

기록된 `core.math.elementary` 대조군(control)은 선택된 함수와 기본값
결과를 구분하기 위해 0이 아닌 입력을 사용합니다:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

모두 올바른 수치입니다. 나머지 편차는 잘못된 피호출자(callee)가 아니라
일반적인 정밀도 차이입니다: `exp`, `expm1`, `log`는 유효숫자 약 9자리
수준에 도달하며, 이는 플랫폼의 libm이 아닌 이 스택의 순수 Verum
구현입니다.

`atan`은 `(−π/2, π/2)` 치역을 보존하고 `|x| = 1` 근처에서 짧은 테일러
급수의 느린 수렴을 피하기 위해 범위 축소(range reduction)를 사용합니다.
기록된 비교 결과는 다음과 같습니다:

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

`[−40, 40]` 구간에서 기록된 최대 오차는 `1.65e-10`입니다. 이는 유계
수치 검증일 뿐 모든 부동소수점 입력에 대한 보장은 아닙니다. `atan2`도
동일한 구현을 사용합니다.

**세 가지 `atan` 구현.** `core.math.elementary.atan` / `atan2`는
범위 축소를 사용하여 약 `1.65e-10`의 정확도를 달성하고(`atan(1.0) ≈ 0.7853981636`),
`core.math.libm.atan` / `atan2`는 `|x| = 1` 근처에서 짧은 테일러 급수를
계산하며(`atan(1.0) ≈ 0.7543`), `core.math.ieee754_deterministic.atan` /
`atan2`는 정확히 반올림된 binary64 결과를 위해 적응형 고정소수점 구간
포위를 사용합니다(`atan(1.0) = 0.7853981633974483`). 단순
`mount core.math.*`는 `core.math.elementary`로 해석되므로, 엄격한 반올림이
중요할 때는 모듈을 명시적으로 지정하세요.

`core.math.elementary.asin`과 `acos`는 `[−1, 1]` 범위의 값을 받아
라디안을 반환합니다. `0.5`에서의 결과는 부동소수점 정밀도 한도 내에서
π/6과 π/3입니다. `1` 근처에서 `acos`는 작은 각도를 직접 계산합니다.
범위를 알 수 없는 입력에 대해서는 `asin_safe`와 `acos_safe`가 NaN 또는
구간 밖의 값에 대해 `None`을 반환합니다.
:::

### `math.constants` {#math-constants}

수학적 정의역을 위한 기본 binary64/binary32 상수 및 정제 타입 별칭입니다:

| 심볼 | 정의 / 값 | 정의역 또는 역할 |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | `Float` 상수 | 원주율, 자연상수, 황금비 상수 (및 `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | `Float` IEEE 754 상수 | Binary64 특수 값 및 한계 (`Float32`용 `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` 포함) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | 열린 구간 `(0, 1)` (`Probability`는 `MathProbability`의 별칭) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | 닫힌 구간 `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | 라디안 단위 주각(principal angle) `[-π, π)` |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | 라디안 단위 음이 아닌 각 `[0, 2π)` |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | 상관계수 `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | 음이 아닌 정수, 양의 정수, 양의 행렬 차원 |

### `math.elementary` {#math-elementary}

```verum
// 삼각함수
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// 지수 및 로그
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// 거듭제곱 및 제곱근
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// 반올림
floor / ceil / round / rint / trunc / fract

// 최소/최대/클램프
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// 융합 연산
fma(a, b, c)                            // 단일 반올림을 사용하는 (a*b + c)
lerp(a, b, t)                            // 선형 보간
inverse_lerp(a, b, x) -> Float           // [a, b]에서 x의 상대 위치
remap(x, lo1, hi1, lo2, hi2) -> Float    // x를 [lo1, hi1]에서 [lo2, hi2]로 재매핑
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// 안전 변형 — Maybe<T> 반환
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

`core.math.elementary`(`exp`, `log`, `sqrt`) 위에 구축된 순수 Verum
쌍곡선 및 역쌍곡선 함수입니다.

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

`core.math.elementary` 위에 구축된 순수 Verum 특수 함수(Lanczos /
Stirling 근사 및 급수 전개)입니다.

---

## 계층 2 — 선형대수 {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)`는 행 우선(row-major) 리스트를
받습니다. 두 차원 모두 음수가 아니어야 하고, 그 곱이 `Int`에 들어가야
하며, 리스트는 그 개수만큼의 원소를 가져야 합니다. 빈 리스트는 0개의 행
또는 0개의 열을 가진 행렬을 나타낼 수 있습니다. `get(row, col)`과
`set(row, col, value)`는 두 좌표 모두 각 축의 범위 내에 있어야 합니다.
범위를 벗어난 좌표는 패닉합니다.

`transpose()`는 행과 열의 개수가 0인 경우를 포함하여 두 개수를 서로
교환합니다. `m`×`k` 행렬과 `k`×`n` 행렬에 대한 `matmul()`은 행 우선
순서의 `m`×`n` 행렬을 반환합니다. `k`가 0이면 모든 출력 항목은 덧셈
항등원이 됩니다. `matvec()`는 각 출력 행에 대해 동일한 규칙을 따릅니다.

`Vector.get(i)`와 `Matrix.get(row, col)`은 원소를 값으로 반환합니다.
둘 다 범위를 벗어난 인덱스에서 패닉합니다. 이들의 `@noescape &self`
수신자(receiver)는 컨테이너의 공유 대여(shared borrow)를 해당 호출로
제한합니다. 반환된 원소에 저장된 참조들은 원래의 수명(lifetime)을
유지합니다.

`Vector.get_ref(i)`와 `Matrix.get_ref(row, col)`은 저장된 원소에 대한
공유 참조를 반환합니다. 둘 다 하한을 포함하여 각 인덱스를 검사합니다.
소유자(owner)를 통해 아핀(affine) 원소를 검사할 때 이 접근자들을
사용하세요. 복사 가능한 원소의 경우 `Vector.get_or(i, default)`는
인덱스가 범위 내에 있으면 원소를, 그렇지 않으면 전달된 기본값을
반환합니다.

두 컨테이너의 `clone()`은 `T: Clone`을 요구하며 원소의 clone 구현을
호출합니다. `Vector.swap(&mut other)`는 길이가 같은 벡터들의 기반
리스트를 교환합니다. `Matrix.swap_rows(i, j)`는 두 행을 제자리(in place)에서
교환합니다. 두 교환 연산 모두 clone 구현이 없는 원소를 지원합니다.

`gemv`는 `Transpose.NoTrans`, `Transpose.Trans`, `Transpose.ConjTrans`를
받습니다. `m`행 `n`열 행렬의 경우 전치 곱셈은 `m`개의 입력 원소를 읽고
`n`개의 출력 원소를 갱신합니다. 형상(shape) 불일치 시 패닉합니다.

`gemm`은 `C = α op(A) op(B) + β C`를 계산합니다. 두 전치 플래그는
원래 행렬, 그 전치 행렬, 또는 복소 켤레 전치 행렬을 독립적으로
선택합니다. 내부 차원이 일치해야 하며, `C`는 결과 행과 열의 개수를
가져야 합니다. 내부 차원이 비어 있으면 이 연산은 `C`를 `β`배로 스케일링합니다.

`trsm`은 왼쪽에서는 `op(A) X = α B`의 해로, 오른쪽에서는 `X op(A) = α B`의
해로 `B`를 덮어씁니다. 삼각(triangle) 플래그는 전치 전 저장된 정사각
행렬 `A`를 설명합니다. `DiagonalType.Unit`은 대각 성분을 1로 취급합니다.

`syrk`는 정사각 출력의 선택된 삼각 부분을 `α A Aᵀ + β C` 또는
`α Aᵀ A + β C`로 갱신합니다. 반대쪽 삼각 부분은 원래 항목을 유지합니다.
이 대칭 곱은 호출자가 `Transpose.ConjTrans`를 전달하더라도 일반 전치를
사용합니다.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>`와 `Matrix<T>`는 런타임 차원을 가집니다. `StaticVector<T, N>`과
`StaticMatrix<T, M, N>`은 양의 차원을 `meta USize` 매개변수로 보유합니다.
`StaticMatrix.from_rows`는 `N`개 원소로 된 정확히 `M`개의 행을 받습니다.
`into_rows()`를 호출하면 행렬을 소비(consume)하고 원래 순서대로 행들을
반환합니다. VBC(Verum 바이트코드) 인터프리터는 이러한 고정 행 추출을
지원합니다. 이를 추출하고 인덱싱하는 프로그램의 네이티브 컴파일은
제어 흐름 전반에 걸쳐 반환된 배열의 저장소를 증명하는 과정에서 중단될
수 있습니다.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// 레벨 1 (벡터 연산)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // 최대 |원소|의 인덱스
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// 레벨 2 (행렬-벡터)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // 삼각 해법
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // 대칭 랭크-1

// 레벨 3 (행렬-행렬)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// 분해
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// 해법기(Solver)
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)`는 각 열에서 크기(magnitude) 기준으로 피벗을 선택합니다.
`T`는 행렬 원소 타입이고 `R`은 그 노름(norm)이 반환하는 실수 타입입니다.
연속적인 우변(right-hand side)들에 대해 동일한 정사각 인수를 사용하려면
`lu_solve`를 사용하세요. 상삼각 인수의 대각선에 정확히 0이 있으면
`lu_solve`가 패닉합니다. `solve<T, R>`은 특이(singular) 정사각 행렬에
대해 `Maybe.None`을 반환합니다. `inverse<T, R>`은 한 번의 LU 분해로
역행렬의 모든 열을 구하며, 특이 행렬에 대해서는 역시 `Maybe.None`을
반환합니다.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)`는 대칭 양의 정부호(symmetric positive definite) 정사각
행렬을 하삼각 부분을 사용하여 분해합니다. 양수가 아닌 피벗이 나오면
`Maybe.None`을 반환합니다. 동일한 행렬로 다른 연립방정식을 풀려면
이 인수를 `cholesky_solve`에 전달하세요.

행 수가 열 수 이상인 실수 행렬에 대해 `qr_solve`는 하우스홀더(Householder)
QR 분해를 사용하여 최소제곱 문제를 풉니다. 열이 완전 계수(full column rank)인
경우 잔차(residual)는 입력 열들과 직교합니다. 삼각 인수의 대각 항목
크기가 기계 엡실론(machine epsilon) 이하이면 `qr_solve`는 해당 해 성분을
0으로 설정합니다.

`m`행 `n`열의 유한 실수 행렬에 대해 `svd(&a).into_factors()`는
`(u, values, vt)`를 반환합니다. `k = min(m, n)`일 때 `u`는 `k`개의
정규직교 열을 가지며, `values`는 내림차순으로 정렬된 `k`개의 음이 아닌
특잇값(singular value)을 담고, `vt`는 전치된 전체 `n`×`n` 오른쪽
인수입니다. `u`, `values`의 대각 행렬, 그리고 `vt`의 처음 `k`개 행을
곱하면 `a`가 재구성됩니다.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)`는 가장 큰 특잇값과 가장 작은 특잇값의 비율에 대한
`Maybe.Some`을 반환합니다. 스펙트럼이 비어 있거나 가장 작은 특잇값이
0이면 `Maybe.None`을 반환합니다. `cond(&a)`는 빈 스펙트럼에서 패닉합니다.
특잇 행렬의 경우 스칼라 타입에서 1을 0으로 나눕니다. `Float`과
`Float32`는 양의 무한대를 반환합니다. `rank(&a, tol)`은 음이 아닌 절대
허용 오차보다 엄격하게 큰 특잇값의 개수를 셉니다. `null_space(&a, tol)`의
열들은 대응하는 오른쪽 영공간(right null space)의 정규직교 기저를 이룹니다.

유한 대칭 정사각 행렬에 대해 `eigh(&a).into_eigenpairs()`는 내림차순의
고윳값들과 그 열들이 각각 대응하는 고유벡터인 행렬을 반환합니다. 비대칭
입력은 단언(assertion) 오류를 발생시킵니다. `into_eigenvalues()`는
동일한 분해를 소비하고 고윳값만을 `List<T>`로 반환합니다.

유한 실수 정사각 행렬에 대해 `schur(&a).into_factors()`는 `(t, z)`를
반환합니다. `z`의 직교 열들은 `a z = z t`를 만족합니다. `t`의 대각선은
실수 1×1 블록과 켤레 쌍을 위한 2×2 블록을 포함합니다. `eig(&a).into_parts()`는
블록 순서대로 실수부와 허수부의 병렬 벡터들을 반환합니다. 각 켤레 쌍은
양의 허수부를 먼저 나열합니다. 슈어(Schur) 반복은 반복 한계에 도달하면
패닉합니다.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)`은 정규화된 모두 1인 벡터로
시작합니다. `a v − λ v`의 유클리드 노름이 `tol` 이하이거나 반복 예산이
소진되면 중단합니다. `inverse_iteration(&a, sigma, max_iter, tol)`은
`a − sigma I`의 분해를 재사용합니다. 부호만 다른 연속적인 단위 벡터들은
동일한 방향을 나타냅니다. 특이 이동 방정식 풀이(singular shifted solve)는
패닉합니다.

---

## 계층 3 — 수치해석 및 난수 {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// 미분
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // 2계 도함수, O(h²)
diff_central_5pt(f, x, h) -> Float           // 5점 스텐실, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // optimal_h를 사용하는 중앙 차분
richardson(f, x, h, order: USize) -> Float   // order 범위 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// 적분
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // 양의 짝수 n 필요
simpson38(f, a, b, n: USize) -> Float        // 3으로 나누어떨어지는 양의 n 필요
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2점, 3점 또는 5점 (기본값 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// ODE 해법기 — 연립 미분방정식 dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// 근 찾기
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // 마지막 근삿값을 담음

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // 명시적 도함수 df
newton(f, x0, tol, max_iter: USize) -> RootResult               // 도함수 불필요 (중앙 차분)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// 최적화
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

`newton`과 `newton_raphson`의 차이에 유의하세요: `newton`은 도함수가 필요
없으며 `optimal_h(x)`를 사용한 중앙 차분으로 `f'(x)`를 근사하는 반면,
`newton_raphson`은 해석적 도함수 `df`를 받습니다. 모든 근 찾기 함수는
`RootResult`(`Found(x)` 또는 `NoConvergence(last)`)를 반환하고, 모든 최적화
함수는 `OptimResult`(최종 점 `x`, 목적 함수 값 `f_val`, 수렴 플래그
`converged`, 반복 횟수 `iterations` 포함)를 반환합니다.

### 무작위 샘플링(`core.random.deterministic`) {#mathrandom}

결정론적 의사난수 생성기와 스칼라/리스트 분포는 `core.random.deterministic`
(Ring 1.5)에 위치합니다. `core.math.linalg.Vector<Float>`를 반환하거나
빌리는 벡터 값 샘플러는 `core.math.random_vec`(Ring 3, 아래 참조)에 별도로
위치합니다.

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// 원시 생성기 — 비트 스트림 그 자체이며 그 외의 기능은 없습니다.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // 두 워드: seed 및 stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// 샘플링 — `Rng`는 키를 보유하는 레코드이며 상태를 가지는 분포 메서드를
// 소유합니다. 위의 원시 생성기에는 이러한 메서드가 없습니다.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```
```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="core.random.deterministic의 키 기반 스칼라 및 리스트 샘플러"}
`Rng`는 `RandomKey` (`{ high: UInt64, low: UInt64 }`)를 감싸는 상태 보유 래퍼이며,
`XorShift128` 및 `PCG`와 같은 원시 생성기는 별도의 타입입니다.
`core.random.deterministic`의 상태 비저장(stateless) 키 기반 자유 함수에는
`uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec`(`List<Bool>` 반환), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement`, 및
`choice_without_replacement`가 있습니다.

`Vector<Float>` 샘플러(`categorical`, `categorical_logits`,
`multinomial` 및 `*_vec` 벡터 생성기 포함)는 `core.random.deterministic`이
아니라 `core.math.random_vec`에 위치합니다.
:::

### 벡터 샘플러(`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec`는 `core.random.deterministic.RandomKey`(Ring 1.5)와
`core.math.linalg.Vector<Float>`(Ring 2)를 연결하므로 엄격한 하향 링 의존성을
유지하기 위해 **Ring 3(`runtime`)**에 배치됩니다. 모든 함수는 전달받은
`RandomKey`를 `key.split_n(...)`을 통해 독립적인 원소별 하위 키로 분할합니다.

| 함수 | 시그니처 | 의미 |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | `[0.0, 1.0)` 범위에서 독립적인 값 `n`개 샘플링 |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | `[low, high)` 범위에서 독립적인 값 `n`개 샘플링 |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | 표준 정규 분포 `N(0, 1)`에서 값 `n`개 샘플링 |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | 정규 분포 `N(mean, std²)`에서 값 `n`개 샘플링 |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | 비율 `rate`의 지수 분포에서 `n`개 추출 |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | 정규화된 확률로부터 `0..probs.len()` 범위의 범주 인덱스 하나 샘플링 |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | 비정규화 로그 확률로부터 수치적으로 안정적인 Gumbel-max 샘플링 |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | 독립적인 범주형 샘플 `n`개를 추출하고 범주별 빈도를 반환 |

---

## 계층 4 — 텐서 시스템 {#layer-4-tensor-system}

`DynTensor<T>`는 런타임에 결정되는 원소 타입과 형상(shape)을 가집니다.
`Tensor<T>`와 `RuntimeShapedTensor<T>`는 같은 타입의 별칭입니다.
`DynTensor<USize>`는 인덱스를 담을 수 있고, `DynTensor<Bool>`은 원소별
비교로 생성된 서술어(predicate)를 담을 수 있습니다. 해당 마스크를
`where_tensor(&mask, &x, &y)`에 전달하면 참인 위치에서는 `x`의 원소를,
거짓인 위치에서는 `y`의 원소를 선택합니다. 세 텐서 모두 동일한 형상과
장치를 가져야 합니다. 결과는 `x`의 형상과 원소 타입을 유지합니다.
CPU에서 `ge(&scores, &zero)`는 0과 같은 점수도 포함합니다. 점수가
`[-1, 3, 0, -2]`일 때 마스크는 두 번째와 세 번째 값을 `x`에서, 첫 번째와
네 번째 값을 `y`에서 선택합니다. 각 피연산자는 자신의 스트라이드(stride)를
사용합니다.

형상 조회는 모든 원소 타입에 대해 동일한 인터페이스를 사용합니다.
`rank()`와 `ndim()`은 축(axis)의 개수를 반환합니다. `dim(axis)`는
한 축의 길이를 읽으며 `axis < rank()`를 요구합니다. 산술 함수는
자신만의 요구 사항을 선언합니다. 예를 들어 `tensor_sqrt`는 `RealField`
원소를 요구합니다.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

컴파일러는 인덱스 텐서에 대한 랭크 조회를 허용합니다. 해당 텐서에
`tensor_sqrt`를 적용하면 호출 지점에서 바운드(bound) 오류가 발생합니다.
원소 타입에 대해 제네릭인 함수에서도 동일한 구분이 적용됩니다.

`core.math.tensor.Device.from_device_id(id)`는 레지스트리 식별자를
`Maybe<Device>`로 변환합니다. CPU 식별자는 `Maybe.Some(Device.CPU)`를
생성합니다. 인덱스가 지정된 GPU는 해당 인덱스를 보존합니다. TPU 식별자는
`Maybe.None`을 생성합니다. `Device.current()`는 제공된 `ComputeDevice`에서
이 배치(placement)를 읽습니다. 두 CPU 배치는 같다고 비교됩니다. 두 GPU
배치는 장치 인덱스가 일치할 때 같다고 비교됩니다. CPU 배치와 GPU 배치는
다르다고 비교됩니다. `core.math.simple.device()`는 레지스트리의 기본
배치를 읽습니다. 두 함수 모두 선택한 식별자를 표현할 수 없는 경우 지원되지
않는 배치 오류를 보고합니다.

`core.math.simple` 생성자 `zeros`, `ones`, `full`, `arange`, `linspace`,
`eye`, `tensor`는 호출자의 `ComputeDevice`를 요구합니다. `layer_norm(shape)`는
스케일과 편향 텐서를 생성하기 위해 동일한 컨텍스트를 사용합니다.
`rms_norm(width)`는 스케일 텐서를 생성하기 위해 이를 사용합니다.
샘플링 함수 `rand`와 `randn`, 그리고 계층 생성자 `linear`와
`linear_no_bias`는 `Random`과 `ComputeDevice`를 모두 요구합니다.
호출자는 시그니처에 이러한 컨텍스트를 선언하거나 호출 전에 제공할 수
있습니다. 예를 들어 다음 선언들은 타입 검사를 통과합니다.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape`는 부호 있는 축 길이를 허용합니다. 하나의 `-1`은
입력 원소 개수를 보존하는 유일한 길이를 요청합니다. 원소가 24개일 때
`[2, -1, 3]`은 `[2, 4, 3]`으로 결정됩니다. 빈 형상은 하나의 스칼라를
나타냅니다. 빈 텐서의 경우 `[3, -1]`은 `[3, 0]`으로 결정되지만, `[0, -1]`은
추론된 축을 모호하게 남깁니다. 형상 계산은 둘 이상의 추론된 축, 그 밖의
음수 길이, `USize`를 초과하는 곱, 그리고 원소 개수의 변경을 거부합니다.

채워진 텐서는 호출자의 `ComputeDevice`가 선택한 CPU 저장소를 사용합니다.
`full<Float>`는 64비트 값을 저장하고 `full<Float32>`는 32비트 값을
저장합니다. `zeros_like`, `ones_like`, `full_like`는 입력 텐서의 장치에
입력 텐서와 동일한 형상으로 할당합니다. 빈 형상은 하나의 스칼라를 담습니다.
길이가 0인 축은 텐서를 비게 만들고 다른 축 길이들을 보존합니다. CPU
저장소는 최대 8개의 축을 지원합니다. GPU에서 채우기를 요청하면 할당 전에
실패합니다.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

CPU 프로바이더를 사용하면 `make_sheet().get(&[1, 2])`는 `-3.5`를 읽고
나머지 다섯 좌표는 `7.25`를 유지합니다. CPU 팩토리 `eye`, `arange`,
`linspace`는 계산된 저장소의 형상과 원소 타입을 노출합니다. 예를 들어
`eye(2)`는 `[2, 2]` 형상을 가지며 대각선에 1이 들어 있습니다.

`core.math.tensor.mm`은 두 개의 랭크 2 텐서를 곱합니다. 예를 들어
`[[1, -2, 3], [4, 0, -1]]`과 `[[2, 1], [-1, 3], [0, 2]]`를 곱하면
`[[4, 1], [8, 2]]`가 됩니다. `bmm`은 배치 크기가 같은 두 개의 랭크 3
텐서에서 행렬들을 쌍으로 곱합니다. `matmul`은 선행 배치 차원을
브로드캐스트하고 왼쪽 피연산자의 마지막 축과 오른쪽 피연산자의 행렬 행
축을 축약(contract)합니다. 길이가 1인(singleton) 배치 축은 독립적으로
확장될 수 있습니다. 두 벡터는 스칼라 내적을 생성합니다. 벡터와 행렬의
쌍은 벡터를 생성합니다. 빈 축약은 0을 생성합니다. 호환되지 않는 축약
또는 배치 차원은 오류를 발생시킵니다.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)`은
`source`의 논리적 순서로 원소를 셉니다. `offset`은 첫 번째 원소를
선택합니다. 형상 `[2, 2]`, 스트라이드 `[3, -1]`, 오프셋 `2`는 인덱스
`[[2, 1], [5, 4]]`를 선택합니다. 뷰는 기반 텐서를 유지합니다. 선택된 값을
구체화하려면 `to_tensor()`를 호출하세요.

`core.math.advanced.tensor_with_buffer`는 원소를 복사하지 않고 쓰기 가능한
슬라이스를 빌립니다. 형상 `[2, 2]`와 스트라이드 `[3, 1]`을 사용하면 두 행이
위치 `0, 1`과 `3, 4`를 차지합니다. 위치 `2`의 원소는 그대로 유지됩니다.
다음 접근을 위해 `write`가 반환한 뷰를 유지하세요. 역순 행 순서를 원하면
스트라이드 `[-3, 1]`과 원점 `3`으로 `HostTensorView<Float>.at_offset`을
사용하세요. 쓰기 가능한 축들은 서로 겹치지 않는 범위(disjoint span)를
가져야 합니다.

`core.math.internal.tensor_debug_info`는 `DynTensor`의 스냅샷을 찍습니다.
그 안의 `id`는 런타임 내에서 결과를 식별합니다. `storage_size`는 할당된
페이로드 바이트 수를 세며, 이는 논리적 원소 개수에 원소 타입 크기를 곱한
값과 다를 수 있습니다.

두 CPU 행렬의 경우 `Float32` 원소에는 `MatrixFloat32`로, `Float`에는
`MatrixFloat64`로 `PrecisionMode`를 설정하세요. 두 모드 모두 가장 가까운
값으로 반올림(동률은 짝수로)하며 비정규 값을 보존합니다.
`core.math.advanced.matmul_precise`는 각 축을 따라 크기 32의 타일을
사용합니다. `matmul_tiled`는 세 개의 양의 타일 크기를 받으며 CPU
`ComputeDevice`를 요구합니다. 둘 다 일치하지 않는 원소 타입과 `Float16`,
`BFloat16`, `TensorFloat32` 모드를 거부합니다.

`core.math.advanced`에서 `CpuStream.new(DeviceId.cpu(), initial, tasks)`는
`CpuTask` 값들의 배치에 대한 소유권을 가져갑니다. `record_event(&work, 2)`는
작업을 실행하지 않고 두 작업 이후의 지점을 표시합니다.
`wait_event(work, &event)`가 반환한 스트림을 유지하세요. 이 호출은 완료된
작업을 반복하지 않고 해당 지점까지의 작업을 실행합니다.
`stream_synchronize`는 나머지를 실행하고 스트림을 반환합니다. `with_stream`은
남은 작업을 실행하고 최종 상태를 콜백에 전달합니다. 스트림은 다른 배치의
이벤트를 거부하며 GPU에 작업을 제출할 수 없습니다.

`core.math.advanced`에서 CPU 커널을 등록하려면 성공 시 `register_kernel`이
반환하는 새로운 `KernelRegistry<T>`를 유지하세요. 원래 레지스트리는
변경되지 않은 상태로 남습니다.
`core.math.internal.invoke_kernel_direct(&registry, &name, inputs)`는
정확한 이름을 조회하고 입력 텐서들을 빌립니다. 이 함수는 `Float` 또는
`Float32` 타입의 CPU 텐서를 받으며, 두 콜백 중 어느 하나라도 실행하기 전에
대상(target)의 SIMD 지원과 입력 개수를 확인합니다. 형상 콜백이 먼저
실행됩니다. 커널이 다른 랭크나 축 길이를 반환하면 호출은
`KernelError.ShapeMismatch`를 반환합니다.

인덱스 텐서 `indices: DynTensor<USize>`의 경우 `indices.cast<Float32>()`는
형상을 유지하고 각 정수를 binary32로 직접 반올림합니다. 예를 들어
`16777217`은 `16777216`이 됩니다. 정확한 조회를 위해서는 원래 인덱스
텐서를 유지하세요.

### 축소 연산 및 분류 {#reductions-and-classification}

VBC(Verum 바이트코드)에서 `core.math.simple.sum`, `mean`, `min`, `max`는
전체 텐서를 하나의 스칼라로 축소합니다. `sum_dim`과 `mean_dim`은 선택된
축을 제거하고 나머지 축들을 순서대로 유지합니다. 음수 축은 끝에서부터
셉니다. `[2, 3, 4]` 형상에 0부터 23까지의 정수를 담은 텐서의 경우, 축 1을
따른 합계는 `[2, 4]` 형상을 가지며 `[1, 2]`의 원소는 54입니다.
`core.math.tensor.sum_keepdim`은 해당 축을 길이 1로 유지합니다. 텐서의
랭크 범위를 벗어난 축은 오류를 발생시킵니다. macOS 네이티브 백엔드에서는
`[2, 3]` 형상에 대한 축 축소 연산이 세 개의 열 합계가 필요한 곳에 1원소
텐서를 생성할 수 있습니다.

VBC(Verum 바이트코드)에서 `core.math.tensor.softmax`와 `log_softmax`는
선택된 축을 따라 각 레인(lane)을 정규화합니다. 축이 `-1`일 때 행들은
서로 독립적입니다. 로짓(logits) `[[1000, 1001], [1000, 999]]`의 경우
첫 번째 행은 확률 `[0.26894142, 0.73105858]`을 가집니다. 축 `0`을
따르면 첫 번째 열은 확률 `[0.5, 0.5]`를 가집니다. 두 함수 모두 텐서의
형상과 원소 타입을 보존합니다. 네이티브 softmax는 축별이 아니라 모든
원소를 함께 정규화합니다.

`core.math.tensor.one_hot<Float32>(labels, 3)`은 VBC(Verum 바이트코드)에서
`[2, 0, 1]`을 담은 `DynTensor<USize>`를 세 행 `[0, 0, 1]`, `[1, 0, 0]`,
`[0, 1, 0]`으로 변환합니다. `one_hot<Float>`는 배정밀도(double-precision)
항목을 생성합니다. 레이블은 랭크 1 텐서여야 하고, 클래스 수는 양수여야
하며, 각 레이블은 그 수보다 작아야 합니다. 빈 레이블 벡터는 `[0, classes]`
형상을 생성합니다. 네이티브 one-hot 연산은 오류를 발생시킵니다.

`core.math.tensor.accuracy`는 같은 형상의 텐서에서 같은 원소의 개수를
셉니다. `top_k_accuracy`는 `[rows, classes]` 형상의 점수와 행당 하나의
클래스 인덱스를 받으며, 클래스 인덱스는 `argmax_axis`에서 얻을 수
있습니다. 점수가 동률이면 더 낮은 클래스 인덱스가 먼저 순위에 오릅니다.
클래스 인덱스는 범위 내에 있어야 하며, `k`는 1과 클래스 수 사이여야
합니다. 부호 있는 점수와 레이블의 경우 `true_positives`, `false_positives`,
`false_negatives`는 0보다 큰 값을 양성 클래스로 사용합니다.

CPU 컴퓨트 프로바이더가 있는 VBC(Verum 바이트코드)에서
`bernoulli<Float>(shape, p)`는 원소당 활성 `Random` 프로바이더에서 균등
추출(uniform draw)을 한 번씩 수행합니다. 추출 값이 `p` 미만이면 1.0이,
`p` 이상이면 0.0이 됩니다. 허용되는 `p`의 범위는 0 이상 1 이하입니다.
`[rows, classes]` 형상의 로짓에 대해 `categorical_sample<Float>(&logits)`는
로짓당 한 번씩 추출하여 각 행마다 하나의 정수 클래스 인덱스를 반환합니다.



---

## 계층 5 — GPU {#layer-5-gpu}

`get_registry()`는 첫 호출 시 장치를 검색하고 공유 스냅샷을 반환합니다.
CPU는 인덱스 0을 차지합니다. `get_registry().get_device(DeviceId.cpu())`는 프로세서
정보를 반환하며, `select_device(DeviceSelector.ByIndex(i))`는 레지스트리
범위를 벗어난 인덱스에 대해 `None`을 반환합니다. 기본 인터프리터에서
`DeviceId.cpu()`상의 할당과 복사는 호스트 메모리를 사용합니다. 이
레지스트리를 통한 물리적 GPU 열거는 Metal, CUDA, ROCm, Vulkan에서는
사용할 수 없습니다.

| 연산 | 결과 |
|---|---|
| `get_registry().device_count()` | CPU를 포함해 등록된 장치 수 |
| `GPUBuffer.allocate(count, device)` | 선언된 버퍼 타입의 `count`개 원소를 위한 소유 저장소 |
| `to_device(&values[..], device)` | 호스트 슬라이스의 원소를 담은 소유 버퍼 |
| `to_host(&buffer)` | 원래 원소 순서를 유지한 새로운 `List<T>` |
| `buffer.free()` | 버퍼를 소비하고 할당을 해제함 |
| `parallel_devices(&ids[..], &data[..], f)` | 장치 순서대로 `f(device, &element)`를 적용하고 결과를 리스트로 반환함 |

전송은 머신 크기 정수, 8·16·32·64비트 정수, `Float32` 및 `Float`를
지원합니다. 복사하기 전에 원소 타입과 바이트 수를 확인합니다. 빈 수치
슬라이스는 빈 버퍼를 생성하며 다시 읽을 때 빈 리스트로 반환됩니다.
장치 매핑은 요청된 장치당 최소 하나의 입력 원소를 필요로 합니다.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }`는 `DevicePtr<T>`를 `n`개 원소만큼 전진시킵니다.
원래 핸들은 자신의 주소를 유지합니다. 3개 원소만큼 전진하면 `UInt8`의
경우 3바이트, `UInt16`의 경우 6바이트 이동합니다. 바이트 오프셋은 `ISize`
범위 내에 있어야 합니다. 결과는 동일한 할당 내에 머물거나 할당 끝 바로
다음(one past its end)을 가리켜야 합니다. 범위 내의 포인터만 역참조할
수 있습니다.

`MemorySpace`는 배치를 설명하며, `PinnedBuffer<T>`는 고정된(pinned)
호스트 영역을 식별합니다. 커널 API는 `launch(config, kernel, args)`와
`device_synchronize()`를 선언합니다. 스트림, 이벤트, 그래프 타입은
`GpuStream`, `GpuEvent`, `CudaGraph`입니다.

장치 측 인트린직은 [`simd.gpu`](/ko/docs/stdlib/simd#gpu-simd-gpu) 및
[`intrinsics → gpu`](/ko/docs/stdlib/intrinsics#gpu)를 참조하세요.

---

## 계층 6 — 자동 미분 {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// output_dim > input_dim이면 ForwardMode를, 그렇지 않으면 ReverseMode를 선택합니다.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// 그래디언트
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// 벡터-야코비안 곱
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// 고차 미분
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // 헤시안-벡터 곱
gnvp(f, &x, &v) -> Vector<Float>            // 가우스–뉴턴 곱

// 제어
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// 메모리
core.math.autodiff.checkpoint(f, x)         // 활성 그래디언트 테이프 표시
recompute(values)
```

`ComputeGraph.new()`는 빈 그래프를 생성합니다. `record_op` 메서드는
피연산자 순서대로 의존성을 기록합니다. 외부 입력은 간선을 추가하지
않습니다. 계산된 값을 두 번 사용하면 간선이 두 개 추가됩니다. 출력 ID를
재사용하거나 입력을 출력으로 사용하면 그래프를 변경하지 않고 오류를
반환합니다. 기록만으로는 그래디언트가 계산되지 않습니다.

`core.math.autodiff.TensorTape`는 CPU 연산을 명시적으로 기록합니다. 각
리프(leaf)에 `watch(&w)`를 호출하세요. `Add`, `Sub`, `Mul`, `Div`, `Neg`
및 전체 `Sum`에는 `apply`를 사용하세요. 사용자 정의 연산의 경우 동일한
테이프에서 `register_vjp`와 `apply_custom`을 호출하세요. `backward(&loss)`는
원소가 하나인 기록된 손실(loss)을 요구합니다. `get_grad(&w)`는 손실에
기여한 리프에 대해서만 그래디언트를 반환합니다.

두 스텝에 걸쳐 그래디언트를 평균내려면 `accumulated_backward(&first, 2, false)`를
사용하고, 같은 가중치에 대해 `watch`를 다시 호출한 뒤, 두 번째 그래프를
기록하고 `accumulated_backward(&second, 2, true)`를 호출하세요. 마지막
단계에서만 지역 평균을 사용할 수 있게 됩니다. `w = 3`이고 손실이 `w²`와
`4w`일 때 그래디언트는 `(6 + 4) / 2 = 5`입니다. 다음 배치를 위해서는 새
테이프를 시작하세요.

### 기록 스코프 {#recording-scopes}

`GradientScope.no_grad()`는 현재 테이프에서의 기록을 일시 중단합니다.
`GradientScope.enable_grad()`는 `no_grad` 스코프 내부에서 기록을 재개할
수 있습니다. `GradientScope.inference_mode()`는 중첩된 `enable_grad`
호출을 통해서도 기록을 일시 중단된 상태로 유지합니다. 가드를 드롭(drop)하면
감싸고 있던 모드가 복원됩니다. 검사된(checked) 예외는 복구 블록의 `try`
표현식 진입 시 활성 상태였던 모드를 복원합니다.

기록은 활성 계산을 따르며 `AutodiffContext` 프로바이더를 요구하지
않습니다. `with_no_grad(f)`와 `with_inference(f)`는 `f`가 실행되는 동안
해당 가드를 유지합니다. 기록이 일시 중단된 동안 미분을 시작하면 오류가
보고됩니다. 기록이 일시 중단된 동안 수행된 스칼라 계산은 여전히 결과에
그 값을 기여하며 미분값에는 0을 기여합니다.

### 체크포인트 위치 {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)`는
계층 위치를 오름차순으로 반환합니다. 빈 시퀀스에는 위치가 없습니다.
비어 있지 않은 시퀀스의 경우 위치 0은 초기 입력을 나타냅니다. 예산(budget)은
일정이 보관할 추가 위치의 수를 제한합니다. 추가 슬롯이 하나인 9개 계층은
`[0, 5]`를 생성합니다. 슬롯이 8개이면 제곱근 간격으로 `[0, 3, 6]`이
생성됩니다.

### 텐서 체크포인트 {#tensor-checkpoints}

바이트코드 인터프리터에서 `core.math.advanced.checkpoint(segment, inputs)`는
텐서 세그먼트를 한 번 실행합니다. 그 결과인 `GradientCheckpoint`는
세그먼트와 입력 텐서들을 소유합니다. 순전파 결과를 얻으려면 `value()`를,
입력 순서대로 입력 그래디언트 리스트를 얻으려면 `pullback(seed)`를
호출하세요. 각 `pullback`은 세그먼트를 재계산합니다. 저장된 입력으로부터
리플레이가 동일한 결과를 생성하도록 `CheckpointSegment.forward`를 구현하세요.
그의 `pullback`은 해당 입력들, 재계산된 출력, 그리고 들어오는 그래디언트를
받습니다. 연산에 대한 벡터-야코비안 곱을 제공하세요. 시드(seed)는 출력의
형상 및 장치와 일치해야 하며, 반환되는 각 그래디언트는 해당 입력과 일치해야
합니다.

3의 제곱에 대해 시드 −2는 그래디언트 −12를 산출합니다.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

단항(unary) 세그먼트들의 시퀀스에 대해 `optimal_checkpoint(layers, input)`은
각 블록 경계에서 입력을 보관합니다. 각 블록은 최대
`ceil(sqrt(layers.len()))`개의 계층을 포함합니다. 역전파(backward pass)는
블록들을 역순으로 방문하고, 각 블록의 출력을 재계산하며, 마지막부터
처음까지 세그먼트 풀백을 적용합니다. 빈 시퀀스는 입력을 반환하고 시드를
그대로 통과시킵니다. 별도로 수식된 `core.math.autodiff.checkpoint`는
인터프리터에서 활성 그래디언트 테이프를 표시합니다. 역전파에서 제공된
세그먼트를 리플레이해야 할 때는 위의 텐서 API를 사용하세요.

### 혼합 정밀도 손실 스케일링 {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)`는 양의 유한
`Float`를 받습니다. `scale_loss`는 결과를 텐서의 저장 정밀도로 반올림하기
전에 해당 스케일을 적용합니다. 예를 들어 스케일이 4일 때 저장된 Float32
그래디언트 −10은 −2.5로 언스케일됩니다. `unscale_and_check(&mut grads)`는
스트라이드 뷰를 포함한 리스트의 모든 텐서를 갱신합니다. 결과 중 하나라도
무한대이거나 NaN이면 `false`를 반환합니다. 해당 단계는 스케일을 절반으로
줄이고 증가 카운터를 재설정합니다. 2,000번 연속으로 유한한 단계가
지나면 스케일이 두 배가 됩니다. 새 값이 0으로 언더플로되거나 무한대로
오버플로될 경우 갱신은 이전 스케일을 유지합니다.

### 스칼라 함수의 헤시안 {#hessians-of-scalar-functions}

`hessian(f)(&point)`는 콜백을 한 번 평가하고 행 우선 순서의 정사각
`Matrix<Float>`를 반환합니다. 값이 같은 좌표들을 포함해 각 입력 좌표는
자신만의 도함수를 가집니다. 빈 점(empty point)은 0×0 행렬을 반환합니다.
콜백은 공유 `Vector<Float>`를 받아 유한 `Float`를 반환합니다. 좌표를
읽으려면 `point.get_or(i, 0.0)`을 사용하세요.

`hvp(f, &point, &direction)`은 한 번의 방향성 패스(directional pass)로
헤시안과 방향의 곱을 계산합니다. 입력 좌표당 하나의 유한한 방향 성분을
받습니다. `(−2, 3)`에서 `f(x, y) = x³ + 2xy + xy²`의 헤시안 행들은
`[-12, 8]`과 `[8, -4]`입니다. 방향 `(2, -3)`은 `(-48, 28)`을 산출합니다.

두 연산 모두 콜백이 도달한 스칼라 명령어들을 미분합니다. 유한하지 않은
입력 좌표는 거부하며, 콜백이 미분된 좌표를 레코드 필드에 저장하면
오류를 보고합니다.

### 스칼라 정방향 모드 미분 {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)`은 `JVPResult`를 반환합니다. `f(x)`의 값을
빌리려면 `primal()`을, 방향 도함수를 빌리려면 `tangent()`를 호출하세요.
콜백은 한 번 실행됩니다. 3의 제곱에 대해 방향 −2는 원시값(primal) 9와
탄젠트 −12를 제공합니다. 방향 0은 탄젠트 0을 제공합니다. 항상 3을 반환하는
함수의 경우 입력이 역시 3과 같더라도 탄젠트는 0입니다.

인터프리터와 macOS 네이티브 백엔드는 독립적인 계수를 캡처하는 콜백을
포함해 이러한 `Float` 다항식을 지원합니다. 중첩된 그래디언트 기록은
고차 미분 오류를 발생시킵니다. 자체 `Differentiable` 구현을 가진 레코드를
전달하면 스칼라 정방향 미분 중에 지원되지 않는 캐리어(unsupported-carrier)
오류가 발생합니다.

### 인터프리터에서의 스칼라 그래디언트 {#scalar-gradients-in-the-interpreter}

`grad(f)`는 도함수를 반환합니다. `value_and_grad(f)`는 원시 함수(primal)를
한 번 평가하여 값과 도함수를 모두 반환하는 함수를 반환합니다. 이러한 동기
함수의 입력 타입은 `Differentiable`과 `Copy`를 구현합니다. `Copy` 증거는
입력을 폐기할 때 사용자 소멸자(destructor)가 실행될 수 없음을 보장합니다.
일반 `vjp`와 `jvp` 인터페이스는 `Differentiable` 입력을 받습니다. 이들의
스칼라 테이프는 인터프리터에서 `Float` 산술을 실행합니다.

`f(x) = (x − 2)⁴ + x`에 대해 `value_and_grad(f)(4.0)`은 `(20.0, 33.0)`을
반환하고, `value_and_grad(f)(-1.0)`은 `(80.0, -107.0)`을 반환합니다.

`grad_argnums(f, positions)`는 위치 인자 하나를 가진 콜백을 받습니다.
`[0]`을 선택하면 해당 인자의 코탄젠트(cotangent)를 담은 리스트를 반환합니다.
`[]`을 선택하면 콜백을 한 번 평가하고 빈 리스트를 반환합니다. 중복된
위치나 콜백 매개변수 목록 범위를 벗어난 인덱스는 변환이 생성될 때
오류를 발생시킵니다.

`jacobian`과 `gnvp`는 `fn(&Vector<Float>) -> Vector<Float>` 타입의
콜백을 받습니다. 이들의 입력과 도함수는 벡터입니다. 비어 있지 않은
벡터에서 이러한 곱을 실행하려면 집합체(aggregate) 기록이 필요하지만,
스칼라 인터프리터 테이프는 이를 지원하지 않습니다.

`vjp(f, x)`는 `f`를 한 번 평가합니다. 결과는 원시값과 기록된 연산을
유지합니다. 해당 값을 빌리려면 `primal()`을 호출하고, 도함수에 코탄젠트
시드를 곱하려면 `pullback(seed)`를 호출하세요. 각 풀백은 전달된 시드로
시작하므로, 다른 입력을 미분한 후에도 결과를 재사용할 수 있습니다.

`f(x) = x³ − 4x + 1`의 경우 2에서 원시값은 1이고 도함수는 8입니다.
시드 −0.5는 −4를 줍니다. −1에서 원시값은 4이고 도함수는 −1입니다.
그러면 시드 3은 −3을 줍니다. 인터프리터는 결과가 스코프를 벗어난 후에도
기록된 스칼라 테이프를 유지하므로, 반복적인 기록은 메모리를 증가시킬 수
있습니다.

인터프리터에서 각 스칼라 기록은 최대 65,536개의 텐서 노드를 보유할 수
있습니다. 입력, 중간 결과 및 별도로 기록된 모든 피연산자가 이 한도에
포함됩니다. 테이프가 다른 연산을 더 이상 저장할 수 없으면 인터프리터는
해당 미분을 거부합니다. 새 기록은 자체 용량으로 시작합니다.

스칼라 `Float` 그래디언트 기록 중에, 선택된 수치 소스 메서드는 본문이
실행하는 산술에 기여합니다. 수신자와 명시적 인자들은 값으로 전달되는
`self`에 대한 직접 값과 지역 참조를 포함해 호출 전반에 걸쳐 그래디언트
연결을 유지하며, 반환되는 스칼라도 마찬가지입니다. 그래디언트 테이프
기원(origin)을 복구할 수 없는 참조 수신자는 지원되지 않는 그래디언트
오류를 발생시킵니다. `sin`과 같은 이름에 대한 내장 미분 규칙은 해당
내장 연산이 실행될 때 적용됩니다. 그 이름을 가진 소스 메서드는 자신의
본문을 따릅니다.

이러한 인터프리터 동작은 텐서 또는 네이티브 미분을 확립하거나
`@differentiable` 함수에 대한 별도의 컴파일러 변환을 검증하지 않습니다.
[자동 미분 컴파일](/ko/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)을
참조하세요.

### 스케일드 닷 프로덕트 어텐션 {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)`는 `[B,H,Q,D]`
형상의 쿼리, `[B,H,K,D]` 형상의 키, `[B,H,K,V]` 형상의 값을 받습니다.
출력은 `[B,H,Q,V]` 형상을 가집니다. 세 텐서 모두 장치를 공유합니다.
각 배치와 헤드는 `1 / sqrt(D)`의 스케일로 키에 대한 자체 softmax를
계산합니다. 특성 너비는 양수여야 하며, 비어 있지 않은 쿼리 시퀀스는
최소 하나의 키가 필요합니다.

`memory_efficient_attention_pullback(q, k, v, dy)`는 출력 형상을 가진
코탄젠트를 받아 쿼리, 키, 값 순서대로 세 개의 입력 그래디언트를 반환합니다.
풀백은 한 번에 어텐션 가중치의 한 행씩을 재계산합니다. 두 함수 모두
인터프리터에서 CPU `Float` 및 `Float32` 텐서를 지원합니다. 이 연산에서는
텐서 풀백을 직접 호출하세요.

1개 배치와 1개 헤드의 경우 쿼리 `[0, ln(3)]`과 키 `[0, 1]`은 행 확률
`[1/2, 1/2]`과 `[1/4, 3/4]`를 제공합니다. 값이 `[[2, -1], [6, 3]]`이면
출력은 `[[4, 1], [5, 2]]`입니다. 출력 코탄젠트가 `[[2, -1], [-3, 2]]`이면
쿼리 그래디언트는 `[1, -0.75]`가 됩니다.

### 탄젠트 값과 스칼라 계수 {#tangent-values-and-scalar-coefficients}

`core.math.differentiable`은 `Differentiable`과 `AutodiffScalar`를
정의합니다. 둘 다 `core.math`와 `core.math.autodiff`를 통해 사용할 수
있습니다. 덧셈 항등원을 얻으려면 `primal.zero_tangent()`를 호출하세요.
벡터는 길이를 유지하고, 행렬은 행과 열의 개수를 유지하며, 동적 텐서는
원시 텐서의 형상과 장치를 사용합니다.

`Float`, `Vector<Float>`, `Matrix<Float>`는 `Differentiable`을 구현합니다.
이들의 탄젠트는 원시값과 동일한 타입을 가집니다. `scale_tangent`는
각 원소에 전달된 계수를 곱하고 스케일링된 탄젠트를 반환합니다. 동적
텐서는 `from_float(value: Float) -> Self`로 `RealField`를 확장하는
`AutodiffScalar`를 만족하는 원소에 대해 이 프로토콜을 구현합니다.

`Float` 변환은 계수를 보존합니다. `Float32` 변환은 binary32로
반올림합니다. 예를 들어 `16777217`은 `Float32`로는 `16777216`으로
변환되고 `Float`로는 `16777217`을 유지합니다. 이러한 변환을 통해 텐서
규칙은 원소 타입으로 상수를 표현할 수 있습니다. `Differentiable`의
독립형 스칼라 구현은 `Float`용입니다. 사용자 정의 레코드는 프로토콜을
직접 구현할 수 있습니다. `@derive(Differentiable)`은 컴파일러에 해당
프로토콜용 생성기가 없으므로 경고 `W0507`을 보고합니다.

---

## 계층 7 — 신경망 {#layer-7-neural-networks}

계층이 필요로 하는 의존성에 따라 순전파 계약을 선택하세요.
`Module<In, Out>`에는 컨텍스트가 없는 `forward(&self, input: In) -> Out`이
있습니다. `StochasticModule<In, Out>`은 동일한 연산에
`using [Random, ComputeDevice]`를 선언합니다. `core.context.random`에서
`Random`을, `core.math.gpu`에서 `ComputeDevice`를 임포트하세요. 두
프로토콜 모두 텐서 가중치를 빌리기 위해 `parameters()`와 `parameters_mut()`를
노출합니다.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` 및 정규화 계층들은 `Module`을
구현합니다. 순전파가 컨텍스트가 없더라도 이들의 생성자는 장치나 무작위
초기화를 요구할 수 있습니다. `Dropout`, `MultiHeadAttention`, `FeedForward`,
`TransformerBlock`은 `StochasticModule`을 구현합니다. 어텐션 및 트랜스포머
블록은 `AttentionInput(input, mask)`를 받습니다. 어텐션을 포함하는 상태
공간 모델의 경우 `Jamba`, `JambaLayer` 또는 `MoETransformerBlock`을
호출할 때 확률적(stochastic) 바운드를 사용하세요.

`Dropout.new(p)`는 `0 ≤ p < 1`을 허용하며 학습(training) 모드로
시작합니다. `eval()`은 추론(inference) 모드로 전환합니다. 추론 모드와
`p == 0`인 학습 모드는 입력을 변경 없이 반환하고 무작위 추출을 0번
수행합니다. 양의 `p`에서는 순전파 연산이 마스크를 샘플링하고 유지된
원소를 `1 / (1 - p)`로 스케일링합니다. 일반 레코드 메서드로 구현된
주입된 `Random` 프로바이더를 호출하는 경우 프로바이더 메서드를 선택할 때
런타임에 실패할 수도 있습니다.

그래디언트 상태를 가진 매개변수 레코드에는 `Parameterized.params()`와
`params_mut()`를 사용하세요. `Parameter.from_tensor(data)`는 기존
부동소수점 텐서를 받습니다. `Parameter.new(shape)`는 0을 생성하며
`ComputeDevice`를 요구합니다. 옵티마이저(optimizer)는 `step`과 `zero_grad`에서
가변 매개변수 참조를 받습니다. `SGD.simple(lr)`과 `AdamW.new(lr, weight_decay)`
모두 `Optimizer`를 통해 학습률(learning rate)을 읽고 변경하는 것을
지원합니다.

`core.math.simple.train`은 `Trainable<SimpleTensor, SimpleTensor>`와
`Parameterized`를 모두 구현하는 모델을 받습니다. 모델의 그래디언트를
지우려면 `zero_grad`를, 전달된 도함수를 매개변수에 누적하려면 `backward`를
구현하세요. 비어 있지 않은 각 배치는 로짓 행당 하나의 정수 클래스 인덱스를
제공합니다. 학습 루프는 그래디언트를 지우고, 모델의 순전파와 역전파를
실행한 뒤, `params_mut()`를 `AdamW.step`에 전달합니다. 옵티마이저는
동일한 `train` 호출 내에서 에포크(epoch) 전반에 걸쳐 모멘트를 유지합니다.
빈 에포크는 가중치를 변경하지 않고 그대로 둡니다.

예를 들어 0 입력에 클래스당 하나의 편향을 더하는 2클래스 모델을 생각해
보세요. 두 편향을 `1.0`으로 시작하고 에포크당 한 번씩 클래스 `1`에 대해
학습시킵니다. CPU VBC(Verum 바이트코드) 인터프리터에서 내장 학습률
`0.001`과 가중치 감쇠 `0.01`로 두 에포크를 실행하면 편향은 약
`0.9979800363`과 `1.0019799639`가 됩니다. 보고된 손실은 `0.6931`에서
`0.6921`로 감소합니다.

학습 모드에서 `BatchNorm.new(channels).forward(input)`은 채널을 위해
축 1을 유지하고 배치 및 모든 공간 축에 걸쳐 각 채널의 평균과 모분산(population
variance)을 계산합니다. 출력은 입력과 같은 형상을 가집니다. 초기 스케일이
1이고 오프셋이 0일 때, 상수 입력을 가진 채널은 0을 생성합니다.

| 연산 | 입력 |
| --- | --- |
| `Linear.new` | 입력 너비, 출력 너비, 편향 플래그 |
| `Embedding.new` | 어휘 크기, 임베딩 너비 |
| `Conv2d.new` | 입력 채널, 출력 채널, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | 형상 슬라이스 / 너비 / 특성 수 |
| `MultiHeadAttention.new` | 임베딩 너비, 헤드 수, 드롭아웃 확률 |
| `FeedForward.new` | 너비, 은닉 너비, 드롭아웃 확률, 활성화 함수 |
| `TransformerBlock.new` | 너비, 헤드 수, 은닉 너비, 드롭아웃 확률 |
| `RoPE.new` | 양의 짝수 너비 및 양의 주파수 기저 |
| `SGD.new` | 학습률, 모멘텀, 가중치 감쇠 |
| `CosineScheduler.new` | 초기 학습률, 최소 학습률, 웜업 스텝, 전체 스텝 |
| `LinearWarmup` | `target_lr` 및 `warmup_steps` |
| `cross_entropy_loss` | 부동소수점 로짓 `[batch, classes]` 및 정수 클래스 인덱스 `[batch]` |
| `mse_loss` / `binary_cross_entropy` | 예측 및 타깃 텐서 |
| `clip_grad_norm` | 가변 매개변수 리스트 및 음이 아닌 최대 노름 |

활성화 함수에는 `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis`,
`softplus`가 포함됩니다.

---

## 계층 8 — SSM 및 분산 처리 {#layer-8-ssm-distributed}

### `math.ssm` — 상태 공간 모델 {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

바이트코드 인터프리터에서 `DataParallel<M, I, O>.new(model, devices)`는
행 배치를 처리하기 위해 복제 가능한 `Module<DynTensor<I>, DynTensor<O>>`를
구성합니다. `I`와 `O`의 기본값은 `Float`입니다. 비어 있지 않은 `Device.CPU`
항목 슬라이스를 전달하세요. 단일 CPU 항목에서는 `forward`가 원본 모델을
한 번 호출합니다. 여러 항목에서는 비어 있지 않은 샤드(shard)들을 순서대로
방문하며 각각에 모델 복제본을 제공합니다. 샤드 크기는 최대 한 행만 차이나며,
추가 행은 첫 번째 샤드들에 배정됩니다. 예를 들어 5개 행과 2개 항목은
3개와 2개의 배치를 생성합니다. 출력은 입력 순서대로 축 0을 따라 연결됩니다.
빈 배치는 원본 모델을 한 번 거칩니다.

`parameters()`와 `parameters_mut()`는 원본 모델의 가중치를 노출합니다.
여기에서 가한 변경은 다음 `forward`가 생성하는 복제본에 반영됩니다.
래퍼를 생성할 때 GPU 항목은 거부됩니다. macOS에서는 컴파일러가 분기 전반에
걸쳐 패킹된 배열의 저장소를 결정할 수 없을 때 다중 복제본 순전파의
네이티브 컴파일이 실행 전에 중단될 수 있습니다.

`ProcessGroup.world()`는 실행된 워커의 `WORLD_SIZE`와 `RANK`, 또는
Open MPI의 `OMPI_COMM_WORLD_SIZE`와 `OMPI_COMM_WORLD_RANK`를 읽습니다.
각 쌍은 함께 제공되어야 합니다. 두 쌍이 모두 존재하면 크기와 랭크가
일치해야 합니다. 두 쌍 모두 없으면 프로세스는 크기 1의 월드에서 랭크
0을 가집니다. `ProcessGroup.from_ranks(ranks)`는 서로 다른 월드 랭크들로
이루어진 비어 있지 않은 순서 있는 리스트를 받습니다. 그 `rank()`는 해당
리스트에서 호출자의 위치입니다. 그룹 밖의 호출자는 참여할 수 없습니다.
[워커 환경](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Open MPI 환경](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

단일 원소(singleton) 그룹에서는 리덕션이 전달된 값을 보존합니다.
`all_gather`와 `gather`는 길이 1의 선행 축을 추가합니다. `broadcast`와
`gather`는 월드 랭크로 소스 또는 대상을 식별합니다. 두 번째 프로세스를
필요로 하는 집합 연산은 프로세스 간 전송을 사용할 수 없다고 보고합니다.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`은
그룹 전반에 걸쳐 출력 특성을 분할합니다. 수집(gathering)이 비활성화되면
각 랭크는 자신의 출력 열만 반환합니다. `RowParallelLinear.new(in_features,
out_features, group, input_is_parallel)`은 입력 특성을 분할합니다. 두
생성자 모두 `Random`과 `ComputeDevice`를 요구하며, 분할되는 특성 수는
그룹 크기로 나누어떨어져야 합니다. `with_bias()`는 0으로 초기화된 학습
가능한 편향을 추가합니다. `parameters_mut()`는 지역 가중치 행렬과 그에
따른 선택적 편향을 노출합니다.

`RowParallelLinear.local_contribution(input)`은 합산이나 편향 적용 전의
지역 곱을 계산합니다. 전체 입력 `[1, 2, 3, 4]`와 지역 가중치 행 `[1, 2]`
및 `[3, 4]`에 대해 두 기여분은 `5`와 `25`입니다. `input_is_parallel`이
활성화된 경우 이 랭크의 입력 특성만 전달하세요. 완전한 행 병렬
`forward`는 기여분들을 합산하고 편향을 한 번 더합니다. 이 연산은
수집된(gathered) 열 병렬 `forward`와 마찬가지로 그룹 집합 연산을 필요로
합니다.

`DistributedDataParallel`은 모델과 프로세스 그룹을 받습니다.

`PipelineParallel.new(stages, stage_devices, num_microbatches)`는 단항
`CheckpointSegment<T>` 스테이지들의 순서 있는 리스트와 해당 월드
랭크들을 받습니다. 지역 `OneFOneBSchedule`에 대해
`forward_backward_1f1b(inputs, &objective)`는 각 마이크로배치를 모든
스테이지에 통과시키고, 스칼라 목적 함수를 적용한 다음, 역순으로 각
스테이지의 `pullback`을 호출합니다. 원격 배치는 첫 번째 스테이지가
실행되기 전에 실패합니다. 다른 스케줄 배리언트에는 실행기(executor)가
없습니다.

목적 함수는 출력이 원소 하나인 단항 `CheckpointSegment<T>`입니다. 그
풀백은 `1 / num_microbatches`의 시드를 받습니다. 반환된 `PipelineStep<T>`는
`mean_loss()`를 통해 평균 손실을, `input_gradients()`를 통해 입력 순서대로
마이크로배치당 하나의 입력 그래디언트를 노출합니다. 입력 `2`와 `−1`,
스테이지 `x²`과 `3x + 1`, 그리고 제곱 목적 함수에 대해 평균 손실은
`92.5`이고 입력 그래디언트는 `156`과 `−24`입니다.

`FSDP<M, In, Out>`는 `Module<In, Out>`을 감쌉니다. 입력과 출력 타입의
기본값은 `DynTensor<Float>`입니다. 단일 원소 그룹에서는 각 매개변수와
그 그래디언트가 원래 형상과 값을 유지합니다. `parameters_mut()` 호출은
다음 `forward`에서 사용되는 모델을 변경합니다. `NoShard`와 `ShardGradOp`는
복제된 순전파를 지역적으로 실행할 수 있습니다. 여러 참여자가 있을 때
`FullShard`는 매개변수 교환을 요구하고 `reduce_scatter_grads()`는
그래디언트 교환을 요구합니다. 두 교환 중 하나를 요청하거나 혼합 정밀도를
구성하면 모델 호출이나 매개변수 갱신 전에 오류가 발생합니다.

`ActorMesh.spawn(dims, init, capacity)`는 지역 액터들과 유계(bounded)
FIFO 메일박스를 생성합니다. 런처(launcher)는 하나의 호스트를 지원합니다.
랭크 순서대로 논리적 GPU 및 파이프라인 슬롯당 한 번씩 `init(rank)`를
호출합니다. 예를 들어 `MeshDims.new(1, 2, 2)`는 랭크 0부터 3까지
4개의 액터를 생성합니다. 액터의 현재 상태를 읽으려면 `mesh.state_at(rank)`를
사용하세요.

액터 타입의 복제 가능한 메시지로 `mesh.broadcast(message)`를 호출하세요.
반환되는 `List<Bool>`은 랭크 순서대로 각 메일박스가 메시지를 수락했는지
기록합니다. 가득 찼거나 닫힌 메일박스는 `false`를 반환합니다.
`mesh.process_one(rank)`를 호출하면 가장 오래된 메시지를 해당 액터에
전달하고 선택적 응답을 반환합니다. 빈 메일박스는 열려 있는 동안
`TryRecvError.Empty`를, 닫힌 후에는 `TryRecvError.Disconnected`를
보고합니다.

`mesh.slice_mesh(selector)`는 호스트, GPU, 파이프라인 축을 따라
랭크를 선택합니다. 겹치는 두 선택은 동일한 액터들을 가리킵니다. 선택의
`broadcast`, `process_one`, 또는 `close` 메서드에는 원래 메시를
전달하세요. GPU 2개와 파이프라인 슬롯 2개를 가진 메시에서 GPU 1과
모든 파이프라인 슬롯을 선택하면 랭크 2와 3이 대상이 됩니다.

`RdmaRef<T>.from_local(value, actor)`는 소유권을 전송 계층으로 이전합니다.
고유한 도메인 ID를 가진 신뢰할 수 있는 `RdmaContext`를 제공하고, 값
타입에 대해 `RdmaPayload`를 구현하세요. 각 영역 토큰은 등록(registration)의
단일 세대(generation)를 식별합니다. `fetch`와 `write`는 전송 전에
도메인과 활성 상태(liveness)를 검사합니다. 등록은 `is_valid()` 이후에
만료될 수 있으므로, 프로바이더는 읽기나 쓰기를 수행할 때 소유자와
세대를 다시 확인해야 합니다. 표준 라이브러리는 하드웨어 RDMA 드라이버를
제공하지 않습니다.

---

## 계층 9 — 에이전트, RAG, 가드레일 {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>`는 시스템 메시지를 받고 `T.json_schema()`가
반환하는 JSON 스키마를 제공합니다. 결과 타입에 `JsonSchemaType`과
`TryFrom<JsonValue, Error = AgentParseError>`를 구현하세요. `add_example`에
전달되는 예제는 `core.encoding.json.JsonValue`를 사용합니다.
`parse_response`는 완전한 JSON 문서 또는 코드 펜스(fenced)로 감싼 JSON
응답을 수락하고, 중복 객체 키를 거부하며, 결과 타입의 변환 오류를 전파합니다.
구문 오류는 응답 내의 바이트 오프셋을 포함합니다.

`FunctionCall.parse_arguments<T>()`는 호출에서 하나의 완전한 JSON 문서를
읽습니다. 디코딩된 인자들을 검증하려면 `T`에 `TryFrom<JsonValue, Error = AgentParseError>`를
구현하세요. 뒤따르는 텍스트, Markdown 코드 펜스, 그리고 변환에서
거부된 값은 오류를 반환합니다.

`PromptTemplate<Params>`는 `Params.to_map()`이 제공하는 텍스트 값들을
사용합니다. `é {name}, {name}`과 같은 템플릿을 이름 `Ada`로 렌더링하면
`é Ada, Ada`가 생성됩니다. 렌더링은 알 수 없는 플레이스홀더와 치환 값
내부의 중괄호를 보존합니다. 각 플레이스홀더에 제공된 값이 있는지 확인하려면
`validate(&params)`를 사용하세요.

`Agent.think(&mut self, observation: Text)`는 `Text` 응답을 반환합니다.
`Agent.act(&mut self, action: Text)`는 `Result<JsonValue, Error>`를
반환합니다. 성공 값은 `core.encoding.json.JsonValue`를 사용합니다.
두 메서드 모두 소유된 요청을 받으며, 상태를 가지는 에이전트는 호출이
반환된 뒤에도 이를 저장할 수 있습니다.

`LLMAgent.with_tool(tool)` 또는 `ReActAgent.with_tool(tool)`로 `Tool`을
등록하고 반환된 에이전트를 사용하세요. `Tool.execute`는 공유
`Map<Text, JsonValue>`를 받고 `Result<JsonValue, Error>`를 반환합니다.
레이블의 문자 수를 숫자에 더하는 도구는 `score(label="é,к", count=7)`로부터
텍스트 `é,к`와 정수 `7`을 받아 `JsonValue.JsonInt(10)`을 반환할 수 있습니다.
JSON 형식 `{"name":"score","arguments":{"label":"x","count":3}}`도 동일한
인자 타입들을 전달합니다. 알 수 없는 도구나 잘못된 이름 기반 인자는
오류를 반환합니다.

성공적인 도구 호출은 해당 JSON 결과를 대화에 추가합니다. ReAct 실행은
그 결과를 모델에 다음 관찰(observation)로 제시하며, 도구가 실패할 때는
오류를 제시합니다. 최종 답변(final answer)이 나오면 루프가 종료됩니다.
`with_max_iterations(n)`을 모두 소진하면 오류를 반환합니다. 같은 이름으로
도구를 교체하더라도 여전히 그 도구를 소유하고 있는 다른 에이전트에서는
기존 도구가 보존됩니다. 등록된 동일한 `LLMAgent`에서 `act`를 연속으로
직접 호출하면 타입 검사 중에 저장된 참조(stored-reference) 진단이
보고될 수 있습니다.

`LLMAgent`는 응답을 생성할 때 시스템 프롬프트와 이전 턴(turn)들을
포함합니다. `generate(&prompt)`는 대화 이력을 읽습니다. `think(observation)`은
사용자 메시지와 어시스턴트 응답을 하나의 턴으로 저장하기도 합니다.
`reset()`을 호출하면 턴들을 지우고 시스템 프롬프트를 보존합니다.

`with_max_tokens(n)`은 각 응답을 최대 `n`개의 생성 토큰으로 제한합니다.
예산이 0이면 모델 호출을 건너뜁니다. 양의 예산에서는 토크나이저가
비어 있지 않은 접두사를 제공해야 합니다. 모델은 각 스텝에서 전체 접두사를
받아 `[1, prefix length, vocabulary]` 형상의 로짓을 반환합니다. 생성은
응답에 EOS(토큰 ID 2)를 추가하기 전에 중지됩니다.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)`은
`Guardrail`의 별도 구현들을 받습니다. 예를 들어 입력
`LengthGuardrail.max_only(3).with_truncation()`은 `"éclair"`라는 관찰에
대해 `"écl"`을 에이전트에 전달합니다. 출력 규칙은 `think`의 응답을
검사합니다. 차단된 동작(action)은 `act`가 기저 에이전트에 도달하기 전에
오류를 반환합니다.

`GuardedAgent<A>`는 두 정책 타입의 기본값으로 `GuardrailChain`을
사용합니다. 이기종 규칙들을 소유하는 체인은 타입이 소거된(erased) 규칙을
해제할 때 런타임 오류를 발생시킵니다. 이러한 체인을 가진 에이전트에서
가변 호출을 반복하면 타입 검사 중에 저장된 참조 진단이 발생할 수도
있습니다. 구체적인(concrete) 규칙 타입은 소유권 정보를 보존합니다.

`LlmTokenizer.encode(&text)`는 `List<U32>`를 반환하고, `decode(tokens)`는
`&[U32]`를 받습니다. 토큰 ID를 모델에 전달하려면 `DynTensor.from_indices(values, shape)`로
CPU 텐서를 만드세요. 입력 값들은 행 우선 `&[USize]`이며 그 개수는 차원들의
곱과 같아야 합니다. `to_indices()`는 행 우선 순서대로 정확한 정수 값들을
반환합니다.

`SpeculativeDecoder.new(draft, target, k)`는 `Module<DynTensor<USize>, DynTensor<Float>>`를
구현하는 두 개의 인과(causal) 모델을 받습니다. `[1, length]` 형상의
비어 있지 않은 CPU 토큰 텐서를 `generate_step(&ids)`에 전달하세요.
각 모델은 전체 접두사를 받아 `[1, prefix length, vocabulary]` 형상의
로짓을 반환합니다. 드래프트(draft) 모델은 탐욕적(greedy) 토큰 `k`개를
제안합니다. 단일 타깃(target) 모델 호출이 선행 입력 위치들로부터의
예측과 제안들을 대조 검사합니다.

결과는 방출된 `List<U32>`와 그 길이의 쌍입니다. 첫 번째 불일치 지점에서
리스트는 타깃 모델의 교정 토큰으로 끝납니다. 모든 제안이 일치하면
리스트에는 하나의 추가 타깃 토큰이 포함됩니다. 예산이 0이면 타깃 모델을
한 번 호출하고 토큰 하나를 반환합니다.

`ContinuousBatcher.new(model, max_batch_size)`는 양의 배치 크기를
받습니다. `add_request`로 토큰 ID와 생성 예산을 제출하고 반환된 요청
ID를 보관하세요. 각 `step()`은 대기 중인 요청을 도착 순서대로 수락하고,
토큰이 필요한 활성 요청들을 위해 모델 호출을 한 번 수행하며, 완료된
`(id, tokens)` 쌍을 반환합니다. 요청은 토큰 예산에 도달하거나 EOS(토큰 ID 2)를
만나면 완료됩니다. 예산이 0인 요청은 빈 리스트를 반환합니다. 양의 예산은
비어 있지 않은 접두사를 요구합니다.

모델은 `[batch, time]` 형상의 오른쪽 패딩된(right-padded) CPU 텐서를
받아 `[batch, time, vocabulary]` 형상의 로짓을 반환합니다. 스케줄러는
해당 요청의 마지막 토큰 위치에서 각 예측을 취합니다. 예산 0 요청만
포함된 스텝은 모델 호출을 건너뜁니다.

인터프리터에서 `sample_top_p(logits, p)`는 비어 있지 않은 `DynTensor<Float>`의
원소들을 하나의 분포로 취급합니다. 토큰 확률을 가장 높은 것부터 낮은
것 순으로 정렬하고, 확률의 합이 최소 `p`가 되는 가장 짧은 접두사를
유지하며, 그 접두사 내에서 샘플링합니다. 반환되는 `U32`는 논리적 행
우선 순서의 인덱스입니다. 확률 질량이 0일 때 샘플러는 가장 가능성이
높은 토큰을 선택합니다. 빈 텐서나 `[0, 1]` 범위 밖의 `p`는 오류를
발생시킵니다. 네이티브 백엔드는 모든 `p`에 대해 이 연산을 argmax로
낮춥니다(lower).

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)`는 `Linear`로부터 추론 계층을
구축하며 선택적 편향을 보존합니다. 가중치 행렬의 각 출력 행은 자체적인
스케일과 영점(zero point)을 가집니다. 지원되는 두 코드 너비인 4비트와
8비트는 모두 부호 있는 바이트(signed-byte) 저장소를 사용합니다. 인터프리터에서
`forward`는 입력 벡터 또는 마지막 차원이 입력 너비인 벡터 배치를 받습니다.

`CallableTool<Params, Output>`은 하나의 JSON 문서를 파싱하고,
`Params.try_from`이 그 값을 수락할 때 제공된 함수를 호출합니다. 매개변수
타입에 `JsonSchemaType`과 `TryFrom<JsonValue, Error = AgentParseError>`를,
출력 타입에 `Into<JsonValue>`를 구현하세요. 예를 들어 음이 아닌 정수를
두 배로 만드는 도구는 인자 텍스트 `7`에 대해 `JsonValue.JsonInt(14)`를
반환합니다. 잘못된 형식의 JSON과 매개변수 타입에서 거부된 값은 오류를
생성합니다.

`FunctionCallingAgent.with_tool(tool)`은 `ExecutableTool`을 등록합니다.
그의 스키마는 모델에 전송되는 이름, 설명 및 매개변수 스키마를 제공합니다.
`generate_with_tools(messages)`는 `tool_calls` 배열이 있는 모델 응답을
수락합니다. 각 항목은 ID, 이름 및 JSON 인자 값을 제공합니다. 예를 들어
다음 응답은 두 산술 도구를 순서대로 호출합니다.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

`offset`이 3을 더하고 `scale`이 3을 곱할 때, 다음 모델 입력에는 `first`
아래에 `5`, `second` 아래에 `12`가 포함됩니다. 도구 오류도 호출 ID를
함께 전달합니다. 그러면 모델은 최종 텍스트를 반환할 수 있습니다. 남은
예산을 초과하는 배치는 호출을 0번 실행합니다. 누락된 인자나 빈 배치는
오류를 반환합니다. `ToolChoice.Required`는 초기 호출을 요구하고,
`Specific(name)`은 전체 배치를 해당 이름에 대해 검사하며, `None`은
도구 디스패치를 건너뜁니다.

`FunctionCallResult.success(id, value).to_message_content()`는
`MessageContent.FunctionResultContent`를 반환합니다. 그의 공개 `name`
필드는 호출 ID를, 공개 `content` 필드는 결과의 JSON 텍스트를 담고
있습니다.

`MemoryStore.new(model, dimension)`은 각 텍스트마다 지정된 차원의 유한하고
0이 아닌 벡터를 하나씩 반환하는 임베딩 모델을 받습니다. `add(content, metadata)`는
한 항목을 저장합니다. `add_batch(contents, metadata_list)`는 각 텍스트를
같은 위치의 메타데이터 맵과 쌍을 이루게 하며 길이가 같은 리스트들을
요구합니다.

`retrieve(&query, k)`는 점수순으로(동률일 경우 먼저 저장된 항목 우선)
최대 `k`개의 텍스트와 코사인 유사도 쌍을 반환합니다. 빈 저장소나 0의
제한값은 모델을 호출하지 않고 빈 리스트를 반환합니다. `remove(predicate)`는
메타데이터가 서술어를 만족하는 각 항목을 제거합니다.

### `math.guardrails` {#math-guardrails}

빈 결과를 생성하려면 `ClassificationResult.new()`를 사용하세요. 0 이상
1 이하의 신뢰도를 기록하거나 교체하려면 `set_score(label, score)`를
호출하세요. `get(&label)`은 `Maybe<Float>`를 반환합니다. 누락된 레이블은
`Maybe.None`을 반환합니다. 점수 0은 `Maybe.Some(0.0)`을 반환합니다.
`exceeds_threshold(&label, threshold)`는 같음을 허용하며 누락된 레이블에
대해서는 `false`를 반환합니다.

| API | 용도 |
|---|---|
| `ContentClassifier.new(model)` | 기본 카테고리 임계값으로 모델을 감쌉니다. |
| `Guardrail` | 입력 및 출력 텍스트를 검사하기 위한 프로토콜입니다. |
| `PIIFilter.with_patterns(patterns, replacement)` | 호출자가 제공한 마스킹(redaction) 패턴과 대체 텍스트를 사용합니다. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | 구성된 목록을 기준으로 주제 점수를 검사합니다. |
| `GuardrailChain.new(mode)` | `GuardrailMode` 아래에서 입력 및 출력 검사를 조립합니다. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | 에이전트의 입력과 출력에 별도의 검사를 연결합니다. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight 기본값은 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add`는 문서들의 빌린 슬라이스를 받습니다. 호출자는 지역
`List<Document>`를 만들고 그 슬라이스를 제네릭 저장소에 전달할 수
있습니다. 호출 이후에도 문서를 유지하는 저장소는 보관하는 데이터를
소유해야 합니다. HNSW 구현은 임베딩을 가진 문서들을 복제합니다.

`TextChunker.chunk`는 크기와 겹침(overlap)을 유니코드 스칼라 값 단위로
측정합니다. 구분자도 목표 크기에 포함됩니다. 목표 크기 4, 겹침 1,
구분자 `|`를 사용하면 `A𝄞|λ|界`는 `A𝄞|λ`와 `λ|界`를 생성합니다. 문단은
그대로 유지되므로 청크가 목표 크기를 초과할 수 있습니다.

`TextChunker.chunk_with_metadata(&text, &metadata)`는 문서 리스트를
반환합니다. 각 문서는 제공된 항목들, 0부터 시작하는 `chunk_index`, 그리고
`total_chunks` 개수를 담은 메타데이터 맵을 소유합니다. 텍스트 `source`는
문서 ID 접두사를 제공합니다. 예를 들어 source가 `manual`이면 `manual_0`과
`manual_1`이 생성됩니다. source가 없거나 다른 타입이면 접두사 `doc`이
부여됩니다. 입력 맵은 원래 내용을 유지합니다.

`Document.clone()`은 복사본에 자체 메타데이터 맵을 부여합니다. 원본
문서가 자신의 항목들을 유지하는 동안 복사본의 메타데이터 항목을 교체하거나
추가할 수 있습니다.

`HNSWIndex.search(&query, k)`는 유클리드 거리로 이웃의 순위를 매기고
최대 `k`개의 문서 ID와 유사도 점수 쌍을 반환합니다. 점수는 `1 / (1 + distance)`이므로
더 가까운 이웃이 먼저 나타납니다. `k = 0`인 검색은 빈 리스트를 반환합니다.

---

## 순수 수학 {#pure-mathematics}

검증 시스템과 `theory_interop`에서 사용하는 인터페이스, 실행 가능한 모델,
그리고 명시적 수학적 가정입니다. 지원 수준은 분기마다 다릅니다: 선언된
프로토콜, 부울(Boolean) 법칙 검사, 커널이 검증한 증명은 서로 다른 보장을
제공합니다.

- **`algebra`** — 군(group), 환(ring), 체(field), 격자(lattice), 가군(module).
- **`graph`** — 범주론적/단체의/스펙트럼 그래프 구조.
  `graph.dijkstra`는 음이 아닌 간선 가중치를 가진 유향 그래프의 한
  정점에서 최소 가중치를 계산합니다. 반환되는 `Map`은 시작 정점이 그래프에
  없더라도 시작 정점에 0을 할당하며, 도달할 수 없는 다른 정점들은 생략합니다.
  병렬 간선과 가중치 0인 간선도 동일한 경로 계산에 참여합니다. 인터프리터는
  `AdjacencyList`에서 이 알고리즘을 실행합니다. macOS에서는 최소 거리
  스캔에서 정수 범위 이터레이터를 해석하는 도중 네이티브 컴파일이 중단됩니다.
- **`category`** — 범주(category), 함자(functor), 자연 변환(natural transformation),
  수반(adjunction), 모나드(monad), 극한(limit), 여극한(colimit).
- **`topology`** — 일반 위상수학(point-set topology), 다양체(manifold), 호몰로지(homology).
- **`analysis`** (및 `analysis_axioms`) — 실해석학, 함수해석학, 측도론.
- **`logic`** — 타입으로서의 명제(propositions-as-types), 증명 항(proof term), 결정 가능성(decidability).
- **`hott`** — 큐비컬(cubical) HoTT: `I`, `HottPath`, `refl`, `transport`, `hcomp`,
  `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`, `Susp`, `Trunc`,
  `Quotient`, 그리고 구체적인 `PathInt` 캐리어(`refl_int`, `path_trans`,
  `path_inv`, `path_is_refl`). 몫(quotient) 프로바이더 `Q`는 `QuotientRelation<A>`를
  구현하는 관계 `R`을 사용합니다. 순서쌍 `(a, b)`에 대해 `R.at(a, b)`는 그 근거의
  타입을 제공합니다. 해당 타입의 증거(witness)가 주어지면 `Q.relate(a, b, witness)`는
  `Q.class(a)`에서 `Q.class(b)`로의 경로를 반환합니다.
- **`hott_theorems`** — 증명된 HoTT 수송(transport), 경로-군준(path-groupoid), `ap`,
  및 구체적 `PathInt` 정리(아래 참조).
- **`cubical`** — 구간 연산, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — 오페라드(operad), `E_n` 오페라드, ∞-오페라드.
- **`number_theory`** (및 `number_theory_axioms`) — 페아노(Peano) 자연수,
  소수, 가분성, 모듈러 산술.
- **`coding`** — 이진 `[7, 4, 3]` 해밍 부호 및 파노 평면 `PG(2, 2)`(아래 참조).

### 호모토피 타입 이론 정리(`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems`는 `axiom` 선언 없이 `core.math.hott`의
프리미티브 위에서 수송, 경로-군준(path-groupoid), 함자성 및 정수 경로
성질을 증명합니다:

| 그룹 | 증명 방출(discharge) 전술 | 증명된 정리 |
| --- | --- | --- |
| 수송 보조정리 (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| 타입의 군준 구조 (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| `ap`의 함자성 (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| 구체적 `PathInt` 및 등식 법칙 | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### 대수적 부호 이론(`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding`은 순수 비트 산술로 `F_2` 위의 완전 이진 `[7, 4, 3]`
해밍 부호와 그 가중치-3 계층인 7선 파노 평면(Fano plane) `PG(2, 2)`를
구현합니다. 워드는 `Int` 비트마스크이며, 좌표 `j ∈ 1..=7`은 비트 `j - 1`에
대응하고 패리티 검사 행렬 `H`의 열 `j`는 `binary(j)`이므로 좌표 `j`에서의
단일 비트 오류 신드롬(syndrome)은 `j`와 같습니다.

| 항목 | 시그니처 / 값 | 의미 |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | `[7, 4]` 해밍 부호의 패리티 검사 행 마스크 |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | 루프 없는 SWAR 1-비트 계수(`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | 가중치 법 2(`0` 또는 `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | 부호어에 대해 `0`, 또는 가장 가까운 고유 단일 비트 오류의 좌표 `1..=7` |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `hamming_syndrome(w) == 0`일 때만 `true` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | 단일 비트 오류 정정(부호어에 대해서는 항등) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | 좌표 `3, 5, 6, 7`에 `d0..d3`, 좌표 `1, 2, 4`에 패리티 비트를 배치하는 체계적 부호기 |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | 부호어에서 4비트 데이터 니블(`0..15`) 추출 |
| `hamming_codewords` | `fn() -> List<Int>` | 오름차순으로 정렬된 모든 16개 부호어 |
| `fano_lines` | `fn() -> List<Int>` | 7비트 가중치-3 부호어 마스크로 표현된 `PG(2, 2)`의 7개 파노 직선 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | `{0..6}`의 3점 부분집합 `{p, (p + 1) % 7, (p + 3) % 7}`로 표현된 7개 파노 직선 |

`core.math.coding`의 증명된 정리(`proof by auto`):
`hamming7_perfect_tiling`(16개 부호어 주위의 반지름-1 공들이 모든 128개
7비트 워드를 유일하게 타일링함) 및 `hamming7_weight_census`(정확한 가중치
분포 `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // 좌표 5 반전
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### 범주론 모델 및 법칙 근거 {#categorical-models-and-law-evidence}

`InfinityCategory`는 대상(object) 타입 `Object`, 사상(arrow) 타입 `Arrow`,
그리고 순수 끝점 연산 `source` 및 `target`을 선언합니다. `F: InfPresheaf<C>`인
`p: &F`에 대해 `p.sections(c)`는 대상 `c`에서의 해당 준층(presheaf)의
단면(section) 타입입니다. `f: C.Arrow`를 따른 제한(restriction)은
`p.sections(C.target(f))` 타입의 단면을 받아 `p.sections(C.source(f))`
타입의 단면을 반환합니다. 다른 준층이나 다른 끝점에서 온 단면은 두
타입이 일치한다는 근거가 필요합니다.

사이트(site)는 범주와 그 범주 위의 위상을 쌍으로 묶습니다. `category: C`와
`topology: J`(`J: GrothendieckTopology<C>`)가 주어지면 `Site.new(category, topology)`는
`Site<C, J>`를 생성합니다. `category()`와 `topology()` 메서드는 전달된
값들을 빌립니다. 예를 들어 하나의 대상과 그 항등 사상을 가진 범주에서,
가장 거친 위상(coarsest topology)은 체(sieve)가 항등 사상을 포함할 것을
요구합니다. 모든 체가 덮개가 되는 위상은 빈 체도 허용합니다.

종단(terminal) 모델 `point_simplicial_set()`은 `()` 타입의 대상 하나와
사상 하나를 가진 `InfinityTopos`를 구현합니다. 그 준층 표현은 빈 범주를
사용합니다. 각 차수에서 성분들의 유일한 빈 가족(empty family)은 꼭짓점
0에서의 상수 단체(constant simplex)에 대응합니다. 면(face)이나
퇴화(degeneracy) 연산을 취하면 다른 꼭짓점에서의 단체는 거부됩니다.
이 모델에서 `is_presentable()`은 `true`를 반환하며, `is_cocartesian_closed()`는
유일한 사상 위에서 평가(evaluation)와 전치(transposition)의 두 합성을
검사합니다. 두 메서드 모두 `Bool`을 반환합니다.
[종단 점 모델](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

`SheafInfinityTopos<C>` 모델은 `Topology`, 각 준층에 대한 층화(sheafification)
타입, 그리고 요네다(Yoneda) 매장을 위한 표현 가능 층(representable sheaf)
타입을 선언합니다. `site: Site<C, X.Topology>`에 대해
`construct_sheaf_topos<C, X>(site)`는 `X.from_site(site)`를 호출하고
호출자가 선택한 모델 `X`를 반환합니다.
[층 및 사이트 선언](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

기하 사상(geometric morphism) `f: X → Y`와 `g: Y → Z`에 대해
`compose_geometric(f, g)`는 `X`에서 `Z`로의 사상을 반환합니다.
`apply_direct_image(&simplex)`를 호출하면 `f` 다음 `g`의 직상(direct image)
작용을 적용합니다. `apply_inverse_image(&simplex)`를 호출하면 `g` 다음
`f`의 역상(inverse image) 작용을 적용합니다. 중간의 두 범주는 일치해야
합니다. `id_geometric<X>()`는 입력 단체를 보존하는 항등 작용을 제공합니다.
라이브러리는 수반(adjunction)과 좌완전성(left-exactness) 선언을 부울로
저장합니다. 단체 사상을 평가하면 해당 입력에서의 작용을 검사합니다.
[기하 사상 선언](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)는
명시적 대상 및 사상 캐리어를 가진 `Category<Obj, Mor>`를 노출합니다.
`Mor`는 평탄한(flat) 타입입니다: `source`와 `target`은 연산이지, 사상이
어떤 대상들을 연결하는지 제한하는 인덱스가 아닙니다. `compose(f, g)`는
**f 다음 g**(g after f)를 의미합니다. 그 시그니처는 `target(f) == source(g)`를
강제하지 않으므로, 일반 모델은 해당 정의역 조건을 명시적으로 처리해야
합니다.

`left_identity`, `right_identity`, `associativity` 메서드는 `Bool`을
반환합니다. 이들은 진단용 질의입니다. 프로토콜 적합성과 반환된 `true`는
보편적 범주 법칙을 입증하거나 커널 증명 값을 제공하지 않습니다.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)는
`Category<(), ()>`를 구현하는 `TerminalCategory`를 제공합니다. 대상이
하나이고 사상이 하나이므로 모든 사상 쌍이 합성 가능합니다. 항등, 합성,
소스 및 타깃 연산은 실행 가능하며, 법칙 질의는 이러한 연산으로부터
구성된 표현식들을 비교합니다. 소스 검사, 제네릭 범주 소비자, 그리고
VBC(Verum 바이트코드) 직렬화/실행은 이 구체적 모델을 활용합니다. 이는
Set, Cat 또는 Top의 구현이 아니며, 이 모듈은 보편적 접근 가능성(accessibility)이나
그로텐디크 구성(Grothendieck construction)의 증거를 제공하지 않습니다.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)는
`AccessibleCategory<Obj, Mor, kappa>`와 `LambdaPresentable<Obj, Mor, C, lambda>`에
캐리어를 유지하며, 여기서 `C`는 `Category<Obj, Mor>`를 구현해야 합니다.
표현 가능 대상(presentable object)의 `underlying_object`는 `Obj`를
반환합니다. 이 인터페이스들은 모델 요구 사항을 명시하며, 이들의 부울
질의는 정칙성(regularity), 표현 가능성(presentability) 또는 접근 가능성의
증명이 아닙니다. `axiom`으로 작성된 선언은 명시적 가정으로 남습니다.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)는
유한 표현(finite presentation)을 저장합니다. `FiniteCategory`를 생성하거나
테이블 항목을 추가하는 것만으로는 법칙이 인증되지 않습니다. 항등 및 합성
조회 API는 누락된 항목에 대해 빈 `Text`를 반환하므로, 호출자는 누락된
항목을 확립된 항등 사상이나 합성으로 해석해서는 안 됩니다.

별도의
[네이티브 유한 범주 검사기](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)는
유한 표현 스냅샷을 검증합니다. 모든 대상에 대한 항등 사상과 모든 합성
가능 쌍에 대한 합성을 요구하고, 끝점을 검사하며, 항등 및 결합 법칙
방정식을 검사합니다. 또한 사상을 교체할 때 영향을 받는 항목을 포함해
저장된 테이블 항목을 다시 검사합니다. 이 검사기는 Verum 표현 API에 의해
자동으로 호출되지 않으며, 열거된 유한 모델에 대한 성공이 무한 범주에
대한 주장을 증명하지는 않습니다.

### ∞-토포스 기초 {#topos-foundations}

최상위 `core.math` 모듈은 `core.math.algebra`에서 `OrthomodularLattice`를,
`core.math.analysis`에서 `MeasurableSpace`를, `core.math.category`에서
`SymmetricMonoidalCategory`를 다시 내보냅니다(re-export).

- **`quantum_logic`** — `EpistemicHilbertSpace`, 측도, 교환자(commutator).
- **`giry`** — `ProbabilityMeasure`, 지리(Giry) 모나드, `LlmOracle`.
  어휘 순서대로 점수를 제공하려면 `FunctorProposal.new(name, log_prob)`를
  사용하세요. 오라클의 `softmax_probs(&proposals)`는 동일한 순서로 제안당
  하나의 확률을 반환합니다. 온도 2에서 점수가 `2 * ln(3)`, 0, 음의
  무한대일 때 확률은 0.75, 0.25, 0이 됩니다. 음의 무한대는 제안을
  마스킹합니다. 빈 리스트는 빈 리스트를 생성합니다. 비어 있지 않은 리스트는
  유한한 점수를 포함해야 합니다. 이 메서드는 NaN과 양의 무한대를 거부하며,
  오라클은 양의 유한 온도를 요구합니다.
- **`epistemic`** — 유한 주장(claim) 그래프 및 상태 커버리지.
  `Theory.is_covered_by(&witnesses)`는 주장 ID에서 `EpistemicStatus`로의
  맵 리스트를 받습니다. 각 타깃 주장은 적어도 하나의 맵에서 자신의 상태
  이상으로 나타나야 합니다. 서로 다른 맵이 서로 다른 주장을 증언할 수
  있습니다. 빈 타깃은 빈 가족에 의해 덮입니다. 철회된(retracted) 타깃
  주장 역시 자신의 ID 아래에 증거가 필요합니다.
  [이론 및 상태 선언](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — 응집 구조(cohesive structure): Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — 유한 데이 합성곱(Day convolution), 요네다 단위원 및
  `CognitiveExtension`.
- **`sdg`** — 합성 미분 기하학(synthetic differential geometry): `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`), 및 양상 래퍼
  `ImModality` / `RhModality`.

#### 기댓값과 상대 엔트로피 {#expectations-and-relative-entropy}

`MeasuredSpace`는 기준 측도(reference measure)에 대해 스칼라 관측가능량(observable)을
적분하는 `integrate_reference`를 제공합니다. `Shared.new(space)`를 한 번
사용하고 동일한 기준 측도 위의 밀도(density)들에 해당 핸들의 복제본을
전달하세요. `ProbabilityMeasure.new(density, reference)`는
`fn(Float) -> NonNegative` 타입의 밀도를 요구하며, 여기서 `NonNegative`는
`core.math.constants`에서 가져옵니다. 생성자는 적분된 질량이 1과 최대
`1e-12` 이하로 차이 나는지 검사합니다. `measure.expect(&observable)`은
관측가능량에 밀도로 가중치를 부여합니다. 밀도가 0인 점은 그곳에서
관측가능량이 무한대이더라도 0을 기여합니다.

예를 들어 점 0과 1에 기준 가중치 2와 1을 부여한다고 가정해 봅시다.
밀도 `p = (1/8, 3/4)`와 `q = (1/4, 1/2)`는 각각 확률 `(1/4, 3/4)`와
`(1/2, 1/2)`를 제공합니다. `p`의 평균은 0.75입니다. 자연로그를 사용하면
`kl_divergence(&p, &q)`는 약 0.130812이고 역방향은 약 0.143841입니다.
`q`가 사라지는 곳에서 양의 `p` 질량을 가지는 집합은 양의 무한대를
산출합니다. `RadonNikodym.new(q, p)`는 `q`에 대한 `p`의 밀도를 제공하며,
여기서는 점 0에서 0.5, 점 1에서 1.5가 됩니다. 생성자는 `q`-영집합(null set)
위의 양의 `p` 질량을 거부합니다. 그 도함수는 공통 영점(null point)에서
값 0을 취합니다.

디랙(Dirac) 측도는 해당 지점에서 관측가능량을 평가합니다.
`giry_unit(reference, point)`로 생성하거나 밀도에 대해
`measure.into_giry()`를 사용하세요. `giry_map(mu, f, target)`은
관측가능량과 `f`를 합성하여 기댓값을 계산합니다. `giry_bind(mu, kernel)`은
`mu`에 대해 커널의 조건부 기댓값을 적분합니다. `mu`와 동일한 공유
소스를 사용하여 `MarkovKernel.new(source, target, conditional)`로 커널을
생성하세요. 두 커널을 합성하려면 첫 번째 타깃을 두 번째 소스와 공유하세요.

`core.math.quantum_logic.axiom_antitone(a, b)`와 `axiom_orthomodular_law(a, b)`는
`PartialEq`를 가진 `OrthomodularLattice`를 받습니다. 둘 다 `a.meet(b).eq(a)`로부터
순서를 도출합니다. `a ≤ b`일 때 첫 번째는 `b⊥ ≤ a⊥`를, 두 번째는
`a ∨ (a⊥ ∧ b) = b`를 검사합니다. `a ≤ b`가 거짓이면 두 함의 모두
성립합니다. `core.math.examples`의 `Bool2`와 `Pow2`가 이 동등성을
제공합니다.

`core.math.day_convolution`에서 `Presheaf<C>`는 기반 범주
`C: Category<Int, Int>`에 대한 단면 집합 핸들, 제한 및 함자성(functoriality)
함수를 보유합니다. 해당 범주 위의 두 준층을 쌍으로 묶으려면
`day_conv(base, f, g)`를 호출하세요. `convolve`의 다섯 인자는 빌린
합성곱, `SmcFull<C>`를 구현하는 빌린 증거, 타깃 대상, 그리고 한 대상에서
`f`와 `g`의 단면을 열거하는 두 함수입니다. `a ⊗ b`에서 타깃으로 가는
각 사상에 대해 결과는 단면 쌍당 하나의 `FactorizationTriple`을 포함합니다.
공개 필드는 `obj_a`, `obj_b`, `mor`, `fa`, `gb`입니다. 이 리스트는
여종(coend)의 자유 표현(free presentation)입니다. 여종 자체를 계산하려면
사상을 따른 재색인화(reindexing)로 몫을 취해야 합니다.
[데이 합성곱 선언](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>`은 `CohesiveStructure<H>`를 구현하는 모델을
받아 기반 토포스, 4개의 함자, 3개의 합성 양상(modality), 그리고 3개의
수반 증거를 `CohesiveToposData<H>` 레코드로 수집합니다.
`differentially_cohesive_data<H, M>`은 `DifferentiallyCohesive<H>` 모델을
받아 3개의 무한소 양상과 2개의 추가 수반을 `DifferentiallyCohesiveData<H>`에
포함합니다. 둘 다 `H: InfinityTopos`를 요구합니다. 모델은 정수 대상
핸들 위에서 동기 함수들을 제공합니다.

`composed_apply<H>(&modality, &handle)`은 내부 함수를 한 번 적용하고
그 결과를 외부 함수에 전달합니다. 양상은 선언된 주변 토포스(ambient topos)
`H`를 유지합니다. 내부 함수가 4를 더하고 외부 함수가 결과를 3배로
만들 때, 합성된 형태 양상(shape modality)은 핸들 `5`를 `27`로 매핑합니다.
[응집 선언](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

변환된 대상을 구성하고 페이로드에 대한 응집 법칙을 증명하려면 구체적인
주변 모델과 검증된 비교 사상이 필요합니다. `sdg`의 양상 래퍼들은
내부 값을 노출합니다.
[SDG 선언](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### 유한 체흐 덮개 {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`은
`Result<CechNerve, CechNerveError>`를 반환합니다. 레벨 `k`에서 하나의
성분은 덮개 내의 순서 있는 `k + 1`개 위치로 구성됩니다. 인덱스는 레벨
0부터 5까지를 나타내며 요청된 레벨들에 걸쳐 최대 `MAX_CECH_COMPONENTS`(1,000,000)개의
성분을 허용합니다. 덮개의 복사본을 할당하기 전에 개수를 검사합니다.
요청 시 개별 튜플을 계산합니다.

`component_count(level)`은 튜플의 수를 반환합니다. `component(level, ordinal)`은
사전식 위치 순서로 멤버 핸들을 반환합니다. `face(level, ordinal, position)`은
한 위치를 제거하고, `degeneracy(level, ordinal, position)`은 한 위치를
반복합니다. 이러한 연산들은 `Maybe`를 반환합니다. 서로 다른 위치에 있는
같은 핸들은 별도의 서수(ordinal)를 유지합니다. 덮개 `[1001, -12]`에 대해
레벨 1의 서수 2는 `[-12, 1001]`을 나타냅니다. 그 면(face)들은 서수 0과
1을 가집니다.

`check_descent(&restrictions, &local_sections, &nerve, candidate)`는
유한 집합 값 준층(set-valued presheaf)의 제안된 전역 정수 단면을
검사합니다. `to_member`가 후보를 덮개 멤버로 제한하는 `CechRestrictions`
구현을 제공하세요. `from_first`와 `from_second`는 두 지역 단면을 동일한
순서 있는 겹침(overlap)으로 제한합니다. 비어 있지 않은 덮개는 레벨 1을
요구합니다. 검사는 모든 지역 단면과 모든 순서 있는 겹침을 정확히 비교합니다.
실패는 누락된 데이터나 첫 번째 불일치를 식별합니다. 성공은 이 후보를
검증합니다. 모든 일치 가족(matching family)에 대한 단면의 존재성, 유일성,
그리고 고차 하강(higher descent)에는 추가적인 수학적 근거가 필요합니다.

호출자는 후보를 검사하기 전에 먼저 제한 사상(restriction map)을 제공하고
`compute_cech_nerve`가 반환한 `Result`를 처리해야 합니다.
[유한 체흐 선언](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### 기타 {#miscellaneous}

- **`complex`** — 복소수 (`Complex<T>`).
- **`category_finite`** — 유한 범주 표현: 대상, 사상, 항등 및 합성 테이블.
- **`bitvec`** — 검증된 하드웨어 및 암호학용 고정 폭 비트 벡터.
- **`observational`** — 관측 타입 이론 (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — 대수, 범주, 단체(simplicial) 및 위상 계층을 다루는
  동작 참조 구현.
- **`internal`** — `core.math.bytecode.FunctionBody`는 스칼라 산술,
  비트 수 및 텐서 메타데이터를 위한 직선형(straight-line) VBC(Verum 바이트코드)를
  내보냅니다. `core.math.mlir.MLIRBuilder`는 스칼라 MLIR을 내보냅니다.
  `emit`은 결과 타입을 추론하고 `emit_typed`는 요청된 타입을 검사합니다.
  두 빌더 모두 명령어를 추가하기 전에 피연산자 타입과 소유권을 검사합니다.
  생성된 코드를 실행하지 않고 바이트나 모듈 텍스트를 내보내려면 `finish`를
  사용하세요.

  `core.math.internal`에서 `ffi_symbol`은 사용자가 제공한 `FFIExport`
  항목들에서 정확한 라이브러리와 심볼 쌍을 조회합니다. 누락되거나 중복된
  일치는 오류를 반환합니다. `ffi_call_raw`는 등록된 어댑터를 호출하기
  전에 인자 개수(arity)를 확인합니다. 어댑터는 0개에서 3개의 `USize`
  인자를 받아 하나의 `USize`를 반환합니다. 조회는 절대 라이브러리를
  로드하거나 정수를 함수 주소로 취급하지 않습니다.

  `copy_bytes`와 `fill_bytes`는 쓰기 전에 전체 범위를 검증합니다. 하나의
  가변 바이트 슬라이스 내에서 겹치는 범위에는 `copy_bytes_within`을
  사용하세요. `compare_bytes` 함수는 0을 포함하여 부호 없는 바이트를
  비교합니다. 유효하지 않은 범위는 `Result.Err(ByteSpanError)`를 반환합니다.

  `Value.from_int(n)`은 `IntegerValue`를 반환합니다. 부호 있는 48비트
  정수는 하나의 VBC(Verum 바이트코드) 워드에 들어맞습니다. 이 범위를
  벗어나면 값은 `I64` 페이로드를 소유합니다. 원래 숫자를 복구하려면
  `to_int()`를 호출하세요. VM 테이블 인덱스는 인라인 워드로서 유효하지
  않습니다.

- **`simple` / `advanced`** — 편의 API / 세밀한 제어 API.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)`는
  기존 `List<Byte>`의 범위를 빌립니다. 범위가 초기화된 리스트 안에 들어가고
  그 바이트들이 연속된 주소를 차지할 때 `Maybe.Some(workspace)`를 반환합니다.
  빈 범위는 유효합니다. 범위를 벗어난 위치와 워드 크기 바이트 슬롯의
  비어 있지 않은 구간(span)은 `Maybe.None`을 반환합니다. 작업 공간(workspace)은
  제공된 호스트 주소 지정 가능 저장소(host-addressable storage)를 사용합니다.

  `workspace.alloc(size, alignment)`는 정확히 `size` 바이트의 가변
  슬라이스를 반환합니다. 정렬(alignment)은 부분 슬라이스의 시작 위치를
  포함하여 실제 저장소 주소에서 측정되는 2의 양의 거듭제곱입니다.
  공간이 부족하거나 정렬이 유효하지 않으면 `Maybe.None`을 반환하고 커서를
  유지합니다. 0바이트 요청은 정렬 패딩을 소비할 수 있습니다. 바이트 주소가
  없는 빈 저장소는 정렬 1을 지원합니다. `capacity()`는 원래 길이를
  보고하고, `used()`는 패딩을 포함하며, `remaining()`은 여전히 사용 가능한
  공간을 보고합니다. 반환된 슬라이스의 마지막 사용이 끝난 후 `reset()`은
  버퍼 전체를 다시 사용 가능하게 만들며 내용을 보존합니다.

  연속적인 예약을 수행하려면 `&mut Workspace`를 받는 함수에 작업 공간을
  전달하세요. `Maybe.Some`에서 추출한 지역 작업 공간에서 직접 두 번째
  `alloc`을 호출하면 첫 번째 슬라이스의 마지막 사용 이후에도 `E312`가
  보고될 수 있습니다.
- **`tactics`** — 증명 자동화를 위한 전술(tactic) 라이브러리.

---

## 기초 및 프레임워크 패키지 {#foundational-and-framework-packages}

과학 계산 및 순수 수학 계층과 함께 `core.math`는 정형 메타 분류,
증명 경계 감사 및 프레임워크 간 상호운용을 지원하는 4개의 하위 디렉터리와
최상위 MSFS 및 Diakrisis 모듈 집합을 호스팅합니다.

:::info{title="증명된 정리와 @framework 공리 구분하기"}
이 분기의 모듈들은 두 가지 구별되는 선언 종류를 결합합니다:

- **증명된 `theorem` 선언**은 Verum의 검증 스택(`proof by auto`,
  `proof by cubical` 등)으로 방출되며 인용하는 심볼 외에 새로운 외부
  가정을 도입하지 않습니다.
- **`@framework(<corpus>, "<citation>")` `axiom` 선언**은 외부 수학
  문헌의 결과를 인용하는 명시적 신뢰 경계 공준(postulate)입니다.
  `@framework` 공리에 대한 모든 추이적 의존성은 증명 인증서에 기록되며
  `verum audit --framework-axioms`로 열거됩니다.
:::

### `core/math/` 아래 하위 디렉터리 {#subdirectories-under-core-math}

| 하위 디렉터리 | 링(Ring) | 내용 | 증명된 정리 대 `@framework` 공리 |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols`는 Ring 2) | 외부 인용 패키지: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (메타 분류기), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; 중첩 하위 디렉터리 `owl2_fs/` (`types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion` 전반의 W3C OWL 2 Direct Semantics), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); 그리고 런타임 카탈로그 `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | 거의 대부분 순수 런타임 레지스트리 도우미(`registry.vr`)와 짝을 이룬 `@framework` 공리입니다. |
| `foundations/` | Ring 5 | `self_recognition` — Verum 커널 규칙의 증거 매개변수화(witness-parameterised) 미러(`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | `@framework(diakrisis, ...)` 공리만 포함합니다(증명된 `theorem` 선언 없음). |
| `rich_s/` | Ring 2 | 합리적 풍부 메타이론 `(R1)`–`(R5)` 캐리어(`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), 표준 구성원(`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie ∞-topos, cohesive, NCG, motivic), 그리고 독립성 반례 증거(`non_examples`). | `@framework(msfs, ...)` 공리만 포함합니다. |
| `s_definable/` | Ring 2 | S-정의 가능 구조의 클래스 `S_S`(`class_s_s`: `SSMembership`, `RefinedSSMembership`), 보조정리 3.4 공리 및 캐리어(`axioms`, `lemma_3_4`: `FormallySDefinable`), 그리고 `theorems`. | 혼합: `class_s_s`와 `axioms`는 `@framework(msfs, ...)` 공리를 선언하고, `lemma_3_4.vr`은 해당 공리들을 재내보내기하며 `msfs_lemma_3_4_outputs_in_s_s_global`을 증명하며, `theorems.vr`은 `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global`, `msfs_refined_ss_depth_nonneg`을 증명합니다. |

### 최상위 Diakrisis 및 MSFS 모듈 {#top-level-diakrisis-and-msfs-modules}

| 모듈 | 링(Ring) | 주요 타입 및 실행 가능 캐리어 | 증명된 `theorem` 대 `@framework` `axiom` 경계 |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, 구성적 증거(`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | `@framework(msfs, ...)` 공리만 포함(명제 2.2 / 2.3 및 `L_Abs = ∅` 반박) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | `@framework(diakrisis, ...)` 공리만 포함(우주 상승 `κ_1 → κ_2`, Drake 반사, 비표현성, 조밀한 2-비도달 기수 한계) |
| `core.math.meta_cls` 및 `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | 분리: `meta_cls.vr`은 `@framework(msfs, ...)` 단계 공리를 선언하고, `meta_cls_theorems.vr`은 해당 증거들 위에서 `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full`, `msfs_theorem_9_6_meta_classification_stabilization_full`을 `theorem`으로 증명합니다 |
| `core.math.syn_mod_axioms` 및 `core.math.syn_mod` | Ring 2 | `Syn(F)` / `Mod(F)` 범주론적 캐리어 및 접근 가능성 브리지 | 분리: `syn_mod_axioms.vr`은 `@framework(msfs, ...)` 공리를 선언하고, `syn_mod.vr`은 `msfs_definition_3_3_o2_via_accessibility` 및 `syn_mod_lemma_3_4_steps_2_3`을 `theorem`으로 증명합니다 |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | `@framework(msfs, ...)` 공리만 포함(정의 4.4 및 AFN-T 단계 브리지) |
| `core.math.dual_absolute_layer` 및 `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness`, 및 증거 단계 프로토콜 | 분리: `dual_absolute_layer.vr`은 `@framework(msfs, ...)` 공리를 선언하고, `dual_absolute_layer_theorems.vr`은 `msfs_theorem_10_4_ac_oc_morita_duality_full`을 `theorem`으로 증명합니다 |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | 증명된 `theorem` (`diakrisis_refined_t_alpha_rank_nonneg`); `axiom` 선언 없음 |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | 증명된 `theorem` (`open_question_status_dichotomy`); `axiom` 선언 없음 |

---

## 함께 보기 {#see-also}

- **[simd](/ko/docs/stdlib/simd)** — `math.tensor`가 내부적으로 사용하는 SIMD 벡터.
- **[intrinsics](/ko/docs/stdlib/intrinsics)** — 원시 CPU/GPU 기본 연산.
- **[theory_interop](/ko/docs/stdlib/theory-interop)** — `math.infinity_topos`, `math.kan_extension` 및 `math.giry`를 사용하는 이론 레지스트리, 번역, 일관성 감사 및 MSFS 좌표.
- **[action](/ko/docs/stdlib/action)** — `core.math`와 짝을 이루는 DC 측 실행(enactment) 및 클라이슬리 모나드 카탈로그.
- **[architecture](/ko/docs/stdlib/architecture)** — `@arch_module` 기초 및 MSFS 계층(stratum) 어노테이션.
- **[proof](/ko/docs/stdlib/proof)** — 수학 모듈 의무를 검증하는 증명 인증서.
- **[검증 → 큐비컬 및 HoTT](/ko/docs/verification/cubical-hott)** — `math.hott`와 `math.hott_theorems`가 모델링하는 큐비컬 경로 타입.
- **[검증 → 프레임워크 공리](/ko/docs/verification/framework-axioms)** — `core.math.frameworks`의 `@framework` 공준 감사.
