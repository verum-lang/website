---
sidebar_position: 1
title: "아키텍처 개요"
description: "Verum 컴파일러의 계층형 아키텍처 — VBC(Verum 바이트코드) 우선 설계, 기능 기반 라우팅 SMT, 그리고 '티어'라는 용어의 두 가지 의미 구분."
locale: "ko"
canonicalId: "architecture/overview"
canonicalSha256: "ab425ce41984bd90"
slug: "/ko/docs/architecture/overview"
---

# 아키텍처 개요 {#architecture-overview}

Verum은 **VBC(Verum 바이트코드) 우선(VBC-first)** 컴파일러입니다. 모든
프로그램은 Verum 바이트코드로 로어링(lowering)되며, VBC는 **두 가지 프로덕션
실행 티어**인 **Tier 0 VBC 인터프리터** 또는 **Tier 1 LLVM AOT 네이티브
코드**를 통해 실행됩니다. 동반 **MLIR AOT** 경로는 `@device(gpu)` 커널을
사전 컴파일(AOT)하여 최종 실행 파일에 내장되는 GPU 바이너리로 변환합니다.
대화형 개발과 핫 리로드를 위해 실험적 JIT 진입점(`verum_compiler::pipeline`의
`execute_llvm_jit` 및 `run_mlir_jit`, `CompilationMode::Jit` 및
`CompilationMode::MlirJit` 뒤에서 게이트됨)이 존재하지만, JIT는 프로덕션
실행 티어가 아닙니다.

**이 코드베이스에서 "티어(Tier)"는 두 가지 서로 다른 대상을 뜻하며, 이를
혼동하는 것이 이 문서를 읽을 때 가장 흔히 범하는 오해입니다.** 실행 티어는
Tier 0(VBC 인터프리터)과 Tier 1(LLVM AOT 네이티브 컴파일러)을 가리킵니다.
CBGR(권한 기반 세대 참조) 티어는 세 가지 참조 종류인 `&T`(런타임 검사),
`&checked T`, `&unsafe T`(AOT 환경에서 역참조 검사 오버헤드 0)를 가리키며,
이는 `verum_vbc`의 `CbgrTier::Tier0/1/2`가 명명하는 대상입니다. 컴파일러는
다섯 개 계층으로 구성된 43개 멤버의 Rust 워크스페이스이며, 타입 시스템과
SMT 백엔드 사이의 순환 의존성을 끊기 위해 로직이 없는 공유 프로토콜 타입
정의를 담은 얇은 1.5계층이 추가되어 있습니다.

## 빠른 시작 {#quick-start}

렉서, 파서, 정제 타입 검사기, CBGR 대여 검사, 그리고 VBC 실행에 이르는 전체 컴파일러 스택을 거치는 짧은 독립 실행 프로그램을 실행해 보세요:

```verum
/// Compact end-to-end sample exercising parser, type checker, refinement, CBGR borrow, and VBC interpreter.
type Score is Int{>= 0 && <= 100};

fn average_score(scores: &List<Score>) -> Int {
    if scores.is_empty() { return 0; }
    let mut sum = 0;
    for s in scores {
        sum = sum + *s;
    }
    sum / scores.len()
}

fn main() {
    let scores: List<Score> = [80, 90, 100];
    let avg = average_score(&scores);
    assert_eq(avg, 90);
    print(f"pipeline overview avg={avg}");
}
```

## 읽기 경로 {#reading-paths}

방문 목적에 따라 다음 경로를 참고하시기 바랍니다.

- **Verum을 바로 사용하고 싶다면?** 이 섹션을 건너뛰고
  [언어 개요](/ko/docs/language/overview)로 이동하세요.
- **내부 구조가 궁금하다면?** 이 문서를 읽은 다음
  [컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline)과
  [VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)를 순서대로 읽으세요.
- **컴파일러에 기여하려 한다면?** 이 문서를 읽은 다음
  [크레이트 맵](/ko/docs/architecture/crate-map)을 보고, 수정할 영역에 해당하는
  크레이트를 살펴보세요.
- **컴파일러 이슈를 디버깅 중이라면?** [크레이트 맵](/ko/docs/architecture/crate-map)에서
  관련 크레이트를 찾고 해당 항목의 `Key files` 열을 따라가세요.
