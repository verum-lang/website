---
sidebar_position: 7
title: VS Code 확장
description: "Verum for VS Code — 구문 강조, LSP, 인레이 힌트, 디버거, 프로파일 대시보드."
locale: "ko"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "84d0cc4bd553493e"
slug: "/ko/docs/tooling/vscode-extension"
---

# VS Code 확장 {#vs-code-extension}

**Verum for VS Code** 확장은 Verum의 기본 IDE 통합 도구입니다. 이 확장은
`verum lsp`와 `verum dap`을 감싸는 얇은 VS Code 래퍼이며, 무거운 작업(파싱,
타입 검사, 정제 검증, CBGR(권한 기반 세대 참조) 분석, SMT 기반 검증)은
`verum` 바이너리에서 수행됩니다. 확장은 구문 강조, 코드 조각(snippet), 명령,
인레이 힌트, 코드 액션, 프로파일 대시보드, 디버그 통합 등 편집기 표면을
제공합니다.

## 빠른 시작 {#quick-start}

VS Code 워크스페이스에 단일 `.vr` 파일을 만들어 구문 강조, 호버 타입, 인레이 힌트, `verum run` / `verum dap` 디버깅을 종단 간으로 확인하십시오:

```verum
/// Minimal file for verifying syntax highlighting, hover types, inlay hints,
/// and `verum run` / `verum dap` debugging in Verum for VS Code.
type BuildTarget is {
    name: Text,
    tier: Int,
};

fn describe(target: &BuildTarget) -> Text {
    f"{target.name} (tier {target.tier})"
}

fn main() {
    let target = BuildTarget { name: "api-service", tier: 1 };
    let label = describe(&target);
    assert_eq(label, "api-service (tier 1)");
    print(f"vscode workspace ready: {label}");
}
```

## 설치 {#install}

### 마켓플레이스에서 설치 {#from-the-marketplace}

마켓플레이스에서 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)를 설치하거나 터미널에서 다음 명령을 실행하십시오. 이 확장은 VS Code 1.150 이상이 필요합니다.

```bash
code --install-extension MaximSereda.verum-vscode
```

### `.vsix` 파일에서 설치 {#from-a-vsix-file}

확장(Extensions) 뷰에서 **…** 메뉴를 열고 **Install from VSIX…**를 선택한 다음, 다운로드한 `verum-vscode-<version>.vsix` 파일을 선택하십시오.

이 확장을 사용하려면 `$PATH`에 `verum` 바이너리가 있어야 합니다(또는
`verum.lsp.serverPath`를 절대 경로로 지정하십시오). 도구 체인은
[설치](/ko/docs/getting-started/installation) 안내에 따라 설치하십시오.

## 포함된 구성 요소 {#what-ships-inside}

