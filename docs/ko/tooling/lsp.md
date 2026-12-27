---
sidebar_position: 4
title: LSP
description: Language Server Protocol 3.17 — 진단, 자동 완성, 호버, 정제 반례, CBGR 힌트.
locale: "ko"
canonicalId: "tooling/lsp"
canonicalSha256: "0954b911e8920d91"
slug: "/ko/docs/tooling/lsp"
---

# 언어 서버 {#language-server}

`verum lsp`는 기본적으로 stdin/stdout을 통해 **Language Server Protocol 3.17**
서버를 실행하며, `--transport socket --port <PORT>`(`127.0.0.1`의 TCP) 및
`--transport pipe`(Unix 도메인 소켓 `/tmp/verum-lsp.sock` 또는 Windows 명명된
파이프 `\\.\pipe\verum-lsp`)도 지원합니다. 모든 주요 편집기가 연결할 수 있습니다.
서버는 인덱싱 인프라를 [Studio](/ko/docs/tooling/studio) 및 REPL과 공유합니다.

## 빠른 시작 {#quick-start}

LSP가 활성화된 편집기에서 이 자체 완결적 파일을 열어 `verum lsp`가 제공하는 정제 호버 시그니처, CBGR(권한 기반 세대 참조) 대여 계층, 실시간 진단을 확인하십시오:

```verum
/// A refined function whose signature, CBGR tier, and contract `verum lsp` surfaces on hover.
type PositiveInt is Int{> 0};

fn divide_positive(numerator: Int, divisor: PositiveInt) -> Int {
    numerator / divisor
}

fn borrow_first(items: &List<Int>) -> Maybe<Int> {
    if items.is_empty() {
        Maybe.None
    } else {
        Maybe.Some(items[0])
    }
}

fn main() {
    let q = divide_positive(42, 6);
    let data = [10, 20, 30];
    let first = borrow_first(&data);
    assert_eq(q, 7);
    assert_eq(first, Maybe.Some(10));
    print(f"lsp check ok: q={q}, first={first.unwrap()}");
}
```

## 60초 만에 LSP 설정 확인하기 {#verify-lsp-in-60-seconds}

1. **서버 바이너리 실행 확인:** `verum lsp --help`를 실행하고 편집기가 `PATH`에 있는 동일한 `verum` 실행 파일을 가리키는지 확인하십시오(`verum doctor`를 사용하여 stdlib 메타데이터 가용 여부를 확인할 수 있습니다).
2. **전송 모드 확인:** 대부분의 편집기는 stdio를 통해 `verum lsp`를 실행합니다. 원격 디버깅이나 수동 검사가 필요하면 `--transport socket --port 9257` 또는 `--transport pipe`를 전달하십시오.
3. **실시간 분석 범위 점검:** 프렐류드 심볼(`List`, `Maybe`)이나 `mount core.*` 임포트 위에 커서를 올려 보십시오. 독립 실행형 호스트에서 stdlib 메타데이터 누락 진단이 보고되면 릴리스 바이너리의 내장 `.core_metadata` 아티팩트가 온전한지 확인하십시오.
4. **스크립트 모드와 모듈 모드 일치시키기:** `#!` 또는 `// /// script` 프론트매터가 없는 파일은 기본적으로 모듈 구문을 사용합니다. 최상위 스크래치 스크립트는 `languageId: "verum-script"`로 열거나 스크립트 헤더를 추가하십시오.
5. **전체 프로젝트 검사 확인:** LSP는 낮은 지연 시간의 피드백을 위해 열려 있는 버퍼와 참조된 의존성 선언을 검사합니다. 전체 프로젝트 빌드 및 계약 승인을 확인하려면 CLI에서 `verum check` 또는 `verum verify`를 실행하십시오.

## 기능 {#features}

### 진단 {#diagnostics}

열려 있는 문서는 캡처된 프로젝트 소스 세대(generation)를 기준으로 파싱되고
타입 검사됩니다. 서비스는 모듈 후보 해석, 내보내기 가시성, 가져오기(import)
해석 및 선언 준비를 컴파일러와 공유합니다. 따라서 프로젝트의 타입, 함수,
별칭 및 재내보내기(re-export)는 동일한 소스 레지스트리에서 진단, 가져온 이름
자동 완성, 호버 및 정의 이동 기능으로 공급됩니다.