- **도구(퍼저, 린터, 변환기)를 작성 중이라면?** [VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)를
  읽으세요 — VBC가 안정적인 중간 표현입니다.

## 전체 구조 {#the-big-picture}

```mermaid
flowchart TD
    SRC[["소스 (.vr)"]]

    subgraph L0["0계층 — 기반"]
        L0A["verum_common · verum_error"]
    end

    subgraph L1["1계층 — 파싱"]
        L1A["컴파일 경로: verum_lexer (네이티브 스캐너) → verum_fast_parser → verum_ast"]
        L1B["IDE 경로: verum_parser · verum_syntax (무손실 레드-그린 트리)"]
    end

    subgraph L15["1.5계층 — 공유 프로토콜 타입"]
        L15A["verum_protocol_types<br/>공유 타입 정의 (로직 없음)"]
    end

    subgraph L2["2계층 — 타입 시스템 + 검증"]
        L2A["verum_types<br/>추론 · 단일화 · 정제 · 큐비컬"]
        L2B["verum_cbgr<br/>참조 분석 모음 (이스케이프 · NLL · Polonius · …)"]
        L2C["verum_smt<br/>기능 기반 라우팅 SMT 계층"]
        L2D["verum_verification<br/>VCGen · Hoare · 택틱"]
        L2E["verum_modules<br/>리졸버 · 일관성 · 병렬 로더"]
        L2F["verum_proof · verum_kernel · verum_source_proof<br/>이식 가능한 verum-native/1 검사기 · LCF 신뢰 코어"]
        L2G["verum_core<br/>타입이 지정된 파이프라인 IR"]
    end

    subgraph L3["3계층 — 실행 (VBC 우선)"]
        L3A["verum_vbc<br/>바이트코드 · Tier 0 인터프리터 · 코드 생성"]
        L3B["verum_codegen<br/>Tier 1 LLVM AOT (CPU) · MLIR AOT (GPU)"]
    end

    subgraph L4["4계층 — 오케스트레이션 및 도구"]
        L4A["verum_compiler<br/>파이프라인 · 파생(derives) · 위생(hygiene)"]
        L4B["verum_cli · verum_lsp · verum_dap"]
        L4C["verum_workbench<br/>Studio 워크스페이스 · 에이전트 도구"]
        L4D["verum_stdlib_precompiler<br/>빌드 타임 표준 라이브러리 아카이브"]
    end

    OUT[["실행 파일 / 인터프리트 결과"]]

    SRC --> L0 --> L1A --> L15 --> L2
    SRC -.-> L1B -.-> L4B
    L2 -- "타입이 지정된 IR" --> L3
    L3 --> L4 --> OUT
```

## 주요 크레이트 한눈에 보기 {#key-crates-at-a-glance}

