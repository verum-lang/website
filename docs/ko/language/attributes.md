---
sidebar_position: 18
title: 속성
description: "Verum의 컴파일 타임 @name 어노테이션: 파생(derive), 메모리 레이아웃, 검증, FFI, 최적화, 테스트 및 조건부 컴파일."
locale: "ko"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/ko/docs/language/attributes"
---

# 속성 {#attributes}

속성(`@name` 또는 `@name(args)`로 표기)은 바로 뒤에 오는 선언, 블록, 필드,
배리언트, `match` 분기 또는 루프에 부착되는 컴파일 타임 어노테이션입니다. 속성은
프로토콜 파생, 메모리 레이아웃, 검증 전략, FFI 링크, 최적화 힌트, 테스트 및
조건부 컴파일을 제어합니다.

이 페이지는 사용 가이드입니다. 속성별 전체 표와 검증 코드는
**[속성 레지스트리](/ko/docs/reference/attribute-registry)**를 참고하십시오.

## 빠른 시작 {#quick-start}

하나의 실행 가능한 파일에서 타입과 도우미 함수에 `@derive(Clone, PartialEq, Eq)`, `@repr(C)`, `@inline(always)`를 함께 적용해 봅니다:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## 문법 {#syntax}

```verum
@derive(Clone, PartialEq)                  // 타입에 적용
@verify(thorough)                          // 함수에 적용
@cfg(feature = "gpu")                      // 임의의 항목이나 블록에 적용
@test                                      // 단위 테스트 표시
public fn api_entry() { ... }
```

형태:

- `@name` — 인자 없는 속성.
- `@name(arg1, arg2)` — 위치 인자.
- `@name(key = value)` 또는 `@name(key: value)` — 이름 있는 인자(새 코드에서는 `=`를
  권장하며, 문법상 `=`와 `:` 모두 허용됩니다).

속성은 항상 **뒤따르는** 항목에 부착됩니다. 모듈 수준 속성(`@profile(systems)`,
`@no_implicit_prelude`, `@cfg(...)` 등)은 `module` 헤더 바로 위에 배치합니다.
Verum은 일관되게 `@` 접두사를 사용하며 대괄호 기반 속성 문법은 없습니다.

## 주요 속성 계열 {#common-attribute-families}

### 파생 — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

일반 소스 컴파일 경로에서 컴파일러는 다음을 확장합니다:

- 명목(nominal) 레코드 및 합 타입에 대한 `Clone`(`Copy` 필드에 선택적 `@clone(copy)` 포함),
  `PartialEq`, `Eq`, `Hash`.
- 비어 있지 않은 프로젝트 레코드에 대한 `Ord` 및 `Default`(`PartialOrd`는 `Ord`에 대한
  표준 라이브러리의 포괄 구현(blanket implementation)을 통해 자동으로 제공됩니다).

`@derive(...)`에 지원되지 않는 프로토콜을 요청하면 `W0507` 경고가 발생합니다.
해당 프로토콜은 `implement Proto for T { ... }`로 명시적으로 구현하십시오.
**[파생된 프로토콜 구현](/ko/docs/language/meta/derives)**을 참고하십시오.

