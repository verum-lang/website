---
sidebar_position: 13
title: CLI 워크플로
description: "Verum 계약을 검사하고, 실패한 증명을 진단하며, CI에서 JSON 보고서를 안전하게 활용하는 방법을 설명합니다."
locale: "ko"
canonicalId: "verification/cli-workflow"
canonicalSha256: "6bc2a89d98c5f460"
slug: "/ko/docs/verification/cli-workflow"
---

# CLI 워크플로 {#cli-workflow}

구문 오류와 타입 오류를 잡으려면 `verum check`부터 시작하십시오. 계약 자체를 검증하려면 `verum verify`를 사용합니다. [실전 예제](#4-typical-invocations)에서는 유효한 사후 조건, 깨진 사후 조건, 0으로 나누기 사례를 동일한 CLI로 순서대로 추적합니다.

## 빠른 시작 {#quick-start}

이 자체 완결형 모듈을 저장하여 `verum check`, `verum verify`, `verum run --interp`를 순서대로 테스트해 보십시오:

```verum
/// End-to-end target for `verum check`, `verum verify`, and `verum run --interp`.
type Ratio is Int{>= 0 && <= 100};

fn complement(r: Ratio) -> Int
    ensures result >= 0 && result <= 100 && result + r == 100
{
    100 - r
}

fn main() {
    let c = complement(35);
    assert_eq(c, 65);
    print(f"cli-workflow verified complement(35) = {c}");
}
```

## 1. 명령어 개요 {#1-command-overview}

코드를 편집하는 동안에는 `check`와 `verify`를 사용하십시오. 더 넓은 범위의 검토가 필요하면 프로젝트에 대해 `analyze`를 실행하고, 신뢰 가정에 대해서는 `audit`을 실행합니다. `smt-info`는 사용 가능한 솔버를 설명하고 `smt-stats`는 원격 측정 통계를 읽습니다. 전체 도구 목록은 [CLI 명령어](../tooling/cli.md)를 참조하십시오.

## 2. `verum check` — 파일과 프로젝트 {#2-verum-check-type-check-with-optional-refinement}

```text
verum check [PATH] [--parse-only] [--script]
verum check --workspace
```

### 플래그 {#flags}

단일 파일의 경우 `--parse-only`를 지정하면 파싱 직후 중단됩니다. 스크립트 구문이 필요한 파일에는 `--script`를 사용하고, 워크스페이스 전체에는 `--workspace`를 사용하십시오. 두 플래그는 함께 사용할 수 없습니다.

### 종료 코드 {#exit-codes}

검사가 성공하면 `0`을 반환합니다. 파일 파싱 또는 타입 검사 중 컴파일 오류가 발생하면 `101`을 반환합니다. 그 외의 0이 아닌 종료 코드는 별도의 오류로 취급하고 진단 메시지를 확인하십시오.

## 3. `verum verify` — 계약과 정리 {#3-verum-verify-flagship-verification}

```text
verum verify [FILE] [OPTIONS]
```

`FILE`을 지정하면 검증기가 해당 파일 하나를 분석합니다. 특정 선언을 선택하려면 `--function NAME`을 사용하십시오. 경로 없이 실행할 때는 프로젝트 루트에서 명령을 실행합니다. 별도의 보고서가 필요하면 각 파일마다 개별 호출과 출력 경로를 지정하십시오.

### 검증 모드 {#mode-flags-layer-1-verificationlevel}

기본값은 `--mode proof`입니다. `thorough` 또는 `certified`를 사용하면 해당하는 전략을 선택할 수 있습니다. 파일 대상 실행에서는 `cubical`과 `dependent`도 증명 경로를 선택합니다. 프로젝트의 `runtime` 모드는 계약을 증명하지 않고 검사만 실행합니다.

### 전략 선택 {#strategy-flags-layer-2-verifystrategy}

`verum verify`는 `--mode static`을 거부하며 `--strategy` 옵션을 제공하지 않습니다. 선언별 `@verify(...)` 요청을 검사하려면 [래더 디스패치](#ladder-dispatch-ladder)를 사용하십시오.

### 솔버 선택 {#solver-selection}

기본값은 `--solver auto`입니다. 능력 기반 라우팅(capability-based routing)을 원하면 `--solver capability`를, 여러 전략을 요청하려면 `--solver portfolio`를 사용하십시오. 실행 결과를 비교할 때는 선택한 옵션을 기록해 두십시오.

### 타임아웃과 예산 {#timeout-and-budget}

`--timeout 60`은 솔버 타임아웃을 초 단위로 설정합니다. `--budget 5m`은 프로젝트 실행 전체를 제한하지만 이미 진행 중인 질의는 그 이후에 완료될 수 있습니다. `FILE`을 지정한 경우 CLI는 경고를 출력하고 `--budget`을 무시합니다.

### 반례 {#counterexamples}

`failed` 결과에는 `counterexample` 필드에 텍스트 모델이 포함될 수 있습니다. 실패한 조건과 해당 값들을 대조해 보십시오. 모델이 없거나 `timeout`이 발생한 경우에는 [반례](./counterexamples.md)가 성립한 것이 아닙니다.

### 프로파일링 {#profiling}

`--profile`은 분석, 증명 준비, 검증 시간을 분리하여 표시합니다. `--profile-obligation`은 가장 느린 검사를 최대 10개까지 함께 나열합니다. `--profile-obligation`과 `--export PATH`는 모두 프로파일링을 활성화합니다. 제안을 보려면 `--show-cost`를 추가하십시오.

### 내보내기 {#export}

`verum verify FILE --export report.json`은 검증 보고서를 기록합니다. 매 실행마다 소스 파일과 분리된 새 경로를 사용하십시오. 초기 오류가 발생하면 이전 보고서가 그대로 남아 있을 수 있습니다.

프로젝트 보고서는 각 파일의 결과를 `files[].status`에 기록합니다. 증명 전략은 보통 `mode`에 기록하지만, `mode`가 `compare`이면 `comparison_strategy`에 기록합니다. 시간 제한 때문에 파일이나 비교 단계(`runtime_check`)를 건너뛰면 해당 상태는 `skipped_budget`이고 `budget_status`는 `exhausted`입니다. 생략 없이 모든 작업을 마쳤지만 기한이 지났다면 `exceeded`입니다. 두 경우 모두 종료 코드는 `105`입니다.

`verum export`와 그 별칭 `verum export-proofs`는 `typed-ir` 및 `owl2-fs`를 지원합니다. Lean, Coq, Agda, Dedukti 또는 Metamath 증명 인증서를 요청하면 출력을 쓰기 전에 `106`을 반환합니다. [증명 내보내기](./proof-export.md)를 참조하십시오.

### 비교 및 대화형 모드 {#comparison-and-interactive-modes}

프로젝트 대상 실행에서 `--compare-modes`는 증명 검증을 단순 검사와 비교합니다. `--interactive`와 `--interactive-tactic`은 동일한 대화형 세션을 엽니다. 이러한 옵션을 사용할 때는 `FILE`을 생략하십시오.

### 래더 디스패치 (`--ladder`) {#ladder-dispatch-ladder}

`verum verify --ladder --ladder-format json`은 프로젝트 디스패처를 별도로 실행합니다. `theorems[].verdict`를 확인하십시오. `open`과 `timeout`은 실행을 실패 처리합니다. `dispatch_pending`은 `thorough`와 `certified`에서는 실패로 처리되며 그 외에는 권고 사항으로 처리됩니다. 오직 `closed`만이 디스패처가 의무를 해소했음을 의미합니다.

선언된 전략에 `thorough` 또는 `certified`가 하나라도 있으면 대기 중인 정리를 `pending_strict`에 한 번만 집계합니다. `totals`의 `dispatch_pending`에는 `pending_strict`가 포함됩니다. `hard_failures`가 양수이면 종료 코드는 `105`입니다. `hard_failures = open + timeout + pending_strict`.

### 클로저 캐시 증분 검증 (`--closure-cache`) {#closure-cache-incremental-verification-closure-cache}

프로젝트 모드에서 `--closure-cache`는 정리 캐싱을 요청합니다. `--closure-cache-root PATH`는 디렉터리를 지정하고 마찬가지로 캐싱을 요청합니다. 재사용으로 인한 속도 향상이라고 판단하기 전에 동일한 [입력](../tooling/incremental-cache.md)으로 실행을 비교하고 실제 캐시 적중 여부를 확인하십시오.

### 디버그 플래그 {#debug-flags}

`--dump-smt DIR`와 `--solver-protocol`은 솔버 질의를 검사하는 데 도움이 됩니다. `--check-smt-formula FILE`은 원시 SMT 수식을 별도로 검사합니다. `--smt-proof-preference`만으로는 인증서가 생성되지 않습니다.

`--diff`로 전달한 변경 파일 목록이 해당 파일들만 검증됨을 보장하지는 않습니다. 격리가 중요할 때는 명령에 특정 경로를 직접 지정하십시오.

### 종료 코드 {#exit-codes-1}

정상적인 `verum verify FILE` 실행은 성공 시 `0`을 반환합니다. 실패한 의무와 타임아웃을 포함한 검증 오류는 `105`를 반환합니다. CLI는 `105`를 반환하기 전에 JSON을 기록할 수 있습니다. 잘못된 인자 등 다른 오류는 다른 종료 코드를 반환할 수 있습니다.

## 4. 세 가지 검증 결과 읽기 {#4-typical-invocations}

새 디렉터리에 다음 내용을 `sample.vr`로 저장하십시오. 세 함수 모두 타입 검사는 통과합니다. 첫 번째 함수만 모든 의무를 만족합니다.

```verum
@no_implicit_prelude module test.sample;
fn unchanged(x: Int) -> Int ensures result == x { x }
fn broken(x: Int) -> Int ensures result > x { x }
fn quotient(a: Int, b: Int) -> Int { a / b }
```

### 4.1 입력 검사 {#4-1-ci-fast-loop}

```bash
verum check sample.vr
```

이를 통해 검증기를 실행하기 전에 소스 오류를 먼저 잡아낼 수 있습니다.

### 4.2 변하지 않은 값 검증 {#4-2-pre-commit-full-proof}

```bash
verum verify sample.vr --function unchanged --profile-obligation --export unchanged.json
```

종료 코드 `0`과 함께 `function`이 `unchanged`, `status`가 `proved`로 설정된 결과 하나가 나올 것으로 기대할 수 있습니다. 본문은 약속된 값을 정확히 반환합니다.

### 4.3 사후 조건 검증 실패 확인 {#4-3-release-grade-certification}

```bash
verum verify sample.vr --function broken --profile-obligation --export broken.json
```

종료 코드 `105`와 `broken`에 대한 `failed` 상태가 나옵니다. 본문은 여전히 `x`를 반환합니다. `result = x`인 모든 모델은 엄격한 부등식과 모순됩니다. 솔버가 선택한 어떤 정수에 대해서도 그 관계가 모순됨을 확인할 수 있습니다.

### 4.4 본문 내 실패 찾기 {#4-4-targeted-debug}

```bash
verum verify sample.vr --function quotient --profile-obligation --export quotient.json
```

종료 코드 `105`와 `quotient`에 대한 `failed` 상태가 나옵니다. 명시적인 사후 조건이 없더라도 나눗셈은 안전해야 합니다. 모델은 `b = 0`을 제시합니다. 0이 아닌 제수(divisor)를 요구할지, 아니면 본문에서 0을 처리할지 결정하십시오.

다음 필드는 `quotient.json`의 `results[0]`에서 가져온 것입니다. 모델은 텍스트이며 형식은 달라질 수 있습니다.

```json
{
  "function": "quotient",
  "status": "failed",
  "counterexample": "Counterexample:\n  b = 0\n\nViolates: divisor is non-zero (division by zero)\n"
}
```

### 4.5 CI에서 변경 사항 검사 {#4-5-migration-audit}

원본과 조건 하나만 변경한 사본을 함께 실행하십시오. 기준선(baseline)의 성공, 변경된 선언에서의 의도된 실패, 그리고 나머지 선언들의 변함없는 결과를 요구하도록 구성합니다. 파서 오류, 타임아웃 또는 관련 없는 실패가 발생하면 이 테스트는 무효가 됩니다.

## 5. `verum analyze` — 정적 분석 모음 {#5-verum-analyze-static-analysis-suite}

`--escape`, `--context` 또는 `--refinement`를 사용하여 참조 이스케이프, 컨텍스트 사용 및 정제 커버리지를 검사합니다. 세 가지를 모두 요청하려면 `--all`을 사용하십시오.

## 6. `verum smt-stats` — 솔버 통계 {#6-verum-smt-stats-telemetry}

`verum smt-stats --json`은 기록된 솔버 통계를 읽습니다. `--reset` 전에 저장해 두십시오. 세션 요약에는 현재 조사 중인 파일 이상의 내용이 포함될 수 있습니다.

## 7. `verum smt-info` — 백엔드 진단 {#7-verum-smt-info-backend-diagnostics}

동일한 입력이 로컬과 CI에서 다른 결과를 낼 때 `verum smt-info --json`을 비교해 보십시오.

## 8. `verum audit` — 신뢰 경계 열거 {#8-verum-audit-trusted-boundary-enumeration}

`verum audit --proof-honesty`로 증명 품질을 검사하고 `--framework-axioms`로 가정을 검토하십시오. 기계 판독 가능한 감사 출력을 원하면 `--format json`을 선택합니다.

## 9. 설정 파일 레퍼런스 {#9-configuration-file-reference}

프로젝트의 `verum.toml`에서 기본 예산을 설정하고, 필요에 따라 이름 있는 프로파일에서 이를 재정의하십시오.

```toml
[verify]
total_budget = "5m"

[verify.profiles.release]
total_budget = "30m"
```

이 프로젝트 프로파일은 `verum verify --verify-profile release`로 선택합니다. 명시적으로 지정한 `--budget`이 우선합니다.

## 10. 상호운용성 {#10-interoperability}

### 10.1 종료 코드 계약 {#10-1-exit-code-contract}

CI에서는 프로세스 종료 코드를 먼저 확인한 다음, `results[].function`으로 각 예상 선언을 매칭하십시오. `status`를 확인하고 `diagnostic`이 있으면 이를 검사합니다. 누락되거나 중복된 결과는 거부하십시오.

`proved`와 `tactic_checked`는 별도로 집계하십시오. `no_obligations`는 증명할 것이 없었음을 의미합니다. `assumed`, `admitted`, `skipped`, `timeout`은 완료된 증명을 입증할 수 없습니다.

정리는 `function` 필드에 `theorem workspace_window_fits`처럼 나타날 수 있습니다. 이름을 매칭할 때는 접두사를 유지하십시오. 부정 테스트(negative test)의 경우 `counterexample`에 예상된 반례 증거가 포함되어 있는지도 확인하십시오.

`failed` 합계에는 세 가지 결과가 포함됩니다. 각 선언마다 `results[].status`를 확인하십시오. `failed` 행에는 반례가 포함될 수 있습니다. `interrupted` 검사는 조기에 중단된 것이며, `inconclusive` 검사는 명제를 결정하지 못한 것입니다. 두 경우 모두 미결(open) 상태로 남습니다.

### 10.2 일치하는 JSON 형식 읽기 {#10-2-json-schema-stability}

`verify FILE --export PATH`는 `results`와 집계 카운트를 생성합니다. `verify --ladder --ladder-format json`은 `theorems`와 `totals`를 생성합니다. `audit --format json`은 자체 형식을 갖습니다. `verum verify`에는 일반 `--json` 플래그가 없습니다.

### 10.3 LSP와 Studio {#10-3-lsp}

`--lsp-mode` 또는 `VERUM_LSP_MODE`를 지정하면 진단이 한 줄에 한 건씩 JSON으로 출력됩니다. `--export`와 일반 종료 코드도 그대로 적용됩니다. 프로젝트 검사에서 비교 없이 `--mode runtime`만 사용하면 CLI는 일반 텍스트를 출력하고 `--budget`과 `--export`를 무시합니다.

[Studio](../tooling/studio.md)는 개별 증명 검사에 `verum-source-replay`를 사용합니다. 별도의 CLI 보고서와 함께 선택한 선언과 프로파일을 기록해 두십시오.

## 11. 문제 해결 요약표 {#11-troubleshooting-quick-table}

| 증상 | 조치 |
| --- | --- |
| 보고서 없음 | 대상 디렉터리, 소스 진단 및 LSP 모드를 확인하십시오. |
| 예상치 못한 성공 | 선언 이름을 확인하고 `no_obligations` 또는 빈 결과 집합 여부를 살펴보십시오. |
| 느린 검증 | `--profile-obligation`을 사용하여 솔버 시간과 분석 및 준비 시간을 분리하십시오. |
| 인증서 누락 | 요청한 형식과 `106`에 대한 진단 메시지를 확인하십시오. |

## 12. 참고 항목 {#12-see-also}

- [점진적 검증](./gradual-verification.md)
- [신뢰 커널](./trusted-kernel.md)
- [SMT 라우팅](./smt-routing.md)
- [반례](./counterexamples.md)
- [도구 → CLI](../tooling/cli.md)