`#!`(UTF-8 BOM 허용) 또는 인라인 `// /// script` 프론트매터 블록으로 시작하는
소스 파일은 스크립트로 분석됩니다. 최상위 문장은 컴파일러의 스크립트 스코프를
사용하며, 진단은 원래 소스 위치를 유지합니다. `// /// script` ... `// ///`
프론트매터 블록이 로컬 `path` 의존성을 선언할 때 — 테이블 배열 형식
(`dependencies = [{ name = "helper", path = "./helper" }]`)이든 테이블 형식
(`[dependencies]` / `helper = { path = "./helper" }`)이든 상관없이 —
언어 서버는 `verum.toml` 없이도 진단, 호버, 자동 완성 및 정의 이동을 위해
해당 로컬 모듈을 자동으로 추출하고 해석합니다. 스크립트 헤더가 없는 파일은
기본적으로 모듈 구문을 사용합니다. 클라이언트는 최상위 문장을 허용하려면
`languageId: "verum-script"`로, 소스 선언을 유지하려면 `"verum"`으로 항목을
명시적으로 열 수 있습니다. 모드는 해당 문서에 속하며 프로젝트 리비전에
참여하고 증분 편집 동안 유지됩니다. 단, 가져온(imported) 파일에서 스크립트
구문을 허용하지는 않습니다. 모드를 변경하려면 문서를 닫았다가 해당 언어
ID로 다시 여십시오. Studio는 실행 옵션에서 이 공유 정책을 노출합니다.

`Verum.toml` 또는 `verum.toml` 매니페스트는 cog 이름과 로컬 경로 의존성을
제공하며, `src/` 디렉터리가 존재할 때 이를 소스 루트로 선택합니다. 매니페스트가
없으면 워크스페이스 디렉터리가 소스 루트로 유지됩니다. 열려 있는 버퍼는 캡처된
디스크 내용을 재정의합니다. 유효한 의존성 내용이 변경되면 문서 버전이 바뀌지
않은 소비자를 포함해 열려 있는 소비자를 다시 검사합니다. 변경되지 않은 저장된
소스를 열거나 닫을 때는 다른 문서의 분석 결과를 재사용합니다. 소스 레이아웃에서
편집된 의존성을 닫으면 디스크 내용이 복원되며, 내용이 다를 경우 소비자를
무효화합니다. 저장한 적 없는 파일을 닫으면 해당 선언이 세대에서 제거됩니다.
재사용은 실패한 조회와 별칭을 포함해 검사기가 실제로 읽은 모듈 데이터를
기반으로 합니다. 관련 없는 편집은 프로젝트 세대 영수증(receipt)을 전진시키면서도
완료된 검사를 유지할 수 있습니다. 재내보내기, 관측된 선언 변경 및 새로 해석
가능해진 가져오기는 해당 재사용을 무효화하며, 카탈로그 스캔은 보수적으로
전체 카탈로그에 의존합니다. 파일 감시자(watcher) 알림과 분석 요청도 변경된
디스크 소스 및 매니페스트를 감지합니다.

프로젝트 내부에 있지만 구성된 소스 루트 밖에 있는 열려 있는 항목도 분석에
참여합니다. 프로젝트 상대 모듈 소유권과 정확한 버퍼 바이트가 동일한 소스
세대에 들어가므로, 서비스가 먼저 파일을 저장하거나 추가 디렉터리를 검색할
필요가 없습니다. 이러한 항목은 열려 있는 동안 참여합니다. 가져오기, 타입 및
탐색은 일반 프로젝트 소스와 동일한 레지스트리를 사용합니다. 동일한 모듈을
주장하는 두 소스 파일은 모호한 것으로 거부되며, 어느 파일도 다른 파일을
덮어쓰지 않습니다. 명시적 스크립트 모드는 이 규칙을 우회하거나 항목이
설치된 라이브러리 모듈을 대체하도록 허용하지 않습니다. 프로젝트 네임스페이스가
구성된 경우에도 모듈 소유권은 보존됩니다. 동일한 접미사를 가진 로컬 모듈과
의존성 모듈은 서로 다른 정체성을 유지하며, 모호한 상대 요청은 등록 순서로
선택하는 대신 반드시 한정(qualify)되어야 합니다.

게시되는 각 진단 집합에는 해당 문서 버전이 포함되며, 스냅샷 요청은 유효한
소스, 프로젝트 구성 및 라이브러리 정체성에서 파생된 프로젝트 세대 해시도
반환합니다. 문서 버전과 다시 열기(reopen) 인스턴스는 별도의 게시 가드로
유지됩니다. 오래된 진단 세대는 현재 결과를 덮어쓸 수 없습니다.
`verum/getProfile`은 `compilationMetrics.projectChecks`에 완료된 프로젝트
검사를 보고하므로 변경되지 않은 문서의 재사용을 관측할 수 있습니다. 위치는
비-BMP 문자와 CRLF 줄 바꿈을 포함하여 LSP UTF-16 열(column)을 사용합니다.
워크스페이스 루트가 없으면 분석은 모듈 로컬로 유지됩니다.

릴리스 CLI는 내장된 표준 라이브러리 타입 메타데이터를 이 서비스에 제공합니다.
라이브러리 가져오기는 선언 소유권, 공개 가시성, 상수 및 정적 값을 포함해
컴파일러의 모듈 내보내기 투영과 타입 검사기를 사용합니다. 스냅샷에는
`library_metadata.sha256`이 포함되며, 아티팩트 정체성 또한 프로젝트 세대
해시에 참여합니다. 소스 텍스트가 없는 라이브러리 심볼은 존재하지 않는 탐색
위치를 지어내지 않고 타입 정보만 제공합니다.

