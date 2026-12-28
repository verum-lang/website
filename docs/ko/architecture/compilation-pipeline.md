---
sidebar_position: 2
title: "컴파일 파이프라인"
description: "직접 AST 파싱, 메타 등록, 검증, 의미 분석, VBC(Verum 바이트코드) 하강, 단형화, 실행 및 링킹에 이르는 Verum VBC 우선 컴파일러의 종단 간 단계를 설명합니다."
locale: "ko"
canonicalId: "architecture/compilation-pipeline"
canonicalSha256: "7c64b6fb07dd72ae"
slug: "/ko/docs/architecture/compilation-pipeline"
---

# 컴파일 파이프라인 {#compilation-pipeline}

컴파일러는 **VBC(Verum 바이트코드) 우선 아키텍처**를 따릅니다. 모든 프로그램은 VBC 바이트코드로 하강(lowering)되며, VBC는 인터프리터로 실행되거나(Tier 0) LLVM을 통해 네이티브 코드로 컴파일됩니다(Tier 1). 오케스트레이션은 `verum_compiler::pipeline::CompilationPipeline`에서 담당합니다.

## 빠른 시작 {#quick-start}

파싱, 이름 해석, 타입 검사, 검증, VBC 하강 및 실행에 이르는 모든 파이프라인 단계가 종단 간으로 동작하도록 정제 타입이 포함된 단일 파일 모듈을 컴파일하고 실행해 보세요:

```verum
/// Single-file target exercising all compiler phases: lex, parse, resolve, typecheck, verify, lower, execute.
type NonZero is Int{!= 0};

fn checked_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let q = checked_div(84, 2);
    assert_eq(q, 42);
    print(f"compilation-pipeline ok: 84 / 2 = {q}");
}
```

## 단계별 디버깅 {#debugging-by-phase}

| 실패 증상 | 파이프라인 단계 | 담당 크레이트 | 진단 명령 / 플래그 |
|---|---|---|---|
| 구문 오류 / 예상치 못한 토큰 / 예약어 (`E071`) | Phase 1 (어휘 분석 및 파싱) | `verum_lexer`, `verum_fast_parser` | `verum check --parse-only` |
| 알 수 없는 `@macro`, 메타 평가 또는 태그 리터럴 | Phases 2–3 (메타) | `verum_compiler::meta` | `verum check` + `CompileDiag` |
| 정제 / `requires` / `ensures` 실패 (`E500`) | Phase 3a (검증) | `verum_verification`, `verum_smt` | `verum verify --dump-smt <DIR>` / `--profile-obligation` |
| 타입 불일치 (`E400`), 프로토콜 (`E405`) 또는 대여 (`E312`) | Phase 4 (의미 분석) | `verum_types`, `verum_cbgr` | `verum check` / `verum explain E####` |
| `&checked T` 이스케이프 오류 (`E310`) 또는 예기치 않은 CBGR 검사 | Phase 4 (CBGR 이스케이프) | `verum_cbgr` | `verum analyze --escape` |
| 정의되지 않은 컨텍스트 (`E605`) 또는 `Send`/`Sync` 거부 | Phases 4b–4c | `verum_types` | `verum check` |
| VBC 하강 / 인터프리터 트랩 또는 AOT LLVM 코드 생성 | Phases 5–7 (백엔드) | `verum_vbc`, `verum_codegen` | `verum run --interp` vs `verum build --timings` |

## 전체 구조 {#high-level-shape}