| 크레이트 | 역할 |
|-------|------|
| `verum_common`         | 시맨틱 타입 기본 요소(`List`, `Text`, `Map`, …)와 공유 레이아웃 상수. |
| `verum_fast_parser`    | 주 재귀 하강 파서 — 컴파일 경로에서 AST로 직접 파싱. |
| `verum_ast`            | AST 노드 정의 및 메타 함수 레지스트리. |
| `verum_syntax`         | 포매터와 IDE용 무손실 레드-그린 트리(컴파일 경로에는 포함되지 않음). |
| `verum_protocol_types` | 공유 프로토콜 / GAT / CBGR 술어 타입 정의(로직 없음). |
| `verum_types`          | 타입 추론, 단일화, 정제, 큐비컬, 의존 타입, 완전성 검사, 계산 속성. |
| `verum_cbgr`           | 참조 티어 분석 모음(이스케이프, NLL, Polonius, 포인츠-투(points-to), SMT 별칭 등). |
| `verum_smt`            | 기능 기반 라우팅 SMT 계층 — 솔버 어댑터 간 교차 검증을 수행하는 포트폴리오 실행기. |
| `verum_verification`   | 호어 논리(Hoare logic), VCGen, 택틱 평가기, 의존 검증기, 인증서 리플레이. |
| `verum_proof`          | 독립형 `#![forbid(unsafe_code)]` 기반의 이식 가능한 `verum-native/1` 이중 치환 + NbE 인증서 검사기. |
| `verum_kernel`         | `verum_proof`를 감싸는 LCF 스타일 신뢰 증명 커널 코어, 메타 검사기, 공리, 증명기 내보내기 도구. |
| `verum_source_proof`   | 프로세스 외부 소스 증명 정교화 및 유계 리플레이 워커(`verum-source-replay`). |
| `verum_core`           | 타입이 지정된 파이프라인 IR — AST와 커널 사이의 안정적인 계약. |
| `verum_modules`        | 모듈 해석, 일관성(coherence), 병렬 로더, cog 리졸버. |
| `verum_vbc`            | 바이트코드, 인터프리터(Tier 0), VBC 코드 생성, 단형화(monomorphisation), 아카이브 형식. |
| `verum_codegen`        | LLVM AOT(CPU, Tier 1) + MLIR AOT(GPU) 백엔드. |
| `verum_compiler`       | 단계 오케스트레이션, 파생(derives), 위생(hygiene), 내장 표준 라이브러리, 증분 컴파일러. |
| `verum_lsp`            | LSP 3.17 서버. |
| `verum_dap`            | Debug Adapter Protocol 서버. |
| `verum_workbench`      | Studio 호스트, 공유 프로젝트 분석 및 검토된 에이전트 작업. |
| `verum_cli`            | 명령줄 프론트엔드(바이너리 `verum`). |

위 표는 핵심 구성 요소를 강조한 것입니다. 보조 크레이트는 다음과 같습니다.

- `verum_lexer`, `verum_ast_derive`, `verum_stdlib_precompiler`
- `verum_error` 및 `verum_diagnostics` — 오류 및 진단 타입
- `verum_parser` — `verum_lsp`, `vtest`, 통합 테스트에서 사용하는 무손실
  증분 IDE 파서(`verum_fast_parser`를 거치는 컴파일 경로에는 사용되지 않음)
- `verum_test_support`, `verum_integration_tests`
- `crates/llvm/` 아래의 트리 내장(in-tree) LLVM / MLIR 바인딩 크레이트 7개
  (`verum_llvm{,_sys,_derive}`, `verum_mlir{,_sys,_macro}`, `verum_tblgen`) —
  프로젝트는 `inkwell`이나 `melior`를 사용하지 않습니다.
- `verum_smt` 뒤에 위치한 두 개의 내부 SMT 솔버 바인딩 크레이트(`cvc5-sys`,
  `z3-src`);
- `vcs/` 아래의 실행기 크레이트 5개: `vtest`, `vbench`, `verum_vfuzz`
  (`vfuzz`), `isabelle_graph_import`, `meta_engines`.

핵심 파일과 진입점이 포함된 전체 워크스페이스 크레이트 맵은
**[크레이트 맵](/ko/docs/architecture/crate-map)**을 참고하세요.

## 파이프라인 요약 {#pipeline-summary}

```mermaid
flowchart TD
    P0["0 · 표준 라이브러리"]
    P1["1 · 파싱 (verum_fast_parser)"]
    P2["2 · 메타 레지스트리"]
    P3["3 · 확장"]
    P3A["3a · 계약 (SMT)"]
    P4["4 · 시맨틱 + CBGR"]
    P4A["4a · 자동 미분"]
    P4B["4b · 컨텍스트"]
    P5["5 · VBC 코드 생성"]
    P6["6 · 단형화"]
    P7["7 · 실행<br/>Tier 0 인터프리터 · Tier 1 AOT"]
    P75["7.5 · 링크 (AOT 전용)"]

    P0 --> P1 --> P2 --> P3 --> P3A --> P4
    P4 --> P4A --> P4B --> P5 --> P6 --> P7 --> P75
```

MIR은 주 파이프라인에 포함되지 **않습니다** — MIR은 오직 SMT 검증기와
고급 최적화 패스를 지원하는 용도로만 존재합니다. 전체 단계별 상세 내용은
**[컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline)**에서 확인하세요.

## 기능 성숙도 {#capability-maturity}

### 프로덕션 {#production}

