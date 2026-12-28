---
sidebar_position: 4
title: "런타임 티어와 프로파일"
description: "실행 모드(인터프리터 vs AOT), CBGR(권한 기반 세대 참조) 안전성 티어, 그리고 표준 라이브러리를 구성하는 여섯 가지 런타임 프로파일 — 각 축에서 구현된 항목을 함께 표시합니다."
locale: "ko"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "888d9d6571a0ef0f"
slug: "/ko/docs/architecture/runtime-tiers"
---

# 런타임 티어와 프로파일 {#runtime-tiers-and-profiles}

세 가지 독립적인 축이 Verum 프로그램의 실행 방식을 결정합니다. 이 세 축은
자주 혼동되므로, 이 문서에서는 각각을 명확히 분리해 설명합니다.

| 축 | 선택하는 대상 | 위치 |
|------------------------|------------------------------------------------------|-----------------------------------------|
| **실행 모드** | VBC 인터프리트 실행 vs 사전(AOT) 컴파일된 네이티브 | `--interp` / `--aot`, `[codegen].tier` |
| **CBGR 안전성 티어** | 방출되는 런타임 메모리 안전성 검사의 정도 | 참조 문법 및 컴파일러 분석 |
| **런타임 프로파일** | 대상 환경이 지원할 수 있는 런타임의 부분집합 | 빌드 시점의 `@cfg(runtime = "...")` |

이 문서의 나머지 부분에서는 각 축을 차례로 다룬 뒤, 이들이 어떻게 결합되는지
설명합니다.

## 빠른 시작 {#quick-start}

동일한 결정론적 수치 커널을 Tier 0(`verum run --interp`)과 Tier 1(`verum run --aot`)에서 실행하여 런타임 티어 전반에 걸쳐 비트 단위로 동일한 결과를 확인해 보세요:

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## 축 1 — 실행 모드 {#axis-1-execution-mode}

Verum은 VBC(Verum 바이트코드) 인터프리테이션과 사전(AOT) 네이티브 컴파일을
제공합니다. `verum check`는 실행 없이 소스를 검사하는 명령이므로 제3의 실행
티어가 아닙니다.

| 모드 | 명령 | 결과 |
|---|---|---|
| 인터프리터 | `verum run --interp app.vr` | VBC로 컴파일하고 인터프리터에서 실행합니다. |
| AOT | `verum run --aot app.vr` | LLVM을 통해 네이티브 실행 파일을 컴파일하고 실행합니다. |
| 검사 전용 | `verum check app.vr` | 프로그램을 실행하지 않고 소스 진단만 보고합니다. |

프로젝트를 실행할 때는 명시적인 CLI 모드가 `[codegen].tier`보다 우선합니다.
프로젝트 기본값은 `"aot"`이며, 해당 섹션이나 `tier` 키가 생략된 경우에도
마찬가지입니다. 인터프리터를 통해 프로젝트를 실행하려면 `tier = "interpret"`로
설정하거나 `--interp`를 전달하세요. `--release`는 빌드 설정을 선택할 뿐,
구성된 실행 모드를 재정의하지 않습니다.

`verum run app.vr`처럼 파일을 직접 지정해 호출하면 기본값은 인터프리터입니다.
백엔드를 비교할 때는 명시적 플래그를 사용하세요.

**알려진 제한 사항:** 인터프리터와 네이티브 동작이 완전히 상호 호환되지는
않습니다. 제네릭 호출 가능 체인(generic callable chains), 임포트된 타입 정보,
패닉 처리, 소유 리소스 정리에 여전히 실패 사례가 남아 있습니다. 인터프리터
실행이 성공했다고 해서 네이티브 프로그램이 검증되는 것은 아닙니다. 진행 중인
컴파일러 변경 사항은 아직 릴리스된 동등성(parity) 보장이 아닙니다.

### 인터프리터 — VBC {#interpreter-vbc}

VBC 인터프리터는 LLVM 컴파일 단계 없이 바이트코드를 실행합니다. 대화형
개발, REPL, 소스 수준 검사에 유용합니다. 시작 비용과 실행 비용은 프로그램과
로드하는 표준 라이브러리 코드의 양에 따라 달라집니다.

