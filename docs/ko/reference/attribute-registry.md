---
sidebar_position: 4
title: "어트리뷰트 레지스트리"
description: "Verum 선언 어트리뷰트, 유효한 적용 대상, 인자 및 검증 규칙에 대한 전체 레퍼런스입니다."
locale: "ko"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/ko/docs/reference/attribute-registry"
---

# 어트리뷰트 레지스트리 {#attribute-registry}

용도별로 정리한 모든 표준 선언 어트리뷰트입니다. 각 표에는 어트리뷰트 표기법,
유효한 적용 대상, 그리고 의미론이 나열되어 있습니다.

선언 어트리뷰트는 파서의 어트리뷰트 검증기(`crates/verum_fast_parser/src/attr_validation.rs`)와
표준 어트리뷰트 레지스트리(`crates/verum_types/src/attr/standard.rs`)에 의해 검증됩니다.
`standard.rs`에 정의된 모든 어트리뷰트는 컴파일러가 소비하는 명세 어트리뷰트 및
`@builtin_*` 접두사와 함께 `attr_validation.rs`에서 인식됩니다.

:::caution{title="어트리뷰트 검증 코드 및 미등록 이름"}

파서 검증기는 선언 어트리뷰트에 대해 네 가지 진단 코드를 발생시킵니다.

| 코드 | 의미 |
|------|------|
| `W0400` | 알 수 없는 어트리뷰트입니다(기본 모드에서는 no-op 경고로 허용됩니다). |
| `W0401` | 유효한 어트리뷰트가 지원되지 않는 대상에 배치되었습니다(예: 필드의 `@inline` 또는 함수의 `@value`). |
| `W0402` | 하나의 항목에 충돌하는 어트리뷰트 쌍이 있거나(`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`), 엄격 모드(`allow_unknown = false`)에서 알 수 없는 어트리뷰트가 거부되었습니다. |
| `W0403` | 반복할 수 없는 어트리뷰트가 중복되었습니다(`@inline`, `@cold`, `@hot`, `@repr`, `@derive`, `@verify`, `@specialize`, `@align`, `@packed`, `@optimize`, `@test`, `@bench`, `@ignore`, `@profile`, `@feature`). |

또한 함수에 `@repr`을 사용하는 것은 파이프라인 대상 검증(`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`,
`phase_type_check`에서 호출됨) 중에
무조건 컴파일 오류로 거부됩니다.

**현재 미등록 상태인 어트리뷰트(`W0400` 발생):** 다음 이름들은 설계 수준 또는
지원되지 않는 어노테이션으로 문서화되어 있으며 `attr_validation.rs`에 등록되어 **있지 않습니다**.

- `@cap` — 내장 권한 부여 어노테이션으로는 지원되지 않습니다([capabilities](/ko/docs/stdlib/security/capabilities) 참조).
- `@fuzz` — VCS 퍼즈 하네스(fuzz-harness) 어노테이션입니다(컴파일러의 어트리뷰트 테이블에 없음).
- `@requires_runtime` — 등록되지 않은 런타임 기능 의존성 마커입니다(구현되지 않았으며 소스에서 `W0400`을 발생시킵니다).
- `@tactic` — 증명 전술(tactic)은 어트리뷰트가 아니라 tactic 구문으로 선언됩니다.
- `@vbc_direct_lowering` — 내부 로어링(lowering) 마커이며 등록된 소스 어트리뷰트가 아닙니다.

**Verum 명명 규칙:** Verum은 `meta fn`, `meta name(...) { ... }`,
`@derive_macro("Name")`, `@tagged_literal("tag")`, `@interpolation_handler("name")`로
매크로를 선언하며, 이들은 모두 등록되어 있습니다. 표준 표기인 `@noreturn`,
`@offset(N)`, `@ignore`를 사용하십시오.

:::

## 빠른 시작 {#quick-start}

어트리뷰트 레지스트리가 검사하는 레코드와 헬퍼 함수에 `@derive(Clone, PartialEq, Eq)`, `@repr(C)`, `@inline(always)`를 함께 적용해 보겠습니다:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## 파생(Derive) {#derive}