- 데이터 흐름에 민감한 좁히기(narrowing)를 지원하는 양방향 타입 추론.
- SMT 해소를 동반한 정제 타입. `@verify(...)`는 27가지 표기를 허용하며,
  이는 세 가지 수준인 `runtime`, `static`, `proof`로 투영됩니다. `formal`,
  `thorough`, `certified`, `fast`, `synthesize`, `complexity_typed` 및 세 가지
  `coherent_*` 배리언트는 모두 `proof`로 축약되며, 이들이 지정하는 세부 전략은
  수준이 아니라 하위 단계의 `VerifyStrategy`가 디스패치합니다
  (`verum_verification::level`, `VerificationLevel::from_annotation`).
- 의존 타입 — Π, Σ, 경로 타입(path types), 계산적 일가성(computational univalence).
- HoTT 기본 요소와 HIT를 갖춘 큐비컬 정규화기(Cubical normaliser).
- 이론 시그니처별로 검증 의무를 분류하고 최적의 솔버 어댑터를 선택하는
  기능 기반 라우팅 SMT 계층. 고신뢰(high-assurance)로 표시된 의무는 여러
  어댑터를 병렬로 실행해 교차 검증할 수 있습니다.
- 디스패치 테이블 기반 Tier 0 인터프리터를 갖춘 VBC 바이트코드.
- 티어 인식 CBGR 로어링(`Ref` / `RefChecked` / `RefUnsafe`)과 프로젝트에서
  작성한 C/C++ 심(shim)이 전혀 없는 직접 LLVM IR / `.ll` 내장 함수(intrinsic)
  모듈을 갖춘 Tier 1 LLVM AOT 코드 생성.
- CBGR 메모리 안전성 — 참조별 티어 결정을 뒷받침하는 다중 모듈 분석
  모음(이스케이프, NLL, Polonius, 포인츠-투, SMT 별칭, 소유권, 수명, 동시성 등).
- 모듈 시스템: 일곱 가지 가시성(`public`, `public(cog)`, `public(super)`,
  `public(in path)`, `internal`, `protected`, 그리고 기본값인 비공개 —
  `verum_ast::decl::Visibility`), 일관성(고아 규칙 + 중첩 + 특수화),
  순환 끊기 전략 순위화 및 병렬 로딩.
- 구조화된 동시성: `async`, `await`, `spawn`, `nursery`, 작업 훔치기(work-stealing)
  실행기.
- 컴파일러가 사용 횟수를 세는 리소스 타입: `type affine T`(최대 1회) 및
  `type linear T`(정확히 1회). 정확히 1회 소비 의무는 본문 끝뿐만 아니라
  모든 `return` 지점에서도 검사됩니다. 함수 자신의 매개변수는 예외인데,
  매개변수는 안으로 이동(move-in)되어 들어오고 그 스코프 끝이 소멸되는 지점이기
  때문입니다.
- 타입 수준의 권한 감쇠(Capability attenuation): `T with [Read, Write]`는
  `T with [Read]`가 요구되는 곳에 전달할 수 있지만, 그 반대는 허용되지
  않습니다(`error<E411>`). 제한이 없는 `T`는 어떠한 제한도 만족합니다 —
  제한을 명시하지 않았으므로 이를 전달하는 것 자체가 권한 감쇠입니다. 여기서
  "capability"라는 단어는 SMT 솔버 이론 라우팅을 뜻하는 "capability-routed SMT"와는
  별개의 개념이라는 점에 유의하세요.
- LSP 3.17 서버, DAP 디버그 서버, Verum Studio 워크스페이스, REPL.
- 전체 프로젝트 수명 주기(build, run, test, check, lint, fmt, audit, bench,
  doc, doctor, publish 등)를 다루는 CLI.

### 검증됨 {#validated}

- `@device(gpu)`로 트리거되는 MLIR GPU AOT 경로(`verum.tensor` → `linalg` →
  `gpu` → PTX / HSACO / SPIR-V / Metal).
