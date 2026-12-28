---
sidebar_position: 8
title: "크레이트 맵"
description: "Verum 문서: 크레이트 맵."
locale: "ko"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/ko/docs/architecture/crate-map"
---

# 크레이트 맵 {#crate-map}

루트 `Cargo.toml`에 선언된 Verum 컴파일러 워크스페이스의 모든 크레이트(전체 43개 멤버)와 각각의 역할 및 대표 진입점을 정리합니다. 워크스페이스는 리포지토리 루트에 위치한 단일 Cargo 워크스페이스이며, 아래의 `Layer 0 → Layer 4` 구분은 디렉터리 배치가 아니라 빌드 의존성 순서를 반영합니다.

## 빠른 시작 {#quick-start}

`verum_lexer`와 `verum_fast_parser`부터 `verum_types`를 거쳐 `verum_vbc`에 이르기까지 전체 컴파일러 크레이트 스택을 실행하는 작은 모듈을 실행해 봅니다:

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Layer 0 — 기반 {#layer-0-foundation}

| 크레이트 | 목적 | 주요 파일 |
|-------|---------|-----------|
| `verum_common` | 공유 의미 타입 기본 요소(`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), 정규 CBGR(권한 기반 세대 참조) 레이아웃 상수 및 할당 헤더 오프셋 — 다른 모든 컴파일러 크레이트가 의존합니다. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | 중앙 집중식 오류 계층 구조: 모든 크레이트에서 접근 가능한 단일 `VerumError`를 제공하여 동적 오류 박싱 없이 크레이트 간 오류를 합성할 수 있습니다. | `error.rs`, `unified.rs`, `context.rs` |

## Layer 1 — 파싱 {#layer-1-parsing}

| 크레이트 | 목적 | 주요 파일 |
|-------|---------|-----------|
| `verum_lexer`        | O(1) 바운드 스택 프레임을 사용하는 네이티브 무의존 수기 스캐너와 IDE 도구를 위한 무손실 트리비아(trivia) 렉싱을 제공합니다. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | 주 재귀 하강 파서 — 무손실 트리 오버헤드 없이 AST로 직접 파싱합니다. 컴파일 파이프라인에서 사용하는 활성 파서입니다. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | IDE 파서: 무손실(`syntax_bridge::LosslessParser`) 및 증분(`IncrementalDocument`) 파서입니다. 컴파일 경로(`verum_fast_parser`가 담당)에는 포함되지 않지만 `verum_lsp`의 포매팅, 진단, 의미 토큰뿐만 아니라 `vtest` 및 통합 테스트에서 사용됩니다. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | AST 노드 정의, 메타 함수 레지스트리(`meta_fn.rs`) 및 구조적 소스 정의 인코딩을 담당합니다. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | `verum_ast` 정의 식별성을 위해 얕고 구조적으로 바운드된 필드 인코더를 생성하는 절차적 매크로 크레이트(`#[derive(DefinitionNode)]`)입니다. | `lib.rs` |
| `verum_syntax`       | 포매터, IDE 및 구조적 편집 도구에서 사용하는 무손실(레드–그린) 구문 트리 인프라입니다. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Layer 1.5 — 공유 프로토콜 타입 {#layer-1-5-shared-protocol-types}

| 크레이트 | 목적 | 주요 파일 |
|-------|---------|-----------|
| `verum_protocol_types` | 검증 로직 없이 기반 프로토콜 / GAT / CBGR 술어 / 특수화 격자 **타입 정의만**을 포함합니다. 순환 의존성 없이 `verum_types`와 `verum_smt` 모두가 의존할 수 있도록 `verum_ast`와 타입/SMT 크레이트 사이에 위치합니다. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Layer 2 — 타입 시스템 및 검증 {#layer-2-type-system-verification}

| 크레이트 | 목적 | 주요 파일 |
|-------|---------|-----------|
| `verum_types`        | 타입 추론, 단일화, 정제 타입, 의존 타입, 큐비컬 타입, 프로토콜 일관성, 망라성(exhaustiveness), 컨텍스트 해석, 계산 속성, 카인드 추론, 가변성(variance), QTT 사용량 추적 및 샤딩된 `VRMETA2` 메타데이터 인덱싱을 담당합니다. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | 3단계 참조 분석 모음(CBGR(권한 기반 세대 참조) — Counter-Based Generation Reference). `&T` 참조를 Tier 0(기본값, 런타임 검사)에서 Tier 1(안전성 증명됨)로 승격할 수 있는지 결정하는 모든 컴파일 타임 분석을 포함합니다. | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | 기능 라우팅(capability-routed) SMT 계층: 교체 가능한 솔버 어댑터 트레이트 기반 포트폴리오 실행기, 인증서 저장소, 증명 리플레이 브리지, 정제/의존/망라성 백엔드, 큐비컬 전술, 분리 커널 브리지를 제공합니다. 백엔드 인터페이스는 솔버 비종속적이며 구체 어댑터는 feature 플래그 뒤에 위치합니다. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | 호어(Hoare) 논리, VCGen, 점진적 검증 수준, 전술 평가, 의존 검증기, 인증서 리플레이, 커널 재검사 진입점을 제공합니다. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | 컴파일러 및 SMT 솔버 의존성이 전혀 없는 이식 가능한 `#![forbid(unsafe_code)]` 네이티브 증명 항 체커입니다. `verum-native/1`(및 `verum-native-funext/1`) 이중 치환(`proof_checker.rs`) + NbE(`proof_checker_nbe.rs`) 인증서 체커, 바운드 리플레이 수락 및 워커 프로세스 격리, Lean 내보내기 및 독립형 `verum-proof` 바이너리를 소유합니다. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **LCF 스타일 신뢰 증명 커널 코어.** `verum_proof`의 이중 치환 + NbE 체커(`proof_checker.rs`, `proof_checker_nbe.rs`)를 재내보내기하며, 메타 유니버스 리프트 체커, 증명 트리, 공리 레지스트리, 정규 규칙 배터리, 차분 커널 레지스트리, 내장 함수 디스패치, ATS-V 아키텍처 타입 검사, 분리 논리 및 Lean, Coq, Isabelle(구조적 단편), Agda(인벤토리)용 추상 38규칙 커널 건전성 스키마 카탈로그를 내보내는 건전성 스키마 내보내기 도구(종료 코드 `106`으로 외부 증명 보조기 정리 내보내기를 fail-closed 거부하는 `verum export`와는 별개)를 제공합니다. 감사 예산: 단일 리뷰어가 한 세션 내에 감사 가능한 크기입니다. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | 프로세스 외부 소스 증명 검증 및 스코프 정교화(`verum-source-replay` 바이너리)를 담당합니다. 정확한 Verum 소스를 `verum_fast_parser`를 통해 이식 가능한 `verum_proof` 네이티브 판정으로 정교화하고, 리소스가 제한된 호스트 워커 프로세스 내에서 비신뢰 리플레이를 실행합니다. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | 타입화된 파이프라인 IR — 검증 단계들이 원시 AST 노드에서 사실을 다시 유도하는 대신 하나의 IR을 공유할 수 있도록 추출된, `verum_ast`와 `verum_kernel` 간의 안정적인 계약입니다. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | 오류 포매팅, 스팬, 레이블, 코드 프레임 및 리치 진단 렌더러를 제공합니다. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | 모듈 해석, 병렬 로더, 일관성 체커, cog 해석기, 파일 마운트 처리, 정제 정보 전파, 가시성 및 내보내기 테이블을 담당합니다. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Layer 3 — 실행 (VBC 우선) {#layer-3-execution-vbc-first}

| 크레이트 | 목적 | 주요 파일 |
|-------|---------|-----------|
| `verum_vbc`     | Verum 바이트코드(VBC): 명령어 집합, 직렬화기/역직렬화기, 아카이브(`.vbca`) 형식, 인터프리터(Tier 0), 타입화된 소스/IR로부터의 VBC 코드 생성, 단형화기, 내장 함수 레지스트리, FFI 마샬링/트램펄린, 인메모리 링커, CBGR 런타임 검사를 포함합니다. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM(CPU, Tier 1 AOT) 및 MLIR(GPU, `@device(gpu)`) 백엔드입니다. VBC를 LLVM IR(및 임베디드 `.ll` 내장 모듈 — C/C++ 심(shim) 제로) 또는 MLIR GPU 방언으로 직접 하강합니다. LLVM 측은 타깃 트리플 게이팅, 시스템 콜 레지스트리, 레지스터/SIMD/MMIO/인터럽트 IR 및 런타임 IR 헬퍼를 다루며, MLIR 측은 AOT GPU 바이너리 방출, 방언 연결 및 실험적 JIT를 다룹니다. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Layer 4 — 오케스트레이션 및 도구 {#layer-4-orchestration-tools}

| 크레이트 | 목적 | 주요 파일 |
|-------|---------|-----------|
| `verum_compiler`    | 컴파일 파이프라인 오케스트레이션: 단계(phase), derive, 위생(hygiene), 아카이브 컨텍스트 로더, 임베디드 stdlib 부트스트랩, `VRMETA2` 메타데이터 사이드카 로딩, 콘텐츠 주소 지정 스토리지, 증분 컴파일러, 단일 모듈 경로, 스테이지드 파이프라인, 린트 엔진, 의미 질의, 타깃 명세, 링커 설정, 프로필 시스템을 담당합니다. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | `target/precompiled-stdlib/runtime.vbca`와 `VRMETA2` 메타데이터 동반 파일을 생성하는 독립형 바이너리입니다. 캐시된 아카이브의 BLAKE3 체크섬이 오래된 경우 `verum_compiler/build.rs`에서 호출됩니다. 빌드 시 임베디드 아카이브가 필요한 CLI의 순환 의존 문제(닭과 달걀 문제)를 피하기 위해 `verum_cli` 밖에 위치합니다. | `main.rs` |
| `verum_lsp`         | Language Server Protocol 구현(LSP 3.17): 자동 완성, 진단, 호버, 코드 액션, 의미 토큰, 정제 검증, 망라성 힌트, CBGR 힌트, 인라인 값, 타입 계층, 워크스페이스 인덱스, 스크립트 모드 파싱을 제공합니다. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Debug Adapter Protocol 서버입니다. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Studio 호스트, 프로젝트 분석, 검토된 에이전트 작업, 프로세스 외부 소스 증명 통합 및 브라우저 워크스페이스 UI를 담당합니다. | `src/`, `ui/` |
| `verum_cli`         | 명령줄 프론트엔드(바이너리 `verum`). 모든 하위 명령을 포함합니다: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | 워크스페이스 전반의 종단 간 통합 테스트 모음입니다. | `lib.rs` |
| `verum_test_support` | 픽스처와 타이밍 하네스를 크레이트마다 중복 작성하지 않고 한 번만 작성할 수 있도록 테스트 모음이 기반으로 사용하는 공유 헬퍼입니다. | `lib.rs` |

## 적합성 러너 (`vcs/`) {#conformance-runners-vcs}

5개의 워크스페이스 멤버는 `crates/` 외부에 위치합니다. 이들은 별도의 리포지토리가 아니라 Cargo 워크스페이스 빌드의 일부입니다.

| 크레이트 | 목적 | 주요 파일 |
|-------|---------|-----------|
| `vtest`  | 적합성 모음(conformance suite) 러너입니다. 모든 `.vr` 명세 상단의 `@test:` / `@level:` / `@tier:` 지시문을 읽고 각각이 지정하는 단계(파싱, 타입 검사, 검증, 컴파일, 실행 또는 계층 간 차분 실행)를 수행합니다. | `vcs/runner/vtest` |
| `vbench` | `L4-performance` 계층용 벤치마크 러너입니다. | `vcs/runner/vbench` |
| `verum_vfuzz` (`vfuzz` 바이너리) | 적합성 코퍼스 대상 속성 기반 퍼징 하네스입니다. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | 외부 증명기 교차 검증 경로를 위해 Isabelle 이론 그래프를 임포트합니다. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | 동일한 입력에 대해 컴파일 타임 메타 실행 엔진들을 비교하는 차분 하네스입니다. | `vcs/differential/meta_engines` |

## 외부 바인딩 {#external-bindings}

`crates/llvm/` 하위 워크스페이스에는 인트리(in-tree) LLVM/MLIR 바인딩이 포함되어 있습니다. Verum은 `inkwell`이나 `melior`를 사용하지 **않으며**, 컴파일러가 의존하는 정확한 LLVM 23.1.8 API를 고정할 수 있도록 LLVM/MLIR 인터페이스를 인트리로 직접 소유합니다.

| 크레이트 | 목적 |
|-------|---------|
| `verum_llvm_sys`      | 로컬 소스에서 빌드된 LLVM 및 LLD에 대한 저수준 FFI 바인딩. |
| `verum_llvm`          | 세밀한 최적화 제어를 갖춘 `verum_llvm_sys` 위의 안전한 Rust 래퍼. |
| `verum_llvm_derive`   | `verum_llvm`용 절차적 매크로. |
| `verum_mlir_sys`      | MLIR C API에 대한 저수준 FFI 바인딩. |
| `verum_mlir`          | `verum_mlir_sys` 위의 안전한 Rust 바인딩. |
| `verum_mlir_macro`    | `verum_mlir`용 절차적 매크로. |
| `verum_tblgen`        | TableGen에 대한 안전한 Rust 바인딩. |

두 개의 추가 워크스페이스 멤버(`crates/cvc5-sys`와 `crates/z3-src`, 위 표에 나열된 41개 크레이트와 함께 워크스페이스 전체 43개 멤버를 구성)는 `verum_smt`에서만 소비하는 내부 SMT 솔버 바인딩을 제공합니다. 공개 검증 계층은 여전히 솔버 비종속적이므로 언어 의미론을 특정 외부 솔버 벤더에 종속시키지 않습니다.

## 빌드 순서 {#build-order}

`cargo`가 의존성 DAG를 자동으로 해석하며, 개념적인 빌드 순서는 다음과 같습니다:

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (verum_compiler/build.rs에 의해 호출되는 빌드 타임 도구)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

`crates/llvm/` 아래의 LLVM/MLIR 하위 워크스페이스는 자체 내부 순서(`*_sys` → `*_derive` / `*_macro` → 안전한 래퍼)로 빌드되며, `verum_codegen`에서 소비됩니다(또한 `verum_mlir`는 `verum_vbc`에서도 소비됩니다).

## 참고 항목 {#see-also}

- **[아키텍처 개요](/ko/docs/architecture/overview)** — 크레이트들이 5계층 파이프라인으로 조합되는 방식.
- **[컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline)** — 실행 순서에 따른 컴파일 단계.
- **[신뢰 커널](/ko/docs/architecture/trusted-kernel)** — TCB(신뢰 컴퓨팅 기반)에 포함되는 것과 포함되지 않는 것, 그리고 Lean, Coq, Isabelle(구조적 단편) 및 Agda(인벤토리)용 추상 38규칙 커널 건전성 스키마 카탈로그를 내보내면서(종료 코드 `106`으로 외부 증명 보조기 정리 내보내기를 거부하는 `verum export`와는 별개) `verum_proof`와 `verum_kernel`이 검사 코어를 작게 유지하는 방식.
- **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — `verum_cbgr` 내부의 분석 모음.
- **[VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)** — `verum_vbc`의 핵심인 형식과 인터프리터.