독립 실행형 호스트는 일치하는 릴리스 `.core_metadata` 아티팩트를 제공할 수
있습니다. 이것이 없으면 `analysis_scope`는 내장 기능(builtins)을 사용한
분석으로 보고합니다. 레지스트리에 설치된 바이너리 cog는 편집기 서비스에서
로드하지 않습니다. 소스 전용 블랭킷(blanket) 프로토콜 시딩은 여전히 컴파일러의
책임입니다. 빈 진단 목록은 열려 있는 모듈 본문과 사용 가능한 의존성 선언을
포괄하는 것이며, 모든 의존성 본문이나 전체 프로젝트 계약을 의미하지는
않습니다. 빌드 승인에는 CLI 프로젝트 검사기를 사용하십시오. 선택적 디스크
린트(lint)는 저장된 소스가 버퍼와 일치할 때만 실행되며, 커서 정제 검증은
별도의 요청입니다.

진단 범위는 해당 진단을 생성한 파일과 소스 리비전에 속합니다. 의존성을
가져오는 동안 발견된 오류는 닫힌 파일을 포함하여 해당 의존성에 대해 게시되며,
진단 pull 응답에는 관련 문서 보고서로 포함됩니다. 문서 스냅샷은 이를 현재
버퍼의 진단과 분리하여 소스 URI 및 SHA-256과 함께 `dependency_diagnostics`에
노출합니다. 유니코드 열은 LSP UTF-16 좌표를 사용합니다.

`verum/documentSnapshot` 및 `verum/projectSnapshot` 요청은 이러한 동일한
선언, 해석된 바인딩, 소스 해시, 프로젝트 리비전 및 캡처 문제를 Studio,
VS Code의 Architecture 뷰 및 검토된 에이전트 도구에 노출합니다. 소스 캡처는
파일 4,096개, 파일당 512 KiB, 총 64 MiB로 제한되며, 제한을 초과하면 이전
세대를 유지하는 대신 분석 불가로 보고합니다. 명시적 소스 라이브러리 디렉터리는
시작 시 `initializationOptions.libraryRoots` 맵(cog 이름 → 절대 소스 루트)을
통해 제공할 수 있습니다. 사용자 정의 빌드 기능 선택, 파일 상대 마운트 및
바이너리 아카이브 로딩은 여전히 컴파일러 빌드 책임입니다.

### 무손실 IDE 구문 트리 {#lossless-ide-syntax-tree}

열려 있는 문서는 무손실 증분 구문 트리 파이프라인(`LosslessParser` /
`AstSink`를 사용하는 `EventBasedParser`)을 통해 파싱되며, 진단, 탐색 및
리팩터링에 사용되는 의미론적 AST와 함께 원본 그대로의 왕복(round-trip) 소스
텍스트를 보존합니다.

모든 표면 철자 — `protocol`, `context protocol`, `context type ... is protocol`,
`type ... is protocol`, `unsafe type ... is protocol` — 에 걸친 프로토콜
선언은 별도의 축소 파서가 아니라 정규 컴파일러 문법으로 직접 위임됩니다.
무손실 구체 구문 트리(CST)와 로워링된 정규 `TypeDecl` 프로토콜 캐리어 모두
정확한 `FileId` 정체성, 바이트 단위의 정확한 스팬, 연속된 선행 외부
속성(`@cfg` 및 `@deprecated` 등), 가시성 수정자(제한된 `public(in ...)`
포함), 제네릭 매개변수, `extends` 바운드, `where` 및 `where meta` 절,
연관 타입 및 상수, 그리고 컨텍스트 메서드 시그니처를 유지합니다. 잘못된
프로토콜 선언 내부에서 구문 복구가 실행될 때, 복구된 모든 파서 진단은 문제가
발생한 정확한 토큰 스팬에서 방출됩니다.

### 코드 탐색 {#code-navigation}

- **정의 / 선언 / 타입 정의 / 구현으로 이동.**
- **참조 찾기** — 프로토콜 메서드 디스패치 포함.
  마운트된 함수의 경우, 서버는 가져오기 별칭을 통한 호출을 포함하여 열려 있는
  파일 전반에서 선언을 추적합니다. 동일한 이름을 가진 로컬 바인딩은 별개의
  선언에 속합니다.
- **문서 심볼** — 최상위 항목의 접을 수 있는 트리.
- **워크스페이스 심볼** — cog 전반에 걸친 퍼지 검색.
- **문서 하이라이트 및 링크** — 동일 심볼 강조 및 클릭 가능한 `mount` 링크.
- **선택 및 접기 범위** — 구문 인식 확장/축소 선택 및 코드 접기.
- **호출 계층 구조** — 이 함수를 누가 호출하는지, 이 함수가 무엇을 호출하는지.
- **타입 계층 구조** — 누가 이 프로토콜을 구현하는지, 누가 이를 확장하는지.
- **코드 렌즈 및 인라인 디버그 값** — 실행 가능한 진입점 및 디버거 값 검사.