| 어트리뷰트 | 적용 대상 | 결과 |
| --- | --- | --- |
| `@derive(Clone)` | 명목(nominal) 값 타입 | 구성 요소의 선언된 연산을 사용하여 값을 재구성합니다. |
| `@clone(copy)` | `Clone`을 파생하는 타입의 이름 있는 필드 | 저장된 값을 정확히 복사합니다. 캐리어에 `Copy`가 필요하며 필드의 선언된 정제(refinement)를 보존합니다. |
| `@derive(PartialEq)` | 명목 값 타입 | 필드 구현을 사용하여 구조적 비교를 생성합니다. |
| `@derive(Eq)` | 명목 값 타입 | 구조적 비교를 생성하며 구성 요소에 `Eq`가 필요합니다. |
| `@derive(Hash)` | 명목 값 타입 | 필드와 합 타입의 활성 판별자(discriminator)를 해싱합니다. |
| `@derive(Ord)` | 비어 있지 않은 프로젝트 레코드 | 사전순 비교를 생성합니다. 표준 라이브러리는 `Ord`에 대한 포괄 구현(blanket implementation)을 통해 `PartialOrd`를 제공합니다. |
| `@derive(Default)` | 비어 있지 않은 프로젝트 레코드 | 필드 타입의 기본값으로부터 레코드를 생성합니다. |

프로젝트에서 지원되지 않는 derive를 사용하면 `W0507`이 발생합니다. `Copy`,
직렬화, 디스플레이 또는 빌더가 필요한 타입은 도구에 등록된 derive 생성기를 통해
구축하지 않는 한 해당 계약의 명시적 구현이 필요합니다.
[파생 프로토콜 구현](/ko/docs/language/meta/derives)을 참조하십시오.

## 레이아웃 {#layout}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@repr(C)` | type | C 호환 레이아웃, 필드 재배치 없음 |
| `@repr(transparent)` | type (단일 필드) | 내부 필드와 동일한 레이아웃 |
| `@repr(align(N))` | type | 정렬(alignment)을 `N`바이트로 강제 |
| `@repr(packed)` | type | 필드 간 패딩 없음 |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | 합 타입 | 판별자(discriminant) 너비 선택(부호 있는 `Int8`..`Int64`, `Byte`, `USize`/`ISize`, 및 `u8`..`u64` 같은 소문자 별칭도 허용됨) |
| `@align(N)` | type, field | 정렬을 `N`바이트로 강제 |
| `@packed` | type | 필드 간 패딩 제거(`@bitfield`와 충돌) |
| `@bitfield` | type | 패킹된 비트필드 컨테이너 선언(`@repr` 및 `@packed`와 충돌) |
| `@bits(N)` | field | `@bitfield` 타입 내 필드의 비트 너비 `N` 지정 |
| `@offset(N)` | field | 성긴(sparse) `@bitfield` 레이아웃에서 명시적 비트 오프셋 `N` 지정 |
| `@endian(big \| little \| native)` | type, field | 멀티바이트 비트필드 및 직렬화의 바이트 순서 지정 |
| `@register_block` | type | 메모리 매핑 하드웨어 레지스터 블록 표시 |
| `@used` | static, const | 심볼의 죽은 코드 제거(dead-code elimination) 방지 |

[타입 레이아웃 질의](/ko/docs/language/type-properties)는 단일 부호 없는 8비트,
16비트 또는 32비트 표현에 대해 모든 배리언트에 데이터가 있는 합 타입의 크기와
정렬을 도출할 수 있습니다. 첫 번째 필드는 다음 8바이트 경계에서 시작합니다.

## 검증 {#verification}

`@verify` 어트리뷰트는 **의미론적 전략(semantic strategy)**을 인자로 받습니다.
기저 솔버(단일 어댑터, 포트폴리오 등)는 기능 라우터(capability router)가
선택하는 구현 세부 사항입니다. 전략들은 엄격하게 단조 증가하는 ν-순서수 사다리(ν-ordinal ladder)에
배치되며, 전체 사다리와 실행 의미론은
**[검증 → 점진적 검증](../verification/gradual-verification.md)**을
참조하십시오.

문법에서 허용되는 전체 목록은 다음과 같습니다.