| 구성 요소 | 역할 | 기반 기술 |
|----------|------|----------|
| **TextMate 문법** | [EBNF 명세](../reference/grammar-ebnf.md)에 대해 문법적으로 완전한 오프라인 구문 강조 — 키워드, 정제 술어, 원시 여러 줄 문자열, 태그 리터럴, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **의미 강조(Semantic highlighting)** | TextMate 위에 얹히는 LSP 기반 추가 강조: 정제 타입 대 일반 타입, CBGR(권한 기반 세대 참조) 티어, 증명 식별자, 컨텍스트 제공자 / 소비자. | `verum lsp` → `textDocument/semanticTokens` |
| **코드 조각(Snippets)** | `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, 정제 형태, 태그 리터럴, 증명 블록용 접두사 기반 스캐폴드. | `snippets/verum.json` |
| **진단(Diagnostics)** | 열린 버퍼에 대한 버전 관리 컴파일러 진단 정보; 명시적 커서 정제 결과는 별도의 증명 상태를 가집니다. | `verum lsp` → `textDocument/publishDiagnostics` |
| **코드 액션** | `&T` → `&checked T` 승격, 런타임 검사 폴백 삽입, 정제 약화, 시그마 타입으로 변환. | `textDocument/codeAction` |
| **인레이 힌트** | 추론된 정제 타입, 추론된 제네릭 매개변수, CBGR(권한 기반 세대 참조) 티어 힌트. | `textDocument/inlayHint` |
| **프로파일 대시보드** | 검증 / CBGR / 컴파일 메트릭과 핫스팟 탐색을 보여주는 웹뷰. | `verum/getProfile` 커스텀 요청 |
| **디버그 어댑터** | stdio 기반 DAP를 사용하는 `verum dap`을 통한 실행 / 단계별 실행 / 중단점. | `verum dap --transport stdio` |
| **작업(Task) 제공자** | `$verum` 문제 매처(problem matcher)와 함께 `verum`에 연결된 `build` / `run` / `test` / `check`. | VS Code task API |
| **터미널 링크** | 모든 터미널의 `file.vr:42:10` 출력이 클릭 가능한 링크가 됩니다. | VS Code terminal-link API |

## 활성화 {#activation}

확장은 다음 중 하나에 해당할 때 활성화됩니다:

- `.vr` 파일 열기(`onLanguage:verum`).
- `type: verum` 디버그 세션 시작 또는 해석(`onDebugResolve:verum`).
- Verum 작업 실행 또는 해석(`onTaskType:verum`).

활성화되면 확장은 다음 명령을 실행하고:

```
${verum.lsp.serverPath} lsp --transport stdio
```

창이 열려 있는 동안 클라이언트를 활성 상태로 유지합니다. 처음 연 `.vr`
파일은 하나의 모듈로 분석됩니다. 이후 편집에서는 버전 관리 분석이 수행되며,
임포트된 타입과 프로젝트 전체 계약에는 프로젝트 검사가 필요합니다.

## 아키텍처 탐색 {#explore-architecture}

**Verum: Show Architecture**를 열면 활성 파일의 선언, 명시적 컨텍스트 요구사항,
임포트 및 진단 정보를 검사할 수 있습니다. 트리는 [Studio](./studio.md)와 동일한
`verum/documentSnapshot` 응답을 사용하므로 확장에 두 번째 파서가 존재하지
않습니다. 항목을 선택하면 해당 소스 범위로 이동합니다.

스냅샷은 열린 버퍼의 URI, 버전 및 소스 해시와 일치해야 합니다. 문서를
편집하거나 닫거나 전환하면 오래된 항목이 지워지며, 지연 도착한 응답이 이를
복원할 수 없습니다. 이는 런타임 동작의 증명이나 완전한 모듈 간 분석이 아닌
타입으로서의 아키텍처(Architecture as Type)에 대한 소스 수준 뷰입니다.
이 프로토콜을 사용하려면 확장과 함께 `verum` 바이너리를 업데이트하십시오.

커서 정제 액션은 명시적으로 호출되며 저장된 소스가 필요합니다. 결과와
제안된 편집은 표시하거나 적용하기 전에 문서 리비전과 대조해 확인됩니다.
네 가지 검증 결과는 **valid**, **invalid**, **unknown**, **not applicable**이며,
빈 진단 목록은 결코 검증 완료(verified)로 표시되지 않습니다. 정확한 경계는
[검증 결과](./lsp.md#analysis-revisions-and-verification-outcomes)를 참고하십시오.

## 명령 {#commands}

모든 명령은 **`Verum`** 범주(Ctrl/Cmd-Shift-P) 아래에 있습니다:

| 명령 | 기본 단축키 | 동작 |
|-----|-----------|-----|
| `Verum: Run Current File` | `Cmd+Shift+R` / `Ctrl+Shift+R` | VS Code 작업으로 `verum run <file>` 실행(`verum.run.defaultArgs`가 비어 있지 않으면 뒤에 `-- <args>` 추가). |
| `Verum: Run Test` | — | 커서가 `fn` 선언 위에 있으면 `verum test --filter <fn>`을 실행하고, 그렇지 않으면 프로젝트 전체에서 `verum test`를 실행합니다(`verum test`는 프로젝트 테스트를 자동 탐색하며 위치 인수 `<file>`을 받지 않음). |
| `Verum: Show Architecture` | — | `verum/documentSnapshot`으로 뒷받침되는 `Verum Architecture` 탐색기 뷰에 포커스를 맞춥니다. |
| `Verum: Show Escape Analysis` | — | `editor.action.showHover`를 디스패치해 커서 위치의 `&` 기호에 대한 CBGR 이스케이프 분석 보고서를 표시합니다(호버 말풍선이 티어, 가변성, 이스케이프 판정, 승격 가능 여부를 렌더링). LSP 코드 액션 "View escape analysis details"에서 호출됩니다. |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` / `Ctrl+Alt+C` | `verum/promoteToChecked`를 요청해 `&T` → `&checked T`로 업그레이드하고 증명 주석을 추가합니다. |
| `Verum: Show Quick Fixes` | — | 편집기 빠른 수정(quick-fix) 액션을 트리거합니다(이스케이프 분석 승격이 불가능할 때의 런타임 검사 폴백 포함). |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` / `Ctrl+Alt+R` | 커서 위치 심볼에 대해 `verum/inferRefinement`를 요청합니다. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` / `Ctrl+Alt+V` | 커서 위치 정제의 명시적 단발성 검증을 위해 `verum/validateRefinement`를 요청합니다. |
| `Verum: Profile Current File` | — | 활성 파일에 대해 `verum/getProfile`을 요청하고 프로파일 대시보드를 채웁니다. |
| `Verum: Open Profile Dashboard` | — | `Verum Profile` 탐색기 웹뷰에 포커스를 맞춥니다. |
| `Verum: Show CBGR Performance Profile` | — | 활성 파일 프로파일에서 CBGR 세부 분석을 표시합니다. |
| `Verum: Show Verification Timing Availability` | — | 활성 파일에 대해 함수별 검증 타이밍 데이터 사용 가능 여부를 보고합니다. |
| `Verum: Show Type Hierarchy` | — | 커서 위치 심볼의 LSP 타입 계층(type hierarchy) 뷰를 엽니다. |
| `Verum: Find All References` | — | 커서 위치 심볼의 LSP 참조(references) 뷰를 엽니다. |
| `Verum: Show Implementations` | — | 커서 위치 심볼의 LSP 구현(implementations) 뷰를 엽니다. |
| `Verum: Restart Language Server` | — | `verum lsp`를 중지하고 다시 시작합니다. |
| `Verum: Show Language Server Status` | — | 현재 서버 상태를 *Verum Language Server* 출력 채널에 기록합니다. |
| `Verum: Format Document` | — | LSP 포매터를 통해 `editor.action.formatDocument`에 위임합니다. |