- `verum-native/1` 이중 치환 + NbE 리플레이(`verum_proof`)를 갖춘 증명 탑재
  VBC 아카이브. `verum export`는 `typed-ir`과 `owl2-fs`를 지원하며 외부 증명
  보조기 정리 내보내기는 fail-closed로 거부하고(종료 코드 `106`), `verum audit
  --kernel-soundness`와 `--external-prover-replay`는 Lean, Coq, Isabelle(구조적
  단편), Agda(인벤토리)용 추상 38규칙 커널 건전성 스키마 카탈로그를 내보냅니다.
- `@differentiable` 함수를 위한 자동 미분(VJP) 생성.
- 생산성(productivity) 분석을 갖춘 여귀납적 타입(Coinductive types).

### 실험적 {#experimental}

- 대화형 핫 리로드 워크플로를 위한 실험적 JIT 실행 모드(LLVM `ExecutionEngine`을
  통한 `CompilationMode::Jit` 및 MLIR `ExecutionEngine`을 통한 `CompilationMode::MlirJit`) —
  프로덕션 실행 티어가 아닙니다.
- MLIR을 경유하는 CPU 경로(프로덕션 CPU 백엔드는 여전히 LLVM입니다).
- 한정 기호 인스턴스화 힌트를 포함한 고급 정제 리플렉션.
- `verum_verification`의 분리 논리(Separation-logic) 확장.

## 시스템 불변식 {#invariants-of-the-system}

다음 불변식은 모든 코드 경로와 모든 단계에 걸쳐 유지됩니다. 예외를
발견했다면 거의 확실히 버그입니다.

### 1. VBC는 단일 중간 표현입니다 {#1-vbc-is-the-single-intermediate}

모든 소스 프로그램은 VBC로 컴파일됩니다. Tier 0 인터프리터도 Tier 1 LLVM AOT
백엔드도 프로그램을 실행하기 위해 원시 AST를 직접 소비하지 않습니다. VBC를
우회하면 티어 간 시맨틱이 분열되므로 이는 금지된 설계 방향입니다.

### 2. 검증은 사다리 위로 단조적입니다 {#2-verification-is-monotone-up-the-ladder}

함수가 `@verify(proof)`를 통과하면 더 느슨한 수준(`static`, `runtime`)도
모두 통과합니다. 수준을 올리는 작업은 함수를 갑자기 유효하게 만들지 않으며
오직 무효로만 만들 수 있으므로, 호출자는 피호출자의 더 엄격한 보장을 신뢰할 수
있습니다.

이는 런타임 재검사가 아니라 설계 속성입니다. `VerificationLevel`
(`Runtime`, `Static`, `Proof`)은 `Ord`를 파생하지 않으며, 파이프라인의 어느
부분도 함의를 확인하기 위해 더 느슨한 수준에서 함수를 재실행하지 않습니다.
수준들이 구조적으로 내포되어 있고(더 느슨한 분석은 동일한 검증 조건(VC)에
대해 엄격히 더 약한 의무임) 모든 검증 패스가 그 단조성을 보존하기 때문에 이
속성이 성립합니다.

### 3. CBGR 강등은 명시적입니다 {#3-cbgr-demotions-are-explicit}

컴파일러는 이스케이프 분석이 성공하면 `&T`를 `&checked T`로 조용히
**승격(promote)**할 수 있습니다. 그러나 조용히 **강등(demote)**할 수는
없습니다 — Tier 2 `&unsafe T`는 소스 수준에서 항상 `unsafe` 블록을 요구합니다.

`fn read(r: &unsafe Cell) -> Int { r.n }`을 컴파일하고 `unsafe` 블록 밖에서
`read(&unsafe c)`로 호출하면 거부됩니다.

```text
error: unsafe reference requires unsafe block: `unsafe { &unsafe expr }`
```

### 4. 컨텍스트는 전파되며 암묵적으로 존재하지 않습니다 {#4-contexts-propagate-they-are-never-ambient}

함수의 `using [...]` 절이 권한의 기준입니다. 피호출자는 호출자가 제공하지 않은
컨텍스트를 획득할 수 없습니다. 생성된(spawned) 태스크는 기본적으로 부모의
컨텍스트 스택을 상속받으며, 명시적 전달(`spawn using [...]`)을 사용하면
나머지는 모두 버립니다.

### 5. 숨겨진 할당이 없습니다 {#5-no-hidden-allocation}