인터프리터는 생성 시점에 신뢰 가정을 선언합니다. **관대한(lenient)** 로드는
현재 프로세스의 컴파일러에서 방금 생성된 바이트코드에 사용되며, **검증된(validated)**
로드는 디스크, 네트워크, 또는 공유 cog 아카이브에서 오는 바이트코드에 대해
명령어별 바이트코드 검증기와 콘텐츠 및 의존성 해시 검증을 실행합니다.
**[VBC 바이트코드 → 모듈 로드 신뢰 경계](/ko/docs/architecture/vbc-bytecode#module-load-trust-boundary)**를
참고하세요.

#### 네이티브 인터셉트 계층 {#native-intercept-layer}

인터프리터는 특정 표준 라이브러리 호출의 바이트코드 본문을 실행하기 전에
네이티브로 해석합니다. 두 가지 표면 부류가 이 계층을 거칩니다.

  - *시스템 콜 형태의 표면* — 파일 I/O, 환경 변수 연산, stdin / stdout,
    셸 프로세스 생성, 네트워킹. 인터프리터는 호스트 측 런타임 핸들러를 통해
    이러한 호출을 처리합니다. 네트워킹을 포함한 일부 기능은 Rust `std`와
    libc를 사용합니다. 이는 호스트 인터프리터에서는 허용되며, 클린 타겟 CLI
    호환성과 AOT와 동일한 API 시맨틱을 따릅니다. 네이티브 인터셉션은 직접
    시스템 콜을 의미하지 않습니다. [분리된 호스트 및 AOT 계약](/ko/docs/architecture/no-libc-architecture)을
    참고하세요.
  - *표준 라이브러리 정식 팩토리(Canonical stdlib factories)* — 계약이
    고정된 잘 알려진 생성자들(`Path.new`, `Text.new`, `Text.with_capacity`,
    `Text.from_str`, `Text.from_char`, …). 인터프리터는 표준 라이브러리
    본문을 다시 순회하지 않고 표준 값을 반환합니다.

네이티브 인터셉트 계층이 처리하는 표면은 다음과 같습니다.

| 표면 | 예시 |
|-------------------|--------------------------------------------------------|
| 셸 | `sh#"..."`, `sh_check`, `sh` |
| 파일 시스템 | `core.io.fs.*` 자유 함수들 |
| 환경 변수 | `core.base.env.var`, `set_var`, `remove_var` |
| Stdin | `read_line`, `read_int`, `read_to_end` |
| Path / PathBuf | `Path.new`, `PathBuf.from`, 고유 경로 메서드 |
| Text 팩토리 | `Text.new`, `Text.with_capacity`, `Text.from_str`, … |
| 프로세스 | `Process.spawn`, `Command.*` |

이 인터셉트들은 바이트코드 본문과 동일한 API 계약을 구현하도록 의도되었습니다.
그럼에도 인터프리터 결과는 네이티브 코드와 다른 구현을 거칠 수 있으므로,
차이가 중요한 경우에는 양쪽 모두에서 검증하세요.

:::note{title="인터프리터 폴백 집합"}

설계상 인터프리터는 네이티브 툴체인이 필요한 세 가지 기능 계열에 대해
`NotImplemented`를 반환합니다.

- **GPU 디스패치** — 실제 `@device(GPU)` 커널 실행. `verum run --aot --gpu`를
  사용하거나 적절한 GPU 백엔드(`metal`, `cuda`, `rocm`, `vulkan`)와 함께
  `verum build`를 사용하세요.
- **동적 FFI 해석** — `dlopen`/`LoadLibrary` 스타일의 심볼 조회. 링크 시점에
  해석되는 정적 `extern "C"` 선언은 AOT에서 동작합니다.
- **ML `vmap` / `pmap`** — 벡터화/병렬 매핑된 커널 JIT. 텐서 연산 컴파일
  경로와 함께 AOT를 사용하세요.

다른 기능들 역시 백엔드별 검증이 필요합니다. 특히 현재의
[비동기 평가 계약](/ko/docs/language/async-concurrency#async-functions)을
참고하세요.

:::

### AOT — LLVM {#aot-llvm}

네이티브 경로는 VBC를 LLVM을 통해 로어링하고 실행 파일을 링크합니다. 네이티브
배포, 코드 생성, 리소스 동작을 평가할 때 사용하세요. LLVM 최적화, 타겟 지원,
링크 구성은 [코드 생성](/ko/docs/architecture/codegen)에 설명되어 있습니다.

**검증된 동작:** AOT 실행이 명시적으로 요청된 경우, 컴파일에 실패하면
인터프리터로 소스를 실행하는 대신 오류를 반환합니다. 네이티브 수락 검증을
위해서는 종료 상태와 진단을 확인하고, 새로 컴파일된 실행 파일이 실제로
실행되었는지 확인하세요. 이전 빌드의 인터프리터 폴백 출력은 네이티브 경로를
검증하지 못합니다.

## 이중 경로 컴파일(CPU vs GPU) {#dual-path-compilation-cpu-vs-gpu}

MLIR은 티어가 아닙니다. **오직 GPU 경로에만** 사용됩니다. CPU 코드는
LLVM을 통해 직접 로어링됩니다.

```mermaid
flowchart TD
    VBC[["VBC 바이트코드"]]
    CPU["CPU 경로<br/>VBC → LLVM IR → 네이티브 x86_64 / aarch64"]
    GPU["GPU 경로<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>트리거:</b> @device(GPU) 또는 텐서 연산 임계값"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

MLIR 방언(dialect) 스택과 타겟별 타일 크기는
**[코드 생성](/ko/docs/architecture/codegen)**을 참고하세요.

## 왜 두 가지 실행 모드인가 {#why-two-execution-modes}

인터프리테이션은 네이티브 컴파일 없이 개발할 수 있는 경로를 제공하며, AOT는
타겟 플랫폼용 실행 파일을 생성합니다. 이 두 가지가 지원되는 CLI 실행
선택지입니다. 두 모드가 제공된다고 해서 모든 언어 기능이 동일한 백엔드
커버리지를 갖는다는 뜻은 아닙니다.

실험적 MLIR JIT은 내부 개발을 위해 유지되고 있습니다. 이는 제3의 `--tier`
선택지가 아닙니다. 컴파일러 경로와 타겟 백엔드는
[코드 생성](/ko/docs/architecture/codegen)을 참고하세요.

## 축 2 — CBGR 안전성 티어 {#axis-2-cbgr-safety-tiers}

참조 안전성은 인터프리터 실행과 네이티브 실행에 독립적입니다. 컴파일러의
`ReferenceTier` 및 `CbgrTier`는 세 가지 배리언트를 사용합니다.

| 참조 | 컴파일러 티어 | 안전성 의무 |
|---|---|---|
| `&T`, `&mut T` | Tier 0 | 정적 분석이 제거할 수 없는 곳에서 런타임 CBGR 검증을 수행합니다. |
| `&checked T`, `&checked mut T` | Tier 1 | 컴파일러가 수명과 접근 유효성을 증명합니다. |
| `&unsafe T`, `&unsafe mut T` | Tier 2 | 프로그래머가 안전성 논증을 제공합니다. |

따라서 실행 티어에서의 "Tier 1"은 네이티브 컴파일을 의미하고, 참조 티어에서의
"Tier 1"은 컴파일러가 증명한 참조를 의미합니다. AOT를 선택한다고 해서 모든
참조가 검사된 참조(`&checked T`)로 바뀌는 것은 아닙니다.

표준 라이브러리에는 `core/runtime/env.vr`에 빌드 전체에 적용되는 정책 열거형이
있으며 `MemoryContext.cbgr_tier`를 통해 노출됩니다. 이 열거형의 네 가지
이름(`Tier0_Full`, `Tier1_Epoch`, `Tier2_Gen`, `Tier3_Unchecked`)은 해당
런타임 구조체에 속합니다. 이들은 컴파일러의 참조별 선택지가 아니며 `&checked T`나
`&unsafe T`를 해석하는 데 사용해서는 안 됩니다.

### 컴파일러의 티어 선택 {#tier-selection-in-the-compiler}

CBGR(권한 기반 세대 참조) 분석은 이스케이프, 수명, 별칭(aliasing), 제어 흐름
사실을 고려합니다. 관리되는 참조(managed reference)는 이러한 사실들이 사용의
안전성을 증명할 때 승격될 수 있습니다. 분석 결과가 결론을 내리지 못하면 런타임
검사가 유지됩니다.

`&checked T`는 증명 요구 사항을 표현하며, `&unsafe T`는 그 의무를
프로그래머에게 이전합니다. 두 표기 모두 소유권이나 리소스 정리를 보장하지는
않습니다. 문법과 현재 수명 제한 사항은
[참조](/ko/docs/language/references)를 참고하세요.

## 축 3 — 런타임 프로파일 {#axis-3-runtime-profiles}

세 번째 축은 코드가 사용하고자 하는 **런타임의 부분집합**을 명명합니다.
표준 라이브러리는 이러한 그룹을 `@cfg(runtime = "…")` 속성으로 표시합니다.

:::caution{title="런타임 프로파일 선택"}

**알려진 제한 사항:** 표준 라이브러리는 모듈에 `@cfg(runtime = "...")`
속성을 붙이지만, `verum_cli`는 프로파일 선택기를 노출하지 않습니다.
`TargetConfig::matches`는 `target_os`, `target_arch`, `target_family`,
`target_pointer_width`, `target_endian`, `target_env`, `target_vendor`,
`feature`를 평가하며, 그 외 모든 키는 `CompilerOptions::with_cfg_custom`을
통해서만 채워지는 `custom` 맵에 위임합니다. `verum_cli`에는 `--cfg` 플래그가
없으며, `Verum.toml`의 `[build]`에는 `runtime` 필드가 없습니다(해당 필드는
`target`, `opt_level`, `incremental`, `lto`, `codegen_units`, `panic`,
`windows_subsystem`, `strict_codegen`입니다).

표준 라이브러리 사전 컴파일 중에는 `verum_compiler::module_utils`의
`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]`가 속성 값에 따라 해당
두 프로파일 태그를 가진 파일을 제외하며, 나머지 네 프로파일은 아카이브에
컴파일된 상태로 유지됩니다.
:::

| 프로파일 | 실행기 | 힙 | 스레드 | I/O 드라이버 | 사용 사례 |
|------------------|-------------------------|-------------------|---------------|-------------------------|--------------------------------------|
| `full` | 작업 훔치기(Work-stealing) | 시스템 할당기 | OS 스레드 | `io_uring` / `kqueue` / IOCP | 서버, CLI, 데스크톱 앱 |
| `single_thread` | 협력적(Cooperative) | 시스템 할당기 | 현재 스레드만 | 단일 스레드 리액터 | WASM, 브라우저, 임베디드 단일 코어 |
| `no_async` | — | 시스템 할당기 | OS 스레드 | 블로킹 POSIX / Windows | 배치 도구, 퓨처 없는 CLI |
| `no_heap` | 협력적(Cooperative) | 스택 전용 | 현재 스레드만 | 폴링 전용 | 실시간, 안전 필수(safety-critical) |
| `embedded` | — | 스택 전용 | 현재 스레드만 | MMIO / 레지스터 전용 | 마이크로컨트롤러, 프리스탠딩 |
| `none` | — | 스택 전용 | 현재 스레드만 | 없음 | 런타임 전혀 없음 — `core/sys/no_runtime.vr` |

`no_heap` 아래에서 전이적 `Heap<T>` 할당 링크를 거부하는 등의 빌드 타임
프로파일 강제는 `verum build`에서 수행되지 않습니다. `verum.toml`의 `[build]`
아래에 `runtime = "..."`를 작성해도 아무런 효과가 없으며, `core/collections`는
별도의 `core/stack` 모듈로 대체되는 대신 제외되지 않은 모든 프로파일에 걸쳐
컴파일됩니다.

## 비동기 스케줄러 {#async-scheduler}

런타임은 작업 훔치기(work-stealing) 실행기를 사용합니다.

- **코어별 워커 스레드**: 기본 개수는 `num_cpus()`입니다(`[runtime]`에서
  `async_worker_threads = 0`).
- 각 워커는 자신의 가장 최신 태스크를 꺼냅니다(pop). 도둑(thief)은 가장
  오래된 태스크를 가져갑니다. 제거에 성공하면 태스크의 소유권이 호출자에게
  이전되며, 호출자는 워커 슬롯이 파괴된 후에도 이를 유지할 수 있습니다. 로컬
  큐가 가득 차면 푸시(push)는 제출된 태스크를 호출자에게 반환합니다.
- **전역 큐**: 실행기 외부에서 생성된 태스크용입니다.
- **IO 리액터**: `io_uring`(Linux) / `kqueue`(macOS/BSD) / `IOCP`(Windows)를
  구동하는 단일 스레드입니다.

태스크 런타임은 태스크 경계를 넘어 실행 컨텍스트를 전달합니다. 이를 직접적인
`async fn` 평가와 구별해야 합니다. 즉시(eager) 호출은 `.await` 옆에
나타난다는 이유만으로 중단 가능한 태스크가 되지 않습니다.
[비동기 및 동시성](/ko/docs/language/async-concurrency)을 참고하세요.

## 메모리: 통합 CBGR 아레나 {#memory-unified-cbgr-arena}

메모리 관리 모델은 할당과 참조 유효성을 추적하기 위해 CBGR 메타데이터를
사용합니다. 이 모델을 공유한다고 해서 임의의 인터프리터 값과 네이티브 값이
ABI 호환되는 것은 아닙니다. 런타임을 넘나들 때는 선언된 임베딩 또는 FFI
경계를 사용하세요. [할당 내부 구조](/ko/docs/language/memory-model#allocation-internals)를
참고하세요.

## 실행 모드 선택 {#selecting-the-execution-mode}

### 호출 단위 지정 {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # 현재 프로젝트 빌드
```

`--interp`, `--aot`, `--tier`는 서로 대체 가능한 선택기입니다. 허용되는
`--tier` 이름은 `interpret`(`interpreter`도 가능)와 `aot`입니다.
`--tier check`는 거부되므로 `check` 명령을 사용하세요.

### 프로젝트 단위 지정(`verum.toml`) {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # verum run용 interpret | aot
```

명시적인 CLI 선택기는 이 값을 재정의합니다. 섹션이나 `tier` 키를 생략해도
기본값인 `"aot"`가 선택됩니다. 예전 설정인 `[profile.dev].tier`와
`[profile.release].tier`는 유효한 코드 생성 값이 인식되지 않을 때만 참조되며,
키를 생략한다고 해서 해당 폴백이 활성화되지는 않습니다. `[build].tier`는
실행 모드 설정이 아닙니다.

구성 모델이 `"check"`도 인식하기는 하지만, `verum run`은 검사 전용 빌드를
실행할 수 없으므로 `[codegen].tier = "check"`를 거부합니다.

## 실행 모드별 CBGR 검사 비용 {#cost-of-a-cbgr-check-by-execution-mode}

참조 검사, 바이트코드 디스패치, 프로그램이 수행하는 실제 작업은 서로 다른
비용입니다. 참조 검사 제거가 중요한지 판단하기 전에, 선택한 백엔드에서
전체 워크로드를 측정하세요.

### 인터프리터 {#interpreter}

인터프리터는 명령어 디스패치와 런타임 부기(bookkeeping)를 수행합니다.
CBGR 빠른 경로에 대한 네이티브 마이크로벤치마크는 인터프리트된 필드 접근이나
메서드 호출 비용을 예측하지 못합니다.

### AOT {#aot}

티어 인식 로어링은 증명된 참조에 대해 런타임 검증을 생략할 수 있습니다.
남아 있는 관리 참조 검사는 여전히 검증을 수행합니다. 제거되는 작업의 양은
해당 프로그램에 대해 분석이 무엇을 증명하는지에 따라 달라지며, 디버그나
릴리스 프로파일에 의해 선택되는 고정 비율이 아닙니다.

### 티어 간 전환 {#cross-tier-transitions}

임베딩 API는 인터프리터/네이티브 경계를 넘나들 수 있습니다. 이들의 호출 규약,
값 레이아웃, 참조 수명 규칙은 반드시 일치해야 합니다. 두 백엔드 모두 VBC를
소비한다는 사실로부터 비용이 0인 전환이 이루어진다고 추론하지 마세요.

## 티어별 메모리 비용 {#memory-costs-across-tiers}

두 백엔드 모두 Verum의 메모리 관리 모델을 사용하지만, 로어링과 런타임
표현이 할당과 접근 비용에 영향을 미칩니다. 단일 할당이나 역참조 시간을 언어
보장으로 취급하는 대신 대상 플랫폼과 워크로드에서 벤치마킹하세요.

### 공유 상태 vs 티어별 상태 {#shared-vs-per-tier-state}

코드 캐시와 특수화 상태는 실행 백엔드에 따라 달라집니다. 선택한 API가 어떤
런타임 리소스가 공유되는지를 결정합니다. 런타임 구조체는
[실행 환경](/ko/docs/architecture/execution-environment)을, 소유권과 할당은
[메모리 모델](/ko/docs/language/memory-model)을 참고하세요.

## 함께 보기 {#see-also}

- **[VBC 바이트코드](/ko/docs/architecture/vbc-bytecode)** — 두 티어가 공유하는 IR.
- **[코드 생성](/ko/docs/architecture/codegen)** — AOT LLVM 파이프라인과
  MLIR 이중 경로 GPU.
- **[CBGR 내부 구조](/ko/docs/architecture/cbgr-internals)** — 티어 전반의
  참조, 0x70–0x77 옵코드 행.
- **[표준 라이브러리 → 런타임](/ko/docs/stdlib/runtime)** — 런타임 구성.
- **[레퍼런스 → verum.toml](/ko/docs/reference/verum-toml)** —
  `[codegen] tier`, `[profile.*] tier`, `[runtime]`.
