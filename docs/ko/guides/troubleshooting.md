---
sidebar_position: 4
title: 문제 해결
description: 자주 발생하는 오류와 해결 방법.
locale: "ko"
canonicalId: "guides/troubleshooting"
canonicalSha256: "3ae344cde9971f0e"
slug: "/ko/docs/guides/troubleshooting"
---

# 문제 해결 {#troubleshooting}

자주 발생하는 실패 사례에 대한 간단한 해결 레시피입니다. 특정 진단 코드에 대해서는 `verum explain E####`(예: `verum explain E310` 또는 `verum explain E0601`)를 실행하십시오.

## 빠른 시작 {#quick-start}

컴파일러가 `E0601`을 발생시키지 않도록 합 타입의 모든 배리언트에 대해
`match` 표현식을 빠짐없이(exhaustive) 작성하십시오:

```verum
type Mode is Fast | Safe | Strict;

fn timeout_ms(mode: Mode) -> Int {
    match mode {
        Mode.Fast => 50,
        Mode.Safe => 500,
        Mode.Strict => 5000,
    }
}

fn main() {
    assert_eq(timeout_ms(Mode.Fast), 50);
    assert_eq(timeout_ms(Mode.Safe), 500);
    assert_eq(timeout_ms(Mode.Strict), 5000);
    print(f"troubleshooting ok: strict={timeout_ms(Mode.Strict)}ms");
}
```

## 빠른 분류 — 증상별 실행 명령 {#symptom-to-command}

| 증상 | 먼저 실행할 명령 | 확인할 수 있는 내용 |
|---|---|---|
| 구문, `mount` 또는 타입 오류 | `verum check` | 코드 생성이나 링킹 없이 빠른 프론트엔드 진단 출력 |
| 생소한 오류 코드 (`E####` / `W####`) | `verum explain E####` | 규칙 설명, 최소 재현 예제 및 수정 패턴 |
| 정제 / `requires` / `ensures` 실패 | `verum verify` (또는 `verum verify --dump-smt <DIR>`) | 구체적인 솔버 반례를 출력하고 선택적으로 `.smt2` 쿼리를 덤프 |
| `&checked T` 이스케이프 오류 (`E310`) 또는 예기치 않은 CBGR 검사 | `verum analyze --escape` | 참조가 Tier 0에 머문 이유를 보여 주는 이스케이프 분석 보고서 |
| 컴파일러 크래시 또는 내부 오류 보고 | `verum diagnose show` | 로컬에 수집된 크래시 번들과 브레드크럼(breadcrumbs) 점검 |
| 도구 체인, 링커 또는 타깃 환경 문제 | `verum doctor` | 도구 체인 상태, 타깃 및 환경 경로 점검 |

## 빌드 오류 {#build-errors}

### 정제 또는 계약 위반 {#refinement-or-contract-violation}