### 편집 {#editing}

- **자동 완성** — 컨텍스트 인식 완성, `.` 뒤의 프로토콜 메서드,
  `match` 내 패턴 완성, `mount` 뒤의 모듈 항목.
  허용 값 집합이 유한한 속성 인자는 LSP 선택 스니펫을 방출합니다.
  `@inline(`을 입력하면 인라인으로 `always | never | hint | release`가
  제안되고, `@repr(`은 `C | packed | transparent | cache_optimal`,
  `@optimize(`는 `none | size | speed | balanced`, `@device(`는
  `cpu | gpu`가 제안됩니다.
- **시그니처 도움말** — 호출을 입력할 때 실시간 인자 힌트 제공.
- **호버** — 전체 타입, 정제(refinements), 계약, 속성, 문서 주석 및 계산된
  **유효(effective)** 속성(예: "`&checked`로 승격됨").
- **인레이 힌트**:
  - `let` 바인딩의 추론된 타입.
  - CBGR(권한 기반 세대 참조) 계층(승격 후 `&T` → `&checked T`).
  - 역량 비트(`Database with [Read]`).
  - `using [...]` 컨텍스트 절(암시적인 경우).
  - 정제 술어(추론된 경우).
- **이름 바꾸기** — 심볼 인식, 가시성 준수.
  마운트된 함수의 경우, 선언 이름을 바꾸기 전에 가져오는 파일들을 여십시오.
  프로젝트 그래프가 닫힌 임포터를 식별하면 부분 편집을 방지하기 위해 서버가
  이름 바꾸기를 거부합니다. 모호한 편집이나 로컬 가져오기 별칭을 덮어쓰게
  되는 변경도 거부합니다.
- **코드 액션**:
  - 자동 가져오기(Auto-import).
  - 누락된 프로토콜 메서드 파생.
  - `@verify(...)` 어노테이션 추가.
  - `match` 분기 분할 / 병합.
  - 증명이 성공한 경우 `&checked`로 승격.
  - `if let`을 `match`로 변환.
  - 매크로 인라인 확장.
  - `using [...]` 자동 전파를 포함한 "함수 추출".

### 포매팅 {#formatting}

- `verum fmt`를 통한 **전체 파일, 범위 및 입력 시(on-type) 포매팅**
  (`}`, `;`, `\n` 및 `|>` 파이프라인용 `>` 입력 시 트리거되며, `fmt.enabled`가
  `false`인 경우 LSP 내장 포매터로 폴백).
- `verum.toml` 또는 `.verum.toml`의 `[fmt]`(또는 `[format]`)로 구성 가능:

```toml
# verum.toml
[fmt]
max_width      = 100
indent_size    = 4
use_spaces     = true
trailing_comma = true
sort_imports   = true

[fmt.policy]
on_parse_error = "fallback"  # fallback | skip | error
```

### 리팩터링 {#refactoring}

- **함수 / 변수 추출.**
- **함수 / 변수 인라인화.**
- **정제 형식 변환** — 인라인 ↔ 타입 수준 ↔ 단독 `requires` 절.
- **올리기 / 내리기(Lift / sink)** — 바인딩을 블록 구조 위아래로 이동.
- **디슈거(Desugar)** — `if let Some(x) = … else { return }` ↔
  `let Some(x) = … else { return };` ↔ `let x = …?;`.

### 시맨틱 토큰 {#semantic-tokens}

정적 분석을 기반으로 한 세밀한 구문 강조:

- **사용되지 않은** / 변경된(mutated) / 이동된(moved) 변수를 구분합니다.
- **역량 보유 참조(capability-bearing references)**를 다른 색상으로 표시합니다.
- **검증된(verified)** 코드 경로와 미검증 코드 경로를 구분해 표시합니다.
- **순수(pure)** 함수와 컨텍스트를 사용하거나 부수효과가 있는 함수를 다른 음영으로 표시합니다.

## 설정 {#configuration}

서버는 클라이언트가 시작 시 `initializationOptions`를 통해 보내는 모든 설정
항목과 실행 중 `workspace/didChangeConfiguration`을 통해 보내는 설정 항목을
모두 반영합니다(재시작 불필요). `workspace/didChangeConfiguration`을 통해
전달되는 중첩된 `{ "verum": { "lsp": {...}, "cbgr": {...}, "verification": {...}, "lint": {...}, "fmt": {...} } }`
객체는 아래에 표시된 동일한 `LspConfig` 키로 평탄화됩니다.

### `initializationOptions` 키 {#initializationoptions-keys}

