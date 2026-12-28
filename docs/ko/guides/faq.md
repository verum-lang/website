---
sidebar_position: 1
title: 자주 묻는 질문(FAQ)
description: 설치하기 전에 궁금했던 질문에 대한 답변입니다.
locale: "ko"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/ko/docs/guides/faq"
---

# 자주 묻는 질문 {#frequently-asked-questions}

## 빠른 시작 {#quick-start}

정제 타입(`MetricValue`), 시맨틱 컬렉션(`List<T>`), 기본 Tier 0 대여 참조(`&List<MetricValue>`)를 최소한의 실행 가능한 예제로 결합합니다:

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## 언어 {#language}

### 현재 안정성 수준은 어떠한가요? {#what-is-the-current-stability}

문서화된 핵심 기능 집합은 적합성 스위트에서 구현 및 검증되고 있습니다:
정제 타입, 의존 타입, 큐비컬 HoTT, SMT 검증, VBC(Verum 바이트코드) 인터프리터,
LLVM AOT가 모두 단일 `verum` 바이너리로 제공됩니다. 비교적 최신
기능(큐비컬 정규화, MLIR GPU) 주변에는 아직 거친 부분이 남아 있습니다.
초기 도입자 수준의 마찰이 있을 수 있습니다.

### 속도는 얼마나 빠른가요? {#how-fast-is-it}

LLVM-AOT 빌드는 **네이티브 C와 동등한 수준(1×)을 기준**으로 삼습니다 —
동등 수준 미만으로 실행되는 워크로드는 감수해야 할 범위가 아니라 해결해야 할
결함으로 다룹니다.
[CBGR(권한 기반 세대 참조) 모델](/ko/docs/language/cbgr)은 승격되지 않은
Tier-0 역참조에 **< 15 ns** 설계 목표를 적용합니다 — 대부분의 코드에서는
눈에 띄지 않으며 이스케이프 분석이 참조를 `&checked T`로 승격하는 경우
완전히 제거(`0 ns`)됩니다.

### 임베디드 / 베어메탈 작업에 사용할 수 있나요? {#can-i-use-it-for-embedded-bare-metal-work}