```mermaid
flowchart TD
    SRC[["소스 (.vr)"]]

    subgraph FE["프론트엔드 · 단계 0–4"]
        direction TB
        F0["0 · stdlib 준비<br/><i>임베디드 VBC, 빌드 간 캐시됨</i>"]
        F1["1 · 어휘 분석 → 파싱<br/><i>verum_fast_parser</i>"]
        F2["2 · 메타 레지스트리 + AST 등록"]
        F29["2.9 · 안전성 게이트<br/><i>[safety] unsafe/ffi/capability</i>"]
        F3["3 · 매크로 확장 + 리터럴 처리"]
        F3A["3a · 계약 검증 (SMT)"]
        F3B["3b · 안전성 게이트 재검사"]
        F4["4 · 의미 분석<br/><i>타입 추론 · CBGR</i>"]
        F4A["4a · 자동 미분 컴파일"]
        F4B["4b · 컨텍스트 시스템 검증"]
        F4C["4c · Send/Sync 검증"]
        F4D["4d · 의존성 분석"]
        F4E["4e · FFI 경계 검증"]
        F0 --> F1 --> F2 --> F29 --> F3 --> F3A --> F3B --> F4 --> F4A --> F4B --> F4C --> F4D --> F4E
    end

    subgraph BE["VBC 백엔드 · 단계 5–7"]
        direction TB
        B5["5 · VBC 코드 생성<br/><i>verum_vbc::codegen</i>"]
        B6["6 · VBC 단형화"]
        B7{{"7 · 실행 (두 가지 모드)"}}
        B7A["인터프리터<br/><i>verum_vbc::interpreter</i>"]
        B7B["AOT<br/><i>VBC → LLVM IR → 네이티브<br/>VBC → MLIR → GPU</i>"]
        B75["7.5 · 최종 링킹 (AOT 전용)"]
        B5 --> B6 --> B7
        B7 --> B7A
        B7 --> B7B
        B7B --> B75
    end

    OUT[["실행 파일 (AOT) / 인터프리터 결과"]]

    SRC --> FE
    FE -- "TypedAST" --> BE
    BE --> OUT
```

## 단계 지도 {#phase-map}

| # | 단계 | 병렬화 여부 | 주요 파일 |
|---|---|---|---|
| 0   | stdlib 준비                            | 빌드당 1회              | `phases/phase0_stdlib.rs` |
| 1   | 어휘 분석 및 파싱                      | 파일별                  | `verum_lexer`, `verum_fast_parser` |
| 2   | 메타 레지스트리 및 AST 등록            | 순차                    | `phases/meta_registry_phase.rs` |
| 2.9 | 안전성 게이트                          | 모듈별                  | `phases/safety_gate.rs` — `[safety]` 설정에 따라 `unsafe` / `@ffi` 거부 |
| 3   | 매크로 확장 및 리터럴 처리             | 순차                    | `phases/macro_expansion.rs` |
| 3a  | 계약 검증 (SMT)                        | 의무별                  | `phases/contract_verification.rs` (+ `contract_verification_diagnostics.rs`) |
| 3b  | 안전성 게이트 재검사                   | 모듈별                  | 2.9와 동일한 게이트로, 심층 방어(defense in depth)를 위해 `phase_type_check` 내부에서 재실행 |
| 4   | 의미 분석 (타입 + CBGR)                | 모듈별                  | `verum_types::infer`, `phases/semantic_analysis.rs` |
| 4 (ATS-V) | 아키텍처 타입 검사               | 모듈별                  | `pipeline/ats_v_phase.rs` (`CompilationPipeline::phase_ats_v`) — `verum_kernel::arch_phase`를 통해 `@arch_module(...)` 선언 검사 |
| 4a  | 자동 미분 컴파일                       | `@differentiable`별     | `phases/autodiff_compilation.rs` |
| 4b  | 컨텍스트 시스템 검증                   | 함수별                  | `phases/context_validation.rs` — `[context].enabled`에 의해 게이트 제어 |
| 4c  | Send/Sync 검증                         | 모듈별                  | `phases/send_sync_validation.rs` |
| 4d  | 의존성 분석                            | 모듈별                  | `phases/dependency_analysis.rs` — 타깃 프로필 강제 (`no_std` / `no_alloc`) |
| 4e  | FFI 경계 검증                          | 모듈별                  | `phases/ffi_boundary.rs` — `[safety].ffi`에 의해 게이트 제어 |
| 4f  | 진입점 탐지                            | 빌드당 1회              | `phases/entry_detection.rs` — `fn main` 또는 스크립트 래퍼 선택 |
| 4g  | 검증된 계약 등록                       | 빌드당 1회              | `phases/verified_contract.rs` (+ 증명 측을 위한 `phases/proof_verification.rs` / `proof_erasure.rs`) |
| 4h  | 브리지 해제 검사                       | 브리지별                | `phases/bridge_discharge_check.rs` — Diakrisis IOU 공리 해제 |
| 5   | VBC 코드 생성                          | 함수별                  | `phases/vbc_codegen.rs`, `verum_vbc::codegen` |
| 5a  | CFG 구성                               | 함수별                  | `phases/cfg_constructor.rs` (검증 트랙 전용) |
| 5b  | 위임 확장                              | 함수별                  | `phases/delegate_expansion.rs` (컴파일 트랙) |
| 6   | VBC 단형화                             | 특수화별                | `phases/vbc_mono.rs` |
| 6a  | 최적화 (검증 트랙)                     | 함수별                  | `phases/mir_lowering.rs` MIR 기반 `phases/optimization.rs` — 경계 검사 제거 / CBGR 제거 / SMT-VC 의무는 주 경로가 아닌 여기에 위치 |
| 6b  | 검증 단계                              | 의무별                  | `phases/verification_phase.rs` — 점진적 검증 그래디언트 및 기능 라우터 디스패치 구동 |
| 7   | 실행 — Tier 0 (인터프리트)             | 타깃별                  | `CompilationPipeline::phase_interpret` (`pipeline/interpreter.rs`) |
| 7   | 실행 — Tier 1 (AOT)                    | 타깃별                  | `CompilationPipeline::run_native_compilation` (`pipeline/interpreter.rs`), `phases/codegen_tiers.rs` |
| 7.5 | 최종 링킹                              | 순차                    | `phases/linking.rs` + 임베디드 LLD |