| 키 | 타입 | 기본값 | 용도 |
|-----|------|---------|---------|
| `enableRefinementValidation` | bool | `true` | 정제 진단의 마스터 스위치입니다. |
| `validationMode` | `"quick"` \| `"thorough"` \| `"complete"` | `"quick"` | 호출당 제한 시간: 100 ms, 1 s 또는 구성된 `verificationTimeout`입니다. |
| `showCounterexamples` | bool | `true` | 진단에 구체적인 반례를 포함합니다. |
| `maxCounterexampleTraces` | int | `5` | 반례 내 실행 추적 단계의 상한입니다. |
| `verificationEngine` | `"auto"` \| `"fast"` \| `"balanced"` \| `"thorough"` \| `"disabled"` | `"auto"` | 커서 정제 검증을 위한 솔버 비의존 검증 전략입니다(`"disabled"`는 워커 질의를 비활성화하고 `unknown`을 반환합니다). |
| `verificationTimeout` | int (ms) | `50` | 실시간 커서 검증을 위한 질의당 검증 제한 시간입니다(별칭 `smtTimeout`도 허용됨). |
| `cacheValidationResults` | bool | `true` | 변경되지 않은 정제가 재실행되지 않도록 검증 질의를 캐시합니다. |
| `cacheTtlSeconds` | int | `300` | 캐시 항목 TTL입니다. |
| `cacheMaxEntries` | int | `1000` | 캐시 용량입니다. 축소 시 가장 오래된 항목이 제거됩니다. |
| `cbgrEnableProfiling` | bool | `false` | CBGR 런타임 프로파일링 계측을 켭니다. |
| `cbgrShowOptimizationHints` | bool | `false` | 선택적 CBGR 인레이 힌트(`0ns` / `~1.5ns` 배지)를 표시합니다. |
| `verificationShowCostWarnings` | bool | `true` | 함수 검증이 느릴 때 진단을 게시합니다. |
| `verificationSlowThresholdMs` | int | `5000` | 함수가 "느림"으로 간주되는 임계값입니다. |
| `lint.enabled` | bool | `true` | 진단 게시 시 저장된 문서에 대해 `verum lint`를 실행합니다(평면 별칭: `lintEnabled`). |
| `lint.profile` | string \| null | `null` | `verum lint`로 전달되는 선택적 `--profile NAME`입니다(평면 별칭: `lintProfile`). |
| `lint.binary` | string \| null | `null` | 린트용 `verum` 바이너리의 명시적 경로입니다(`null`이면 `PATH` 사용; 평면 별칭: `lintBinary`). |
| `fmt.enabled` | bool | `true` | `textDocument/formatting`을 `verum fmt`로 라우팅합니다(`false`이면 LSP 내장 포매터로 폴백; 평면 별칭: `fmtEnabled`). |
| `fmt.binary` | string \| null | `null` | 포매팅용 `verum` 바이너리의 명시적 경로입니다(`null`이면 `PATH` 사용; 평면 별칭: `fmtBinary`). |
| `libraryRoots` | Record\<string, string\> | `{}` | 소스 라이브러리의 경우 cog 이름에서 절대 소스 루트 디렉터리로 매핑하는 선택적 시작 맵입니다. |

서버는 `initialize` 시점에 이 키들을 한 번 적용하고,
`workspace/didChangeConfiguration`을 수신할 때마다 다시 적용합니다. 캐시는
제자리에서 `resize`되므로 새 용량이 허용하는 범위 내의 워밍(warm) 항목은
유지됩니다. 참고로 `verum_lsp`는 `verum.toml`의 `[lsp]` 섹션이 아니라 LSP
`initializationOptions` 및 `workspace/didChangeConfiguration`에서 구성을
읽습니다.

### 편집기 측 재정의(VS Code) {#editor-side-overrides-vs-code}

VS Code 확장 프로그램은 `settings.json`에 이러한 `verum.*` 설정을 제공하며,
시작 시 및 실시간 구성 변경 시 서버 측 키들을 전달합니다:

```json
{
  "verum.lsp.serverPath": "verum",
  "verum.lsp.enableRefinementValidation": true,
  "verum.lsp.validationMode": "quick",
  "verum.lsp.showCounterexamples": true,
  "verum.lsp.maxCounterexampleTraces": 5,
  "verum.lsp.smtTimeout": 50,
  "verum.lsp.cacheValidationResults": true,
  "verum.lsp.cacheTtlSeconds": 300,
  "verum.lsp.cacheMaxEntries": 1000,
  "verum.cbgr.enableProfiling": false,
  "verum.cbgr.showOptimizationHints": false,
  "verum.verification.showCostWarnings": true,
  "verum.verification.slowThresholdMs": 5000
}
```

:::note{title="VS Code 스키마 대 전체 LSP 초기화 옵션"}
`verum.lsp.smtTimeout`은 `smtTimeout`으로 전달됩니다(`verum lsp`는
`verificationTimeout`과 함께 이 키도 허용합니다). 추가 서버 측 키인
`verificationEngine`, `verificationTimeout`, `lint.*`, `fmt.*`,
`libraryRoots`는 VS Code 확장 매니페스트의 설정으로 선언되는 대신
(예: Neovim 또는 사용자 정의 LSP 클라이언트에서) LSP `initializationOptions`를
통해 `verum lsp`에 직접 전달할 수 있습니다.
:::