고유 소유자에는 `Heap.new(value)`를, 참조 카운팅 소유자에는
`Shared.new(value)`를 사용하세요. 컬렉션은 `with_capacity(n)`으로 저장 공간을
예약할 수 있습니다. 아레나 풀은 자체 할당 API를 제공합니다.

### 6. 결정 가능한 곳에서 완전성을 검사합니다 {#6-exhaustiveness-is-checked-where-it-can-be-decided}

배리언트 타입이나 `Bool`에 대해 어떤 분기(arm)에도 가드가 없는 `match`는 모든
경우를 다루어야 하며, 누락된 경우는 런타임 패닉이 아니라 `error<E0601>`을
발생시킵니다. 활성 패턴(Active patterns)은 불투명(opaque)하므로, 이들이 유일한
대안일 때는 포괄 분기 `_ => …`가 필요합니다.

의도적으로 완전성을 검사하지 않는 경우:

```verum
type Shade is Red | Green | Blue;

fn pick(c: Shade, n: Int) -> Int {
    match c {
        Shade.Red   if n > 0 => 1,
        Shade.Green          => 2,
    }                        // 허용됨 — 분기에 가드가 있고,
}                            // Shade.Blue는 전혀 다루어지지 않음

fn small(n: Int) -> Int {
    match n {
        0 => 1,
        1 => 2,
    }                        // 허용됨 — Int에는 완전성을 검사할
}                            // 유한한 생성자 집합이 없음
```

가드는 정적 커버리지를 불명확하게 만들며(검사기는 일반적으로 `Red if n > 0`이
`Red`를 덮는지 결정할 수 없음), `Int`, `Float`, `Text`는 열거할 수 있는 유한한
생성자 집합이 없습니다. 완전성 검사는 특히 유한 합 타입과 `Bool`에 대한
가드 없는 `match`에 적용됩니다.

### 7. 계산 속성과 컨텍스트는 타입에 드러납니다 {#7-computational-properties-and-contexts-are-visible-in-the-type}

Verum은 두 가지 직교적인 메커니즘을 분리하고 모든 함수 시그니처에 둘 다
드러냅니다.

- **컨텍스트 시스템(런타임 의존성 주입)** — `context`로 선언하고,
  `provide`로 설치하며, `using [Logger, Database, ...]`를 통해 요청합니다.
  `core/context/standard.vr`의 표준 라이브러리 컨텍스트(`Logger`, `Database`,
  `Auth`, `Config`, `Cache`, `Metrics`, `Tracer`, `Clock`, `FileSystem`, 그리고
  `core/context/random.vr`에서 재내보내기되는 `Random`)와 사용자 정의 컨텍스트는
  절대 암묵적이지 않습니다. 호출 지점은 시그니처에서 필요한 모든 런타임
  의존성을 확인합니다.
- **계산 속성(컴파일 타임 부수 효과 추적)** — `Pure`, `IO`, `Async`,
  `Fallible`, `Mutates`는 런타임 오버헤드 없이 컴파일 타임에 추적되며
  (`verum_types/src/computational_properties.rs`), `async fn` 및 `throws(E)`와
  같은 시그니처에 표면화됩니다.

`print`, `assert`, `panic`과 같은 내장 기본 요소는 `using [...]` 절을 요구하지
않지만, 사용자 정의 컨텍스트와 표준 라이브러리 컨텍스트는 항상 이를 요구합니다.

### 8. 리소스 의무는 제안이 아니라 계수됩니다 {#8-a-resource-obligation-is-counted-not-suggested}

`type affine T`는 최대 1회, `type linear T`는 정확히 1회 소비를 의미하며,
둘 다 린트가 아니라 컴파일러가 강제합니다. `linear` 값을 여전히 보유한 채
함수 끝이나 `return`에 도달해 값을 버리면 `error<E303>: linear value '...' must be
consumed exactly once`가 발생합니다. 함수 자신의 매개변수는 예외인데, 매개변수는
안으로 이동되어 들어왔고 그 스코프 끝이 소멸되는 지점이기 때문에
`fn close(h: Handle) { }`와 같은 표준 소비 함수를 작성할 수 있습니다.