### 레이아웃 — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // C 호환 레이아웃
@repr(transparent) type Wrapper is (Int);                   // 내부 타입과 동일한 레이아웃
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // 16바이트 정렬 강제
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // 필드 간 패딩 제거

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr`은 **타입에만** 유효합니다(함수에는 절대 사용할 수 없습니다). `@bitfield`는
`@repr`이나 `@packed`와 함께 사용할 수 없습니다.

### 검증 — `@verify` {#verification-verify}

```verum
@verify(runtime)           // 런타임 단언문만 사용
@verify(static)            // 정적 타입 수준 및 CBGR 검사
@verify(formal)            // 전체 SMT 검증 (권장 프로덕션 기본값)
@verify(fast)              // 짧은 타임아웃; 어려운 목표는 포기할 수 있음
@verify(proof)             // 사용자 제공 전술 증명, 커널 재검증
@verify(thorough)          // 확장 타임아웃 + 종료 검사 포함 포트폴리오 경합
@verify(reliable)          // thorough + 이중 솔버 만장일치 합의
@verify(certified)         // reliable + 커널 재검증된 내보내기 가능한 증명 인증서
@verify(synthesize)        // 명세로부터 항(term) 합성
@verify(complexity_typed)  // 유계 산술 다항 시간 검증
@verify(coherent_static)   // 정적 연산 일관성(coherence) 검사
@verify(coherent_runtime)  // coherent_static + 런타임 모니터 방출
@verify(coherent)          // 양방향 정적 + 런타임 일관성 전체 검증
```

전략은 **어떤 종류의 보증**을 원하는지를 제어하며, 솔버 하위 시스템은 기능
라우터(capability router)를 통해 의무를 해소할 **백엔드**를 선택합니다.

**전략 의미론:**

| 전략 | SMT? | 타임아웃 배수 | 교차 검증 | 인증서 내보내기 | 사용 시점 |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | 해당 없음 | — | — | 개발/디버그, 런타임 비용 감수 |
| `static` | — | 해당 없음 | — | — | 구조적 / CBGR 전용 검사 |
| `formal` | ✓ | 1× | — | — | 정제 의무를 위한 기본값 |
| `proof` | ✓ / 전술 | 1× | 커널 재검증 | — | 사용자 제공 전술 증명 |
| `fast` | ✓ | 0.3× | — | — | IDE / 입력 중 검사, 부분 커버리지 허용 |
| `thorough` | ✓ | 2× | 포트폴리오 | — | 릴리스 빌드, 필수 불변식 및 종료 검사 |
| `reliable` | ✓ | 2× | 이중 솔버 합의 | — | 솔버 합의가 필요한 고신뢰 코드 |
| `certified` | ✓ | 3× | 포트폴리오 + 커널 리플레이 | ✓ | 내보내기 가능한 증명 인증서 배포 |
| `synthesize` | ✓ | 5× | — | — | 명세로부터 함수 본문 도출 |
| `complexity_typed` | ✓ | 유계 | — | — | 유계 산술 다항 시간 단편 |
| `coherent_static` | ✓ | 1× | — | — | 컴파일 타임 연산 일관성 검사 |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` 및 런타임 모니터 방출 |
| `coherent` | ✓ | 2× | 양방향 | — | 정적 + 런타임 일관성 전체 검증 |

솔버 측 세부 설정(타임아웃, 메모리 상한, 양화사 전략, 캐싱)은 `verum.toml`의
`[verify.solver]` 아래에 위치합니다. **[검증 → 솔버 튜닝](/ko/docs/verification/solver-tuning)** 및
**[검증 → SMT 라우팅](/ko/docs/verification/smt-routing)**을 참고하십시오.

**우선순위** (높음 → 낮음):

1. CLI 플래그 (`verum verify --mode thorough` 또는 `-m thorough`).
2. `--verify-profile <name>`이 설정된 경우 `[verify.profiles.<name>]`.
3. 항목에 붙은 `@verify(<strategy>)` 속성.
4. 최상위 `[verify].default_strategy`.
5. 내장 기본값 (`formal`).

:::note{title="매니페스트의 모듈별 재정의"}
`[verify.modules."<path>"]`는 `verum.toml` 매니페스트 파서에서 향후 확장을 위해
예약된 섹션으로 허용되지만, 모듈별 디스패치는 아직 검증 파이프라인에 연결되어
있지 않습니다. 활성 재정의에는 항목 수준의 `@verify(...)` 속성이나
`--verify-profile`과 함께 이름 있는 `[verify.profiles.<name>]` 프로파일을
사용하십시오.
:::