네. 표준 라이브러리는 `@cfg(runtime = "embedded")`(스택 전용, 힙 없음)와
`@cfg(runtime = "none")`(런타임 없음, `core/sys/no_runtime.vr`)으로
독립 실행형(freestanding) 및 최소 타깃을 구분합니다. `verum.toml`에서
`[runtime]`은 문자열 `runtime = "..."` 키를 받는 대신 런타임 동작(`cbgr_mode`,
`async_scheduler`, `heap_policy` 등)을 구성합니다. 정확한 프로파일 매트릭스와
현재 CLI 선택기 제한 사항은
[런타임 티어 및 프로파일](/ko/docs/architecture/runtime-tiers#axis-3-runtime-profiles)을
참고하세요. 생성된 AOT 프로그램은 Linux/FreeBSD에서는 직접 시스템 콜을,
macOS에서는 libSystem을, Windows에서는 kernel32/ntdll을, 임베디드 타깃에서는
베어메탈 기능을 요구합니다. 네이티브 구현 공백이 일부 남아 있으므로 독립
실행형 배포용 아티팩트에 의존하기 전에 [AOT libc 비의존 현황](/ko/docs/architecture/no-libc-architecture)을
확인하세요. 호스트 CLI와 인터프리터는 별도의 클린 OS 호환성 요구사항을
가지며 libc를 사용할 수 있습니다.

### 가비지 컬렉션이 있나요? {#does-it-have-garbage-collection}

아니요. CBGR이 메모리 모델입니다: 단독 소유권(`Heap<T>`), 원자적
참조 카운팅 기반 공유(`Shared<T>`), 그리고 역참조 시 세대 카운터를
검사하는 빌림 참조(`&T`, `< 15 ns` 설계 목표, 이스케이프 분석으로 승격 시
`0 ns`)로 구성됩니다. GC 멈춤 현상이 없습니다.

### 비동기는 어떻게 지원되나요? {#what-about-async}

일급 기능으로 지원됩니다: `async fn`, `.await`, 작업 훔치기(work-stealing)
실행기, 비동기 채널, 브로드캐스트, 세마포어, `nursery`를 통한 구조화된
동시성, 키워드 표현식인 `select`를 제공합니다(이와 함께 `core.sync`에서
동기식 `Mutex`와 `RwLock`도 제공). 자세한 내용은
[async](/ko/docs/stdlib/async)를 참고하세요.

### Windows / macOS / Linux에서 동작하나요? {#does-it-work-on-windows-macos-linux}

세 플랫폼 모두에서 동작하며, WASM, 임베디드, no-runtime도 지원합니다.
iOS와 Android 타깃은 아직 지원되지 않습니다.

---

## 검증 {#verification}

### 정리 증명기인가요? {#is-this-a-theorem-prover}

정리 증명기 수준의 증명이 *가능하지만*([증명](/ko/docs/verification/proofs)
참고), 반드시 그렇게 사용해야 하는 것은 아닙니다. 대부분의 코드는
[정제 타입](/ko/docs/language/refinement-types) + `@verify(formal)`을
사용하며, 이는 "정리 증명"보다는 "매우 강력한 타입 검사"처럼 느껴집니다.

### 모든 것을 다 증명해야 하나요? {#do-i-have-to-prove-everything}

아니요. 검증은 [스펙트럼](/ko/docs/foundations/gradual-verification)입니다.
`application`과 `systems` 프로파일은 기본적으로 `runtime`을 사용합니다(반면
`research` 프로파일은 `dev`/`test`에서 `formal`, `release`에서 `certified`를
기본값으로 사용하며, `[verify].default_strategy`의 기본값은 `"formal"`입니다).
정말 중요한 곳에만 선택적으로 `@verify(static)`, `@verify(formal)` 또는 그 이상을
적용합니다.

### 어떤 SMT 솔버를 사용하나요? {#which-smt-solver-does-it-use}

언어 계층은 백엔드에 비의존적입니다. 툴체인은 기능 라우터 뒤에 솔버
어댑터들을 내장하여 서로 다른 이론(LIA / 비트벡터 / 배열 대 문자열,
비선형 산술, SyGuS, 유한 모델 탐색)을 알맞은 어댑터로 라우팅합니다.
`@verify(thorough)`는 여러 어댑터 간에 교차 검증을 수행합니다.
[SMT 라우팅](/ko/docs/verification/smt-routing)을 참고하세요.

### 솔버가 타임아웃되면 어떻게 되나요? {#what-happens-when-the-solver-times-out}

검증 의무당 기본 타임아웃은 10초(`solver_timeout_ms = 10000`)입니다. 타임아웃 시 폴백 경로가 다른
솔버로 재시도합니다. `verum.toml [verify]`의 `solver_timeout_ms` 및
이름이 지정된 `[verify.profiles.<name>]` 프로파일을 통해 설정할 수 있습니다
(`--verify-profile <name>`으로 선택하며, `[verify.modules.*]`는 향후 확장을 위해
파싱만 되고 아직 디스패치에는 연결되어 있지 않습니다).

### 외부 라이브러리의 증명을 재검증 없이 확인할 수 있나요? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

네 — 증명 휴대 코드(proof-carrying code)를 지원합니다. VBC 아카이브는
검증 의무에 대한 `ProofCertificate`를 내장하므로, 소비자는 전체 컴파일러를
실행하지 않고도 오프라인에서 번들을 검증할 수 있습니다.
[proof → PCC](/ko/docs/stdlib/proof#proof-carrying-code-pcc-vr)를 참고하세요.

---

## 타입 {#types}

### 정제 타입은 정말로 런타임 비용이 0인가요? {#do-refinement-types-really-have-zero-runtime-cost}

네. 모든 정제 조건은 타입 검사 이후 지워집니다. 런타임에는 그저
`Int`(또는 기반 타입이 무엇이든 그 타입) 값일 뿐입니다.

### 도메인 모델링에 사용할 수 있나요? {#can-i-use-them-for-domain-modelling}

그것이 주된 용도입니다:

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

이메일 주소처럼 전체 정규표현식 형식을 검증해야 하는 경우에는 경계에서
`core.text.regex.Regex.new`로 검증하고 그 결과를 뉴타입으로 감싸세요.
[정제 패턴](/ko/docs/cookbook/refinements)을 참고하세요.

### `List<T>`와 `Vec<T>`의 차이는 무엇인가요? {#what-s-the-difference-between-list-and-vec}

`Vec`은 없습니다. [의미적 정직성(Semantic honesty)](/ko/docs/foundations/semantic-honesty):
타입은 메모리 배치가 아니라 의미를 설명합니다. `List<T>`는 순서가 있는
컬렉션이라는 의미를 나타냅니다. 기본 구현은 연속된 확장 가능 버퍼이지만,
내일의 구현은 소스 코드 변경 없이도 달라질 수 있습니다.

### 안전하지 않은(unsafe) 저수준 작업도 할 수 있나요? {#can-i-still-do-unsafe-low-level-stuff}

네: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`,
`extern "C"` 블록을 지원합니다. FFI, 메모리 맵 I/O, 할당기 구현 및
`core.mem` 내부 원시 연산에 사용됩니다.

---

## 도구 {#tooling}

### IDE 지원은 어떠한가요? {#ide-support}

LSP 3.17을 완전히 지원합니다. VS Code 확장 프로그램([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)),
Neovim 설정, Emacs `lsp-mode` 설정이 [설치](/ko/docs/getting-started/installation)에
안내되어 있습니다. 지원 기능: 반례가 포함된 실시간 진단, 자동 완성,
인레이 타입 힌트, CBGR 참조 티어 힌트, 정제 힌트, 빠른 수정.

### 디버거가 있나요? {#debugger}

`verum dap`이 Debug Adapter Protocol을 구현합니다. DAP와 호환되는
모든 프론트엔드(VS Code, nvim-dap, IntelliJ)와 연동됩니다.

### 패키지 레지스트리가 있나요? {#package-registry}

`verum package publish`, `search`, `install`은 프로젝트의 `[registry].index`
URL을 사용합니다. 레지스트리 서비스와 완전한 배포-빌드 워크플로는
현재 개발 중입니다. 소스 배포는 버전이 지정된 레지스트리 의존성을
허용하며, 로컬 및 Git 의존성은 배포 전에 명시적으로 교체해야 합니다.
CLI 매니페스트는 IPFS 의존성 필드를 거부합니다. 지원되는 명령과
제한 사항은 [Cog 패키지](/ko/docs/tooling/cog-packages)를 참고하세요.

### C 함수를 호출하는 단일 바이너리를 작성할 수 있나요? {#can-i-write-one-binary-that-calls-out-to-c}

네. 경계 계약(사전 조건, 메모리 효과, 스레드 안전성, 소유권 이전,
오류 프로토콜)이 포함된 `extern "C"` 블록을 사용합니다.
[FFI](/ko/docs/language/ffi)를 참고하세요.

### `cargo add`에 해당하는 명령은 무엇인가요? {#where-s-cargo-add}

`verum deps add <dep>`입니다. 전체 툴체인 명령어는
[CLI 레퍼런스](/ko/docs/reference/cli-commands)를 참고하세요.

---

## 학습 {#learning}

### 어디서부터 시작해야 하나요? {#where-do-i-start}

1. [설치](/ko/docs/getting-started/installation) (`curl ... | sh`).
2. [Hello, World](/ko/docs/getting-started/hello-world) (5분).
3. [언어 투어](/ko/docs/getting-started/tour) (10분).
4. 수행하려는 작업과 비슷한 [쿡북 레시피](/ko/docs/cookbook)를 선택합니다.
5. *왜* 그렇게 설계되었는지 이해하고 싶을 때 [철학](/ko/docs/foundations/principles)을
   읽어보세요.

### Rust / TypeScript / Go를 알고 있습니다. 빠른 참조표가 있나요? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Rust 사용자를 위한 가이드](/ko/docs/migrating/from-rust)
- [TypeScript 사용자를 위한 가이드](/ko/docs/migrating/from-typescript)
- [Go 사용자를 위한 가이드](/ko/docs/migrating/from-go)

### 고급 기능의 권장 학습 순서는 어떻게 되나요? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **정제 타입** — 어디서나 쓰이므로 여기서 시작합니다.
2. **컨텍스트 시스템** — `using [...]`이 전역을 대체합니다.
3. **구조화된 동시성** — `nursery`, `select`.
4. **3단계 참조(Three-tier references)** — CBGR은 처음엔 보이지 않습니다.
   성능이 중요해질 때 `&checked T`로 승격합니다.
5. **`@verify(formal)`** — 핵심 함수 하나에 애너테이션을 붙여 솔버가
   무엇을 알려주는지 확인해 봅니다.
6. **의존 타입 / 큐비컬** — 구체적인 이유가 있을 때 도입합니다.

---

## 설계 {#design}

### 왜 `null`이 없나요? {#why-no-null}

기본적으로 nullable인 설계는 수십억 달러짜리 실수를 낳기 때문입니다.
`Maybe<T>`는 부재(absence)를 컴파일러가 처리를 강제하는 명시적
경우로 만듭니다.

### 왜 세 가지 참조 티어가 있나요? {#why-three-reference-tiers}

티어가 하나뿐이라면 매번 검사 비용을 내거나(`< 15 ns` 설계 목표 — 작지만
핫 루프에서는 무료가 아님) 항상 비용이 0이어야(기본값으로 쓰기엔
너무 위험함) 하기 때문입니다. 이스케이프 분석은 안전성이 증명되는 경우
`&T`를 `&checked T`로 자동 승격하므로, 사용자는 인체공학을 유지하면서
컴파일러가 나머지를 처리합니다.

### 왜 매크로에 `!` 대신 `@`를 쓰나요? {#why-not-for-macros}

`!`는 논리 NOT과 never 타입을 위해 예약되어 있으므로, Verum은 컴파일 타임
구문(`@derive`, `@cfg`, `@verify`, 및 `@sql_query` 같은 사용자 정의 매크로)에
일관되게 `@` 접두사를 사용하고, `print(...)`와 `assert(...)` 같은 내장
연산은 일반 함수로, `f"..."`는 포맷 리터럴로 제공합니다.

### 왜 패키지 관리자를 `cog`라고 이름 붙였나요? {#why-name-the-package-manager-cog}

"package"는 이미 의미가 과부하되었고, "crate"는 다른 곳에서 쓰이고
있으며, **cog(톱니바퀴)**는 다른 부품들과 맞물려 더 큰 기계를 구동하는
것이기 때문입니다. 비유가 그 역할을 톡톡히 해냅니다.

### 왜 라틴어인가요? {#why-latin}

*Verum*은 "진실(truth)"을 뜻합니다. 이 언어는 프로그램의 진실을
기계적으로 검사 가능하게 만드는 것을 중심으로 구축되었습니다. 또한
우리가 찾을 수 있는 가장 짧고 인상적인 이름이기도 했습니다.

---

## 함께 보기 {#see-also}

- **[문제 해결](/ko/docs/guides/troubleshooting)** — 문제가
  발생했을 때.
- **[모범 사례](/ko/docs/guides/best-practices)** — 숙련된 사용자들이
  코드를 구조화하는 방법.
- **[철학](/ko/docs/foundations/principles)** — 설계 근거.