함수 단위 계약 검증(`verum.verifyFunction`)은 언어 서버에서 노출하지 않으므로,
함수 전체의 증명 의무에는 CLI의 `verum verify`를 사용하십시오.

언어 검사를 뒷받침하는 지원 `verum/*` JSON-RPC 메서드는 Studio와 공유되며,
서버는 이를 `LspService.build(...).custom_method(...)`를 통해 라우팅합니다.
SMT 계층은 전용 `verum-smt-worker` OS 스레드 뒤에 격리되어 핸들러 퓨처가
`Send`를 유지하도록 합니다. 전체 호출 경로는
[LSP → 커스텀 `verum/*` JSON-RPC 메서드 — 아키텍처](/ko/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture)를
참고하십시오.

## 구성 {#configuration}

확장은 `verum.*` 아래의 설정을 읽습니다. 기본값은 [CLI](/ko/docs/tooling/cli) 및
[LSP](/ko/docs/tooling/lsp)의 권장 사항과 일치합니다.

### LSP {#lsp}

| 설정 | 기본값 | 의미 |
|-----|-------|-----|
| `verum.lsp.enable` | `true` | Verum 언어 서버의 마스터 스위치. |
| `verum.lsp.serverPath` | `"verum"` | `verum` CLI 실행 파일 경로(`verum lsp --transport stdio`). |
| `verum.lsp.validationMode` | `"quick"` | `quick` (100 ms 미만 제한 시간) / `thorough` (1 s 미만) / `complete` (구성된 시간 제한 사용). |
| `verum.lsp.enableRefinementValidation` | `true` | 명시적 커서 정제 검증 활성화; 표준 컴파일러 진단은 독립적으로 유지됩니다. |
| `verum.lsp.showCounterexamples` | `true` | 정제 오류에 구체적인 목격자(witness) 값을 첨부합니다. |
| `verum.lsp.showInlayHints` | `true` | 추론된 타입과 표준 LSP 인레이 힌트를 인라인으로 표시합니다. |
| `verum.lsp.diagnosticDelay` | `200` ms | 편집 후 아키텍처 뷰를 새로 고치기 전 디바운스(`0`–`2000` ms). |
| `verum.lsp.smtTimeout` | `50` ms | 실시간 커서 검증을 위한 의무(obligation)별 검증 시간 제한(`10`–`1000` ms)으로 `verum lsp`에 전달됨(빌드 타임 시간 제한은 별도이며 `verum.toml [verify] solver_timeout_ms` 참고). |
| `verum.lsp.cacheValidationResults` | `true` | 소스 내용, 위치, 모드 및 구성별로 커서 결과를 캐시합니다. |
| `verum.lsp.cacheTtlSeconds` | `300` | 캐시 항목 TTL(`60`–`3600` s). 서버는 `workspace/didChangeConfiguration` 시 재시작 없이 용량/TTL을 핫스왑합니다. |
| `verum.lsp.cacheMaxEntries` | `1000` | 캐시 용량(`100`–`10000`). 축소 시 가장 오래된 항목이 제거됩니다. |
| `verum.lsp.maxCounterexampleTraces` | `5` | 반례에 첨부되는 최대 실행 추적(execution-trace) 단계 수(`1`–`20`). |
| `verum.lsp.showBreakingFixes` | `true` | 기존 호출자를 깨뜨릴 수 있는 빠른 수정 포함. |
| `verum.lsp.trace.server` | `"off"` | `off` / `messages` / `verbose` — LSP 트래픽을 출력 채널로 덤프합니다. |

