---
sidebar_position: 1
title: CLI
description: "Verum 문서: CLI."
locale: "ko"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/ko/docs/tooling/cli"
---

# `verum` — 명령줄 인터페이스 {#verum-command-line-interface}

`verum` 바이너리는 컴파일러, 인터프리터, 링커, 패키지 관리자, LSP 서버, 포매터를 하나의 실행 파일에 담은 독립형 도구입니다. 다음 하위 명령을 제공합니다.

## 빠른 시작 — 작업별 명령어 {#task-to-command}

| 목표 | 명령어 |
|---|---|
| 새 프로젝트 생성 | `verum new my_app` (또는 `--template cli-app` / `web-api` / `library`) |
| 단일 `.vr` 파일 빠르게 실행 (Tier 0 인터프리터) | `verum run --interp src/main.vr` |
| 바이너리 빌드 없이 타입 검사 | `verum check` |
| SMT로 정제 타입 및 계약 해소 | `verum verify` (기본값 `--mode proof`) |
| `tests/` 아래 단위 및 속성 테스트 실행 | `verum test` (또는 `verum test --interp --filter <substr>`) |
| 최적화된 네이티브 AOT 바이너리 빌드 (Tier 1) | `verum build --release` |
| CI에서 코드 포맷 및 린트 검사 | `verum fmt --check && verum lint --deny-warnings` |
| 시각적 Studio IDE 실행 | `verum studio` |

### 실행 가능한 CLI 대상 {#runnable-cli-target}

이 파일을 `src/main.vr`로 저장하거나 `verum run --interp`에 직접 전달하여 `verum check`, `verum run --interp`, `verum build`, `verum test`를 스모크 테스트하십시오:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## 프로젝트 수명 주기 {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## 빌드, 실행, 테스트 {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr`은 기본적으로 인터프리터를 사용합니다. `verum run`이나 `verum run ./my-project`로 프로젝트를 실행할 때는 매니페스트의 `[codegen].tier`를 따르며, 기본값은 `"aot"`입니다. 백엔드를 명시적으로 선택하려면 `--interp` 또는 `--aot`를 전달합니다. `--tier interpret`와 `--tier aot`는 동일한 이름 지정 선택자입니다. `--release`는 선택한 백엔드를 재정의하지 않고 빌드 설정만 변경합니다. 우선순위와 구성에 대한 자세한 내용은 [실행 모드](/ko/docs/architecture/runtime-tiers#selecting-the-execution-mode)를 참조하십시오.