| 어트리뷰트 | 적용 대상 | ν-순서수 | 의미론 |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)` | fn, type | 0 | 런타임 단언(assertion) 검사만 수행하며 형식 증명은 하지 않음 |
| `@verify(static)` | fn, type | 1 | 정적 타입 수준 검증만 수행 |
| `@verify(fast)` | fn, type | 2 | 빠른 검증에 최적화(타임아웃이 단축된 기능 라우터 사용); 어려운 목표에서는 완전성을 희생할 수 있음 |
| `@verify(complexity_typed)` | fn, type | < ω (n) | 유계 산술 검증(V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); 다항 시간; CI 예산 ≤ 30초. 암호 프로토콜, 실시간, 임베디드에 사용 |
| `@verify(formal)` | fn, type | ω | 기본 전략을 사용한 전체 SMT 검증(권장 프로덕션 기본값) |
| `@verify(proof)` | fn, type | ω + 1 | 사용자 제공 전술(tactic) 블록; 커널이 재검사함. SMT보다 상위이며 귀납법을 허용함. 정리 / 기초 보조정리에 사용 |
| `@verify(thorough)` | fn, type | ω · 2 | 최대 완전성; 확장 타임아웃을 사용한 포트폴리오 경합; `decreases` / `invariant` / `frame` 필수 |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + 교차 솔버 합의: 독립적인 두 솔버 어댑터가 모두 UNSAT를 반환해야 함; 불일치 시 → UNKNOWN |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + 인증서 구체화, 커널 재검사, 다중 포맷 내보내기 — `.verum-cert` 내보내기(Coq / Lean / Dedukti / Metamath)에 필수 |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | 약한 연산 일관성(weak operational coherence) — α-cert + 기호적 ε-claim; `\|P\|·\|φ\|`에 대한 다항 시간; CI ≤ 60초 |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | 하이브리드 연산 일관성 — α-cert + 런타임 ε-모니터; 트레이스 유계; CI ≤ 5분 |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | 엄격한 연산 일관성 — α/ε 양방향 검사; 단일 지수 시간; CI ≤ 30분. 완전한 연산 일관성이 요구되는 안전 필수 코드에 사용 |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | 합성(synthesis) 모드 — 명세를 검사하는 대신 이를 만족하는 항(term)을 생성; 기능 라우터가 합성 가능 어댑터(SyGuS 기반)로 디스패치 |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | 외부 프레임워크에서 차용한 신뢰할 수 있는 공리로 문장을 표시함. `verum audit --framework-axioms`로 노출됨. |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | 프레임워크 간 번역 브리지 인용. |

검증 *폴백 체인(fallback chain)*을 표현하기 위해 여러 전략을 연쇄(`@verify([proof, static, runtime])`)할 수 있습니다.
가장 먼저 성공하는 전략이 채택되며, 뒤따르는 전략들은 앞선 전략이 해소하지 못한
의무(obligation)에 대한 안전망 역할을 합니다. 체인은 왼쪽에서 가장 신뢰도 높은 순으로 작성합니다.
커널 측 전략 사다리는 엄격한 단조성을 강제하므로 `@verify([runtime, proof])`는
잘못 구성된 체인으로 거부됩니다.

## 안전성 {#safety}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@trusted` | fn | unsafe 연산이 포함되더라도 검증된 안전 함수로 표시(감사 추적) |
| `@unsafe_fn` | fn | unsafe 컨텍스트가 필요한 함수로 표시 |
| `@must_use` / `@must_use("msg")` | fn, type | 반환값이 사용되지 않으면 경고 |
| `@must_consume` | type | `type linear`의 별칭 — 값을 정확히 한 번 소비해야 함 |
| `@must_handle` | type | 호출자가 반드시 처리해야 하는 오류/결과 타입 |
| `@noescape` | param | 관리되는 매개변수 대여(borrow)를 동기 호출 범위로 제한 |
| `@unreachable` | match arm, expr | 이 코드 경로에 도달할 수 없음을 명시 |
| `@pure` | fn | 부수 효과가 없음을 단언하는 어트리뷰트 별칭(`pure fn` 수식어 사용 권장) |
| `@deterministic_fp` | fn | 비트 단위까지 재현 가능한 부동소수점 의미론. 반올림 모드를 최근접 짝수(round-to-nearest-even)로 고정; FMA 축약 금지; libm 호출을 `core.math.ieee754_deterministic`으로 제한. 기본값은 비결정적 피호출자 경고. |
| `@deterministic_fp(strict)` | fn | 엄격 모드: 비결정적 부동소수점 피호출자 호출을 경고가 아닌 컴파일 타임 오류로 처리 |
| `@constant_time` | fn | 암호화 코드 경로를 상수 시간(constant-time)으로 표시 |

참고: 순수 함수 상태는 `@pure` 대신 함수 시그니처에서 **`pure fn`** 키워드 수식어를
사용하는 것이 표준입니다(런타임 오버헤드 없이 컴파일 타임에 `verum_types::computational_properties`가
추적함). **[언어 → 어트리뷰트](/ko/docs/language/attributes)**를 참조하십시오.

## 프로그램 추출 {#program-extraction}

`@extract*` 어트리뷰트는 `verum extract`에 의한 **프로그램 추출(program extraction)** 대상으로
구성적 증명과 정리를 표시합니다. 내보내진 파일에는 선택한 대상 언어로 된
함수의 *계산 내용(computational content)*이 담깁니다.
이는 외부 증명기가 재검사하기 위한 *증명 인증서(proof certificate)*를 내보내는
`verum export`와는 다릅니다.