:::note{title="MIR은 주 파이프라인에 포함되지 않습니다"}
컴파일러에는 MIR 인프라가 포함되어 있지만, 이는 **검증** 및 **고급 최적화** 서브시스템(SMT 의무 생성, 정제 인지 경계 검사 제거)에서만 사용됩니다. 주 컴파일 경로는 항상 **TypedAST → VBC → 실행**으로 진행하며 MIR을 거치지 않습니다.
:::

## 단계 0 — stdlib 준비 {#phase-0-stdlib-preparation}

일반 컴파일에서는 타입 검사를 위해 임베디드 표준 라이브러리 메타데이터를 사용하고, 코드 생성을 위해 사전 컴파일된 VBC 아카이브를 사용합니다. 완전한 아카이브 기반 모듈 레지스트리는 컴파일러 프로세스 내에서 재사용할 수 있지만, 단일 임포트 클로저로 제한된 레지스트리는 완전한 레지스트리로 캐시되지 않습니다.

명시적으로 선택된 표준 라이브러리 소스 트리는 현재 컴파일 세션에서 파싱 및 등록되며, 소스 파일 식별 정보가 그대로 유지됩니다. `verum check`는 VBC를 생성하거나 실행하지 않고 표준 라이브러리 선언을 로드하여 타입만 검사합니다.

## 단계 1 — 어휘 분석 및 파싱 {#phase-1-lexical-parsing}

- `verum_lexer`를 통한 토큰화(O(1) 바운드 스택 프레임을 사용하는 네이티브 무의존 수기 스캐너).
- `verum_fast_parser`를 통한 예측적 재귀 하강 파싱으로 컴파일러 AST(`verum_ast::Module`)를 직접 생성.
- 진입점 탐색(`main`, `@test`, `@bench`).

파일 수준 파싱은 코어 간에 병렬로 실행됩니다.

:::note{title="컴파일 경로 AST와 IDE 무손실 구문 트리"}
`verum_fast_parser`는 컴파일러 AST로 직접 파싱하며 무손실 레드-그린(red-green) 구문 트리를 생성하지 **않습니다**. 무손실 증분 레드-그린 트리(`LosslessParser` 및 `IncrementalDocument`를 통한 `verum_parser` / `verum_syntax`)는 IDE/LSP 전용(`verum_lsp`)이며 컴파일 파이프라인의 일부가 아닙니다.
:::

## 단계 2 — 메타 레지스트리 및 AST 등록 {#phase-2-meta-registry-ast-registration}

모든 `@derive`, 태그 리터럴 핸들러, `@verify` 어트리뷰트 및 사용자 정의 `meta fn`을 전역 `MetaRegistry`에 등록합니다. 이를 통해 단계 3이 순서에 무관하게 동작할 수 있습니다 — 매크로가 같은 파일의 뒤쪽에 정의된 타입을 참조할 수 있습니다.