`match`의 각 분기에서 값을 소비하는 것은 정확히 하나의 분기만 실행되므로
허용됩니다. 반면 한 분기에서만 소비하고 `match` 이후에 다시 사용하는 것은
거부됩니다.

### 9. 기능 권한은 넘겨줄 수 있지만 획득할 수는 없습니다 {#9-a-capability-may-be-given-away-never-acquired}

`T with [Read, Write]`는 `T with [Read]`가 요구되는 곳에 전달할 수 있습니다.
그 반대는 값이 지닌 권한과 요구된 권한을 명시하는 `error<E411>`을 발생시킵니다.
제한이 없는 `T`는 어떠한 제한도 만족합니다 — 제한을 명시하지 않았다는 것은
전체 권한을 뜻하므로, 이를 전달하는 것 자체가 권한 감쇠입니다.

기능 권한(capability)은 값으로 무엇을 할 수 있는지를 제한할 뿐 값 자체가 무엇인지를
바꾸지는 않으므로, 제한된 레코드도 여전히 레코드이며 그 필드에 접근할 수
있습니다 — `fn narrow(s: Store with [Read]) -> Int { s.n }`은 컴파일되며,
`Store with [Read, Write]`나 제한 없는 `Store`를 전달하는 호출자 모두 깔끔하게
충족됩니다.

## 계층 간 데이터 흐름 {#data-flow-across-layers}

```mermaid
flowchart TD
    SRC[".vr 소스"]
    RG["레드-그린 트리<br/>무손실 구문 (verum_parser · verum_syntax)"]
    AST["추상 구문 트리<br/>(verum_lexer · verum_fast_parser)"]
    NR["이름 해석된 AST"]
    TA[TypedAST]
    VA[VerifiedAST]
    EA["확장된 AST"]
    VBC["VBC 모듈"]
    OUT["실행 파일 / .cog 아카이브"]
    LSP[["verum_lsp · 이름 바꾸기 · 포맷 ·<br/>구조적 편집"]]
    CBGR[["CBGR 분석<br/>(병렬)"]]
    MONO[["단형화<br/>(병렬)"]]
    T0[["Tier 0: VBC 인터프리터"]]
    T1[["Tier 1 AOT: LLVM IR → 네이티브 · MLIR → GPU"]]

    SRC -- "AST 직접 파싱 (컴파일 경로)" --> AST
    SRC -. "무손실 증분 파싱 (IDE 경로)" .-> RG
    RG -.-> LSP
    AST -- "해석 + 모듈" --> NR
    NR -- "타입 추론" --> TA
    TA -.-> CBGR
    TA -- "정제 + SMT" --> VA
    VA -- "매크로 확장<br/>+ 위생" --> EA
    EA -.-> MONO
    EA -- "VBC 로어링" --> VBC
    VBC --> T0
    VBC --> T1
    T0 --> OUT
    T1 --> OUT
```

컴파일 경로는 레드-그린 트리 할당 없이 `verum_lexer`와 `verum_fast_parser`를
통해 `.vr` 소스를 AST로 직접 파싱합니다. 무손실 레드-그린 트리(`verum_parser` /
`verum_syntax`)는 `verum_lsp`, 포매팅, 증분 편집기 작업을 전담하는 별도의
IDE 분기에서 실행됩니다. 컴파일 파이프라인 내부의 점선 화살표는 로어링에
정보를 공급하는 병렬 패스를 나타냅니다.

## 주요 설계 결정(및 이유) {#key-design-decisions-and-why}

### 왜 VBC를 안정적인 IR로 삼았는가? {#why-vbc-as-the-stable-ir}

안정적인 바이트코드는 다음을 제공합니다.
- 소스에서 실행까지의 **단일 로어링** — 인터프리트 경로와 컴파일 경로 사이에
  분기가 없습니다.
- 검사기, 역어셈블러, 퍼저, 크로스-cog 캐시를 위한 **도구 인터페이스 표면**.
- **증명 탑재 배포** — cog는 VBC와 선택적 증명 인증서를 담은 `.cog` 아카이브로
  배포되며, 검증기는 Verum 소스를 다시 파싱하지 않고도 재검사할 수 있습니다.