### 사용자 정의 `verum/*` JSON-RPC 메서드 — 아키텍처 {#custom-verum-json-rpc-methods-architecture}

지원되는 `verum/*` 메서드는 [사용자 정의 LSP 확장](#custom-lsp-extensions)에
나열되어 있습니다. 호출 경로는 다음과 같습니다:

1. 클라이언트가 stdio / TCP / pipe 전송을 통해 `verum/validateRefinement`(또는
   유사 메서드)를 보냅니다.
2. LSP 라우터가 표준 사용자 정의 메서드 체인을 통해 등록된 일치하는
   `handle_*` 비동기 메서드로 디스패치합니다.
3. 정제 핸들러는 열려 있는 문서를 캡처하고 해당 정확한 소스를 분석합니다.
   검증은 SMT 작업을 전용 `verum-smt-worker` 스레드로 보냅니다. 분석 도중
   문서가 변경되거나 닫히거나 다시 열리면 응답은 거부됩니다.
4. 워커 스레드는 솔버 어댑터 컨텍스트를 독점적으로 소유하며, `tokio.sync.oneshot`을
   통해 `SmtCheckResult`를 반환합니다. `Send` 타입만 await 경계를 넘습니다.
5. `getEscapeAnalysis`와 `getProfile`은 SMT 계층을 건드리지 않고 핸들러의
   비동기 컨텍스트에서 직접 실행됩니다.

보완적인 클라이언트 측 기능:

- `verum.showEscapeAnalysis`(VS Code 명령)는 커서 위치를 재조정하고
  `editor.action.showHover`를 호출합니다 — 호버 풍선에 서버가 반환한 전체
  CBGR 마크다운이 이미 포함되어 있습니다.
- 빠른 수정(Quick-fixes) 및 checked로 승격(promote-to-checked)은 LSP가
  이미 라우팅하는 표준 `textDocument/codeAction`을 통해서도 사용할 수 있습니다.
- `verum profile` / `verum verify --profile` CLI 명령은 비대화형 진입점으로
  유지됩니다.

## 편집기 통합 {#editor-integration}

### VS Code {#vs-code}

Marketplace에서 [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)를 설치하거나 터미널에서 다음 명령을 실행하십시오. 이 확장 프로그램은 VS Code 1.150 이상이 필요합니다.

```bash
code --install-extension MaximSereda.verum-vscode
```

VS Code 확장 프로그램 전용 기능:

- 인라인 반례 탐색기.
- "커서 위치에서 테스트 실행" 코드 렌즈.
- 구분된 불확정(inconclusive) 결과를 제공하는 명시적 커서 정제 검증.

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum.setup{
  cmd = { 'verum', 'lsp' },
  filetypes = { 'verum' },
  root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
  init_options = {
    enableRefinementValidation = true,
    validationMode = 'quick',
    verificationEngine = 'auto',
    verificationTimeout = 50,
    showCounterexamples = true,
    cbgrShowOptimizationHints = false,
    lint = { enabled = true },
    fmt = { enabled = true },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(use-package lsp-mode
  :config
  (add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
  (lsp-register-client
   (make-lsp-client
    :new-connection (lsp-stdio-connection '("verum" "lsp"))
    :major-modes '(verum-mode)
    :server-id 'verum)))
```

### JetBrains IDE {#jetbrains-ides}

마켓플레이스에서 **Verum** 플러그인을 설치하십시오. 네이티브 LSP 클라이언트를
등록하고 IntelliJ 인텐션 메뉴에서 Verum 전용 빠른 수정을 노출합니다.

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

### Kate / Sublime / 모든 LSP 지원 편집기 {#kate-sublime-any-lsp-capable-editor}

범용 LSP 설정: 명령 `verum lsp`, 루트 마커 `verum.toml`, 파일 형식 `.vr`.

## 사용자 정의 LSP 확장 {#custom-lsp-extensions}

표준 LSP 3.17 외에도 Verum 서버는 다음 JSON-RPC 메서드를 라우팅합니다:

| 메서드 | 용도 |
|---|---|
| `verum/stdlibSource` | `core.*` 모듈 URI에 대해 내장 표준 라이브러리 소스 텍스트를 반환합니다(표준 라이브러리로의 정의 이동에 사용). |
| `verum/validateRefinement` | 커서 위치의 정제를 검증합니다. 반례 및 빠른 수정 편집과 함께 `{ status, valid, diagnostics, performance_ms }`를 반환합니다. |
| `verum/promoteToChecked` | 증명 주석과 함께 `&T` → `&checked T`로 업그레이드합니다. 적용할 `TextEdit` 목록을 반환합니다. |
| `verum/inferRefinement` | 사용처로부터 심볼의 가장 엄격한 정제 타입을 추론합니다. `{ inferred_type, confidence, usages, edits }`를 반환합니다. |
| `verum/getEscapeAnalysis` | 커서 아래 참조 기호(sigil)에 대한 CBGR 이스케이프 분석 보고서를 반환합니다: `{ markdown, range, sigil, tier, derefCostNs, promotable }`. |
| `verum/getProfile` | 대시보드 웹뷰에서 사용하는 캐시된 문서별 컴파일 / CBGR 프로파일링 요약을 반환합니다. |
| `verum/documentSnapshot` | 열려 있는 문서에 대한 `verum-document-analysis/1`을 반환합니다(소스 해시, 버전, 진단, 선언, 컨텍스트, 마운트, 의존성 진단). |
| `verum/documentEvidence` | 열려 있는 문서 스냅샷에 대한 구조화된 검증 및 분석 증거를 반환합니다. |
| `verum/projectSnapshot` | 가져오기 토폴로지와 라이브러리 메타데이터를 포함하여 열려 있는 문서 및 소스 의존성 전반의 `verum-project-analysis/1`(`coverage: "open-documents-and-source-dependencies"`)을 반환합니다. |
| `verum/checkSnapshot` | 열려 있는 문서(워밍 경로) 또는 임시 대체 초안 소스를 검사하고 반환 시 열려 있는 버퍼를 복원합니다. |

이 메서드들은 LSP 서비스의 사용자 정의 메서드 체인을 통해 등록됩니다.
정제 메서드를 구동하는 SMT 어댑터 세션은 비동기 런타임과 격리된 전용 OS
스레드(`verum-smt-worker`)에서 실행되므로, `Send` 바운드를 넘는 future가
`!Send` 어댑터 바인딩 타입을 캡처하지 않습니다.

## 분석 리비전 및 검증 결과 {#analysis-revisions-and-verification-outcomes}

`verum/documentSnapshot`은 `{ textDocument: { uri }, version }`을 받아
`verum-document-analysis/1`(정확한 소스 해시, 버전, 컴파일러 진단, 선언
범위, 컨텍스트 요구 사항 및 마운트)을 반환합니다. 버전이 일치하지 않으면
`ContentModified`로 거부됩니다. `verum/documentEvidence`는 열려 있는 문서
스냅샷의 구조화된 증거를 검사하며, `verum/checkSnapshot`은 워밍된 열린
버퍼 또는 임시 초안 소스를 검사하고 종료 시 열린 버퍼를 복원합니다.
`verum/projectSnapshot`은 `coverage: "open-documents-and-source-dependencies"`로
열려 있는 문서 및 소스 의존성 전반의 `verum-project-analysis/1`을 반환하며,
이는 전체 프로젝트 증명이 아닙니다. [Studio](./studio.md)와
[VS Code 확장 프로그램](./vscode-extension.md)이 이러한 공유 투영을 소비합니다.

정제 메서드는 snake_case 필드(`text_document`, `include_proof`,
`inferred_type`, `performance_ms`)를 사용합니다. 문서는 LSP 세션에 열려
있어야 합니다. `verum/validateRefinement`는 다음 중 하나를 보고합니다:

| 상태 | 의미 |
|---|---|
| `valid` | 선택된 정제 의무가 증명(discharge)되었습니다. |
| `invalid` | 해당 의무에 대한 반례가 발견되었습니다. |
| `unknown` | 검증이 비활성화되었거나, 선택한 워커에서 지원되지 않거나, 제한 시간이 초과되었거나, 확정할 수 없습니다. |
| `not_applicable` | 커서 위치에서 지원되는 정제 의무를 찾지 못했습니다. |

호환성 필드 `valid`는 상태가 `valid`일 때만 true입니다. 의무 부재, 결과
누락 또는 시간 초과는 결코 증명으로 제시되어서는 안 됩니다. 검증 캐시는
소스 내용, 커서 위치, 모드 및 구성에 바인딩됩니다. 불확정 결과는 캐시되지
않습니다. `verificationEngine`을 `"disabled"`로 설정하면 유효하다고 주장하는
대신 `unknown`을 반환합니다. 이 커서 작업은 전체 함수나 전체 프로젝트의
정확성을 입증하지 않으므로, 해당 의무에는 검증 명령을 사용하십시오.

## 성능 {#performance}

언어 서버는 대규모 워크스페이스에서도 편집 응답성을 유지하기 위해 세 가지
증분 메커니즘을 결합합니다:

- **선언 대 본문 인터페이스 지문(fingerprinting)**: 각 모듈은 내보낸 선언의
  스팬에 무관한(span-insensitive) 해시를 함수 본문과 별도로 계산합니다.
  의존성의 본문만 편집한 경우 변경되지 않은 소비자에 대해 캐시된 타입 검사
  결과를 재사용하고 의존 모듈을 다시 타입 검사하지 않은 채 정의 스팬을
  제자리에서 갱신하며, 시그니처나 내보내기가 변경되면 영향을 받는 소비자를
  다시 검사합니다.
- **지연 검증 워커**: 전용 백그라운드 검증 워커 스레드는 서버 시작 시가
  아니라 첫 번째 정제 검증 요청 시점에 지연 생성되므로 일반 편집 시 콜드
  스타트 시간이 짧게 유지됩니다. 정제 질의는 호출당 제한 시간을 준수하며
  동일한 소스 및 설정에서 캐시된 결과를 재사용합니다. 제한 시간 초과는
  결코 검증 성공으로 간주되지 않습니다.
- **샤딩된 `VRMETA2` `CoreMetadataIndex`**: 표준 라이브러리 타입 메타데이터는
  초기에 모듈 디렉터리만 디코딩하고(내장 릴리스 메타데이터의 경우 제로 카피)
  가져오기가 참조할 때 온디맨드로 개별 stdlib 모듈 샤드를 디코딩하는 샤딩된
  `VRMETA2` 사이드카에서 로드됩니다.

## 로깅 및 진단 {#logging-and-diagnostics}

stdio 모드에서는 `stdout`과 `stderr`가 LSP JSON-RPC 스트림을 전송하므로
`verum lsp`는 서버 추적 로그를 `/tmp/verum-lsp.log`에 추가 기록합니다:

```bash
tail -f /tmp/verum-lsp.log
```

편집기의 LSP 추적 수준을 `"verbose"`로 설정하여 JSON-RPC 메시지, 요청
소요 시간, 캐시 적중률 및 검증 워커 결정을 편집기 출력 패널에서 직접 확인할
수도 있습니다.

## 적대적 입력에 대한 견고성 {#robustness-against-adversarial-input}

LSP는 편집기 프로세스 내부나 장기 실행 서버 하위 프로세스로 실행되므로,
요청 핸들러에서 패닉이 발생하면 언어 서버 연결이 끊어지고 수동 재시작이
필요합니다. Verum의 LSP는 엄격한 **모든 입력에 대한 무패닉(no-panic-on-any-input)**
규약을 유지합니다. 임의의 문서 텍스트와 커서 위치를 입력받는 모든 진입점은
다음과 같은 경우에도 크래시 없이 종료되어야 합니다:

- **멀티바이트 UTF-8 커서** — 결합 악센트(`U+0301`), 4바이트 보충 평면
  코드 포인트(`U+1F980`), CJK 식별자(`测试`, `函数`), 식별자나 주석 위치의
  그리스/키릴/히브리/아랍 문자. LSP가 전달하는 커서 위치는 멀티바이트 시퀀스
  내부에 떨어질 수 있으며(UTF-16 ↔ UTF-8 열 반올림), 서버는 슬라이스에서
  패닉을 일으키는 대신 가장 가까운 이전 문자 경계로 클램핑합니다.
- **짝이 맞지 않는 구분자**(예: `((((((`, `}}}}}}`, 교차된
  `({[<({[<({[<`).
- **잘린 토큰** — 단어 중간에서 끊긴 모든 키워드와 구조적 형식.
- **병리적 구조 입력** — 256단계 깊이의 중첩 제네릭, 1000개 분기의 `match`,
  1000단계 메서드 체인, 256개 중첩된 `@inline` 속성, 64 KB 한 줄 문서,
  100K 빈 줄 문서.
- **문자열 및 문자 리터럴의 잘못된 이스케이프 시퀀스**(종료되지 않은 형식
  포함).
- 소스 중간의 **NUL 바이트**.

서버의 UTF-8 안전 텍스트 기본 연산은 `verum_common::text_utf8`에 있으며
LSP, REPL, 진단 및 바이트코드 역어셈블러 전반에서 공유됩니다:

- `clamp_to_char_boundary(text, byte_offset)` — 바이트 오프셋을 가장
  가까운 이전 문자 경계로 내림합니다.
- `safe_prefix(text, byte_offset)` — UTF-8 안전한 `&text[..n]` 대체 함수입니다.
- `truncate_chars(text, max_chars)` — 문자 수 기반 자르기입니다(진단 미리보기
  스니펫용).
- `find_word_bounds(text, byte_offset, is_word_char)` — 문자 경계에서의 단어
  시작/끝 바이트 경계를 반환하며, `prepare_rename`, `word_at_position`,
  `complete_at_position`에서 사용됩니다.

이 기본 연산들은 핫 패스에서 제로 할당이며 stdlib 전용(`is_char_boundary` /
`char_indices`)이고, 대체한 버그 있던 임시 코드와 동일한 `O(prefix-length)`
시간 복잡도로 실행됩니다.

## 관련 항목 {#see-also}

- **[CLI](/ko/docs/tooling/cli)** — `verum lsp` 하위 명령.
- **[Studio](/ko/docs/tooling/studio)** — 동일한 언어 서비스를 사용하는 그래픽 워크스페이스.
- **[REPL](/ko/docs/tooling/repl)** — 줄 단위 대화형 모드.
- **[설치](/ko/docs/getting-started/installation)** — 편집기 설정.