### 인자 문법 {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

`realize=` 키워드 인자는 본문 합성(body-synthesis) 경로를 단락(short-circuit)시킵니다.
이미터(emitter)는 지정된 네이티브 함수에 위임하는 얇은 래퍼를 생성합니다. 이를 통해
검증된 표면 시그니처를 유지하면서도 추출된 스캐폴드를 직접 작성한 런타임 기본 연산
(암호 스텁, 내장 함수 래퍼, 외부 시스템 콜)에 바인딩할 수 있습니다.

### 어트리뷰트 표 {#attribute-table}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | 기본 대상(`verum`)의 실행 가능한 프로그램으로 추출합니다. |
| `@extract(<target>)` | 동일 | `verum` \| `ocaml` \| `lean` \| `coq` 대상으로 추출합니다. |
| `@extract(realize="fn")` | 동일 | 합성 대신 검증된 표면을 네이티브 함수 `fn`에 바인딩합니다. 기본 대상 = `verum`. |
| `@extract(<target>, realize="fn")` | 동일 | 명시적 대상과 네이티브 바인딩을 결합합니다. |
| `@extract_witness` | theorem | 구성적 존재 증명에서 존재 증인(existential witness)만 내보냅니다. 증명 의무는 Verum 검증 사다리에서 해소되며 다시 내보내지 않습니다. |
| `@extract_witness(<target>)` | theorem | 명시적 대상과 함께 동일하게 동작합니다. |
| `@extract_witness(realize="fn")` | theorem | 네이티브 함수에 대한 증인 바인딩입니다. |
| `@extract_witness(<target>, realize="fn")` | theorem | 전체 조합입니다. |
| `@extract_contract` | 정제 타입이 적용된 fn | 추출된 코드에서 정제를 런타임 계약 검사로 보존합니다. |
| `@extract_contract(<target>)` | 동일 | 명시적 대상을 지정합니다. |
| `@extract_contract(realize="fn")` | 동일 | 네이티브 기본 연산에 바인딩된 계약 래퍼입니다. |
| `@extract_contract(<target>, realize="fn")` | 동일 | 전체 조합입니다. |

단일 선언에 여러 `@extract*` 어트리뷰트를 붙일 수 있으며, 각 어트리뷰트는
해당 대상의 디렉터리에 별도의 파일을 내보냅니다.

### 출력 경로 {#output-paths}

`verum extract`는 `(선언, 대상)` 쌍마다 하나의 파일을 기록합니다.

| 대상 | 경로 | 재검사 도구 |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

`verum extract --output <dir>`로 상위 디렉터리를 재정의할 수 있습니다.

### 예제 {#examples}

```verum
// 기본 Verum 추출 — `verum check`로 재검사 가능.
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 전체 본문을 포함한 OCaml 추출.
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// 증인 전용 추출 (Coq).
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// FFI 경계에서 계약을 보존하는 추출.
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// 검증된 명세를 런타임 내장 함수 래퍼에 바인딩.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq 대상 + 네이티브 바인딩 결합.
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// 하나의 검증된 정의를 다중 대상으로 배포.
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

적용 범위 매트릭스, 감사 추적, 흔한 실수 및 빌드 파이프라인 통합 등 전체 가이드는
**[검증 → 프로그램 추출](/ko/docs/verification/program-extraction)**을
참조하십시오.

프로젝트 전역 기본값과 모듈별 재정의는 `verum.toml`의 `[verify]` 섹션에 정의됩니다.
**[레퍼런스 → verum.toml](/ko/docs/reference/verum-toml#verify-formal-verification)**을
참조하십시오.

## FFI 및 플랫폼 {#ffi-and-platform}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern block | C 링키지 |
| `@extern("C", calling_convention = "X")` | fn | 호출 규약(calling convention) 재정의 |
| `@export` / `@export("C")` | fn | FFI용 심볼 내보내기 |
| `@import(from = "lib", name = "sym")` | fn | 외부 심볼 가져오기 |
| `@link(name = "lib", kind = static \| dylib)` | module | 외부 라이브러리 링크 |
| `@calling_convention(C \| stdcall \| ...)` | fn | 함수 호출 규약 지정 |
| `@no_mangle` | fn, static | 링킹을 위해 심볼 이름 보존 |
| `@link_name("name")` | fn | 링커 심볼 이름 재정의 |
| `@link_section("name")` | fn | 지정된 ELF / Mach-O / PE 섹션에 심볼 배치 |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | 경계에서의 소유권 이전 |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | 경계 전반에 걸친 대여(borrowed) 또는 공유(shared) 소유권 |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE` (기본값; 비-Windows에서는 무시됨) |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS` (콘솔 창 없음; 비-Windows에서는 무시됨) |

## 타깃, 디스패치 및 동시성 {#target-dispatch-and-concurrency}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@device(cpu)` | fn | CPU에서 실행(기본값) |
| `@device(gpu)` | fn | GPU 로어링(lowering)을 통해 라우팅 |
| `@kernel` | fn | 커널 실행 의미론을 가진 GPU 커널로 표시 |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | 자동 미분 활성화(실험적) |
| `@thread_local` | static, const | 스레드별 저장소 |
| `@lock_level(level = N)` | type | 교착 상태 방지를 위한 락 순서 수준 선언 |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | 런타임 교착 상태 탐지 활성화 |
| `@naked` | fn | 함수 프롤로그 및 에필로그 생략(어셈블리 트램펄린 전용) |
| `@interrupt` | fn | 인터럽트 핸들러로 표시 |
| `@intrinsic("name")` | fn | 컴파일러가 제공하는 VBC(Verum 바이트코드) 내장 연산에 선언 바인딩 |