:::note{title="확장 설정 대 LSP 서버 초기화 옵션"}
`verum lsp`는 LSP `initializationOptions`와 `workspace/didChangeConfiguration`에서
`verificationEngine`(`"auto"` / `"fast"` / `"balanced"` / `"thorough"` / `"disabled"`),
`verificationTimeout`(`smtTimeout`을 별칭으로 허용),
`lint.{enabled, profile, binary}`, `fmt.{enabled, binary}` 등 추가 서버 측 키를
수락합니다([LSP → 구성](/ko/docs/tooling/lsp#configuration) 참고).
현재 VS Code 확장 스키마는 위 `verum.lsp.smtTimeout`을 선언하며
`verum.lsp.verificationEngine`, `verum.lsp.verificationTimeout`,
`verum.lint.*`, `verum.fmt.*` 설정은 선언하지 않습니다. 따라서 VS Code 내부에서
해당 서버 측 노브는 `verum lsp` 기본값(`verificationEngine: "auto"`,
`lint.enabled: true`, `fmt.enabled: true`)으로 동작합니다.
:::

### CBGR {#cbgr}

| 설정 | 기본값 | 의미 |
|-----|-------|-----|
| `verum.cbgr.enableProfiling` | `false` | 언어 서버에서 상세한 CBGR 추정치 활성화(목표: 검사당 `< 15 ns`). |
| `verum.cbgr.showOptimizationHints` | `false` | `&checked T`로의 승격을 제안하는 모든 `&` 참조에 대한 선택적(opt-in) 인레이 힌트. 기본값은 꺼짐이며, 호버 말풍선에서 요청 시 이 정보를 이미 표시합니다. |

### 검증 {#verification}

| 설정 | 기본값 | 의미 |
|-----|-------|-----|
| `verum.verification.showCostWarnings` | `true` | 단일 의무(obligation)가 느린 임계값을 초과할 때 경고합니다. |
| `verum.verification.slowThresholdMs` | `5000` | 느린 검증 임계값(`100`–`60000` ms). |

### 코드 렌즈, 실행, 포매팅 및 디버그 {#code-lens-run-formatting-and-debug}

| 설정 | 기본값 | 의미 |
|-----|-------|-----|
| `verum.codeLens.enable` | `true` | 모든 코드 렌즈 켜기/끄기. |
| `verum.codeLens.showRunButton` | `true` | `fn main` 위의 "▶ Run". |
| `verum.codeLens.showTestButton` | `true` | `@test fn` 위의 "▶ Test". |
| `verum.codeLens.showReferences` | `true` | 최상위 심볼 위의 참조 횟수. |
| `verum.run.defaultArgs` | `[]` | `Verum: Run Current File` 실행 시 `--` 뒤에 전달되는 기본 명령줄 인수. |
| `verum.formatting.enable` | `true` | Verum 언어 서버를 통한 포매팅 활성화(저장 시 포매팅에는 `editor.formatOnSave` 사용). |
| `verum.semanticHighlighting.enable` | `true` | TextMate 위에 LSP 시맨틱 토큰 사용. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, 전체 단계 실행/중단점 지원) 또는 `aot` (LLVM, 축소 지원). |
| `verum.debug.dapServerPath` | `""` | DAP 서버 경로 재정의; 비어 있으면 `verum.lsp.serverPath`로 폴백. |

설정 변경 사항은 `workspace/didChangeConfiguration`을 통해 실시간으로 전달되므로
어떤 설정도 재시작이 필요하지 않습니다.

## 구문 강조 모델 {#syntax-highlighting-model}

문법은 **문법 주도(grammar-driven)** 방식으로 설계되었습니다.
[EBNF 명세](../reference/grammar-ebnf.md)의 모든 키워드, 리터럴 형식,
어트리뷰트 형태가 대응하는 TextMate 패턴을 가집니다. 핵심 사항은 다음과 같습니다:

- **키워드**. 예약어(`let` / `fn` / `is`), 기본 키워드(`type` / `where` / `using`),
  제어 흐름, 비동기, 증명 및 소유권 수식어(`ref` / `move`) 등 네 개 티어 전체를
  빠짐없이 매칭합니다. Rust 스타일의 `struct` / `enum` / `trait` 선언과
  `!` 매크로는 Verum 구문이 **아니며** Verum 키워드로 강조되지 않습니다.
- **문자열**. 삼중 따옴표 `"""..."""`(항상 원시(raw)이며 항상 여러 줄), 바이트
  문자열 `b"..."`, 보간 문자열 `f"..."` / `f"""..."""`(내부에 `{expr:format}`
  형식 지정자 스코프 포함), 문자 리터럴 `'x'`.
- **태그 리터럴**. `sql#"""..."""` 및 약 40여 종의 형식 태그(`json`, `json5`,
  `yaml`, `toml`, `xml`, `html`, `csv`, `rx`, `url`, `d`, `dur`, `ip`, `b64`,
  `hex`, `sh`, `css`, `lua`, `asm` 등)에 적절한 언어별 임베디드 스코프와
  `${expr}` 보간이 적용됩니다.
- **정제 술어**. 타입 참조 뒤의 `{ self > 0 && self <= 100 }` 형태를 휴리스틱으로
  감지하여 `meta.refinement.verum` 스코프로 지정하고 `self`를 언어 변수로
  강조합니다.
- **어트리뷰트**. `@derive(A, B)`는 파생 대상 각각을 강조하고, `@verify(formal)`은
  문법의 13가지 전략에 대해 유효성을 검사하며, `@name(args)`에는 일반 매개변수/값
  스코프가 부여됩니다.
- **`#[...]` 없음**. Verum은 `@`만 단독으로 사용하며 Rust 스타일의 해시
  어트리뷰트가 없습니다.
- **`name!` 매크로 없음**. Verum에는 매크로 느낌표(`!`) 구문이 없으며, 컴파일 타임
  구문은 모두 `@`(`@derive`, `@const`, `@cfg`, `@sql_query`, 사용자 정의
  `@my_macro`)를 사용합니다.

## 코드 조각 치트시트 {#snippets-cheatsheet}

가장 자주 쓰이는 접두사는 다음과 같습니다:

| 접두사 | 확장 결과 |
|-------|----------|
| `fn` | 함수 정의 |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | 타입이 지정된 오류 경계를 가진 함수 |
| `fn-using` | `using [Context]` 절이 포함된 함수 |
| `type` | 타입 별칭 |
| `type-refined` | 정제 타입 (`Int { self > 0 }`) |
| `type-record` / `type-variant` | 레코드 / 합 타입 |
| `type-newtype` | 불투명 래퍼 (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | `implement [Proto] for Type` 형식 |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | 모듈 임포트 |
| `match-maybe` / `match-result` | `Maybe<T>` / `Result<T, E>` 패턴 매칭 |
| `try` / `try-finally` / `try-full` | 오류 처리 블록 |
| `defer` / `errdefer` | 스코프 기반 정리 |
| `async-fn` / `spawn` / `nursery` / `select` | 비동기 / 구조적 동시성 |
| `ref-checked` / `ref-unsafe` | CBGR(권한 기반 세대 참조) 티어 기호 |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | 증명 구문 |
| `sql` / `regex` / `json` / `html` / `url` / `date` | 태그 리터럴 스캐폴드 |
| `fstring` / `fstring-multi` / `raw-string` | 문자열 리터럴 형태 |

## 디버깅 {#debugging}

확장은 `verum` VS Code 디버그 구성 타입을 제공합니다. 임의의 `.vr` 파일
안에서 F5를 눌러 기본 구성을 실행할 수 있습니다:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"`는 전체 DAP 지원(단계별 실행(step-into), 건너뛰기(step-over),
중단점, 변수 검사)과 함께 VBC(Verum 바이트코드) 인터프리터로 프로그램을
실행합니다. `tier: "aot"`는 네이티브로 링크하며 축소된 중단점 집합을 제공합니다.
초기 구성 팔레트는 세 가지 스캐폴드를 제공합니다: *Debug Current File*, *Debug
with Arguments*, *Debug (Stop on Entry)*.

## 작업(Tasks) {#tasks}

확장은 `verum` 작업 타입을 등록합니다. `.vscode/tasks.json`에서 다음과 같이
사용할 수 있습니다:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

`$verum` 문제 매처는 `(error|warning|info)[A-Z\d+]: …` 뒤에 `--> file.vr:L:C`가
이어지는 대괄호 형식의 진단 헤더를 매칭합니다. 현재 Verum CLI는 진단 코드를
꺾쇠괄호 형식(예: `error<E400>: …`)으로 포맷하므로, 작업 출력 매칭은
대괄호로 묶인 줄만 포착합니다. CLI 오류로 바로 이동하려면 Problems 패널의
실시간 LSP 진단 또는 확장의 클릭 가능한 터미널 링크(`file.vr:L:C`)를 사용하십시오.

## 문제 해결 {#troubleshooting}

### 상태 표시줄에 `Verum: Error`가 표시되는 경우 {#status-bar-shows-verum-error}

LSP 서버 시작에 실패했습니다. 실제 stderr 출력을 확인하려면 *Verum Language
Server* 출력 채널을 여십시오. 가장 흔한 원인은 다음과 같습니다:

- `$PATH`에 `verum`이 없음 — `verum.lsp.serverPath`를 수정하십시오.
- `verum` 버전이 파일의 문법에 비해 너무 오래됨 — [GitHub Releases](https://github.com/verum-lang/verum/releases)에서
  바이너리를 다시 다운로드하고 `/usr/local/bin/verum`을 교체하십시오.
- 회사 VPN이 인증서를 재작성함 — 무관합니다. LSP는 stdio를 사용합니다.

### 커서 정제 검증이 `unknown`을 반환하거나 복잡한 정제를 건너뛰는 경우 {#cursor-refinement-validation-returns-unknown-or-skips-complex-refinements}

실시간 커서 검증이 복잡한 정제에 대해 `unknown`을 반환할 때는
`verum.lsp.validationMode`를 `"quick"`(100 ms 미만)에서 `"thorough"`(1 s 미만) 또는
`"complete"`로 올리고, `verum.lsp.smtTimeout`(기본 `50` ms, 최대 `1000` ms)을
늘리십시오. `verificationEngine`을 직접 구성하는 커스텀 LSP 클라이언트에서는
`"fast"`가 축소된 예산을 사용하고 `"disabled"`가 워커 질의를 끈다는 점(항상 `unknown`
반환)에 유의하십시오. 전체 솔버 예산을 사용하려면 CLI에서 `verum verify`를
실행하십시오. [검증 / SMT 라우팅](/ko/docs/verification/smt-routing)을 참고하십시오.

### 입력하는 동안 `@verify(formal)` 의무가 시간 초과되는 경우 {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode`의 기본값은 `quick`(100 ms 이하 예산)입니다.
적극적으로 증명 중인 핵심 파일에서는 `thorough`로 올리십시오. 최대 1 s의
상한을 허용하고 다른 전략으로 재시도합니다. 전체 솔버 예산을 사용하려면 입력
도중이 아니라 빌드 타임에 `verum check`로 검증하십시오.

### "Cannot promote: escape analysis could not prove safety" 오류 {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference`는 컴파일러에 CBGR(권한 기반 세대 참조)
참조를 제로 비용 티어로 업그레이드하도록 요청합니다. 이스케이프 분석이 해당
참조가 스택 로컬임을 증명할 수 없으면 승격이 거부됩니다. 해당 참조에 런타임
검사 폴백이 제공되는 경우 대신 `Verum: Show Quick Fixes`를 사용해 삽입하십시오.

## 같이 보기 {#see-also}

- **[LSP](/ko/docs/tooling/lsp)** — 확장이 제공하는 프로토콜 수준의 기능 집합.
- **[CLI](/ko/docs/tooling/cli)** — 작업 / 실행 / 테스트 / 디버그 액션이 호출하는 명령.
- **[설치](/ko/docs/getting-started/installation)** — 확장이 구동하는 `verum` 바이너리 설치.
- **[Studio](/ko/docs/tooling/studio)** — 공유 언어 서비스를 사용하는 그래픽 작업 영역.