`@verify`는 중복 사용할 수 없습니다(한 항목에 두 번 쌓으면 `W0403`). 폴백 전략은
하나의 속성 안에서 연쇄 지정하십시오(`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... 형식 증명 본문 ...
}
```

프로젝트 전역의 폴백 검증은 `verum.toml`에서 `[verify].default_strategy`(검증
파이프라인용) 및 `[profile.<name>].verification`(빌드 프로파일용)을 통해 구성합니다:

```toml
[verify]
default_strategy = "formal"       # 문법의 13개 전략 중 하나

[profile.release]
verification = "certified"        # 임의의 전략 또는 "none" (소문자, 밑줄 없음)
```

| 설정 | 기본값 | 허용되는 값 |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | 문법의 13개 전략 중 하나 (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` 또는 소문자로 직렬화된 임의의 검증 수준 (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### 결정성 — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // 비결정적 피호출자에 대해 경고 (기본값)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // 비결정적 피호출자에 대해 오류
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp`는 함수를 비트 단위까지 재현 가능한 부동소수점 의미론으로 고정하는
**핵심 FP 결정성 계약(load-bearing FP-determinism contract)**입니다:

1. **반올림 모드** — round-to-nearest-even; 본문에서 `with_rounding(...)` 스코프를 열 수 없습니다.
2. **FMA 축약 금지** — 네이티브 FMA가 있는 하드웨어에서도 코드 생성기가 분리된 `mul` + `add` 명령어를 방출합니다.
3. **수학 라이브러리 제한** — 초월 함수 호출은 표준 [`core.math.ieee754_deterministic`](/ko/docs/stdlib/math) 부분집합으로 제한됩니다. 플랫폼 `libm` 함수 호출은 플래그됩니다.

이 속성은 전파됩니다. 비-deterministic-fp 피호출자를 호출하면 `@deterministic_fp`에서는
경고가, `@deterministic_fp(strict)`에서는 컴파일 오류가 발생합니다.

#### `pure fn`과 분리된 이유 {#why-this-is-separate-from-pure-fn}

`pure fn`(및 그 별칭인 `@pure`)은 컴파일 타임 `Pure` 계산 속성(부작용 없음, 런타임 비용 0)을
선언합니다. FP 결정성은 이와 독립된 축입니다. 함수는 순수하지만 하드웨어 의존적(FMA 또는
플랫폼 `libm` 사용)일 수도 있고, 비순수하지만(로깅을 수행하면서도 부동소수점 연산은
결정적 부분집합으로 제한) FP 결정적일 수도 있습니다.

| 경로 | 권장 사항 |
|---|---|
| 합의 블록 해시 / 상태 루트 계산 | `@deterministic_fp(strict)` |
| 홀론 밀도 행렬에 대한 CPTP / Lindbladian 단계 | `@deterministic_fp(strict)` |
| STARK / Halo2 트레이스 다항식 생성 | `@deterministic_fp(strict)` |
| 재현 가능한 빌드의 수치 커널 | `@deterministic_fp(strict)` |
| 성능 중심 UI 렌더링, 시뮬레이션 핫 루프 | 어노테이션 생략 (FMA + 네이티브 수학 허용) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### 최적화 — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize`는 루프나 함수에서 `@vectorize`, `@vectorize(force)`, 또는
  `@vectorize(width: N)`을 허용합니다.
- `@unroll(N)`과 `@unroll(full)`은 **루프**에 적용됩니다(`@no_unroll`은 언롤링을 비활성화합니다).
- 충돌하는 쌍(`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`,
  `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`)은 `W0402`를 발생시킵니다.

### 테스트 — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### 조건부 컴파일 — `@cfg` {#conditional-compilation-cfg}

하나의 선언에 쌓인 조건들은 모두 참이어야 합니다. 합 타입의 케이스(case)에 붙은 조건은
해당 케이스의 존재 여부를 제어합니다. 이름 있는 페이로드 필드에 붙은 조건은 생성자와
패턴에서 사용할 수 있는 필드를 제어합니다.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

macOS에서는 `Data`가 하나의 필드를 가지며 `Darwin`을 사용할 수 있습니다. Windows에서는
`Data`에 `extra`도 포함되며, AArch64에서 `ArmWindows`를 사용할 수 있습니다.

`@cfg`는 선언에만 국한되지 않습니다. **문장 블록**, **`implement` 블록 내부의 메서드**를
게이팅할 수도 있으며, **`Bool` 값**으로 읽을 수도 있습니다:

```verum
fn tune() {
    // 문장 블록: 제외된 블록은 컴파일되지 않을 뿐 아니라 타입 검사도
    // 거치지 않으므로 플랫폼 전용 이름을 참조할 수 있습니다.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // 값 위치: 술어 자체의 진리값.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

게이팅된 블록은 **문장(statement)**이며 값을 생성하지 않으므로, `@cfg` 블록의 연쇄는
함수의 꼬리 표현식(tail expression)이 될 수 없습니다:

```verum
// 잘못됨 — 본문이 두 개의 문장으로 구성되어 `pick`이 Unit을 반환합니다:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

명시적 `return` 문을 사용하거나(목록에 없는 플랫폼을 위한 폴백 꼬리 표현식 포함),
분기가 값일 때는 술어를 `if` 표현식으로 끌어올리십시오:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

`implement` 블록 내부에서는 플랫폼별 메서드 정의를 직접 게이팅하십시오:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

제외된 본문은 타입 검사 전에 제거되므로 해당 타겟에 특화된 임포트와 내장 연산을
사용할 수 있습니다. 게이팅된 블록에서만 필요한 임포트에는 일치하는 `@cfg(...)`를
함께 붙여야 합니다.

### 직렬화 도우미 {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### 유효성 검사 {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### 문서화 {#documentation}

`///` 주석은 `@doc("...")`로 디슈거(desugar)됩니다. 문서를 프로그래밍 방식으로
생성할 때는 `@doc("...")`를 명시적으로 부착하십시오.

### 프로그램 추출 {#program-extraction}

```verum
// 구성적 증명을 실행 가능한 코드로 추출 (기본 Verum 타겟).
@extract
public fn double(n: Int) -> Int { n + n }

// Lean 4로 추출.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 증명 검사된 표면 시그니처를 유지하면서 검증된 명세를 런타임 내장 연산에 바인딩.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

**[검증 → 프로그램 추출](/ko/docs/verification/program-extraction)** 및
**[참고 → 속성 레지스트리](/ko/docs/reference/attribute-registry#program-extraction)**를
참고하십시오.

## 속성 대상 {#attribute-targets}

등록된 모든 속성은 자신이 어노테이션할 수 있는 AST 대상(함수, 타입, 필드, 배리언트,
`implement` 블록, 프로토콜, 모듈, 루프, 문장, 표현식, 매개변수 또는 정적 항목)을
지정합니다.

컴파일러는 대상 규칙을 직접 강제합니다:

- 함수에 `@repr(...)`을 적용하면 `verum check`, `verum verify`, `verum run` 전반에서
  **무조건 거부**됩니다:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- 그 외의 대상 불일치는 `W0401`(`@name is not valid on <target>`)을, 알 수 없는
  속성 이름은 `W0400`(엄격 검증 모드에서는 `W0402`)을, 충돌은 `W0402`를, 중복된
  단일 속성은 `W0403`을 발생시킵니다.

각 속성의 허용 대상은 **[속성 레지스트리](/ko/docs/reference/attribute-registry)**를
참고하십시오.

## 사용자 정의 속성 {#custom-attributes}

컴파일 타임 핸들러는 표준 메타 컨텍스트(`AstAccess`, `TypeInfo`, `CompileDiag`,
`Hygiene`)를 사용하는 `meta fn` 선언으로 작성하며, `@derive_macro("Name")`,
`@tagged_literal("tag")`, 또는 `@interpolation_handler("name")`로 등록합니다.
권고 속성(advisory attribute)은 `core.meta.attribute.Attribute`를 통해 직접 검사할
수도 있습니다.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // 컴파일 타임에 `content`를 검증하고 `quote { ... }`로 토큰을 방출합니다.
    quote { Bytes.from_hex($content) }
}
```

전체 등록 및 확장 모델은 **[메타프로그래밍](/ko/docs/language/meta/overview)**과
**[네 가지 매크로 종류](/ko/docs/language/meta/macro-kinds)**를 참고하십시오.

## 속성 중첩 {#stacking}

여러 속성을 선언 위에 위에서 아래로 쌓을 수 있습니다:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

컴파일러는 스택의 모든 속성을 대상 항목에 대해 검증하며 충돌 및 비반복 중복을
검사합니다.