## 최적화 {#optimisation}

### 인라이닝 {#inlining}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@inline` | fn | 인라이닝 제안(컴파일러가 결정 — `@inline(suggest)`와 동일) |
| `@inline(always)` | fn | 모든 호출 지점에서 인라이닝 강제 |
| `@inline(never)` | fn | 인라이닝 금지(콜드 오류 경로용) |
| `@inline(release)` | fn | 릴리스 빌드에서만 인라이닝; 디버그 빌드에서는 `suggest`로 처리 |
| `@hot` | fn | 핫 패스로 표시; 최적화 / 레이아웃에 우선 반영(`@cold`와 충돌) |
| `@cold` | fn | 콜드 패스로 표시; 최적화 / 레이아웃에서 후순위로 배치(`@hot` 및 `@inline`과 충돌) |
| `@likely` | expr, match arm | 분기 예측 힌트 — 분기 선택 가능성 높음(`@unlikely`와 충돌) |
| `@unlikely` | expr, match arm | 분기 예측 힌트 — 분기 선택 가능성 낮음(`@likely`와 충돌) |

### 루프 및 벡터화 {#loops-vectorisation}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@unroll(N)` | loop | 루프를 `N`회 펼침(unroll) (`@no_unroll`과 충돌) |
| `@unroll(full)` | loop | 루프를 완전히 펼침 |
| `@no_unroll` | loop | 루프 펼침 방지(`@unroll`과 충돌) |
| `@vectorize` | loop, fn | 자동 벡터화 활성화(기본값 — `@vectorize(auto)`와 동일) |
| `@vectorize(force)` | loop, fn | 벡터화 강제; 루프를 벡터화할 수 없으면 진단 메시지 출력 |
| `@vectorize(width: N)` | loop, fn | 선택적 SIMD 너비 힌트(예: 4, 8, 16); 모드와 직교함 |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | `@vectorize`에 대한 SIMD 벡터화 별칭 |
| `@no_vectorize` | loop, fn | 벡터화 완전 비활성화(`@vectorize`와 충돌) |
| `@no_alias` | loop, fn, param | 포인터들이 서로 앨리어싱(alias)하지 않음을 단언 |
| `@ivdep` | loop | 반복(iteration) 간 데이터 의존성이 없음을 단언 |
| `@parallel` | loop | 병렬 루프 실행 대상으로 표시 |
| `@reduce(op)` | loop | 축약(reduction) 연산자 선언(`add`, `multiply`, `min`, `max`, `bitand`, `bitor`, `bitxor`, `and`, `or` 또는 해당하는 연산자 토큰) |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | 캐시 프리페치(prefetch) 힌트; `locality`는 0–3 (0 = 스트리밍; 3 = 높은 시간적 지역성) |
| `@assume(expr)` | stmt, expr | 최적화 가정 술어(predicate) 제공 |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | 레이아웃 / 프리페치 최적화를 위한 접근 패턴 선언 |