`verum verify`가 사후조건 또는 정제 의무 위반을 감지하면, rustc 스타일의 컴파일 오류 블록 대신 실패한 의무와 반례가 담긴 함수별 검증 보고서를 출력합니다. 실제 진단 출력 예시는 [도구 → LSP](/ko/docs/tooling/lsp#diagnostics)를 참고하십시오.

호출 지점에서 사전조건 또는 정제 의무를 충족하려면:
1. 호출 전에 가드로 값을 좁히거나(`if input != 0 { divide(10, input) }`), *또는*
2. 호출자의 매개변수에 정제 제약을 그대로 전달하십시오(`input: Int { self != 0 }`).

### `[E310]: borrow conflict or &checked T may escape` {#e310-borrow-conflict-or-checked-t-may-escape}

이스케이프 분석이 `&checked T` 참조가 대상의 수명 안에 머문다는 사실을 증명하지 못했거나(또는 충돌하는 대여나 이동 후 사용을 감지함) 발생합니다. 다음 중 하나를 선택하십시오.
1. 관리되는 `&T` 참조를 사용하고 CBGR(권한 기반 세대 참조) 검사를 허용합니다(경고 `W1009`는 Tier 0에 유지된 참조를 나타냄). *또는*
2. 참조의 대상이 지역적이며 이스케이프하지 않음을 증명할 수 있도록 호출 구조를 재구성합니다.

### `[E0601]: non-exhaustive patterns` {#e0601-non-exhaustive-patterns}

누락된 매치 분기를 추가하십시오. 컴파일러가 `match` 표현식에서 다루어지지 않은 패턴을 알려 줍니다.

### `[E200]` / `[E203]: import or module not found` {#e200-e203-import-or-module-not-found}

`mount` 경로 오타이거나 `verum.toml`에 의존성이 선언되지 않았습니다. `verum check`를 실행하면 코드 생성 전에 임포트와 모듈 해석을 검증합니다.

### `error: linking with `cc` failed` {#error-linking-with-cc-failed}

플랫폼에 링커가 설치되어 있지 않습니다. Debian/Ubuntu에서는 `apt install build-essential`, Arch에서는 `pacman -S base-devel`, macOS에서는 `xcode-select --install`을 실행하십시오.

## 검증 문제 {#verification-issues}

### 검증 엔진 시간 초과("The verification engine timed out") {#the-verification-engine-timed-out}

`verum.toml`에서 `[verify].solver_timeout_ms`의 기본값은 `10_000` ms(10초)이며 전략별 배수(`fast` 0.3×, `thorough` 2×, `certified` 3×, `synthesize` 5×)가 적용됩니다. CLI에서는 `verum verify --timeout`의 기본값이 `120`초입니다. 타임아웃의 흔한 원인은 다음과 같습니다.

- 범위가 제한되지 않은 전칭 양화사: `forall x: Int. P(x)` → `forall x in 0..n. P(x)`처럼 범위를 지정하십시오.
- 복잡한 비선형 연산: `@verify(thorough)`로 상향하거나 `verum verify --solver portfolio`를 실행해 여러 검증 전략을 시도하십시오.
- 오래된 캐시 결과: `verum clean` 후 다시 시도하십시오.

프로젝트 단위로 제한 시간을 늘리려면 `verum.toml`에 다음을 추가하십시오.

```toml
[verify]
solver_timeout_ms = 30_000
```

### 검증 백엔드 간 의무 결과 불일치("Verification backends disagreed on obligation") {#verification-backends-disagreed-on-obligation}

이중 엔진 교차 검증(`@verify(reliable)` 또는 `@verify(certified)`)에서 두 독립 백엔드가 서로 다른 결과를 냈습니다. 원인을 조사할 수 있도록 실패한 소스와 함께 검증 추적(trace) 및 덤프된 질의를 수집하십시오.

```bash
VERUM_TRACE_PROOFS=1 verum verify file.vr --dump-smt ./smt-dump --solver-protocol
```

### "의무가 참인 것이 분명한데 자동 검증이 통과하지 않습니다" {#i-can-see-my-obligation-is-true-but-automated-verification-can-t}

세 가지 해결 방법이 있습니다.
1. **순수 헬퍼 술어 추가:** 핵심 속성에 이름을 부여하여 검증기가 해당 조각을 매번 다시 유도하지 않고 재사용할 수 있게 합니다.
2. **증명 블록 내에서 `have`로 힌트 제공:** `have h: x < y by auto;`처럼 중간 사실을 명시합니다.
3. **`@verify(proof)`로 상향**(또는 내보낼 수 있는 증명 인증서가 함께 필요한 경우 `@verify(certified)`)하고 전술 증명을 명시적으로 작성합니다.

### 함수 반영 불가("Cannot reflect a reflected function — NotReflectable") {#cannot-reflect-a-reflected-function-notreflectable}

함수가 건전성 게이트(순수성 + 전체성 + 폐쇄성)를 통과하지 못했습니다. 다음을 확인하십시오.
- 순수성(Pure): IO, 가변 상태 변경, 컨텍스트 사용이 없어야 합니다.
- 전체성(Total): 모든 입력을 다루어야 합니다. 재귀에는 `decreases` 측도를 사용하십시오.
- 폐쇄성(Closed): 주변 환경에서 캡처한 자유 변수가 없어야 합니다.

[정제 반영 → 제한 사항](/ko/docs/verification/refinement-reflection)을 참고하십시오.

## 런타임 문제 {#runtime-issues}

### "UseAfterFreeError" {#useafterfreeerror}

CBGR(권한 기반 세대 참조)가 댕글링 참조 또는 유효하지 않은 세대/에포크 헤더를 포착했습니다. `UseAfterFreeError`에는 다음 정보가 포함됩니다.
- 대상 타입 이름(`type_name`).
- 기대한 세대 및 에포크(`expected_gen`, `expected_epoch`)와 실제 관측된 `(actual_gen, actual_epoch)` 쌍(`actual`).
- 진단 설명(`description`).

이는 대개 대상의 수명이 끝난 뒤에도 유지된 `&unsafe T`, 핸들이 여전히 살아 있는 상태에서 아레나가 재설정된 경우, 또는 할당 수명을 넘어 유지된 참조를 가리킵니다. 모든 `&unsafe` 블록의 `SAFETY` 주석을 검토하고 주장된 불변식이 실제로 성립하는지 확인하십시오.

### 스택 오버플로우("stack overflow") {#stack-overflow}

깊은 재귀 호출입니다. 다음 중 하나를 적용하십시오.
- 명시적 작업 목록(worklist)을 사용하는 반복문으로 다시 작성합니다.
- `verum.toml`에서 생성되는 태스크의 스택 크기를 늘립니다: `[runtime] task_stack_size = 4_194_304`(0은 OS 기본값 사용).
- 상호 재귀 호출 체인에는 트램폴린(trampoline) 또는 연속 전달 스타일(CPS)을 사용합니다.

### 패닉 중 패닉 시도("attempt to panic during panic") {#attempt-to-panic-during-panic}

프로세스가 이미 패닉 해제(unwinding)를 진행하는 중에 소멸자(`fn drop`)가 패닉을 일으켰습니다. `drop` 내부에서는 오류를 전파하지 말고 삼키거나 로그만 남기도록 무오류(infallible)로 만드십시오.

### nursery 태스크 패닉("nursery task panicked") {#nursery-task-panicked}

```verum
NurseryError.Panic(msg)
```

`on_error: cancel_all` 설정에서는 형제 태스크들이 취소되고 nursery가 `NurseryError.Panic(msg)`를 반환합니다. 복구 가능한 패닉이라면 `recover { NurseryError.Panic(msg) => ... }`로 처리하고, 그렇지 않다면 그대로 전파되도록 두십시오.

## 성능 문제 {#performance-issues}

### "핫 루프가 느립니다" {#my-hot-loop-is-slow}

`verum analyze --escape`를 실행해 CBGR 승격률을 확인하고 개별 참조가 왜 Tier 0에 머물렀는지 살펴보십시오.

```text
  ! tight_loop (src/hot.vr)
    45 ref(s) at Tier 0
      - escapes via return/storage: 45

  Summary:
    Functions analyzed: 1
    Total references:   48
    Tier 1 (0ns):       3 (6.2%)
    Tier 0 (~1.5ns):    45
```

승격률이 낮다는 것은 대부분의 `&T` 참조가 런타임 검사를 수행하고 있다는 뜻입니다. 선택지는 다음과 같습니다.
1. 참조가 이스케이프하지 않도록 리팩터링합니다(예: 지역 컬렉션이나 슬라이스 순회).
2. `&checked T`를 명시적으로 요청하면 컴파일러가 안전성을 증명할 수 없는 이유를 보고해 줍니다.
3. 핫 루프임이 입증된 내부 루프에서는 `// SAFETY: ...` 근거와 함께 `&unsafe T`를 사용합니다.

### "빌드가 느립니다" {#build-is-slow}

```bash
verum build --timings
```

위 명령은 단계별 소요 시간을 출력합니다. 주요 원인은 다음과 같습니다.
- `@verify(formal)` 함수가 많은 대형 파일의 계약 및 정제 검증: 핵심 함수에만 형식 검증을 적용하거나 `verum.toml`에 이름이 지정된 `[verify.profiles.<name>]` 프로파일을 정의한 뒤 `verum verify --verify-profile <name>`으로 선택하십시오.
- 대형 cog에서의 AOT LLVM 코드 생성: `[profile.release]`에서 `codegen_units`를 늘리십시오(병렬성이 높아지는 대신 단위 간 인라이닝이 약간 줄어듭니다).

### "릴리스 바이너리가 너무 큽니다" {#release-binary-too-large}

`verum.toml`에서 릴리스 최적화와 LTO를 조정하십시오.

```toml
[profile.release]
opt_level = 3
lto       = true

[optimization]
level    = 3
size_opt = true

[lto]
enabled = true
mode    = "full"

[build]
panic = "abort"
```

빌드 시 CLI 플래그로 심볼을 제거할 수도 있습니다.

```bash
verum build --release --lto full --strip
```

`verum build --emit-vbc`로 VBC(Verum 바이트코드)를 덤프하고 생성된 `.vbc.txt` 디스어셈블리에서 비대해진 함수를 찾아보십시오(과도한 매크로 확장이 흔한 원인입니다).

## 툴체인 문제 {#toolchain-issues}

### 설치 후 "verum: command not found" {#verum-command-not-found-after-install}

설치 프로그램은 바이너리를 `~/.verum/bin`에 배치합니다. `PATH`에 추가하십시오.

```bash
echo 'export PATH="$HOME/.verum/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### `verum.toml`을 찾을 수 없음("verum.toml not found") {#verum-toml-not-found}

프로젝트 디렉터리 밖에서 `verum build`를 실행했습니다. 프로젝트 디렉터리로 `cd`하거나 프로젝트 경로(또는 `.vr` 파일)를 위치 인수로 전달하십시오: `verum build path/to/project`.

### "LSP가 응답하지 않습니다" {#lsp-not-responding}

에디터에서 Verum Language Server 출력 채널(예: VS Code의 Output → Verum Language Server 또는 Neovim의 `:LspLog`)을 확인하십시오. 흔한 원인은 다음과 같습니다.
- `PATH`에 잘못된 `verum` 바이너리가 잡혀 있음. `verum --version`을 확인하십시오.
- `verum.toml`이 없는 워크스페이스. LSP는 프로젝트 루트를 필요로 합니다.
- 대형 프로젝트의 첫 열기. 초기 인덱싱에 수십 초가 걸릴 수 있습니다.

### "`@verify(proof)` 또는 `@verify(certified)`에 증명 항이 필요합니다" {#verify-proof-or-verify-certified-needs-a-proof-term}

커널 검증 증명 항(proof term)을 요구하는 전략은 증명 본문 없이 의무를 해소할 수 없는 선언을 거부합니다. 정리나 보조정리에서 `proof by auto;`로 시작한 뒤 전술(`have`, `induction`, `rewrite`, `smt`)을 사용하여 단계적으로 정교화하십시오. [검증 → 증명](/ko/docs/verification/proofs)을 참고하십시오.

## 패키징 문제 {#packaging-issues}

### 배포 아카이브 체크섬 불일치("Publication archive checksum mismatch") {#publication-archive-checksum-mismatch}

클라이언트는 HTTP 요청을 보내기 전에 정확한 소스 아카이브 바이트를 해시하여 배포 메타데이터의 체크섬과 비교합니다. 아카이브와 메타데이터를 함께 다시 생성하고, 다이제스트 계산과 업로드 사이에 아카이브가 변경되지 않도록 하십시오.

레지스트리 버전 충돌은 서버가 반환하는 별개의 응답입니다. 클라이언트 검사와 레지스트리 통합 제한 사항은 [배포](/ko/docs/tooling/cog-packages#publishing)를 참고하십시오.

### 의존성 버전 충돌("Dependency version conflict") {#dependency-version-conflict}

```text
error: conflicting versions
   serde = "1.4"  (required by cog-a)
   serde = "2.0"  (required by cog-b)
```

cog들 사이의 `[dependencies]` 버전 제약을 맞추고(예: `cog-a`를 `2.0` 호환 릴리스로 업그레이드하거나 호환되는 `cog-b` 버전을 선택), `verum deps update`로 `Verum.lock`을 갱신하십시오.

## 컴파일러 크래시(패닉, SIGSEGV, …) {#compiler-crashes-panics-sigsegv}

`verum`이 크래시(패닉 또는 `[1] … segmentation fault`로 종료)하면 툴체인이 이미 세부 정보를 기록했습니다. 사용자 정의 로깅으로 다시 실행하지 말고, 리포터가 방금 작성한 보고서를 바로 읽으십시오.

### 보고서 위치 찾기 {#locate-the-report}

```bash
verum diagnose list
```

각 줄에는 보고서 경로, 종류(`panic` vs 치명적 시그널), 메시지, 빌드 식별 정보, 그리고 컴파일 파이프라인의 *마지막으로 알려진 단계*가 표시됩니다. 보통 이 단계 정보만으로도 크래시를 분류하기에 충분합니다.

### 최신 보고서 읽기 {#read-the-most-recent-report}

```bash
verum diagnose show                       # 사람이 읽기 좋은 전체 형식
verum diagnose show --json                # 구조화된 형식
verum diagnose show --scrub-paths         # 공개 붙여넣기에 안전한 형식
```

보고서에는 다음 내용이 포함됩니다.

- 정확한 `verum …` 명령어, cwd, 필터링된 환경 변수;
- 빌드 식별 정보(`verum` 버전, git SHA, 프로파일, 타깃, `rustc` 버전) — 누구나 빌드를 재현할 수 있는 수준;
- 실패한 단계까지의 브레드크럼(breadcrumb) 추적(예: `compiler.phase.generate_native`, `compiler.phase.verify`);
- Rust 백트레이스.

백트레이스에 맹글링된 LLVM 심볼만 표시된다면 `release-debug-tables` 프로파일로 다시 빌드한 뒤 재시도하십시오. 라인 테이블이 외부 `.dSYM` / `.dwp` 번들에 저장되며 리포터가 이를 자동으로 인식합니다.

```bash
cargo build --profile release-debug-tables --bin verum
./target/release-debug-tables/verum build …     # 크래시 재현
verum diagnose show                              # 이제 file:line이 해석됨
```

### 이슈 등록하기 {#file-an-issue}

```bash
verum diagnose bundle --scrub-paths              # 첨부할 tar.gz 생성
verum diagnose submit --dry-run                  # 또는 gh가 직접 등록하도록 실행
```

`submit`은 `gh` CLI를 통해 최신 보고서의 요약이 미리 채워진 GitHub 이슈를 작성합니다(경로는 마스킹됨). 전체 워크플로는 **[도구 → 크래시 진단](/ko/docs/tooling/diagnostics)**을 참고하십시오.

## 추가 도움 받기 {#getting-more-help}

- `verum explain E####` — 진단 코드에 대한 상세 설명.
- [크래시 진단](/ko/docs/tooling/diagnostics) — 보고서, 브레드크럼, 시그널 처리.
- [용어집](/ko/docs/reference/glossary) — 모든 용어 정의.
- [자주 묻는 질문(FAQ)](/ko/docs/guides/faq) — 자주 묻는 개념적 질문.
- 프로젝트 저장소의 GitHub Discussions
- IRC / Matrix: libera.chat의 #verum