표현식 위치의 내장 `@name(...)` 메타 함수는 각 이름의 항수(arity), 위치별 인자 기대치 및 구현 상태를 기록하는 단일 권위 레지스트리 `verum_ast::meta_fn`을 기준으로 검증됩니다. 파서(`verum_fast_parser`), 타입 체커(`verum_types`) 및 VBC 코드 생성기(`verum_vbc`)는 모두 이 동일한 테이블을 참조하며, 선언 어트리뷰트는 별도로 검증됩니다. 상태가 `Unimplemented`인 예약 메타 함수는 타입 검사나 암묵적 하강을 수행하지 않고 호출 지점에서 거부됩니다.

## 단계 3 — 매크로 확장 및 리터럴 처리 {#phase-3-macro-expansion-literal-processing}

- 절차적 매크로(`@derive`, `meta fn` / `meta name(...)`, `@derive_macro`, `@tagged_literal` 및 `@interpolation_handler`).
- 태그 리터럴 파싱(`json#`, `sh#`, `sql#`, `rx#`, `url#`, …). 기본 CLI 파이프라인에서는 `json#`과 `sh#`에 대해 파싱 시점의 구조 검사를 수행하고 `sh#`은 자동 셸 인자 이스케이프와 함께 로어링되며, 그 외의 태그는 자동 파이프라인 거부 대신 명시적 컴파일 타임 핸들러나 라이브러리 수준 파서를 필요로 합니다(**[태그 리터럴](/ko/docs/language/tagged-literals)** 참고).
- `quote` / splice / `lift` 위생(hygiene) 강제([메타프로그래밍](/ko/docs/language/meta/quote-and-hygiene) 참고).

계약 리터럴(`contract#"..."`)은 여기서 파싱되어 단계 3a에서 검증됩니다.

## 단계 3a — 계약 검증 {#phase-3a-contract-verification}

```
contract#"""ensures result >= 0"""  →  SMT-LIB 의무  →  솔버  →  검증됨
```

- `contract#` 리터럴에서 계약 의무를 수집합니다.
- `verum_smt::expr_to_smtlib`를 통해 SMT-LIB로 변환합니다.
- 함수의 `@verify(...)` 모드에 따라 단일 솔버 또는 포트폴리오 실행기로 디스패치합니다.
- 위반 시 반례(counter-example)와 함께 빌드를 실패시킵니다.

이 단계가 단계 3과 단계 4 사이에서 실행되는 이유는, 계약 증명이 단계 2에서 등록된 반영 술어(reflected predicate)를 참조할 수 있으면서도 타입 체커가 어노테이션된 함수를 처리하기 전에 해제되어야 하기 때문입니다.

## 단계 4 — 의미 분석 {#phase-4-semantic-analysis}

표준 라이브러리 수락과 공통 컴파일러 API는 정렬된 소스 검사 워커 러너를 공유합니다. 검사가 시작되기 전에 전체 선언 그래프가 등록됩니다. 각 소스 소유자는 고유한 추론 및 솔버 상태를 부여받으며, 워커는 추론된 바인딩이 아니라 선언 그래프를 공유합니다. 여러 워커를 사용하여 검사할 때도 독립적인 모듈 오류는 소스 순서대로 수집됩니다.

임베딩 호출자는 `CommonPipelineConfig.source_threads`에 0이 아닌 워커 제한을 설정합니다. 기본값은 1이며, 호스트 애플리케이션이 동시 컴파일 요청을 조율할 수 있습니다. 표준 라이브러리 프로덕션 빌드는 `verum stdlib precompile --threads N`을 사용합니다. 이 제어 옵션은 소스 검사를 병렬화하며, VBC 하강과 아카이브 발행은 순차적으로 유지됩니다. 워커 트레이스는 호출자의 tracing subscriber를 유지하고 소스 모듈 이름을 기록합니다.