### 코드 생성 {#code-generation}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | 최적화 수준 재정의 |
| `@multiversion` | fn | CPU 기능 디스패치를 위한 다중 버전 생성 |
| `@cpu_dispatch(features)` | fn | 대상 기능(feature)별 디스패치 테이블 |
| `@target_cpu("name")` | fn, module | 특정 CPU 타깃 지정(예: `"native"`, `"znver3"`, `"apple-m1"`) |
| `@target_feature("+f1,-f2")` | fn | 특정 CPU 기능 활성화 또는 비활성화 |
| `@black_box` | expr | 벤치마크 값에 대한 상수 폴딩을 방지하는 최적화 장벽 |
| `@optimize_barrier` | stmt | 문장을 가로지르는 컴파일러 재정렬 방지 |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | 컴파일 타임 평가 / 폴딩 / 전파 강제 |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | 비트 단위까지 재현 가능한 부동소수점 의미론 — [안전성](#safety) 참조 |

### LTO 및 링키지 {#lto-linkage}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@no_lto` | fn, module | 링크 타임 최적화(LTO)에서 제외 |
| `@lto(always)` | fn, module | 디버그 빌드에서도 LTO 강제 |
| `@lto(thin)` | fn, module | 이 단위에 Thin LTO 사용 |
| `@visibility(hidden \| default \| protected)` | fn | 심볼 가시성 |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | 세밀한 링키지 제어(`weak` / `linkonce*` / `common`은 중복을 병합함) |
| `@weak` | fn | `@linkage(weak)`의 축약형 |
| `@noreturn` | fn | 함수가 절대 반환하지 않음(패닉, 중단 또는 무한 루프) |
| `@section("name")` | fn | 지정된 링커 섹션에 심볼 배치 |

### PGO(프로파일 기반 최적화) 및 모듈 제어 {#pgo-profile-guided-optimisation-and-module-control}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@profile(application \| systems \| research)` | module | 모듈의 언어 프로파일 선언 |
| `@feature(enable: ["..."])` | module | 모듈에 대해 선택적(opt-in) 언어 기능 활성화 |
| `@no_implicit_prelude` | module | 암묵적 프렐류드(prelude) 임포트 비활성화 |
| `@frequency(N)` | fn | PGO 데이터가 없을 때 수동으로 제공하는 초당 예상 호출 횟수 |
| `@branch_probability(P)` | expr, match arm | 수동으로 제공하는 분기 선택 확률(`0.0`–`1.0`) |

### 티어 규율 {#tier-discipline}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | Tier 0 VBC(Verum 바이트코드) 인터프리터에서 실행할 수 없는 함수; `--tier=interpret`는 이에 도달하는 호출을 거부함 |
| `@vbc_direct_lowering` | fn (intrinsic) | 등록되지 않은 내부 마커(사용자용 어트리뷰트가 아니며 소스에서 `W0400`을 발생시킴) |
| `@requires_runtime` | fn | 등록되지 않은 마커(구현되지 않았으며 소스에서 `W0400`을 발생시킴) |

## 테스팅 {#testing}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@test` | fn (인자 없음) | 단위 테스트로 등록; 패닉 없이 반환하면 통과 |
| `@property` | fn (타입 지정 매개변수) | 속성 기반 테스트 — 하네스가 무작위 입력(기본 256회)을 주입하고 실패 시 축소(shrink)합니다. **[도구 → 속성 기반 테스팅](/ko/docs/tooling/property-testing)**을 참조하십시오. |
| `@property(runs = N)` | fn | 속성별 반복 횟수 재정의(양의 정수) |
| `@property(seed = 0x…)` | fn | CI 또는 재현을 위해 단일 결정적 시드 고정 |
| `@test_case(args…)` | fn (위치 매개변수) | 테스트 매개변수화. 어트리뷰트를 반복하면 `Int`, `Bool`, `Text`, `Float` 리터럴을 받는 별도의 테스트 케이스로 확장됩니다. |
| `@ignore` / `@ignore("reason")` | fn | 일반 실행에서는 건너뜀; `--include-ignored` 또는 `--ignored`로 다시 활성화 |
| `@should_panic` / `@should_panic(expected = "...")` | fn | 패닉이 발생해야만 통과(선택적으로 메시지 부분 문자열 일치 확인) |
| `@bench` / `@bench(group)` | fn | 벤치마크로 등록 — **[도구 → 벤치마킹](/ko/docs/tooling/testing#benchmarking)**을 참조하십시오. |
| `@fuzz` | fn | VCS 퍼즈 하네스 마커(파서 검증기에 미등록; `W0400` 발생) |

## 조건부 컴파일 {#conditional-compilation}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | any | 기능 `X`가 활성화된 경우 포함 |
| `@cfg(target_os = "X")` | any | 대상 OS 가드(`"linux"`, `"macos"`, `"windows"` 등) |
| `@cfg(target_arch = "X")` | any | 대상 아키텍처 가드(`"x86_64"`, `"aarch64"` 등) |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | any | 디버그 또는 테스트 빌드 가드 |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | any | 불리언 술어 조합자(combinator) |

## 매개변수, 직렬화 및 유효성 검증 {#parameters-serialization-and-validation}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@unused` | param, field, item | 미사용 경고 억제 |
| `@must_use` | fn, type | 결과를 버리면 경고 |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | 유효성 검증 제약 조건 |
| `@range(min = X, max = Y)` | field | 수치 범위 제약 조건 |
| `@length(min = N, max = N, exact = N)` | field | 텍스트 또는 컬렉션 길이 제약 조건 |
| `@pattern("regex")` | field | 정규 표현식 제약 조건 |
| `@custom(validator_path)` | type, field | 사용자 정의 유효성 검증 함수 |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | 직렬화 사용자 정의 |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | 역직렬화 사용자 정의 |
| `@skip_serialize` | field | 직렬화에서 필드 제외 |
| `@skip_deserialize` | field | 역직렬화에서 필드 제외 |
| `@rename(name = "...")` | field, variant | 대체 직렬화 이름 |
| `@flatten` | field | 직렬화 시 중첩 필드를 인라인으로 펼침 |
| `@default` / `@default(expr)` | field, variant | 역직렬화 시 누락되었을 때의 기본값 |
| `@flag("-x")` / `@positional` | field | `ShellRender` 명령줄 인자 마커 |

## 메타 시스템 등록 {#meta-system-registration}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@derive_macro("Name")` | `meta fn` | 사용자 정의 파생 매크로 핸들러 등록 |
| `@tagged_literal("tag")` | `meta fn` | 컴파일 타임 태그 리터럴 핸들러(`tag#"..."`) 등록 |
| `@interpolation_handler("name")` | `meta fn` | 안전한 문자열 보간 핸들러(`name"..."`) 등록 |
| `@const_eval` | fn | 컴파일 타임 평가 강제 |
| `@llvm_only` | fn | VBC 인터프리터에서 실행할 수 없음 |

## 문서화 {#documentation}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@doc("...")` | any (반복 가능) | 문서화 주석(`///`는 `@doc`으로 디슈거링됨) |
| `@deprecated(since = "...", use = "...", reason = "...")` | any | 항목을 지원 중단됨(deprecated)으로 표시 |
| `@experimental` | any | API를 실험적 / 불안정으로 표시 |
| `@todo` / `@todo("...")` | any (반복 가능) | 미완성 구현 표시 |

## 프로토콜 및 기타 {#protocols-and-miscellaneous}

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@std` / `@std(Group)` | fn | 자동 표준 컨텍스트 프로비저닝 |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | 프로토콜 구현 특수화 |
| `@marker` | protocol | 프로토콜을 마커 프로토콜(메서드 없음)로 표시 |
| `@auto` | protocol | 조건을 충족하는 타입에 프로토콜 자동 구현 |
| `@sealed` | protocol, type | 외부 구현 또는 확장 방지 |
| `@prototype` | fn, module | 빠른 프로토타이핑을 위한 완화된 타입 추론 활성화 |
| `@internal` | any | 내부 전용(생성된 문서에서 제외) |
| `@universe_poly` | fn, type | 선언을 유니버스 다형(universe-polymorphic)으로 표시 |
| `@sync_cleanup` | type | 동기적 정리(cleanup) 의미론 |
| `@cap(name = "X", domain = "Y")` | fn | 내장 권한 부여 어노테이션으로 미등록 / 미지원; [권한 제한 사항](/ko/docs/stdlib/security/capabilities) 참조. |

## 린트 억제 / 승격 {#lint-suppression-promotion}

`verum lint`를 위한 소스 내 심각도 재정의입니다. 첫 번째 인자는 규칙 이름(`[lint.severity]`
키와 일치)이며, `reason = "..."`는 선택 사항이지만 권장됩니다.

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | any (반복 가능) | 항목의 범위(span) 내에서 지정된 규칙의 진단을 억제 |
| `@deny("rule")` | any (반복 가능) | 항목의 범위 내에서 지정된 규칙을 **오류(error)**로 강제 |
| `@warn("rule")` | any (반복 가능) | 지정된 규칙을 **경고(warning)**로 강제 |

예제:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

중첩 시 가장 구체적인(가장 작은 소스 범위의) 억제가 우선하며, 소스 내 어트리뷰트는
항상 `[lint.severity]` 및 CLI 플래그보다 우선합니다.
**[레퍼런스 → 린트 설정 → 우선순위 스택](/ko/docs/reference/lint-configuration#precedence-stack)**을
참조하십시오.

## Diakrisis 권고 어트리뷰트 {#diakrisis-advisory-attributes}

이 어트리뷰트들은 Diakrisis 기초 축(foundational axes)을 따라 함수, 정리 및 타입에
어노테이션을 답니다. 이들은 *권고적(advisory)* 성격으로, 컴파일러는 하드코딩된 디스패치
없이 이를 수락하며 의미론적 파싱은 `core/meta/diakrisis_attrs.vr`에 구현되어 있어
하위 도구(감사, IDE, 검증 사다리)가 이를 검사할 수 있습니다.

여기서의 `@effect(<kind>)`는 Diakrisis 권고 분류자(classifier)이며, Verum이 추론하는
**계산 속성**(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) 및 런타임 **컨텍스트**(`using [...]`)와는
별개라는 점에 유의하십시오.

| 어트리뷰트 | 적용 대상 | 의미론 |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | Diakrisis 권고 분류자. 종류: `pure` \| `io` \| `state` \| `async` \| `exception` (별칭 `exn`) \| `nondet` (별칭 `non_det`) \| `quantum`. |
| `@infinity_category(<level>)` | type | (∞,∞)-범주론적 계층: 정수 \| `omega` \| `omega_omega`. |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-고정점 좌표 + 유한 깊이 근사 예산. |
| `@ludic_design` | type, value | 값을 루딕스 설계(ludics design, 지연 평가되는 증명 트리)로 표시합니다. |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | 컷 제거(cut-elimination) 단계 상한(기본값 1000). |

예제:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### 권고 어트리뷰트 읽기 {#reading-advisory-attributes}

`Attribute.name()`과 `Attribute.span()`을 통해 이름과 소스 범위를 읽습니다.
`first_arg()`와 `get_arg(index)`는 소스 순서대로 인자를 대여(borrow)합니다. 인자가
없거나 음수 인덱스이거나 끝을 넘어선 인덱스이면 `Maybe.None`을 반환합니다.
`AttributeArg.is_named()`는 이름 있는 인자와 위치 인자를 구분합니다.
`has_name(name)`, `as_ident()`, `as_string()`, `as_int()`는 인자의 이름과 값 종류를
확인합니다.

`get_named_arg(name)`은 일치하는 첫 번째 인자를 대여합니다. `named_args()`와
`positional_args()`는 중복을 포함하여 소스 순서를 유지합니다. `as_key_values()`는
소유된(owned) 이름과 대여된 값을 반환하며, `into_key_values()`는 어트리뷰트를 소비하여
소유된 키-값 쌍을 산출합니다. 두 함수 모두 중복 이름을 보존하고 위치 인자는 생략합니다.

`as_ident_list()`는 문자열 리터럴과 숫자를 건너뛰고 위치 인자와 이름 있는 인자에서
식별자 값을 소스 순서대로 복사합니다.

`core.meta.diakrisis_attrs`의 권고 파서들(`parse_effect_attr`, `parse_infinity_category`,
`parse_autopoietic`, `parse_ludic_design`, `parse_cut_elimination`)은 전달된 소스
범위를 유지합니다. 예를 들어 `parse_effect_attr`에 식별자 `ExN`을 전달하면
`DiakrisisEffectKind.Exception`을 산출하는 반면, 같은 철자의 문자열 리터럴은
`Maybe.None`을 산출합니다. 검증된 값은 `kind()`, `level()`, `epsilon()`과 `depth()`,
또는 `bound()`로 읽습니다.

## 사용자 정의 어트리뷰트 {#custom-attributes}

사용자 정의 컴파일 타임 핸들러는 `meta fn`으로 작성하고 `@derive_macro("Name")`,
`@tagged_literal("tag")`, 또는 `@interpolation_handler("name")`로 등록합니다
(**[언어 → 메타프로그래밍](/ko/docs/language/meta/overview)** 참조).
`core.meta.diakrisis_attrs`가 수행하는 것처럼 `core.meta.attribute`를 사용하여
`Attribute` 값에서 직접 권고 분류자를 파싱할 수도 있습니다.

## 참고 항목 {#see-also}

- **[언어 → 어트리뷰트](/ko/docs/language/attributes)** — 사용 수준 가이드.
- **[언어 → 메타프로그래밍](/ko/docs/language/meta/overview)** — 메타 함수 및 핸들러 작성.
- **[레퍼런스 → 메타 함수](/ko/docs/reference/meta-functions)** — 표현식 위치의 `@name(...)` 함수.
- **[레퍼런스 → 문법](/ko/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** — 어트리뷰트 문법 생성 규칙.