### 왜 기능 기반 라우팅 SMT인가? {#why-capability-routed-smt}

솔버 구현체마다 강점이 다릅니다 — 일부는 선형 산술과 한정 기호가 없는 단편에
강하고, 다른 일부는 문자열, 해석을 동반한 비트벡터, 유한 모델 탐색, 또는
특정 이론 조합에 강합니다. 기능 라우터(capability router)는 각 검증 의무를
이론 시그니처별로 분류해 가장 적합한 어댑터로 디스패치합니다. 포트폴리오
실행기는 또한 고신뢰 의무를 위해 여러 어댑터를 병렬로 실행하여 교차 검증할
수 있습니다. 인터페이스는 솔버에 비종속적이므로 검증 파이프라인을 건드리지
않고 어댑터를 교체할 수 있습니다.

### 왜 세 개의 CBGR 티어인가? {#why-three-cbgr-tiers}

단일 티어만 두면 모든 곳에서 역참조당 검사 비용을 지불하거나 수동 수명 안전성을
원시 포인터에 떠넘기는 절충을 강요받습니다. 세 개의 티어를 두면 이스케이프 분석이
안전성을 증명한 곳에서는 컴파일러가 자동으로 승격하고, 참조가 이스케이프하는
곳에서는 기본적으로 런타임 세대 검사를 유지하며, 필요한 곳에서만 안전성 비용을
부담할 수 있습니다.

### 왜 통합된 `verum_compiler` 단계 오케스트레이터인가? {#why-unified-verumcompiler-phase-orchestrator}

단계들 사이에는 자명하지 않은 의존성이 존재합니다 — CBGR은 타입이 필요하지만
가드로부터 좁혀진 타입도 필요하며, 매크로 확장은 추론을 다시 시작하게 만드는
새로운 타입을 생성할 수 있습니다. 선언적 단계 DAG를 갖춘 단일 오케스트레이터가
크레이트별 단계 구현보다 추론하기 훨씬 쉽습니다.

## 이 섹션의 문서 {#documents-in-this-section}

- **[컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline)**
  — 0단계부터 7.5단계까지 상세 설명.
- **[VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)** — 옵코드 맵,
  모듈 형식, 인터프리터.
- **[런타임 티어와 프로파일](/ko/docs/architecture/runtime-tiers)** — Tier 0
  인터프리터 vs Tier 1 AOT, GPU 이중 경로, 비동기 스케줄러.
- **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — 헤더
  레이아웃, 기능 비트, VBC 티어 옵코드, MLIR 방언(dialect).
- **[코드 생성](/ko/docs/architecture/codegen)** — LLVM AOT(CPU) 및 MLIR
  AOT(GPU) 백엔드.
- **[내장 함수 및 ABI 계약](/ko/docs/architecture/intrinsic-and-abi-contracts)**
  — VBC 내장 함수 디스패치 권한, C 심 없는 로어링, 반환 참조 및 FFI 바이트 버퍼
  계약.
- **[표준 라이브러리 링 아키텍처](/ko/docs/architecture/stdlib-ring-architecture)**
  — 계층화된 `core/` 표준 라이브러리 링과 의존성 경계.
- **[libc 비의존 아키텍처](/ko/docs/architecture/no-libc-architecture)**
  — Tier 1 AOT OS 경계 및 링크 감사 규칙.
- **[신뢰 커널](/ko/docs/architecture/trusted-kernel)** —
  `verum_proof`, `verum_kernel` 및 TCB 경계.
- **[SMT 통합](/ko/docs/architecture/smt-integration)** — 솔버 어댑터 연결 방식.
- **[검증 파이프라인](/ko/docs/architecture/verification-pipeline)**
  — 3a단계 + 4단계 솔버 내부 구조.
- **[증분 컴파일](/ko/docs/architecture/incremental-compilation)**
  — 지문(fingerprinting) 및 캐시 전략.
- **[실행 환경(θ+)](/ko/docs/architecture/execution-environment)**
  — 태스크별 통합 메모리 / 기능 권한 / 복구 / 동시성.
- **[크레이트 맵](/ko/docs/architecture/crate-map)** — 43개 워크스페이스
  크레이트 전체의 핵심 파일과 빌드 순서.