- **양방향 추론**(`verum_types::infer`).
- **정제 타입** — 가능한 경우 흐름 분석으로 범위를 좁히며, 미해결 술어는 이 단계에서 SMT 의무가 됩니다. `DependentVerifier`는 별도의 후속 단계가 아니라 의미 분석의 하위 단계로서 여기서 실행됩니다.
- **컨텍스트 절** — `using [...]`을 해석하고 기능(capability) 서브타이핑을 검사합니다.
- **CBGR(권한 기반 세대 참조) 분석** — [CBGR 내부 구조](/ko/docs/architecture/cbgr-internals#compile-time-analysis-suite)에 문서화된 다중 모듈 참조 분석 모음을 통해 모든 `&T`에 계층 어노테이션(managed / checked / unsafe)이 부여됩니다.
- **큐비컬(Cubical) 브리지** — 단일화(unification) 전에 `verum_types::cubical_bridge`를 통해 `Type.Eq` 값을 큐비컬 항으로 변환합니다.

후속 단계로 전달되는 검증 결과는 **단계 4 정제 / DependentVerifier 하위 단계**로 생성되며, 이는 단계 3a 계약 하위 단계와 함께 SMT 계층이 해제하도록 요청받는 모든 의무를 포괄합니다. 솔버 측 내부 구조는 **[검증 파이프라인](/ko/docs/architecture/verification-pipeline)**을 참고하십시오.

## 단계 4a — 자동 미분 컴파일 {#phase-4a-autodiff-compilation}

[자동 미분 단계](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/phases/autodiff_compilation.rs)는 소스 AST 모듈을 읽고, 지원되는 `@differentiable` 함수에 대한 계산 그래프를 구성한 뒤, 도함수를 AST 선언으로 방출합니다. 이 컴파일러 변환은 인터프리터의 스칼라 산술 런타임 기록 및 MLIR GPU 하강과는 별개입니다.

API에 대해서는 [자동 미분](/ko/docs/stdlib/math#layer-6-automatic-differentiation)을, 바운드 호출 동작에 대해서는 [스칼라 인터프리터 기울기](/ko/docs/stdlib/math#scalar-gradients-in-the-interpreter)를 참고하십시오. 인터프리터 기울기 결과는 생성된 도함수 동반 함수나 네이티브 미분을 검증하지 않습니다.

## 단계 4b — 컨텍스트 시스템 검증 {#phase-4b-context-system-validation}

모든 호출 경로에서 각 `using [...]` 절에 대응하는 `provide`가 있는지 검증하고, 기능 축소(capability attenuation)를 강제하며, `!Context` 형태의 부정 제약으로 선언된 금지 런타임 컨텍스트(`!Network` 또는 `!Database` 등)를 거부합니다(컴파일 타임 순수성은 `pure fn` 계산 속성을 통해 별도로 검사됩니다).

또한 `spawn`을 넘나드는 값에 대해 Send/Sync 강제를 실행합니다.

`extern "C"` / `ffi { ... }` 계약도 여기서 검증되며, 경계 계약(`memory_effects`, `errors_via`, `@ownership`)은 선언된 시그니처와 일관되어야 합니다.

단계 4a와 4b는 단계 4의 핵심 타입 검사가 끝난 후 병렬로 실행됩니다.

## 단계 5 — VBC 코드 생성 {#phase-5-vbc-code-generation}

`phases/vbc_codegen.rs`는 TypedAST를 함수 단위로 VBC 바이트코드로 하강시킵니다. stdlib을 포함한 프로그램의 모든 함수는 결국 VBC가 됩니다.

- **옵코드**: VBC 명령어 집합([VBC 바이트코드](/ko/docs/architecture/vbc-bytecode) 참고).
- **CBGR 옵코드**: 계층 인지 하강(tier-aware lowering)은 Tier 0 참조에 `Ref` / `RefMut`, Tier 1(컴파일러가 안전성을 증명한 경우)에 `RefChecked`, Tier 2에 `RefUnsafe`를 방출합니다.
- **큐비컬 소거(Cubical erasure)**: 경로, 수송(transport) 및 단일가(univalence) 항은 항등 연산 / no-op으로 하강합니다(증명 소거는 `[codegen] proof_erasure = true`를 통해 기본 활성화됨).

## 단계 6 — VBC 단형화 {#phase-6-vbc-monomorphization}

제네릭 함수는 구체적인 인자 타입별로 특수화됩니다. 중복 인스턴스화는 구조적 해싱을 통해 제거되며, 단형화 캐시(`[codegen] monomorphization_cache = true`)는 증분 빌드 전반에 걸쳐 특수화 결과를 재사용합니다.

## 단계 7 — 실행 (2계층 모델) {#phase-7-execution-two-tier-model}

### Tier 0 — 인터프리테이션 {#tier-0-interpretation}

`phase_interpret`는 전체 안전성 검사를 적용한 상태로 VBC를 직접 실행합니다. 단일 파일 `verum run app.vr`, `verum run --interp`, `verum test --interp`, `verum bench --interp`, 기본값으로 실행되는 `@property` 테스트, Studio 실행 및 단계 2–4 내부의 `meta fn` 평가에 사용됩니다.

### Tier 1 — AOT {#tier-1-aot}

`run_native_compilation`은 `verum_codegen::llvm::VbcToLlvmLowering`을 통해 VBC → LLVM IR로 하강시키고, LLVM의 최적화 파이프라인을 실행하여 목적 파일을 방출한 뒤 아래의 **단계 7.5 링킹**으로 넘깁니다. `verum build`, `verum run --aot`, 기본 `verum test` 및 `verum bench` 실행, 또는 `Verum.toml`의 `[codegen] tier = "aot"`(프로젝트 실행의 기본값이며, 인터프리터로 프로젝트를 실행하려면 `[codegen] tier = "interpret"`를 설정하거나 `--interp`를 전달하십시오. 명시적 CLI 플래그는 매니페스트 설정보다 우선합니다)에 의해 트리거됩니다.

:::note{title="LLVM 이전의 워커 펜스"}
LLVM은 함수 지역 정적 변수(function-local statics)를 통해 백엔드 패스 레지스트리를 지연 초기화합니다. 병렬 단계 풀 전반에서 해당 초기화가 레이스 없이 안전하게 수행되도록, 파이프라인은 워커가 생성되기 전에 메인 스레드에서 타깃을 초기화한 다음 코드 생성 직전에 팬아웃/팬인(fan-out / fan-in) 배리어를 발행하여 LLVM에 접근하는 시점에는 모든 워커가 이전 단계를 완료하도록 보장합니다. 이를 통해 지원되는 모든 호스트에서 반복적인 AOT 빌드가 결정론적으로 유지됩니다.
:::

### 이중 경로: MLIR을 통한 GPU {#dual-path-gpu-via-mlir}

`@device(GPU)` 어노테이션이 지정된 함수(또는 텐서 연산이 비용 임계값을 초과하여 자동 선택된 함수)는 대신 `verum_codegen::mlir::VbcToMlirGpuLowering`을 거칩니다: VBC → `verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V / Metal. **MLIR은 GPU 전용으로만 사용되며**, CPU 코드는 항상 LLVM을 거칩니다.

## 단계 7.5 — 최종 링킹 (AOT 전용) {#phase-7-5-final-linking-aot-only}

Verum은 **임베디드 LLD**를 포함하며 컴파일러 드라이버 링크 경로도 제공합니다. 최종 의존성은 선택된 경로와 타깃 입력에 따라 달라집니다.

- **AOT libc 비의존(no-libc) 계약**: 방출된 런타임 내장 함수는 glibc, musl 또는 Windows CRT 없이 Linux/FreeBSD에서는 직접 시스템 콜을, macOS에서는 libSystem을, Windows에서는 kernel32/ntdll을 사용해야 합니다. 현재의 런타임 및 링커 경로가 모두 이 요구 사항을 충족하는 것은 아니므로 실제 출력을 감사해야 합니다. **[libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture)**를 참고하십시오.
- **LLD 종류**: ELF(Linux, FreeBSD), Mach-O(macOS), COFF(Windows).
- **LTO**: 기본적으로 thin LTO를 사용합니다(`[linker]` / `[lto]`에서 설정 가능).
- **타깃**: x86_64, aarch64, riscv64, wasm32 및 `thumbv7em`, `riscv32imac` 같은 임베디드 프로필.

## 병렬화 전략 {#parallelisation-strategy}

| 단계   | 작업                         | 병렬화 단위                          |
|--------|------------------------------|--------------------------------------|
| 0      | stdlib                       | 빌드당 1회                           |
| 1      | 파싱                         | 파일별                               |
| 2      | 메타 레지스트리              | 순차                                 |
| 3      | 확장                         | 순차                                 |
| 3a     | 계약 검증                    | 의무별 (SMT 풀)                      |
| 4      | 의미 분석 + CBGR             | 모듈별                               |
| 4a     | 자동 미분                    | `@differentiable` 함수별             |
| 4b     | 컨텍스트 / FFI / Send-Sync   | 함수별                               |
| 5      | VBC 코드 생성                | 함수별                               |
| 6      | 단형화                       | 특수화별                             |
| 7      | 실행 (인터프리터 또는 AOT)   | 타깃별                               |
| 7.5    | 링크                         | 순차 (LTO는 전체 프로그램 필요)      |

```mermaid
flowchart TD
    P0["단계 0 · stdlib<br/><i>1회</i>"]
    P1["단계 1 · 파싱<br/><i>파일별</i>"]
    P2["단계 2 · 메타 레지스트리<br/><i>순차</i>"]
    P3["단계 3 · 확장<br/><i>순차</i>"]
    P3A["단계 3a · 계약 검증<br/><i>의무별, SMT 풀</i>"]
    P4["단계 4 · 의미 분석 + CBGR<br/><i>모듈별</i>"]
    P4A["4a · 자동 미분"]
    P4B["4b · 컨텍스트 / FFI / Send-Sync"]
    P5["단계 5 · VBC 코드 생성<br/><i>함수별</i>"]
    P6["단계 6 · 단형화<br/><i>특수화별</i>"]
    P7["단계 7 · 실행 (인터프리터 또는 AOT)<br/><i>타깃별</i>"]
    P75["단계 7.5 · 링킹<br/><i>순차, 전체 프로그램</i>"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A
    P4 --> P4B
    P4A --> P5
    P4B --> P5
    P5 --> P6 --> P7 --> P75
```

## 증분 컴파일 {#incremental-compilation}

캐시 경계, 무효화 키 및 검사 명령에 대해서는 **[증분 컴파일](/ko/docs/architecture/incremental-compilation)**을 참고하십시오. 각 스테이지는 단일 통합 캐시 대신 자체 캐시 디렉터리와 유효성 검사를 사용합니다:

- **스크립트 바이트코드 캐시**(`~/.verum/script-cache/`, `verum cache`로 관리): 컴파일러 바이너리 콘텐츠 다이제스트, 소스 바이트, 의존성 클로저, 컴파일 플래그 및 바이트코드 스키마를 키로 사용합니다.
- **네이티브 AOT 오브젝트 캐시**(`target/aot-object-cache/`): 컴파일러 바이너리 콘텐츠 다이제스트, 소스 콘텐츠, 표준 라이브러리 입력, 타깃 및 하강 설정을 키로 사용하며, 병합된 다중 모듈 프로젝트, LTO 또는 라이브 IR 방출 시에는 우회됩니다.
- **SMT 검증 캐시**(`.verum/verify-cache`, 그리고 `--closure-cache`용 `target/.verum_cache/closure-hashes/`): 정규 SMT-LIB 의무 지문(fingerprint)과 솔버 버전 튜플을 키로 사용합니다.
- **프로젝트 로컬 stdlib 캐시**(`target/.verum-cache/core/`): 소스 트리 stdlib 입력으로 빌드할 때 로컬 표준 라이브러리 메타데이터를 캐시하며, 일반 빌드에서는 사전 컴파일된 아카이브가 임베디드됩니다.
- **린터 다이제스트 캐시**(`target/lint-cache/`): `LintConfig`, 컴파일러 버전 해시, 그리고 파일별 소스 경로 및 바이트를 키로 사용합니다.

## 파이프라인 진단 {#pipeline-diagnostics}

`verum build --timings` 출력 형식 예시:

```bash
$ verum build --timings
phase 0   (stdlib)              0.20s  (cache hit)
phase 1   (parse)               0.25s
phase 2   (meta registry)       0.02s
phase 3   (expand)              0.14s
phase 3a  (contracts)           0.09s  (12 obligations, formal)
phase 4   (semantic + cbgr)     0.61s
phase 4a  (autodiff)            0.04s
phase 4b  (context/ffi)         0.02s
phase 5   (vbc codegen)         0.53s
phase 6   (monomorphization)    0.18s
phase 7   (aot: vbc → llvm)     2.11s
phase 7.5 (link)                0.32s
total                           4.51s
```

### 콜드 스타트 — 프로그램과 무관한 부분 {#cold-start-the-part-that-is-not-your-program}

위의 단계별 수치는 *사용자 코드*가 소비하는 비용입니다. 이와 별도로, 모든 호출은 표준 라이브러리를 사용할 수 있도록 준비하는 데 고정된 비용을 지불합니다. 컴파일러는 타입 검사 메타데이터와 호출 그래프 인덱스가 포함된 사전 컴파일된 바이트코드 아카이브를 함께 배포하며, 이는 사용자 소스를 살펴보기 전에 먼저 로드됩니다.

이 기본 비용(floor) 때문에 4줄짜리 프로그램이 4줄 분량의 시간 만에 컴파일되지 않으며, 대형 모듈에서의 처리량(초당 LOC)과 소형 프로그램의 실측 경과 시간(wall-clock)은 서로 다른 측정값입니다. 두 수치를 모두 인용하되 따로 측정하십시오 — 큰 입력에서의 처리량과 빈 `main`에서의 콜드 스타트를 구분해야 합니다.

이 기본 비용을 좌우하는 요소는 중요한 순서대로 다음과 같습니다:

* **프로그램이 참조하는 이름.** 로더는 모듈이 참조하는 이름들로부터 호출 그래프를 탐색하며, 도달한 아카이브 항목만 디코딩합니다. 아무것도 건드리지 않는 프로그램은 소수의 항목만 로드하고, `List`를 생성하는 프로그램은 더 많이 로드하며, `mount core.*`는 훨씬 많은 항목을 로드합니다([모듈](/ko/docs/language/modules) 참고).
* **호출 그래프 인덱스는 빌드 시점에 사전 계산되어** 바이트로 읽히므로 호출마다 다시 구축하지 않습니다.
* **타입 검사 메타데이터는 파일별이 아니라 최초 사용 시점에 디코딩됩니다.**

느린 빌드를 개선하고자 한다면 최적화에 앞서 이 두 요소를 먼저 분리하십시오. 빈 `main`을 컴파일해 기본 비용을 확인한 다음 실제 모듈을 컴파일해 보십시오. 빈 `main`이 대부분의 시간을 차지한다면 원인은 사용자 코드에 있지 않습니다.

### 실패 시 브레드크럼 {#breadcrumbs-on-failure}

모든 단계는 RAII 브레드크럼(`verum_error::breadcrumb`)을 푸시하므로, 파이프라인이 패닉을 일으키거나 치명적 시그널로 크래시할 때 `~/.verum/crashes/`에 기록되는 보고서에 마지막으로 실행 중이던 단계와 단계별 컨텍스트(컴파일 중이던 파일, 모듈 이름 등)가 명시됩니다. 보고서 레이아웃과 `verum diagnose` 워크플로는 **[도구 → 크래시 진단](/ko/docs/tooling/diagnostics)**을 참고하십시오.

## 참고 항목 {#see-also}

- **[검증 파이프라인](/ko/docs/architecture/verification-pipeline)** — 단계 3a / 단계 4 SMT 내부 구조.
- **[증분 컴파일](/ko/docs/architecture/incremental-compilation)** — 핑거프린팅, 캐시 전략, 성능.
- **[실행 환경 (θ+)](/ko/docs/architecture/execution-environment)** — 런타임에서 메모리 / 기능 / 복구 / 동시성이 통합되는 방식.
- **[VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)** — 단계 5 출력.
- **[런타임 계층](/ko/docs/architecture/runtime-tiers)** — 단계 7이 실행 대상으로 삼는 Tier 0 / Tier 1 모델.
- **[코드 생성](/ko/docs/architecture/codegen)** — 단계 7 AOT 배후의 LLVM / MLIR 세부 사항.