인터프리터로 실행할 파일을 명시적으로 지정하면 컴파일러가 캐시된 바이트코드를 재사용할 때도 해당 파일 자체의 진입점을 선택합니다. 프로젝트 내 여러 모듈이 `main`을 선언하는 경우 실행할 `main`이 포함된 파일을 지정하십시오. 자세한 내용은 [진입점](/ko/docs/getting-started/project-structure#entry-points)을 참조하십시오.

### 스크립트 호출 {#script-invocation}

**단일 파일 스크립트**는 `#!` 셔뱅(shebang) 줄 또는 인라인 `// /// script` 메타데이터 블록을 사용하여 감싸는 `fn main()` 없이 최상위 문장을 실행할 수 있습니다. 하위 명령이 없는 `verum file.vr` 단독 호출과 `./file.vr` 직접 실행은 바이트 0 위치에 `#!` 셔뱅이 필요하며, 기본적으로 인터프리터를 사용합니다. 스크립트를 네이티브 코드로 컴파일하려면 `verum run --aot file.vr`을 사용하거나 `// /// script` 프론트매터에 `[profile] tier = 1`을 설정하십시오. 이 경우에도 스크립트 헤더가 스크립트 파싱을 활성화합니다. 간단한 한 줄 실행과 셸 파이프라인에는 `verum -e '<code_or_expr>'`를 사용하거나 표준 입력을 `verum -`로 파이프하십시오.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # OS 수준 셔뱅 실행 (먼저 chmod +x 필요)
$ verum hello.vr                # `run` 없는 단독 호출 (#! 필요)
$ verum -e '21 * 2'             # 인라인 표현식 (42 자동 출력)
$ echo 'print(42);' | verum -   # 표준 입력에서 스크립트 실행
```

셔뱅이 없는 `.vr` 파일은 반드시 명시적인 `verum run` 형식을 사용해야 합니다. 셔뱅 없이 단독 단축 형식을 사용하면 `verum run` 사용을 안내하는 실행 가능한 권고 메시지가 표시됩니다. 전체 계약, 프론트매터 스키마, 종료 코드 전파는 **[시작하기 → 스크립트 모드](/ko/docs/getting-started/script-mode)**에서 확인할 수 있습니다.

#### 권한 플래그 {#permission-flags}

스크립트에 권한 플래그를 설정하려면 명시적인 `verum run` 형식을 사용하십시오. 이 플래그들은 프론트매터 선언을 보강합니다.

```bash
verum run --allow=<scope>[=<target>] script.vr  # 단일 권한 부여 추가
verum run --allow-all script.vr               # 전체 권한 집합 부여
verum run --deny-all script.vr                # 빈 권한 집합 적용
```

`--allow`는 반복 지정할 수 있습니다. 예를 들어 `--allow=net=api.example.com:443 --allow=fs:read=./data`는 두 권한을 모두 설정합니다. `--allow-all`과 `--deny-all`은 상호 배타적이며 반복 지정된 `--allow` 플래그를 재정의합니다.

`verum script.vr ...` 단독 호출에서 파일 뒤에 오는 인수는 스크립트로 전달됩니다. 실행기 플래그를 설정할 때는 `verum run`을 사용하십시오.

명시적인 권한 플래그는 프론트매터가 없어도 정책을 적용합니다. 명시적인 빈 권한 배열과 `--deny-all`은 강제된 빈 권한을 선택하며, 선언과 플래그를 모두 생략하면 기존의 무제한 실행 방식을 유지합니다. 권한 모드와 부여된 권한은 VBC(Verum 바이트코드)와 AOT 캐시 식별자에 반영됩니다.

파일시스템의 `fs:read`와 `fs:write` 권한은 어휘적 경로 정규화(lexical path normalization)와 함께 별도로 강제됩니다. `env` 권한은 읽기, 쓰기 및 `env.vars()` 열거를 제어하며, `net` 권한은 `*.domain` 와일드카드 하위 도메인을 지원합니다. 런타임 경계 테이블 외부의 미분류 원시 FFI 심볼은 여전히 FFI 게이트를 우회하며, 이러한 런타임 제어는 신뢰할 수 없는 코드에 대한 OS 수준 격리를 대체하지 않습니다. [스크립트 권한 및 강제 한계](/ko/docs/getting-started/script-mode#enforcement-limits)를 참조하십시오.

`verum test`와 `verum bench`는 개발자를 위한 테스트 인터페이스를 구성하며, 통합 축소(shrinking)를 지원하는 속성 기반 테스트, 매개변수화 테스트, 결정론적 시드 리플레이, CI 출력 형식(JUnit / TAP / SARIF), Criterion 스타일의 시간 예산 벤치마크를 제공합니다. 전체 가이드는 **[도구 → 테스트](/ko/docs/tooling/testing)**에서, PBT 심층 가이드는 **[도구 → 속성 테스트](/ko/docs/tooling/property-testing)**에서 확인할 수 있습니다.

## 표준 라이브러리 컴파일 {#standard-library-compilation}

개발 중에 개별 모듈을 검사하려면 정규화된 파일-모듈 이름을 전달하십시오. 컴파일러는 대상으로 선택된 전체 소스 트리를 기준으로 임포트를 해석하고 지정된 모듈의 본문을 타입 검사합니다.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

기본적으로 검사는 호스트 플랫폼을 사용합니다. 다른 플랫폼용 `@cfg`로 활성화되는 선언과 함수 본문을 선택하려면 `--target`을 사용하십시오. 예를 들어 macOS에서 Linux 소스를 검사할 수 있습니다.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

대상에 의해 제외된 모듈은 검사에 실패합니다. 소스 검사는 아카이브를 게시하거나 대상 코드를 실행하지 않습니다.

모든 모듈을 검사하고 아카이브와 해당 메타데이터를 생성하려면 전체 빌드를 실행하십시오.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N`은 독립적인 소스 수락(source-admission) 워커 수를 제한합니다. 순차 수락을 위해서는 `1`을 사용하고, 옵션을 생략하면 컴파일러의 가용 병렬성 기본값을 사용합니다. 0이나 정수가 아닌 값은 거부됩니다. 워커 예산이 모든 컴파일 단계를 병렬화하는 것은 아닙니다. 각 워커는 자체 추론 상태를 소유하며, 선언은 불변 프로젝트 스냅샷을 통해 공유됩니다. 소스 진단은 원래 순서를 유지하며 선택된 소스 트리의 파일을 가리킵니다. 한 메서드가 실패하더라도 컴파일러는 동일한 구현 내의 다른 활성 메서드를 계속 검사합니다. 각 진단은 오류를 유발한 메서드를 가리킵니다.

여러 모듈이 동일한 관련 소스 범위를 보고할 때, 실패 요약에는 해당 파일, 줄, 사용 가능한 경우 진단 코드, 그리고 영향을 받은 모듈 수가 나열됩니다. 예를 들어 여러 필드 접근 오류가 동일한 가시성 선언으로 이어질 수 있습니다. 각 개별 오류는 여전히 컴파일러가 거부한 사용 위치를 식별합니다.

소스 수락이 하나라도 실패하면 아카이브 게시가 차단됩니다. 성공적인 프로덕션 호출은 아카이브, 타입 메타데이터, 심볼 그래프 및 검증 영수증을 기록합니다. `--target`을 지정한 경우 아카이브 생성기의 빌드 대상과 일치해야 합니다.

`Modules with unavailable operations`는 컴파일러가 사용할 수 없는 내장 연산(intrinsic)이나 메타 함수를 발견한 고유 소스 모듈 수를 집계합니다. 하나의 아카이브 멤버에는 여러 소스 모듈이 포함될 수 있습니다. 빌드는 이 개수가 0이 아니더라도 아카이브를 게시할 수 있습니다. 보고된 연산에 도달하면 패닉이 발생합니다.

`--verbose`를 지정하면 `verum stdlib precompile`은 게시 후 표준 오류에 보고 줄을 출력합니다. 뒤따르는 공백을 포함한 접두사 `[stdlib-unavailable] `를 제거하고 나머지 줄을 JSON으로 파싱하십시오. `affected_modules` 필드는 위에서 설명한 개수를 제공합니다. `operations`의 각 항목은 소스 `module`, 소스 파일 내 0 기반 바이트 `offset`, 감싸고 있는 `function`(또는 `<top-level>`), 그리고 `operation`을 식별합니다. 빈 배열은 컴파일러가 이번 빌드에서 그러한 위치를 찾지 못했음을 의미합니다. 프로젝트가 사용하는 코드 경로를 확인하려면 프로젝트를 실행하십시오.

Rust 도구 체인을 빌드할 때 자동 표준 라이브러리 컴파일을 제어하려면 `VERUM_PRECOMPILE_THREADS`를 동일한 양의 워커 수로 설정하십시오. 이 스케줄링 설정은 오래된 아카이브를 유효하게 만들거나 의미 검사를 비활성화하지 않습니다.

## 아키텍처 질의 및 티어 동등성 {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # 이 코드는 무엇을 할 수 있는가?
verum diff-tiers FILE [--json]        # 두 티어가 이에 대해 동일한 결과를 내는가?
```

**`verum arch query`**는 ATS-V-2의 추론 우선(inference-first) 규율이 다루는 기계 판독용 질문에 답합니다. 즉, 모듈의 *추론된* 역량(capability) 표면(행 다형성으로 풀이되며 전이적임 — 헬퍼의 `Network`가 호출 그래프를 통해 모듈 표면에 도달하고, 마운트된 피호출자도 모듈 경계를 넘어 해석됨), 선언된 경우 `@arch_module` *핀(pin)*, 그리고 둘 사이의 양방향 판정인 **권한 상승(escalations)**(코드가 핀을 초과함)과 **미사용 권한(dead rights)**(핀으로 고정되었으나 실행되지 않음)을 보고합니다. 함수별 요약에는 열린 행 변수(이름이 지정된 역량 보유 매개변수)가 포함되며, 해석되지 않은 로컬 호출은 *추측하지 않고 그대로 노출*됩니다. `--json`은 코딩 에이전트가 ask → patch → diff 주기에서 소비하는 추가 전용(append-only) 기계 스키마를 출력합니다. 모든 원자는 출처 정보(`computed`, 또는 extern 핀과 프로토콜 `@max_shape` 선언의 인용 출처)를 포함합니다.

**`verum diff-tiers`**는 프로그램을 두 번 실행합니다. 동일한 입력을 사용하고 각 실행의 쓰기 작업을 분리하세요. 두 실행 경로를 모두 확인했고 두 프로세스의 종료 코드가 모두 `0`이며 `stdout`이 바이트 단위로 같을 때만 `identical`로 판정합니다. 그 외에는 `DIVERGENT`로 판정하고 종료 코드 `3`을 반환합니다. `--json` 보고서의 `reason`에는 이유가, 각 실행의 `route`에는 실제 실행 경로가 표시됩니다. 출력이 다르면 처음 차이가 난 줄 번호와 바이트 오프셋도 확인할 수 있습니다.

## 바이너리 shape 매니페스트 {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # 이 바이너리는 무엇을 수행한다고 주장하는가?
```

모든 AOT 바이너리는 **shape 매니페스트**를 내장합니다. 이는 스키마 버전, 빌드 도구 체인, 그리고 컴파일러가 판정한 프로그램의 역량 표면(고정된 값과 추론된 값)을 담은 매직 태그 기반 JSON 블록입니다. `verum inspect`는 어디서든 **컴파일러 없이** 모든 Verum 바이너리에서 이를 다시 읽어 들이므로, 배포된 아티팩트가 빌드 후 수년이 지난 뒤에도 "무엇을 할 수 있는가?"에 답할 수 있습니다. Verum 바이너리가 아닌 경우 추측하지 않고 진단과 함께 거부(종료 코드 1)합니다.

## 검증 및 분석 {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint`는 협력하는 두 개의 엔진을 실행합니다. 하나는 빠른 텍스트 스캔 경로(20개 규칙 — Rust식 관용구, 누락된 컨텍스트 선언, CBGR 핫 경로 등)이고, 다른 하나는 AST 기반 경로(정제 타입 및 구조적 근거가 필요한 기타 Verum 고유 규칙)입니다. 내장 규칙 집합은 **[참조 → 린트 규칙](/ko/docs/reference/lint-rules)**에서, 설계는 **[아키텍처 → 린트 엔진](/ko/docs/architecture/lint-engine)**에서, pre-commit / CI / 마이그레이션 레시피는 **[쿡북 → 린터 레시피](/ko/docs/cookbook/linter-recipes)**에서 확인할 수 있습니다.

검증 모드는 **[검증 → 점진적 검증](/ko/docs/verification/gradual-verification)**에 문서화된 전략에 매핑됩니다.

### 감사 하위 명령 — `verum audit` {#audit-subcommands}

`verum audit`는 프로젝트 전반의 신뢰 경계(trust-boundary) 도구입니다.
9개 밴드로 구성된 **52개의 게이트**(51개의 개별 게이트 + `--bundle` 집계기)와
게이트 수정자(`--no-coord`, `--docker`, `--backend`, `--strict`)를 제공합니다. 각 게이트는 사람이 읽을 수 있는 출력과 구조화된 JSON 출력(`target/audit-reports/*.json` 아래)을 모두 생성하며, JSON은 보관용으로 `schema_version`이 고정되어 있습니다. 술어 수준의 정형화는 [검증 → 건전성 게이트](../verification/soundness-gates.md)를, 워크플로는 [ATS-V → 감사 프로토콜](../architecture-types/audit-protocol.md)을 참조하십시오.

#### 커널 건전성 밴드 (13개 게이트) {#kernel-soundness-band-13-gates}

| 플래그 | 검증 항목 |
|---|---|
| `--kernel-rules` | 신뢰 기반(trusted-base) 추론 규칙 목록 (인용이 포함된 규칙당 한 행) |
| `--kernel-recheck` | 프로젝트의 모든 정리를 신뢰 기반에 대해 재검사 |
| `--kernel-soundness` | 추상 규칙 목록을 검사하고 Lean 및 Coq 스키마 파일을 출력합니다. 보고서에는 지원되지 않는 연산과 누락된 모델 판정이 나열됩니다. 외부 도구 실행과 Rust 대응 관계는 별도의 근거를 가집니다. |
| `--trust-extension-report` | 각 규칙의 스키마 상태, 미검증 프레임워크 참조, 명시적 허용, 실행 가능한 거부 또는 누락된 모델 판정을 나열합니다. [프레임워크 공리](/ko/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | 각 내보내기 결과에 대해 Lean, Coq, Isabelle을 실행합니다. Lean과 Coq는 지원되는 규칙 스키마를 검사합니다. Isabelle은 구조적 단편을 다룹니다. `SchemaElaborated` 결과는 도구가 생성된 스키마를 수락했음을 의미합니다. `--backend`는 증명기를 선택하며, `--strict`는 선택한 각 증명기가 사용 가능해야 함을 요구합니다. [외부 증명기 검증](/ko/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | 표준 인증서 배터리를 Rust와 Lean 실행 파일로 실행하고 각 입력에 대한 수락/거부 결정을 비교합니다. [차분 Lean 검사기](/ko/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | 파일시스템 대비 kernel_v0 Verum 자체 호스팅 매니페스트 |
| `--kernel-intrinsics` | 커널 내장 연산 레지스트리 — 모든 `kernel_*` 디스패치 항목 |
| `--kernel-discharged-axioms` | 내장 연산 근거 목록; `structural_only`, 증명 해소 0건, 미검증 의무가 남으면 0이 아닌 종료 코드 |
| `--differential-kernel` | 표준 24개 인증서 배터리에 대한 N-방향 합의 게이트입니다. 기본 커널 레지스트리 — Slot A(양방향 + WHNF), Slot B(클로저와 레벨 인덱스 인용을 사용한 평가에 의한 정규화, NbE), Slot C(매니페스트 기반 메타 건전성 검증기) — 를 통해 모든 인증서를 실행하고 만장일치 수락/거부를 단언합니다. `--differential-lean-checker`와 상호 보완적입니다. 전자가 신뢰 기반 커널을 언어 간 독립적인 Lean 재구현과 비교한다면, 이 게이트는 동일 프로세스 내에서 구조적으로 구별되는 세 알고리즘을 같은 배터리에 대해 비교합니다. [3-커널 차분 검증](/ko/docs/architecture/three-kernel-differential)을 참조하십시오. |
| `--differential-kernel-fuzz` | 표준 배터리 시드 명단에 대한 속성 기반 변이 퍼징입니다. 각 반복에서 시드를 선택하고, 11개 변이 문법(유니버스 리프트, 부분항 교환, 바인더 도메인 재작성, 적용 주입, 자유 변수 치환)에서 길이 1–3의 변이 체인을 샘플링해 적용한 뒤 기본 커널 레지스트리(Slot A / B / C)로 변이체를 실행합니다. 불일치는 탐욕적 1-원소 제거(greedy 1-element-removal)를 통해 최소 실패 사례로 자동 축소됩니다. 감사 보고서에는 게이트 통과 시 샘플링 편향을 관찰할 수 있도록 변이별 적중 수 + 시드별 적중 수 + 체인 길이 분포가 포함됩니다. [속성 퍼징](/ko/docs/architecture/property-fuzz)을 참조하십시오. |
| `--reflection-tower` | 선언된 풋프린트 및 유한 반영 샘플; 정리 증명이 아닌 구조적 진단 |
| `--codegen-attestation` | 패스별 코드 생성 커널 해소 상태 |

#### ATS-V (아키텍처 타입) 밴드 (6개 게이트) {#ats-v-architectural-types-band-6-gates}

| 플래그 | 검증 항목 |
|---|---|
| `--arch-discharges` | 46개 패턴의 안티패턴 카탈로그 (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | 어노테이션 밀도 + 누락된 Shape 보고서 |
| `--arch-corpus` | 어노테이션된 cog의 수명 주기(Lifecycle)별 목록 |
| `--counterfactual` | Shape에 대한 비파괴적 시나리오 배터리 |
| `--adjunctions` | 아키텍처 수반(adjunction) 탐지 (4개 표준 쌍) |
| `--yoneda` | ATS-V 명세 §20.7에 따른 Yoneda 동치 검사기 |

#### 프레임워크 + 인용 밴드 (10개 게이트) {#framework-citation-band-10-gates}

| 플래그 | 검증 항목 |
|---|---|
| `--framework-axioms` | 그룹화된 모든 `@framework(name, "citation")` 마커 |
| `--framework-conflicts` | 알려진 비호환 프레임워크 쌍 |
| `--framework-soundness` | 공리별 K-FwAx 분류 (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | cog별 기반(Foundation) 목록 |
| `--accessibility` | `@accessibility(λ)`가 없는 enact / EpsilonOf |
| `--soundness-iou` | 미해결 규칙을 범주별로 나열하여 명시적 허용, 미검증 참조, 지원되지 않는 연산, 모델 외부의 네이티브 검사를 구분 |
| `--dependent-theorems <axiom>` | 하위 영향 분석을 위한 apply-graph 탐색기 |
| `--apply-graph` | 의존성 해석 및 미검증 정리 목록; 해석 자체가 적용을 증명하지는 않음 |
| `--bridge-discharge` | 증명 본문의 `apply kernel_*_strict(args)` 호출을 순회하고 `verum_kernel::dispatch_intrinsic`을 통해 리터럴 인자 호출을 재실행 |
| `--bridge-admits` | bridge-marker 허용(admit) 항목 + 인용 IOU |

#### 위생 + 일관성 밴드 (7개 게이트) {#hygiene-coherence-band-7-gates}

| 플래그 | 검증 항목 |
|---|---|
| `--hygiene` | 자기 참조 표면 형식 분류 (인수분해 보고서) |
| `--hygiene-strict` | 자유 함수에서 원시 `self` 거부 (CI 게이트) |
| `--coord` | 정리별 `(Framework, ν, τ)` MSFS 좌표 (의존성 감사를 건너뛰는 coord 전용 모드) |
| `--coord-consistency` | 정리별 인용 좌표 상한(supremum) 게이트 |
| `--coherent` | 정리별 `@verify(coherent*)` α-인증서 ⟺ ε-인증서 상태 |
| `--epsilon` | ε-기본 연산별로 그룹화된 모든 `@enact(epsilon = …)` 마커 |
| `--proof-honesty` | 정리별 증명 본문 형태 분류 |

#### 교차 형식 + 내보내기 밴드 (3개 게이트) {#cross-format-export-band-3-gates}

| 플래그 | 검증 항목 |
|---|---|
| `--round-trip` | 정리별 108.T 왕복 상태 (`Decidable` / `SemiDecidable` / `Undecidable`) |
| `--cross-format` | 교차 형식 커버리지 행렬 (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | OWL 2 하위 클래스 폐포 + 순환 / 서로소(disjointness) 위반 |

#### 기계화 + 커버리지 밴드 (6개 게이트) {#mechanisation-coverage-band-6-gates}

| 플래그 | 검증 항목 |
|---|---|
| `--htt-roadmap` | Lurie HTT 기계화 커버리지 상태 |
| `--ar-roadmap` | Adámek-Rosický 기계화 커버리지 상태 |
| `--manifest-coverage` | 모든 `verum.toml` 매니페스트 필드를 감사하고 컴파일러 연결 상태(`load-bearing` / `partial` / `forward-looking`)를 보고 |
| `--mls-coverage` | `.vr` 소스 전반의 다중 수준 보안(MLS) 커버리지 감사 (`@declassify` 경계, 기밀 등급이 지정된 함수 및 매개변수, 싱크 컨텍스트 소비자) |
| `--verify-ladder` | cog별 검증 전략 래더(ladder) 열거 |
| `--ladder-monotonicity` | 검증 래더의 ν-서수 단조성(monotonicity) 검사 |

#### 도구 밴드 (2개 게이트) {#tooling-band-2-gates}

| 플래그 | 검증 항목 |
|---|---|
| `--proof-term-library` | 표준 증명항(proof-term) 예제 목록 |
| `--signatures` | 교차 형식 왕복 서명 감사 |

#### 게이트 수정자 플래그 {#gate-modifier-flags}

이 플래그들은 독립적인 감사 게이트가 아니라 특정 감사 모드의 동작을 수정합니다:

| 플래그 | 수정 대상 | 동작 |
|---|---|---|
| `--no-coord` | 기본 `verum audit` | 기본 `verum audit`가 의존성 감사와 함께 기본적으로 실행하는 정리별 coord 패스를 건너뜀. 특정 감사 게이트 플래그가 지정되면 무시됨. |
| `--docker` | `--cross-format-roundtrip` | 호스트 `PATH` 바이너리 대신 컨테이너 이미지 내부에서 외부 증명 도구를 실행 (`VERUM_FOREIGN_TOOL_BACKEND=docker`와 동일). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | 호출할 증명기 백엔드 선택 (반복 지정 가능, 기본값 `all`). |
| `--strict` | `--external-prover-replay` | 치명적 오류뿐만 아니라 증명기를 사용할 수 없는 경우에도 게이트를 실패 처리. |

#### 사전 컴파일된 표준 라이브러리 + 레지스트리 밴드 (4개 게이트) {#precompiled-stdlib-registry-band-4-gates}

| 플래그 | 검증 항목 |
|---|---|
| `--stdlib-layers` | 내장 표준 라이브러리 아카이브에 대한 런타임 / 증명 / 메타 계층 분류 |
| `--proof-archive` | 내장 아카이브의 `theorems` 테이블을 디코딩하고 각 해소 영수증을 재검사 |
| `--cross-format-roundtrip` | 정리별 Coq / Lean 4 내보내기 및 외부 도구 왕복 검사 |
| `--attribute-registry` | 컴파일러가 인식하는 모든 속성을 대상 및 항수(arity)와 함께 내보내기 |

#### 도메인 특화 디스패처 밴드 {#domain-specific-dispatcher-band}

특수 디스패처는 새로운 FFI 표면 없이 기존 역량 라우터 인프라를 통해 특정 술어 형태를 라우팅하고, 검증 판정에 매핑되는 구조화된 결과를 생성합니다. 이 디스패처들은 별도의 `verum audit` CLI 플래그 뒤에 숨겨져 있지 않고 자동으로 실행됩니다(`verum audit`에는 `--count-o-dispatch` 옵션이 없습니다).

| 디스패처 | 라우팅 대상 |
|---|---|
| `verum_smt::count_o_dispatch` | 정제 경계 컨텍스트 내의 OWL 2 `count_o_unbounded` 술어 → SMT 유한 모델 탐색([검증 → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity) 참조). |

#### 집계기 (1개 게이트) {#aggregator-1-gate}

| 플래그 | 검증 항목 |
|---|---|
| `--bundle` | 구성된 감사들을 집계합니다. 요약은 모든 말뭉치 정리의 인증서가 아닙니다. |

`--format plain`(기본값)은 사람이 읽을 수 있는 출력을 생성합니다. `--format json`은 CI 대시보드와 `audit-reports/*.json` 보관에 적합한 안정적인 기계 파싱용 스키마를 출력합니다. 각 하위 명령은 개별적으로 전달할 수 있으며(예: `verum audit --framework-axioms`), 실제로 포함된 게이트는 번들 보고서를 확인하십시오.

내장 연산(intrinsic), 반영(reflection), 적용 그래프(apply-graph) 증명 게이트는 구조적 근거를 증명 상태와 분리해 보고합니다. 미검증 의무가 남아 있으면 0이 아닌 종료 코드를 반환합니다. 긍정적 진단이나 서지 항목 자체는 네이티브 증명항을 제공하지 않습니다. [증명 정직성 감사](../verification/proof-honesty.md)를 참조하십시오.

### 검증 프로파일링 및 예산 — `verum verify` {#verification-profiling--budgets}

기본값은 `--mode proof`입니다. 해당 전략을 선택하려면 `thorough` 또는 `certified`를 사용하십시오. 단일 파일의 경우 `compare`, `cubical`, `dependent`도 증명 경로를 선택합니다. 프로젝트의 `runtime` 모드는 계약을 증명하지 않고 검사만 실행합니다. 파일 보고서와 종료 코드는 [검증 워크플로](../verification/cli-workflow.md)를 참조하십시오.

| 플래그 | 용도 |
|---|---|
| `--profile` | 분석, 증명 준비, 검증에 각각 소요된 시간을 표시합니다. |
| `--profile-obligation` | `--profile`을 활성화하고 실패한 시도를 포함해 가장 느린 검사 최대 10개를 나열합니다. |
| `--budget DURATION` | 프로젝트 시간 예산(`120s`, `2m`, `1h` 또는 초 단위 숫자)을 설정합니다. `FILE`과 함께 지정하면 CLI가 경고를 출력하고 예산을 무시합니다. 프로젝트 검사에서 비교 없이 `--mode runtime`만 사용하면 CLI는 일반 텍스트를 출력하고 `--budget`과 `--export`를 무시합니다. |
| `--export PATH` | `--profile`을 활성화하고 JSON 보고서를 저장합니다. 단일 파일의 경우 `verum verify src/main.vr --export report.json`을 사용하십시오. 프로젝트 보고서는 각 파일의 결과를 `files[].status`에 기록합니다. 증명 전략은 보통 `mode`에 기록하지만, `mode`가 `compare`이면 `comparison_strategy`에 기록합니다. |
| `--distributed-cache URL` | S3 / Redis 공유 증명 캐시(예: `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | 프로젝트에서 `verum.toml`의 `[verify.profiles]`에 정의된 프로파일을 선택합니다. |
| `--diff GIT_REF` | `--diff`에서 얻은 변경 파일 목록이 해당 파일들만 검증된다는 것을 보장하지는 않습니다. 격리가 중요할 때는 명령에 특정 경로를 지정하십시오. |
| `--dump-smt DIR` | 모든 SMT-LIB 질의를 `DIR/<function>-<idx>.smt2`에 덤프합니다. |
| `--check-smt-formula FILE` | 원시 `.smt2` 파일을 구성된 솔버로 디스패치하고 `sat/unsat/unknown`을 출력합니다. `FILE` 인수는 무시합니다. |
| `--solver-protocol` | `[→]` / `[←]` 접두사와 함께 모든 솔버 송수신 내용을 표준 오류에 기록합니다. |
| `--lsp-mode` | `--lsp-mode` 또는 `VERUM_LSP_MODE`를 지정하면 진단이 한 줄에 한 건씩 JSON으로 출력됩니다. `--export`와 일반 종료 코드도 그대로 적용됩니다. |
| `--interactive-tactic` | `--interactive`와 동일한 프로젝트 세션을 엽니다. `FILE`은 생략하십시오. |
| `--smt-proof-preference FORMAT` | 선택한 형식(기본값 `verum-native`, 또는 `canonical`, `alethe`)을 검증합니다. 인증서를 기록하지는 않습니다. |
| `--closure-cache` | 프로젝트 모드에서 `--closure-cache`는 정리 캐싱을 요청합니다. `--closure-cache-root PATH`는 디렉터리를 선택하면서 동시에 캐싱을 요청합니다. 속도 향상을 재사용의 결과로 판단하기 전에 동일한 [입력](../tooling/incremental-cache.md)으로 실행을 비교하고 실제 캐시 적중 여부를 확인하십시오. |
| `--closure-cache-root PATH` | 프로젝트의 정리 캐시 디렉터리를 지정하며 `--closure-cache`를 암시적으로 활성화합니다. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder)는 프로젝트 디스패처를 별도로 실행합니다. `theorems[].verdict`를 읽으십시오. `open`과 `timeout`은 실행을 실패 처리합니다. `dispatch_pending`은 `thorough`와 `certified`에서는 실패로 처리되고 그 외에는 권고로 처리됩니다. 오직 `closed`만 디스패처가 의무를 닫았음을 의미합니다. 선언된 전략에 `thorough` 또는 `certified`가 하나라도 있으면 대기 중인 정리를 `pending_strict`에 한 번만 집계합니다. `totals`의 `dispatch_pending`에는 `pending_strict`가 포함됩니다. `hard_failures`가 양수이면 종료 코드는 `105`입니다. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | `--ladder`의 출력 형식입니다. JSON은 CI / IDE 소비에 적합합니다. |

`[verify]`의 매니페스트 대응 항목은 `total_budget`, `slow_threshold`, `distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`, `profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`입니다. CLI 플래그는 항상 매니페스트 설정보다 우선합니다.

## 전술 카탈로그 {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

표준 15개 조합기 카탈로그와 12개 대수적 법칙을 노출합니다. IDE 자동 완성, 문서 생성기, CI 형태 고정(shape-pinning)에 사용됩니다. 전체 가이드는 **[도구 → 전술 카탈로그](/ko/docs/tooling/tactic-catalogue)**를 참조하십시오.

## 증명 초안 작성 {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

초점이 맞춰진 증명 상태에 대해 순위가 매겨진 다음 단계 전술 제안을 제공합니다. LSP / REPL 호버 패널을 구동합니다. 전체 가이드는 **[도구 → 증명 초안 작성](/ko/docs/tooling/proof-drafting)**을 참조하십시오.

## 증명 복구 {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

여기서 `<K>`는 `refine-depth`, `positivity`, `universe`, `fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`, `apply-mismatch`, `tactic-open` 중 하나입니다.

타입화된 증명 및 커널 실패를 위한 구조화된 복구 제안 엔진입니다. 전체 가이드는 **[도구 → 증명 복구](/ko/docs/tooling/proof-repair)**를 참조하십시오.

## 폐포 해시 증분 캐시 {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

정리별 폐포 해시 캐시(`target/.verum_cache/closure-hashes/`)를 위한 검사 및 제어 인터페이스입니다. `verum verify --closure-cache` 플래그가 프로덕션용 읽기/쓰기 경로이며, 이 하위 명령은 임시 점검과 CI 스크립트용입니다. 전체 가이드는 **[도구 → 증분 캐시](/ko/docs/tooling/incremental-cache)**를 참조하십시오.

## 외부 시스템 정리 임포트 {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Coq / Lean 4 / Mizar / Isabelle 소스 파일을 읽어 임포트된 정리마다 `proof by axiom;`으로 허용(admit)된 선언 하나를 갖는 Verum `.vr` 스켈레톤을 생성하며, `@framework(<system>, "<source>:<line>")`를 통해 원본 출처를 연결합니다. 현재 `verum export`는 외부 증명 대상(`coq`, `lean`, `dedukti`, `agda`, `metamath`)을 거부하므로, 전체 워크플로와 `axiom` 스켈레톤 주의 사항은 **[도구 → 외부 시스템 임포트](/ko/docs/tooling/foreign-import)**를 참조하십시오.

## LLM 전술 프로토콜 {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

LCF 스타일의 실패 시 닫힘(fail-closed) LLM 증명 제안기입니다. LLM은 초점이 맞춰진 목표에 대해 전술 시퀀스를 제안할 수 있지만, 커널이 커밋하기 전에 모든 단계를 재검사하며 하나라도 거부되면 제안을 폐기합니다. 모든 호출은 모델 ID + 프롬프트 해시 + 완성(completion) 해시를 키로 하는 추가 전용 감사 추적 로그에 기록되므로 로그로부터 증명을 재현할 수 있습니다. 전체 가이드는 **[도구 → LLM 전술 프로토콜](/ko/docs/tooling/llm-tactic)**을 참조하십시오.

## Proof REPL {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

증명 REPL 상태 머신을 위한 비대화형 배치 드라이버입니다. 셸에서 전술을 적용하고, `undo` / `redo`로 탐색하며, 힌트를 요청하고, 증명 트리를 Graphviz DOT로 출력할 수 있으며 모든 단계에서 완전한 커널 수준의 피드백을 제공합니다. 커널이 거부하면 0이 아닌 종료 코드로 종료합니다(CI 친화적). 전체 가이드는 **[도구 → Proof REPL](/ko/docs/tooling/proof-repl)**을 참조하십시오.

## Cog 배포 레지스트리 {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

이 명령들은 JSON 검증 매니페스트의 로컬 카탈로그를 유지 관리합니다. `publish`와 `verify`는 봉투(envelope)에 저장된 해시 문자열로부터 체인 해시를 재계산합니다. 소스 파일이나 빌드 출력물을 해싱하거나, 증명(attestation)을 인증하거나, 재현성을 확립하지는 않습니다.

이미 존재하는 이름과 버전에 대해 다른 기록된 체인 해시를 제출하면 거부됩니다. 동일한 체인 해시는 무연산(no-op)으로 수락되며, 제출된 설명, 태그 또는 증명이 다르더라도 저장된 매니페스트는 변경되지 않습니다. `consensus`는 파일시스템 루트 간에 기록된 체인 해시를 비교합니다.

이 명령들과 한계에 대한 자세한 내용은 [로컬 cog 매니페스트 레지스트리](/ko/docs/tooling/cog-registry)를 참조하십시오. 소스 아카이브 게시는 별도의 [cog 패키지 워크플로](/ko/docs/tooling/cog-packages)를 사용합니다.

## SMT 인증서 리플레이 {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

SMT 인증서 검사 및 어댑터 보고서입니다. 커널 전용 어댑터는 무결성과 구조를 검사하지만, 논리적 타당성을 입증하거나 신뢰 컴퓨팅 기반(TCB)에서 솔버를 제거하지는 않습니다. 외부 추론 리플레이 어댑터는 지원되지 않습니다. 두 리플레이 명령 모두 보고서를 출력하며, `--require-consensus`가 없는 교차 검사를 포함해 증명 권한이 부재할 때는 실패합니다. 결과의 의미와 한계는 [SMT 인증서 검사](/ko/docs/tooling/cert-replay)를 참조하십시오.

## 지속적 벤치마킹 {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

9개의 표준 지표(커널 LOC, 컴파일 속도, 최대 메모리, 교차 형식 내보내기 커버리지, 전술 라이브러리 커버리지, 신뢰 다각화, LLM 전술 수락률 등)에 걸쳐 Coq / Lean4 / Isabelle / Agda와 일대일로 비교하는 인터페이스입니다. Markdown 출력은 각 지표의 선두 셀을 강조 표시합니다. 전체 가이드는 **[도구 → 지속적 벤치마킹](/ko/docs/tooling/benchmarking)**을 참조하십시오.

## 자동 논문 문서화 {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

프로젝트의 모든 `theorem`, `lemma`, `corollary`, `axiom` 선언(`--public` 전달 시 `public` 선언만)을 순회하고 말뭉치에서 직접 Markdown / LaTeX / HTML을 렌더링합니다. 중복 소스 문제(`paper.tex` + Verum 말뭉치)를 제거하여 말뭉치 자체가 논문 초안이 됩니다. 전체 가이드는 **[도구 → 자동 논문 생성기](/ko/docs/tooling/auto-paper)**를 참조하십시오.

## 프로파일링 — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

첫 번째 명령은 현재 cog의 검사 시간을 측정합니다. 두 번째 명령은 단일 파일을 검사하고 화면에 출력하는 것과 동일한 보고서를 저장합니다. 마지막 명령은 정적 비용 모델을 지정된 함수로 제한합니다. 프로젝트 보고서는 동일한 이름의 두 함수를 구분할 수 있도록 모듈로 함수 이름을 한정(qualify)합니다.

느린 검사를 조사하려면 컴파일러 타이밍을 사용하십시오. 참조를 점검하고 벤치마킹 대상을 선택하려면 CBGR 모델을 사용하십시오. 런타임 실행과 증명 검증에는 각자의 측정 수단이 있습니다.

## 문서 및 진단 {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # 예: verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # 검증 백엔드
verum smt-stats [--json] [--reset]     # 마지막 세션 라우팅 원격 측정
```

`verum explain`은 진단에 출력된 코드를 그대로 받습니다(예: `error<E400>: type mismatch`의 `E400`). 앞의 `E`는 선택 사항이므로 `verum explain 400`도 동작합니다. 코드는 오류 원인에 따라 대역별로 나뉩니다.

| 대역 | 의미 | 예시 |
|------|------|------|
| `E0xx` | 파싱 | `E001` 예기치 않은 토큰 |
| `E1xx` | 이름 해석 | `E100` 정의되지 않은 변수, `E102` 잘못된 항수(arity) |
| `E2xx` | 모듈 | `E201` 순환 임포트 |
| `E3xx` | 메모리 및 수명 | `E305` 초기화되지 않은 값, `E310` 이동 후 사용 |
| `E4xx` | 타입 | `E400` 타입 불일치, `E404` 알 수 없는 멤버, 미해결 타입 또는 누락된 프로토콜 구현 |
| `E5xx` | 검증 | `E502` 정제 술어 거짓 |
| `E6xx` | 컨텍스트 | `E600` 컨텍스트가 제공되지 않음 |
| `E8xx` | FFI | `E800` 외부 호출 규약 |
| `E9xx` | 내부 오류 | `E900` 내부 컴파일러 오류 |

레코드 필드를 수정하는 방법과 빈 리스트에 원소 타입을 지정하는 방법을 보려면 `verum explain E404`를 실행하십시오. 철자가 틀린 레코드 필드의 경우 진단이 해당 레이블을 가리킵니다. 컴파일러는 선택된 타입에서 보이는 필드를 고려하며, 여러 이름의 거리가 동등하게 가까우면 수정 제안을 생략합니다.

`--stdin-filepath`로 표준 입력에서 초안을 실행하면 진단은 컴파일러가 검사한 텍스트를 보여 줍니다. 디스크의 파일은 변경되지 않습니다. 한 위치가 같은 세션 내의 서로 다른 리비전을 가리킬 수 있는 경우, 컴파일러는 소스 발췌문 없이 위치만 출력합니다.

실패한 프로젝트 검사는 요약 하나를 출력합니다. 서로 다른 줄에 있는 두 오류는 메시지가 같더라도 별도의 위치를 가집니다.

`source dependencies changed while loading`과 같은 메시지는 이전 타입 검사가 다른 모듈 레지스트리에 의존했던 선언을 가리킵니다. 메시지에서 변경된 조회, 모듈 별칭 또는 카탈로그를 확인하십시오. 충돌 선언(conflicting declaration)은 하나의 정규화된 이름 아래 두 정의가 제시되었음을 의미합니다. 충돌하는 호출 가능(callable) 선언은 사람이 읽을 수 있는(`pretty`) 출력과 구조화된(`--format json`) 진단 출력 모두에서 `--interp`(Tier 0)와 `--aot`(Tier 1) 양쪽에서 두 물리적 `file:line:column` 소스 위치를 모두 보고하며, 내부 함수 식별자를 노출하지 않고 충돌하는 호출 가능 이름을 한 번만 인용합니다. 컴파일러는 일관되지 않은 두 결과 중 어느 것도 재사용하지 않습니다. 깨끗한 프로젝트에서 이 문제가 발생하면 임포트, 대상(target), CLI 버전 및 정확한 진단을 버그 보고서에 포함하십시오.

선행 0을 유지하십시오. `verum explain E0801`은 네이티브 빌드를 위해 제네릭 코드를 특수화하는 동안 발생한 실패를 설명합니다. 첫 번째 메시지에서 구체 타입과 필요한 프로토콜을 확인하십시오. 유효하지 않은 바이트코드 범위가 보고되면 현재 컴파일러로 해당 라이브러리를 다시 빌드하십시오. `E801`은 ABI 불일치를 가리키며, `E613`은 선언되지 않은 컨텍스트 요구 사항을 식별합니다.

런타임 타입을 검사하거나 값을 드롭(drop)하는 동안 네이티브 컴파일이 실패하면, 메시지가 함수, VBC 명령어, 레지스터를 식별할 수 있습니다. 명령어 인덱스는 해당 함수 내에서 0부터 시작합니다. 예를 들어 `IsType`은 런타임에 값의 정체성(identity)을 테스트합니다. 정체성 누락(missing identity)은 컴파일러가 대상에서 해당 테스트를 수행하는 방법을 결정할 수 없었음을 의미합니다. 보고 시 전체 메시지와 대상을 포함하십시오. 소스 위치를 사용할 수 있는 경우 탐색에 활용하십시오.

타입화된 콜백의 경우 `CallClosureTyped`가 호출 지점과 콜백을 보유한 레지스터를 식별합니다. 컴파일러가 해당 호출에 대해 특정 함수를 선택한 경우 메시지에서 이를 생성자(producer)로 지명할 수도 있습니다. 미해결 시그니처(unresolved signature)는 컴파일러가 네이티브 코드를 위한 콜백의 전체 타입을 확립할 수 없었음을 의미합니다. 이 오류를 보고할 때는 콜백 선언과 호출 지점에서 사용된 타입을 함께 포함하십시오.

## 크래시 보고서 {#crash-reports}

도구 체인은 패닉과 치명적 시그널을 `~/.verum/crashes/` 아래의 구조화된 보고서로 캡처합니다. 전체 워크플로는 **[도구 → 크래시 진단](/ko/docs/tooling/diagnostics)**을 참조하십시오. 명령 자체는 다음과 같습니다.

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## 대화형 모드 {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio`(별칭 `verum playground`)의 기본값은 `--host 127.0.0.1`과 `--port 0`(임시 포트)입니다. 원격 노드, LAN/VPN 또는 HTTPS 리버스 프록시 호스팅을 위해서는 `--host`(`VERUM_STUDIO_HOST`), `--port`, `--public-origin`(`VERUM_STUDIO_PUBLIC_ORIGIN`), 그리고 선택적 사전 공유 `--token`(`VERUM_STUDIO_TOKEN`, 공백이 아닌 인쇄 가능 문자 24자 이상)을 구성하십시오. 베어러 토큰 인증은 항상 필수이며, 루프백을 넘어 바인딩할 때는 HTTPS 리버스 프록시, WireGuard/Tailscale 또는 SSH 포트 포워딩을 통해 TLS를 종단하십시오. **[Verum Studio — 로컬 및 원격 노드 호스팅](./studio.md#local-and-remote-node-hosting)**을 참조하십시오.

## 패키징 {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Cog 사전 컴파일 및 재현성 (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile`은 `--out`으로 재정의하지 않는 한 로컬 cog의 소스 트리(`--cog-dir` 또는 현재 디렉터리의 `Verum.toml`)를 `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca` 위치의 `.vbca` 아카이브로 컴파일합니다.

`verum cog reproduce`는 참조 `.vbca` 아카이브가 소스를 로컬에서 사전 컴파일한 결과와 바이트 단위로 동일한지 검증합니다. 로컬 소스 트리(`--source-dir` + `--reference-vbca`), 로컬 소스 타르볼(`--source-tar` + `--reference-vbca`), 원격 레지스트리 사양(`<name>@<version> [--registry URL]`)의 세 가지 모드로 동작합니다. 비교가 끝난 뒤에도 임시 빌드 디렉터리를 유지하려면 `--keep-workdir`를 전달하십시오.

## 워크스페이스 {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## 아키텍처 타입 시스템 (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

이 명령들은 사람에게 친숙한 CLI 출력과 함께 코딩 에이전트를 위한 구조화된 기계 판독용 인터페이스를 제공합니다(이중 대상 설계).

| 하위 명령 | 제공하는 정보 |
|---|---|
| `query`   | "이 경로의 코드는 무엇을 할 수 있는가?" — 추론된 역량 표면(행 다형성으로 풀이되며 전이적임), `@arch_module` 핀, 그리고 둘 사이의 판정을 보고합니다. `--json`은 추가 전용(append-only) 기계 계약입니다. |
| `explain` | cog에 대한 구조화된 아키텍처 타입 정보: `Shape` + 안티패턴 위반 + 제안. |
| `catalog` | 안정적인 코드 `ATS-V-AP-NNN`을 가진 안티패턴 카탈로그. 46개 항목 (`ATS-V-AP-001`..`ATS-V-AP-046`). 카탈로그 테이블로 필터링된 `verum audit --arch-discharges`와 동일합니다. |
| `check`   | 단일 `.vr` 파일에 대한 ATS-V 불변성 검사: 파일을 파싱하고 모든 모듈 선언을 순회하며 `@arch_module(...)`을 읽어 카탈로그를 실행하고 위반 사항을 보고합니다. 어노테이션이 없는 모듈은 공허하게(vacuously) 통과합니다. |

커널 추론 규칙 목록을 보려면 `verum audit --kernel-rules`를 사용하십시오. 카탈로그 자체에 대해서는 **[타입으로서의 아키텍처 → 안티패턴 개요](/ko/docs/architecture-types/anti-patterns)**를 참조하십시오.

## 입방형 / HoTT 기본 연산 (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

타입화된 입방형(cubical) / HoTT 기본 연산(Path / Refl / J / Transp / Coe / Hcomp / Comp / Glue / Equiv / Univalence 외 7종) 목록, 계산 규칙 레지스트리, 면 공식(face-formula) 검증기입니다. Verum에서 기반 중립적(foundation-neutral) 입방형 타입 이론을 위한 아키텍처 토대입니다. **[도구 → 입방형 타입 이론](/ko/docs/tooling/cubical)**을 참조하십시오.

## 지식 베이스 임포트 (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

`verum export`의 역연산입니다. 외부 지식 베이스 형식을 읽어 해당하는 타입화된 속성을 가진 `.vr` 파일을 생성합니다. OWL 2 Functional-Style Syntax를 지원하며, `verum export --to owl2-fs`와 왕복 변환이 가능합니다.

Coq / Lean4 / Mizar / Isabelle 정리 임포트에 대해서는 위의 `verum foreign-import`를 참조하십시오.

## 프로그램 추출 (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

프로젝트에서 `@extract` / `@extract_witness` / `@extract_contract`가 표시된 선언을 순회하여 각 선언을 해당 속성의 `ExtractTarget`에 맞는 프로그램 추출 파이프라인으로 디스패치하고, `<output>/<decl>.{vr,ml,lean,v}`에 대상별 파일을 생성합니다. 기본 출력 디렉터리는 `extracted/`입니다. **[검증 → 프로그램 추출](/ko/docs/verification/program-extraction)**을 참조하십시오.

## 증명항 검증 {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof`는 이식 가능한 네이티브 검사기(`proof_checker`)를 통해 `.vproof` JSON 인증서(`{ term, claimed_type, metadata }`)를 재검증합니다. 항이 주장된 타입을 갖는 경우에만(iff) 종료 코드 0으로 종료합니다. 검사기는 17개의 타이핑 및 변환 규칙(`T-Var`..`T-Conv`와 `T-Data`, `T-Construct`, `T-Induct`, `T-Let` — Π, Σ, Id, 1차 귀납 타입, 유니버스 다형성을 갖춘 투명한 지역 정의를 포괄)을 구현합니다. 모든 `Universe(n)`을 `Universe(n + N)`으로 시프트해 인증서를 재검사하려면 `--meta-mode`(`--meta-lift 1`과 동일) 또는 `--meta-lift N`을 전달하십시오.

`elaborate-proof`는 `<FILE>`의 모든 `theorem`, `lemma`, `corollary`를 순회하고 정교화된 선언마다 `<theorem-name>.vproof` 파일을 `<output-dir>`(기본값: `<source-dir>/elaborated/`)에 출력합니다. 이 출력은 `check-proof`에서 소비할 수 있습니다. `--allow-empty`를 지정하지 않으면 인증서를 하나도 생성하지 못한 전체 건너뛰기 실행이 0이 아닌 종료 코드로 종료합니다.

## 스크립트 모드 캐시 (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # 캐시 루트 표시
verum cache list                 # 해시별 항목 나열
verum cache show <ENTRY>         # 항목 상세 정보
verum cache gc [--max-size BYTES]  # 크기 미만으로 유지될 때까지 LRU 제거
verum cache clear                # 모두 삭제
```

스크립트 모드 VBC 캐시는 `~/.verum/script-cache/`에 위치합니다. 캐시 키에는 소스 바이트, 실행 파일의 콘텐츠 다이제스트, 표준 라이브러리 식별자, 컴파일러 버전 및 실행 플래그가 포함됩니다. 캐시 조회는 기록된 소스 의존성도 검증합니다. 버전, 파일 크기 및 타임스탬프가 동일하게 유지되더라도 컴파일러 바이트가 변경되면 항목이 무효화되며, 동일한 실행 파일을 복사하면 식별자가 보존됩니다. 실행 파일은 실행 중 변경되지 않아야 합니다. 콘텐츠 식별자를 읽을 수 없는 경우 스크립트 실행은 버전 전용 키를 재사용하는 대신 오류를 보고합니다.

`gc`는 예산 아래로 내려갈 때까지 가장 오래전에 접근한(LRU) 항목을 제거하며, `clear`는 모든 항목을 삭제합니다.

## 상태 점검 및 진단 (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Verum 설치 상태 점검 도구입니다. 홈 디렉터리의 쓰기 가능 여부를 확인하고, 스크립트 캐시와 콘텐츠 저장소를 점검하며, 현재 작업 디렉터리의 `verum.lock`을 파싱하고, 권한 문법 표면을 검사합니다. `--json`은 스크립팅을 위한 NDJSON을 출력하며, `--strict`는 실패뿐만 아니라 경고에서도 0이 아닌 종료 코드로 종료합니다.

패닉 / 치명적 시그널 크래시 보고서에 대해서는 위의 [`verum diagnose`](#crash-reports) 명령군을 참조하십시오.

## VBC 아카이브 검사 (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

단일 `.vbc` 모듈의 경우 기본 명령은 고정 헤더를 읽어 매직 값, 버전, 섹션 오프셋, 해시 및 현재 도구 체인과의 호환성을 보고합니다. 한 줄의 `key=value` 필드로 출력하려면 `--raw`를 사용하십시오. 헤더 검사는 함수 본문을 검증하지 않습니다.

`.vbca` 아카이브의 경우 질의를 하나 선택하십시오. 각 질의는 아카이브 순서대로 모듈을 읽으며 압축된 멤버와 비압축 멤버를 모두 지원합니다.

- `--dump-fn`은 이름에 해당 부분 문자열이 포함된 모든 함수의 바이트와 디코딩된 명령어를 출력합니다. 바이트코드가 없는 선언은 `EMPTY BODY`로 표시됩니다.
- `--string`은 각 모듈에서 숫자 문자열 ID를 조회합니다. ID는 모듈에 지역적입니다. 역어셈블에서 메서드 ID를 읽을 때는 해당 함수를 포함하는 모듈의 행을 사용하십시오.
- `--find-strings`는 리터럴과 진단 메시지를 포함한 모든 문자열 테이블에서 대소문자를 구분하는 부분 문자열을 검색합니다. JSON 보고서에는 `is_stdlib`, `module_count`, `modules_scanned`, `string_count`, `match_count` 및 `matches` 배열이 포함됩니다. 각 일치 항목은 `module`, `id`, `text`를 가집니다. 일치하는 항목 없이 검색이 성공하면 `matches`에 빈 배열을 반환합니다. `archive_blake3` 필드는 압축을 포함한 전체 아카이브의 정확한 바이트를 식별합니다. 이를 컴파일러의 베이크(bake) 영수증에 있는 `archive=`와 비교하십시오.

문자열 질의는 모든 바이트코드를 검증합니다. `--dump-fn`은 멤버 해시를 검사하고 일치하는 함수 본문만 디코딩합니다. 검사에 실패하면 명령은 오류와 함께 종료합니다. 이미 출력된 행을 사용하기 전에 종료 상태를 확인하십시오. JSON 보고서는 스캔이 완료된 후에만 기록됩니다.

## Git 훅 (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

현재 프로젝트의 Git 훅을 관리합니다. `install` 하위 명령은 `verum lint --since HEAD --severity error` + `verum fmt --check`를 `.git/hooks/pre-commit`에 연결합니다. 생성된 각 훅에는 헤더 마커가 포함되어 있으므로 `uninstall`은 우리가 작성한 파일만 건드리며, `status`는 훅이 설치되어 있는지와 우리가 설치한 훅인지 여부를 보고합니다.

## 셸 자동 완성 (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

지정된 셸용 셸 자동 완성 스크립트를 생성합니다. 셸의 자동 완성 경로(예: `~/.zsh/completions/_verum`)에 배치하면 모든 `verum` 하위 명령과 플래그에 대해 탭 자동 완성을 사용할 수 있습니다.

## 서비스 {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent`는 `Content-Length` 프레이밍을 사용하는 JSON-RPC를 통해 stdio로 기계 판독용 에이전트 프로토콜을 제공합니다(`stdout`은 프로토콜 프레임만 출력합니다).

## 구성 {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # verum.toml 오타 검사

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # 별칭

verum clean [--all]
verum version [--verbose]
```

`config show`는 `verum.toml` + CLI 재정의 값을 해석하여 유효한 구성을 출력하며, 이는 "실제로 무엇이 컴파일되는가"에 대한 단일 진실 공급원입니다. 매니페스트 스키마는 **[참조 → verum.toml](/ko/docs/reference/verum-toml)**을 참조하십시오.

`typed-ir`은 단일 소스 파일에 대해 버전이 지정된 타입화 AST를 내보냅니다. `owl2-fs`는 프로젝트 온톨로지를 내보내며, 선택적 출처 사이드카(provenance sidecar)는 정리 인증이 아니라 저작 출처를 기록합니다.

외부 증명 형식인 `lean`, `coq`, `dedukti`, `agda`, `metamath`는 인식되지만 파일을 생성하거나 교체하기 전에 거부됩니다. 해당 내보내기 도구가 정확한 소스 명세와 증명을 보존하지 않기 때문입니다. `export-proofs`도 동일한 제한을 따릅니다. 별도의 네이티브 인증 경로에 대해서는 **[검증 → 증명 내보내기](/ko/docs/verification/proof-export)**를 참조하십시오.

## 전역 및 공용 컴파일 플래그 {#global-and-shared-compilation-flags}

```
--verbose / -v          # 상세 출력 (전역)
--quiet / -q            # 비필수 출력 억제 (전역)
--color auto|always|never
--tier interpret|aot|check  # 실행 티어 재정의
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # 매니페스트 / 언어 기능 재정의
-D <lint>               # 린트 거부 (`verum build`)
-W <lint>               # 린트 경고 (`verum build`)
-A <lint>               # 린트 허용 (`verum build`)
-F <lint>               # 린트 금지 (`verum build`)
```

`--tier`, `--cbgr`, `-Z`는 컴파일 및 구성 하위 명령(`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`, `repl`, `lsp`, `dap`, `config show`, `config validate`)에서 허용됩니다. `-D`, `-W`, `-A`, `-F`는 `verum build`에서 린트 수준을 제어합니다.

## 환경 변수 {#environment-variables}

```
VERUM_HOME=~/.verum               # 도구 체인 루트
VERUM_LOG=debug                   # 로그 수준
VERUM_REGISTRY_TOKEN=...          # 패키지 게시에 사용되는 베어러 토큰
```

SMT 라우팅 통계는 환경 변수가 아니라 `verum build --smt-stats` 또는
`verum.toml`의 `[verify].enable_telemetry` / `[verify].persist_stats`를
통해 활성화됩니다(`.verum/state/smt-stats.json`에 영구 저장됨).

`verum package publish`는 자격 증명 파일보다 먼저 `VERUM_REGISTRY_TOKEN`을 읽습니다. 인증 및 게시 요구 사항은 [Cog 패키지](/ko/docs/tooling/cog-packages#publishing)를 참조하십시오.

## 구성 파일 {#configuration-files}

- **`verum.toml`** — 프로젝트 매니페스트([verum.toml](/ko/docs/reference/verum-toml) 참조).
- **`target/.verum-cache/core/`** — 사전 컴파일된 표준 라이브러리 코어 캐시.
- **`target/.verum-check-cache/v1.bin`** — 증분 타입 검사 캐시.
- **`target/aot-object-cache/`** — AOT 오브젝트 파일 캐시.
- **`target/.verum_cache/closure-hashes/`** — 폐포 해시 검증 캐시.
- **`.verum/verify-cache`** — 영구 SMT 검증 캐시.

## 함께 보기 {#see-also}

- **[빌드 시스템](/ko/docs/tooling/build-system)** — 명령 호출이 파이프라인에 전달되는 방식.
- **[Cog 패키지](/ko/docs/tooling/cog-packages)** — `verum package` 흐름.
- **[참조 → CLI 명령](/ko/docs/reference/cli-commands)** — 모든 플래그가 포함된 전체 명령별 레퍼런스.
