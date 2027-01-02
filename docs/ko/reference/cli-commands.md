---
sidebar_position: 5
title: CLI 명령어
description: "Verum 문서: CLI 명령어."
locale: "ko"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/ko/docs/reference/cli-commands"
---

# CLI 명령어 {#cli-commands}

`verum` 명령어 전체 레퍼런스입니다. 사용 중심의 개요는
**[도구 → CLI](/ko/docs/tooling/cli)**를 참고하시기 바랍니다.

## 프로젝트 {#project}

### `verum new <name>` {#verum-new}

새 Verum 프로젝트를 생성합니다.

플래그:
- `-p, --profile <application|systems|research>` — 사용 가능한 기능을 제어하는 언어 프로파일입니다.
- `-t, --template <binary|library|web-api|cli-app>` — 생성할 프로젝트 템플릿입니다(기본값 `binary`).
- `--lib` — 라이브러리 프로젝트를 생성합니다(`--template library`의 축약형).
- `--vcs <git|none>` — 초기화할 버전 관리 시스템입니다(기본값 `git`).
- `--path <DIR>` — `./<name>` 대신 지정한 디렉터리에 프로젝트를 생성합니다.

### `verum init --profile <PROFILE>` {#verum-init-profile}

현재 디렉터리에서 Verum 프로젝트를 초기화합니다.

플래그:
- `-p, --profile <application|systems|research>` (필수) — 사용 가능한 기능을 제어하는 언어 프로파일입니다.
- `-t, --template <binary|library|web-api|cli-app>` — 생성할 프로젝트 템플릿입니다(기본값 `binary`).
- `--lib` — 라이브러리 프로젝트를 생성합니다(`--template library`의 축약형).
- `--force` — 기존 `verum.toml`을 덮어씁니다.
- `--name <NAME>` — 프로젝트 이름을 재정의합니다(기본값: 현재 디렉터리 이름).

### `verum deps add <name>` {#verum-deps-add}

의존성을 추가합니다. 플래그:
- `--version <version>` — 버전을 고정합니다.
- `--dev` — 개발 전용 의존성으로 추가합니다.
- `--build` — 빌드 전용 의존성으로 추가합니다.

### `verum deps remove <name>` {#verum-deps-remove}

의존성을 제거합니다.

플래그: `--dev`, `--build` — dev/build 섹션에서 제거합니다.

### `verum deps update [<package>]` {#verum-deps-update}

의존성(전체 또는 특정 패키지)을 업데이트합니다.

### `verum deps list` {#verum-deps-list}

플래그:
- `--tree` — 트리 형태로 출력합니다.

## 빌드 및 실행 {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]`는 프로젝트 또는 개별 `.vr` 파일을 컴파일합니다. `PATH`를 생략하면 현재 프로젝트를 빌드합니다.

플래그:
- `--profile <NAME>` — 빌드 프로파일 이름입니다.
- `--refs <managed|checked|mixed>` — 참조 안전성 모드(`managed`, `checked`, 또는 `mixed`)를 지정합니다.
- `--release` — `--profile release`와 같은 프로파일을 선택합니다. 프로젝트의 기본 프로파일은 `dev`입니다.
- `--target <triple>` — 크로스 컴파일 대상을 지정합니다.
- `--target-cpu <CPU>` — 대상 CPU 모델을 선택합니다. AVR 보드에는 장착된 마이크로컨트롤러에 맞는 모델(예: `atmega328p`)을 선택하세요.
- `--target-features <FEATURES>` — 기능을 공백 없이 쉼표로 구분하고 앞에 `+` 또는 `-`를 붙여 활성화하거나 비활성화합니다. 값이 빼기 기호로 시작하면 `=`를 사용합니다. 두 옵션은 `[llvm].target_cpu`와 `[llvm].target_features`를 각각 재정의합니다.
- `--features <list>` — 피처(feature)를 활성화합니다.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — 병렬 작업 수입니다.
- `--timings` — 단계별 소요 시간 리포트를 출력합니다.
- `--verify <strategy>` — 검증 전략을 재정의합니다
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — 컴파일 후 검증 라우팅 텔레메트리를 출력합니다.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — 링크하지 않고 재배치 가능한 오브젝트 파일(`.o`)을 생성합니다. `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-vbc`와 함께 사용할 수 없습니다.
- `--emit-asm` — 링크하지 않고 선택한 대상의 어셈블리 코드(`.s`)를 출력합니다.
- `-o <FILE>` / `--output <FILE>` — `--emit-obj` 또는 `--emit-asm`을 사용할 때만 출력 파일을 지정합니다. 입력 파일과 다른 경로를 선택하세요. 상대 경로의 기준은 명령을 실행한 디렉터리입니다.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — Windows PE 서브시스템(`console` 기본값 또는 `gui`; 비-Windows 대상에서는 무시됨).
- `--keep-temps` — 중간 생성물을 보존합니다.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

프로젝트 또는 단일 `.vr` 파일에서 공개 API 설명을 필수로 지정하고 코드 생성 전에 문서의 불일치를 찾으려면 다음 옵션을 사용하세요.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| 코드 | 빌드 규칙 | 기본값 | 해결 방법 |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | 공개 선언 바로 위에 `///` 설명을 추가하세요. |
| `DOC002` | `doc_integrity` | `-W` | `[Type](#Type)` 같은 링크는 같은 모듈에서 접근 가능한 선언 하나만 가리켜야 합니다. |
| `DOC003` | `doc_integrity` | `-W` | `@param` 뒤에 선언된 매개변수 이름과 설명을 같은 줄에 작성하세요. 각 매개변수는 한 번만 작성하세요. |
| `DOC004` | `missing_param_docs` | `-A` | 이름이 있는 각 매개변수에 시그니처의 이름을 사용해 `@param value 설명`을 추가하세요. |
| `DOC005` | `doc_integrity` | `-W` | `verum,check` 코드 블록의 구문을 수정하세요. 일반 `verum` 예제는 파서가 건너뜁니다. |
| `DOC006` | `doc_integrity` | `-W` | 각 공개 선언에 고유한 문서 앵커를 지정하세요. |

`-A`는 규칙을 끄고 `-W`는 경고를 표시합니다. `-D`와 `-F`는 규칙을 위반하면 빌드를 중단합니다. 가장 엄격한 설정이 우선합니다. `-D warnings`는 경고를 오류로 바꾸며 `-A`로 끈 규칙은 그대로 둡니다.

### `verum run [FILE]` {#verum-run-file}

단일 `.vr` 파일(기본값: 인터프리터), 프로젝트 디렉터리(설정된
`[codegen].tier`, 기본값 `aot`), 또는 표준 입력에서 스크립트를 실행하는 `-`를
실행합니다.

플래그:
- `-e, --eval <EXPR>` — 인라인 Verum 코드나 표현식을 메모리에서 직접
  평가합니다(순수 표현식은 자동 출력되며, 다중 문장 스크립트는 그대로 실행됩니다).
- `--interp` — Tier 0 VBC(Verum 바이트코드) 인터프리터를 통해 실행합니다(프로젝트 티어를 재정의합니다).
- `--aot` — LLVM AOT를 통해 네이티브로 컴파일하여 실행합니다. `--interp`와 함께 사용할 수 없습니다.
- `--tier <interpret|aot>` — `[codegen].tier`를 재정의하는 명시적 실행 티어 선택기입니다.
- `-r, --release` — 선택한 실행 티어를 유지하면서 `release` 설정을 적용합니다. 스크립트에 명시한 `[profile].opt-level` 값이 우선합니다.
- `--timings` — 캐시를 사용한 경우를 포함해 실제 실행 경로와 소요 시간을 `stderr`에 출력합니다. AOT에서는 네이티브 프로그램이 시작되기 직전에 측정을 마칩니다.
  프로젝트 루트에서 `verum run --interp --timings .`를 다시 실행합니다. `ProjectCachedVbc`는 인터프리터가 캐시된 바이트코드를 재사용했음을, `ProjectInterpreter`는 Verum이 프로젝트를 다시 컴파일했음을 뜻합니다.
  VM에서 실행하면 바이트코드 캐시를 사용할 때도 `stderr`에 `Baseline JIT`와 JSON이 차례로 출력됩니다. `policy`는 실행 권한, `code_bytes`는 생성된 바이트 수를 나타내며 `returned`는 정상적인 루프 종료를 포함해 VM으로 논리적으로 복귀한 횟수를 나타냅니다.
- `--allow <SCOPE>`(반복 가능) — 스크립트 권한 부여를 추가합니다(`<kind>[=<targets>]`,
  예: `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — 모든 스크립트 권한 종류를 무조건 허용합니다. `--deny-all`과 함께 사용할 수 없습니다.
- `--deny-all` — 프런트매터 권한 부여를 포함한 모든 스크립트 권한을 제거합니다. `--allow-all`과 함께 사용할 수 없습니다.
- `--stdin-filepath PATH` — 인터프리트되는 표준 입력(`-`)을 디스크에 쓰지 않고
  프로젝트 임포트를 포함하여 해당 프로젝트 파일로 해석합니다.
- `--stdin-mode source|script` — 해당 표준 입력 엔트리의 파싱 정책입니다. `source`는
  모듈 선언과 스크립트 헤더를 유지하며, `script`는 최상위 bare 문장도 허용합니다.
  `--stdin-filepath`가 필요하며, 생략 시 CLI 표준 입력 스크립팅 기본값을 유지합니다. 임포트된 파일은 소스에 선언된 모드를 유지합니다.
- `--` 뒤의 인자는 프로그램으로 전달됩니다.
- `--runtime-report FILE` — 경계가 지정된 CBGR(권한 기반 세대 참조) 오류, VBC 메서드 디스패치
  측정값, 비동기 태스크 결과를 기록합니다. 프로젝트 실행이 아닌 소스 파일,
  표준 입력(`-`) 또는 표현식(`-e`)과 함께 `--interp`를 사용해야 합니다.
  출력 파일은 새 파일이어야 하며, 기존 파일과 심볼릭 링크는 거부됩니다.
- `--runtime-run-id ID` — `--runtime-report`의 선택적 실행 식별자입니다.
  지정하지 않으면 UUID가 생성됩니다. 1–128자의 ASCII 영문자, 숫자, `-`, `_`, `.`를 허용합니다.

런타임 리포트는 제출된 소스 바이트와 CLI가 준비한 소스를
구분하여 식별합니다. `-e`의 경우 제출된 소스는 생성된 `print` 문입니다.
컴파일러가 거부하면 관측 데이터를 사용할 수 없으며, 프로세스를 종료하면
불완전한 리포트가 남을 수 있습니다. 소비자는 리포트를 사용하기 전에 스키마, 실행 식별자, 소스 해시를
확인해야 합니다. 수집 한도 및 소스 탐색에 대해서는 [Studio 런타임 관측](../tooling/studio.md#inspect-runtime-diagnostics)을
참고하시기 바랍니다. 런타임 관측은 실행되지 않은 경로에 대한 메모리 안전성을
입증하지 않습니다.

### `verum check [PATH]` {#verum-check-path}

타입 검사만 수행합니다.

플래그:
- `--workspace` — 모든 워크스페이스 멤버를 검사합니다.
- `--parse-only` — 구문 검사 후 명시적으로 중단합니다.
- `--script` — 선택한 엔트리 파일에서 최상위 문장을 허용합니다.
  프로젝트 전체나 `--workspace`와 함께 사용할 수 없습니다.

일반 검사는 타입 분석을 수행합니다. `@skip`, `@test: parser`, `@expect`와 같은
테스트 러너 주석은 컴파일러 검사 동작을 변경하지 않습니다.

오류가 없는(`0` errors) 클린 프로젝트 검사 결과는 디스크의
`target/.verum-check-cache/v1.bin`(`CheckCache`)에 캐싱되며, 컴파일러 바이너리 식별자,
해석된 표준 라이브러리 식별자 및 재정의, target/cfg/verify/언어 옵션, 매니페스트 바이트,
그리고 프로젝트 및 로컬 경로 의존성 cog 전반에서 정렬된 모든
`(module_path, physical_path, content_blake3)`를 포함하는 BLAKE3 프로젝트 지문을 키로 사용합니다.
실패한 실행은 캐싱되지 않으며, 경고가 포함된 클린 실행은 캐시 적중 시 직렬화된 진단을
그대로 재생합니다. 캐시를 우회하려면 `VERUM_NO_CHECK_CACHE=1`을 설정하십시오.

### `verum test` {#verum-test}

`tests/`와 `core-tests/`에서 `@test`, `@property`, `@test_case` 함수를 탐색하고,
바이너리에 내장된 사전 컴파일 표준 라이브러리 아카이브(`runtime.vbca` 및 `runtime.core_metadata`)를
대상으로 실행하므로 인접한 `core/` 소스 디렉터리가 필요하지 않습니다. 티어는 `--interp` / `--aot`로
제어됩니다(기본값: AOT. 단, 속성 테스트는 항상 인터프리터를 통해 실행됩니다 —
**[도구 → 속성 기반 테스트](/ko/docs/tooling/property-testing)** 참고).

패키지 이름이 `core`이고 `mod.vr` 파일이 있는 `core/` 디렉터리에 있을 때만 `../core-tests/`도 검색합니다.

필터링:
- `--filter <STR>` — 테스트 이름 부분 문자열 일치입니다.
- `--exact` — 부분 문자열 대신 전체 일치를 요구합니다.
- `--skip <PATTERN>` — 이름에 `PATTERN`이 포함된 테스트를 제외합니다. 반복 지정 가능합니다.
- `--include-ignored` — `@ignore`된 테스트를 포함해 모든 테스트를 실행합니다.
- `--ignored` — `@ignore`된 테스트만 실행합니다.
- `--list` — 탐색된 테스트를 출력하고 실행 없이 종료합니다.

티어:
- `--interp` — Tier 0 인터프리터. 테스트 파일을 여러 개 선택하면 일반적으로 Verum은 파일마다 별도의 프로세스를 시작합니다.
- `--aot` — 테스트별 Tier 1 네이티브 바이너리(기본값).
- `--tier interpret|aot` — 위와 동일한 긴 형식 옵션입니다.

런타임:
- `--release`.
- `--nocapture` — stdout/stderr 출력을 억제하지 않습니다.
- `--test-threads <N>` — 같은 상태 디렉터리를 사용하는 `--interp` 및 `--aot` 실행은 작업 슬롯 두 개를 공유합니다. 테스트 모음을 순차적으로 실행하려면 `--test-threads 1`을 지정합니다.
- `--coverage` — AOT 테스트 바이너리에서 함수별 진입 카운터 커버리지 계측을 활성화합니다(외부 프로파일 내보내기 없음).

출력:
- `--format pretty|terse|json|junit|tap|sarif`(기본값 `pretty`).
  `json`은 NDJSON 형식입니다(테스트당 하나의 이벤트와 요약). `junit`, `tap`,
  `sarif`는 서문을 생략하고 CI 수집을 위한 단일 파싱 가능 문서를
  방출합니다.

### `verum bench` {#verum-bench}

`@bench` 함수를 탐색하고 시간 예산 기반 샘플링(Criterion 방식)을
사용해 함수별 실행 시간을 측정합니다.

필터링:
- `--filter <STR>`.

티어:
- `--interp` / `--aot` / `--tier interpret|aot` — 기본값은 AOT입니다.
  인터프리터는 프로세스 내 실행이며(`fn main()` 불필요), AOT는
  `@bench` 함수마다 하나의 드라이버 바이너리를 합성합니다.

샘플링:
- `--warm-up-time <SECS>`(기본값 `3.0`).
- `--measurement-time <SECS>`(기본값 `5.0`).
- `--min-samples <N>`(기본값 `10`).
- `--max-samples <N>`(기본값 `100`).
- `--sample-size <N>` — 고정 반복 횟수입니다(시간 예산을 재정의합니다).

출력:
- `--format table|json|csv|markdown`(기본값 `table`).
  보고되는 통계: 중앙값(median), 평균(mean), 표준편차(stddev), MAD, 부트스트랩 95% 신뢰구간(CI),
  Tukey 1.5×IQR 이상치 수.

기준선(Baseline):
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — 현재 실행 결과를 저장된 기준선과 비교합니다.
- `--noise-threshold <PCT>`(기본값 `2.0`) — 이 비율 미만의 회귀를
  노이즈로 분류하는 임계값입니다.

### `verum fmt` {#verum-fmt}

플래그:
- `--check` — 포맷팅되지 않은 파일이 있으면 오류를 반환합니다(CI 모드).
- `--stdin` — 표준 입력에서 소스를 읽고 포맷팅된 출력을 표준 출력으로 씁니다.
- `--stdin-filename <PATH>` — `--stdin`에서 읽을 때 진단에 사용할 파일 이름입니다.
- `--threads <N>` — 다중 파일 포맷팅을 위한 워커 스레드 수입니다.
- `--on-parse-error <MODE>` — 파일 파싱 실패 시 동작(`fallback`, `skip` 또는 `error`; 기본값 `fallback`)입니다.
- `--verbose`.

### `verum lint` {#verum-lint}

Verum의 정적 분석 스위트입니다. `verum.toml`의 `[lint]` 블록을 통해
구성할 수 있습니다. 전체 스키마(규칙별 심각도, 프로파일, 파일별 재정의,
아키텍처 계층화, 명명 규칙, 그리고 Verum 고유의 정제 / 기능 권한 / 컨텍스트 / CBGR 티어 /
검증 정책 블록)는 **[레퍼런스 → Lint 설정](/ko/docs/reference/lint-configuration)**을
참고하시기 바랍니다.

플래그(기존 `--fix` / `--deny-warnings` 확장):

- `--fix` — 가능한 경우 자동 수정을 적용합니다.
- `--deny-warnings` — 모든 경고를 오류로 처리합니다(CI 게이트).
- `--profile <NAME>` — `[lint.profiles.<NAME>]`를 적용합니다. `VERUM_LINT_PROFILE`
  환경 변수를 통해서도 선택할 수 있습니다.
- `--explain <RULE>` — 규칙에 대한 문서, 위반 예시, 권장 수정 방법을
  출력합니다.
- `--open` — 시스템 브라우저에서 규칙의 온라인 문서 페이지를 엽니다
  (`--explain <RULE>`이 필요합니다).
- `--inspect` — 저장된 워크스페이스 소스를 검사하고 검토된 편집 내용이 담긴
  리비전 바인딩 JSON 리포트를 방출합니다(표준 린트 플래그와 함께 사용할 수 없습니다).
- `--list-rules` — 알려진 모든 규칙과 카테고리 및 기본 심각도를
  출력합니다.
- `--validate-config` — 설정 로더의 검증기만 실행하여 0 또는 0이 아닌 값으로
  종료합니다. pre-commit 훅에서 사용하십시오.
- `--since <GIT_REF>` — 지정한 ref 이후 변경된 파일만 린트합니다
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — 지정한 수준 이상만 보고합니다
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty`(기본값) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — 파일 변경 시 다시 린트합니다. 초기 스캔을 실행한 뒤
  워처가 파일 시스템 이벤트를 디바운싱(300 ms)하여 파이프라인을 재실행합니다.
  배너 줄(`Watching for changes`, `change detected`)은 stderr로 출력됩니다.
- `--watch-clear` — `--watch`와 같지만 각 재실행 전에 화면을 지웁니다
  (ANSI `2J` + 커서 홈 이동).
- `--threads <N>` — 파일별 단계의 rayon 워커 수입니다.
  `0`은 순차 실행입니다(디버깅용). 기본값은 논리 CPU 수입니다.
- `--no-cache` — 이번 실행에서 파일별 다이제스트 캐시를 우회합니다
  (`VERUM_LINT_NO_CACHE=1`과 동일).
- `--clean-cache` — `target/lint-cache/`를 비우고 종료합니다. 멱등성이 보장됩니다.
- `--baseline <FILE>` — 미리 기록된 억제(suppression) 집합을 읽습니다. 항목과 일치하는
  실시간 이슈는 건수 줄과 함께 출력이 억제됩니다.
- `--write-baseline` — 현재 실행의 이슈 집합을
  `.verum/lint-baseline.json`(또는 `--baseline`으로 전달된 경로)에 스냅샷으로 저장하고
  이슈 수와 무관하게 0으로 종료합니다.
- `--no-baseline` — 기본 경로 파일이 존재하더라도 기준선 읽기 경로를 비활성화합니다.
- `--max-warnings <N>` — 경고가 `N`개를 초과하면 실행을 실패 처리합니다
  (둘 다 설정된 경우 `--deny-warnings`보다 우선하며, `N=0`은 `--deny-warnings`와 동일합니다).
- `--new-only-since <GIT_REF>` — `--since`와 같지만 `<GIT_REF>` 시점에도 존재했던 이슈를
  추가로 걸러내어 현재 브랜치에서 새로 도입된 이슈만 표시합니다
  (`--since`와 함께 사용할 수 없습니다).
- `--list-groups` — 모든 린트 그룹(`verum::correctness`, `verum::strict`,
  `verum::pedantic`, `verum::nursery`, `verum::deprecated`)과
  각 그룹에 포함된 규칙을 나열합니다.

`verum lint`의 규칙별 심각도 재정의는 `verum.toml`의 `[lint.severity]`나
소스 내 `@allow` / `@warn` / `@deny` 속성으로 구성하며, `-D` / `-W` / `-A` / `-F`
플래그는 `verum lint`가 아니라 `verum build` 컴파일러 린트에 적용됩니다.

#### `--format json` 사용 시 출력 순서 {#output-ordering-with-format-json}

`--format json`이 적용되고 `--baseline` / `--write-baseline` / `--fix` 중
어느 것도 설정되지 않은 경우, `verum lint`는 **스트리밍 모드**로 동작하여
각 파일의 파일별 단계가 완료되는 즉시 해당 파일의 진단 결과를 stdout으로 플러시합니다.
순서는 비결정적입니다(워커 스레드 완료 순서). 스키마상 안정적인 식별자는
`(rule, file, line, column)`이며, 정렬된 목록이 필요한 소비자는 해당 키를 기준으로
사후 정렬해야 합니다. 다른 형식(pretty / human / sarif / tap / gha)과
baseline / fix 경로는 기존 정렬 순서대로 단일 블록으로 버퍼링됩니다.

### `verum doc` {#verum-doc}

프로젝트 루트에서 실행하세요. 생성기는 `src/**/*.vr`의 `//!`에서 모듈 개요를, `///` 또는 `@doc`에서 설명을 읽습니다. 별도의 `.md` 파일은 읽지 않습니다.

- `--format <html|markdown|md|json>` — 공개 API 색인과 모듈별 페이지를 `target/doc`에 저장합니다. 색인은 기본적으로 `index.html`이며 두 Markdown 옵션 모두 `index.md`, JSON은 `index.json`을 생성합니다.
- `--document-private-items` — 비공개 선언을 포함한 결과를 `target/doc-private`에 따로 저장합니다. 공개 API 디렉터리만 게시하세요.
- `--open` — 생성에 성공하면 색인을 엽니다.
- `--no-deps` — 현재 프로젝트만 내보냅니다. 기본 동작과 같습니다.

문서 문제는 진단 메시지로 표시됩니다. 소스 구문 분석에 실패하면 불완전한 페이지가 남고(JSON에서 `"partial": true`) 종료 코드는 0이 아닙니다. 생성기는 예제의 타입을 검사하거나 예제를 실행하지 않습니다. 검증 어노테이션은 요청한 검증을 나타냅니다. 증명 결과는 별도로 확인하세요.

### `verum doc-render` {#verum-doc-render}

자동 논문 문서 생성기 — 상호 참조하는 `.vr` 문서 코퍼스(정리, 인용)를
단일 출판 가능 아티팩트로 렌더링합니다. 하위 명령어:

- `render` — 코퍼스를 단일 문서로 렌더링합니다.
- `graph` — 인용 그래프(인용하는 측 → 인용되는 측)를 내보냅니다.
- `check-refs` — 끊어진 상호 참조를 감사하고, 연결되지 않은(dangling) 인용이 있으면
  **0이 아닌 종료 코드로 종료**합니다(CI 친화적).

공통 플래그: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

플래그:
- `--all` — `target/`뿐만 아니라 캐시까지 모두 비웁니다.

### `verum watch [COMMAND]` {#verum-watch-command}

소스 변경을 감시하여 프로젝트(`build`, `test`, `run`)를 다시 빌드하거나
독립 실행형 `.vr` 스크립트를 재실행합니다. `COMMAND`의 기본값은 `build`입니다. `--` 뒤의
인자는 감시 중인 스크립트로 전달됩니다.

플래그:
- `--clear` — 각 실행 전에 터미널 화면을 지웁니다.
- `--aot` — 감시 중인 스크립트를 인터프리터 대신 Tier 1 AOT로 컴파일하여 실행합니다.

## 검증 {#verification}

### `verum verify [FILE]` {#verum-verify-file}

지정한 파일(또는 `FILE`을 생략한 경우 전체 프로젝트)에 대해 형식 검증 파이프라인을
실행합니다. **[검증 → CLI 워크플로](/ko/docs/verification/cli-workflow)**도 함께 참고하시기 바랍니다.

**전략**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **기본값 `proof`**.
  (`runtime`은 런타임 검사만 실행하고, `thorough`는 루프 불변식과 종료 측도를 강제하며,
  `certified`는 SMT 이전에 증명 커널 구성을 재검사합니다. `compare`는 런타임 대비
  증명 비용을 대조하며, `cubical`과 `dependent`는 전용 전술 파이프라인을 활성화합니다.)
- `--solver <auto|portfolio|capability>` — 기본값 `auto`.
  검증 디스패치 모드(`auto`, 병렬 `portfolio`, 또는 `capability` 라우팅)를
  선택합니다. 알 수 없는 값은 허용되는 값 목록과 함께 오류를 발생시킵니다.
- `--timeout <SECONDS>` — 기본 솔버 제한 시간(기본값 `120`).
  전략별 배수가 적용됩니다: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — `Certified` 전략이 증명 추적(proof trace)을
  내보낼 때 선호하는 증명 인증서 형식입니다(`verum-native | canonical |
  alethe`). 기본값은 `verum-native`입니다. 인증서 내보내기에만 영향을 주며,
  의무(obligation)를 해소하는 내부 엔진을 변경하지는 않습니다.

**범위**:
- `--function <NAME>` — 단일 함수만 검증합니다.
- `--diff <GIT_REF>` — 지정한 ref 이후 소스가 변경된 함수만 검증합니다
  (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  CI에 적합합니다: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — `verum.toml`에서 이름이 지정된 `[verify.profiles.<NAME>]`
  프로파일을 적용합니다. CLI 플래그가 프로파일보다 우선하며,
  프로파일은 최상위 `[verify]` 블록보다 우선합니다.

**예산 및 캐시**:
- `--budget <DURATION>` — 프로젝트 시간 예산을 설정합니다(`120s`, `2m`, `1h` 또는 초 단위 숫자). `FILE`과 함께 사용하면 CLI는 경고를 출력하고 예산을 무시합니다.
- `--cache` — 디스크 증명 캐시를 채우고 읽습니다(기본 경로:
  `.verum/verify-cache`).
- `--closure-cache` — 정리별 클로저 해시 증분 검증 캐시를 활성화합니다
  (기본 루트 `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — 클로저 캐시 루트 디렉터리를 재정의합니다
  (`--closure-cache`를 암묵적으로 포함합니다).
- `--distributed-cache <URL>` — 공유 캐시를 지정합니다(예: `s3://bucket/path` 또는
  `redis://host/`). 실행 간 CI 증명 재사용을 위해 연결됩니다.
- `--ladder` — `@verify(strategy)` 의무를 타입이 지정된 검증 래더 디스패처로
  라우팅하고 정리별 판정(`Closed`, `Open`, `DispatchPending`, `Timeout`)을 방출합니다.
  선언된 전략에 `thorough` 또는 `certified`가 하나라도 있으면 대기 중인 정리를 `pending_strict`에 한 번만 집계합니다. `totals`의 `dispatch_pending`에는 `pending_strict`가 포함됩니다. `hard_failures`가 양수이면 종료 코드는 `105`입니다. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — `--ladder`의 출력 형식입니다(기본값 `plain`).

**프로파일링**:
- `--profile` — 분석, 증명 준비, 검증 각각에 소요된 시간을 표시합니다.
- `--profile-obligation` — `--profile`을 활성화하고 실패한 시도를 포함해 가장 느린 검사 최대 10개를 나열합니다.
- `--export <PATH>` — `--profile`을 활성화하고 JSON 리포트를 저장합니다. 단일 파일의 경우 `verum verify src/main.vr --export report.json`을 사용하십시오.
  프로젝트 보고서는 각 파일의 결과를 `files[].status`에 기록합니다. 증명 전략은 보통 `mode`에 기록하지만, `mode`가 `compare`이면 `comparison_strategy`에 기록합니다. 프로젝트 검사에서 비교 없이 `--mode runtime`만 사용하면 CLI는 일반 텍스트를 출력하고 `--budget`과 `--export`를 무시합니다.
  정리의 경우 `counterexample`을 사용하기 전에 `status`를 먼저 확인하십시오. `timeout`은 시간 예산 소진, `interrupted`는 솔버 중단, `inconclusive`는 검사가 목표를 결정하지 못했음을 의미합니다. `failed`에 반례(counterexample)가 없다면 증명이 미해결로 남은 이유를 확인하기 위해 `diagnostic`을 읽으십시오. 보고된 모델이 있는 경우에만 확인할 입력값이 제공됩니다.

**디버깅**:
- `--dump-smt <DIR>` — 생성된 모든 SMT-LIB 질의를 의무당 하나의 파일
  (`<function>-<idx>.smt2`)로 덤프합니다. 검증기는 계속 실행되며 덤프는
  부수 효과입니다. 덤프된 질의는 `--check-smt-formula`로 재실행할 수 있습니다.
- `--check-smt-formula <SMT_FILE>` — 검증기를 우회하고 원시 SMT-LIB 2 파일을
  구성된 솔버로 직접 전달해 `sat | unsat | unknown`을 출력합니다.
  위치 인자 `FILE`과 함께 사용할 수 없습니다.
- `--solver-protocol` — 모든 솔버 송수신 내용을 stderr에 기록합니다(접두사
  `[→]` / `[←]`). 솔버 간 특이 동작을 진단할 때 유용합니다.
- `--show-cost` — SMT 의무 비용 모델을 출력합니다.
- 프로젝트 대상 실행에서 `--compare-modes`는 증명 검증을 단순 검사와 비교합니다.

**대화형 / 통합**:
- `--interactive` — 의무를 한 번에 하나씩 단계별로 진행합니다.
- `--interactive-tactic` — Ltac2 스타일 택틱 REPL로, 목표를 출력하고
  한 줄씩 택틱을 입력받습니다.
- `--lsp-mode` — 진단을 stdout에 줄바꿈으로 구분된 JSON LSP `Diagnostic`으로
  방출합니다(사람용 리포트는 억제됩니다). JSON-RPC를 통해 `verum verify`를 파이핑하는 IDE 통합용입니다.

### `verum analyze` {#verum-analyze}

정적 분석 스위트를 실행합니다.

플래그:
- `--escape` — CBGR(권한 기반 세대 참조) 이스케이프 분석입니다.
- `--context` — 기능 권한 컨텍스트 분석입니다.
- `--refinement` — 정제 타입 분석입니다.
- `--all` — 모든 분석을 실행합니다.

### `verum audit` {#verum-audit}

다중 모드 신뢰 경계 감사 도구 — 명시적 플래그로 게이트되는 여러 직교적 감사를
하나의 명령으로 제공합니다. 기본 모드(플래그 없음)는 **의존성 권고(dependency advisories)** +
**정리별 coord 감사**를 실행합니다.

플래그(특정 감사 모드; 하나 선택):
- `--framework-axioms` — 프레임워크별로 그룹화된 모든 `@framework(name, "citation")`
  마커를 열거합니다. 잘못된 형식의 마커가 있으면 0이 아닌 값으로 종료합니다.
- `--kernel-rules` — `verum_kernel`이 구현한 38개의 커널 추론 규칙을 출력합니다
  (감사자용 TCB 열거: Structural 9개, Cubical 6개, Refinement 4개,
  Quotient 3개, Inductive 3개, SMT/Axiom 2개, Diakrisis 11개).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  증명 아티팩트를 재검사하고, 커널 건전성(soundness) 커버리지를 점검하며,
  등록된 신뢰 확장을 보고합니다.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — 내보낸 아티팩트를
  구성된 외부 증명기에서 리플레이합니다.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  독립적인 검사기 구현들 간의 인증서 판정을 비교합니다.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  코드젠 패스 증명(attestation), 리플렉션 타워 레벨, ATS-V 아키텍처 디스차지,
  프레임워크 간 브리지 디스차지를 검사하거나 결합된 감사 번들을 방출합니다.
- `--dependent-theorems <AXIOM>` — 전이적 증명이 `<AXIOM>`에 의존하는 모든 정리를 나열합니다.
- `--epsilon` — ε-원시 연산별로 그룹화된 모든 `@enact(epsilon = …)` 마커를 나열합니다
  (`--framework-axioms`의 쌍대입니다).
- `--coord` — 정리별 `(Framework, ν, τ)` MSFS 좌표입니다
  (기본 활성; `--no-coord`로 플래그 없는 `audit`의 기본 coord 패스를 끌 수 있습니다).
- `--accessibility` — `@accessibility(λ)` 주석이 없는 `@enact` / `EpsilonOf` 마커를
  검사합니다(Diakrisis Axi-4 닫힘 검사).
- `--hygiene` — 인식된 모든 자기 참조 표면 형식을 드러내는 권고 검사입니다.
- `--hygiene-strict` — 모든 최상위 자유 함수 본문을 순회하며 원시 `self`를 찾는 엄격한 검사입니다.
  메서드가 아닌 함수는 `self`를 바인딩할 수 없습니다. `E_HYGIENE_UNFACTORED_SELF` 위반 시 0이 아닌 값으로 종료합니다.
- `--owl2-classify` — OWL 2 분류 감사(서브클래스 닫힘 + 순환 / 서로소 위반)를 수행합니다.
- `--framework-conflicts` — 알려진 비호환 프레임워크 쌍(`uip ⊥ univalence` 등)을 검사합니다.
  충돌이 있으면 0이 아닌 값으로 종료합니다.
- `--round-trip` — 정리별 108.T 왕복 상태
  (Decidable / SemiDecidable / Undecidable)를 출력합니다.
- `--coherent` — 정리별 `@verify(coherent*)` α-cert ⟺ ε-cert 대응 상태를 출력합니다.
- `--proof-honesty` — [증명 본문 인벤토리](../verification/proof-honesty.md)입니다.
  선언 형태, 단일 적용 대상, 파일 진단을 보고합니다.
  기계 판독용 리포트에는 `--format json`을 사용하십시오. 파싱이나 소스 검사에서 파일이 거부되면 오류로 종료합니다.
- `--framework-soundness` — 공리별 K-FwAx 분류(`sound` / `trivial-placeholder`)를 수행합니다.
  감사 시점에 커널 측 `SubsingletonRegime.ClosedPropositionOnly` 게이트를 반영합니다.
- `--coord-consistency` — 정리별 (Fw, ν, τ) 상한(supremum) 불변식
  (`consistent` / `verify-lift` / `missing-framework`)을 검사합니다.
  감사 시점에 커널 측 `check_coord_cite` 검사를 반영하며 `missing-framework` 위반 시 0이 아닌 값으로 종료합니다.

공통 플래그:
- `--details` — 권고별 전체 상세 정보를 출력합니다.
- `--direct-only` — 전이적 의존성을 건너뜁니다.
- `--no-coord` — 기본으로 켜진 정리별 coord 감사를 비활성화합니다.
- `--format <plain|json>` — 기본값은 `plain`입니다. `json`은 CI 강제 적용을 위한
  안정 스키마 출력입니다(예: PR이 새 프레임워크 공리 의존성을 추가하면 빌드 실패 처리).

`--format json`과 함께 호출되면 각 감사 모드는 다음 중 하나를 방출합니다:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`

개별 감사에 대한 자세한 내용은 다음을 참고하시기 바랍니다:
- [증명 정직성 감사](/ko/docs/verification/proof-honesty)
- [좌표 일관성 + 프레임워크 건전성](/ko/docs/verification/coord-consistency-audit)
- [MSFS 좌표](/ko/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

연결된 백엔드, 고급 기능 행렬(보간, 합성, 어브덕션), 권장 피처 활성화 등
검증 툴체인을 진단합니다. 사용자 코드는 건드리지 않습니다.

플래그: `--json`.

### `verum smt-stats` {#verum-smt-stats}

가장 최근 검증 세션의 라우팅 통계를 읽습니다.

플래그:
- `--json`.
- `--reset` — 출력 후 통계를 초기화합니다.

## 증명 도구 {#proof-tooling}

증명 레인 명령어는 커널 검사 가능 인증서(`.vproof`), 택틱 스크립트,
검증 캐시에서 동작합니다. 이 명령어들은 모두 전역 `--verbose` / `--quiet` / `--color <auto|always|never>`
플래그를 지원하며, 아래의 명령어별 목록에서는 생략되어 있습니다.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

`.vr` 소스 파일의 정리를 커널 검사 가능 `.vproof` 인증서로 정교화(elaborate)합니다.

플래그:
- `--output-dir <DIR>` — 방출되는 `.vproof` 파일의 출력 디렉터리입니다
  (기본값: `<source-dir>/elaborated/`).
- `--allow-empty` — 생성된 인증서가 0개여도(모든 정리가 건너뛰어짐) 0으로 종료합니다.
  이 플래그가 없으면 전체 건너뛰기 실행은 오류가 됩니다. 빈 성공은 연결되지 않은 게이트와
  구분할 수 없으며 CI에서 통과로 읽히기 때문입니다.

### `verum check-proof <FILE>` {#verum-check-proof}

커널을 통해 `.vproof` 증명 인증서를 재검증합니다.

플래그:
- `--meta-mode` — 유니버스 리프트 재검사: 모든 `Universe(n)`을 `Universe(n + 1)`로
  해석하여 커널을 다시 실행합니다. 즉, 증명을 엄격하게 더 높은 유니버스에서 리플레이합니다.
  닫힌 인증서는 리프트 0에서 수락될 때와 모든 더 높은 리프트에서 수락되는 것이
  동치여야 하며(유니버스 누적성), 불일치가 발생하면 시프트 구현 버그이거나
  증명 구조에 건전하지 않은 유니버스-항등식 의존성이 있음을 의미합니다. 게시 전 건전성 점검으로 유용합니다.
- `--meta-lift <LIFT>` — 명시적 리프트 수준입니다(`--meta-mode`는
  `--meta-lift 1`이며, `--meta-lift 0`은 기본 실행과 동일합니다).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

초점이 맞춰진 목표에 대한 증명 의무 제안을 초안으로 작성합니다.

플래그:
- `--theorem <THEOREM>` — 정리 이름입니다(진단 레이블 지정 및 이력 귀속에 사용).
- `--goal <GOAL>` — 초점이 맞춰진 목표의 명제 표현입니다. 여러 줄 목표의 경우 `--goal -`로 표준 입력을 통해 파이핑하십시오.
- `--lemma <NAME:::SIGNATURE>` — 스코프 내 보조정리입니다(반복 가능).
- `--max <MAX>` — 최대 제안 개수입니다(기본값 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

실패 유형에 따라 실패한 증명의 수정안을 제안합니다.

플래그:
- `--kind <KIND>` — 실패 유형 태그입니다.
- `--field <KEY=VALUE>` — 유형별 구조화 필드입니다(반복 가능).
  필수 키는 유형마다 다르며, 필수 키가 누락되면 해당 키 이름을 포함한 `InvalidArgument` 오류가 발생합니다.
- `--max <MAX>`(기본값 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

단계별 택틱 피드백을 제공하는 실시간 증명 REPL입니다. 하위 명령어:

- `batch` — 파일(`--commands`) 및/또는 반복된 `--cmd` 플래그를 CLI 순서대로 연결하여
  REPL 명령을 비대화형으로 실행합니다.
- `tree` — 일련의 택틱을 적용하고 결과 증명 트리를 Graphviz DOT 형식으로
  방출합니다(`dot -Tsvg`에 적합). 커널이 거부하면 0이 아닌 값으로 종료합니다.

### `verum tactic <COMMAND>` {#verum-tactic}

택틱 콤비네이터 카탈로그 인터페이스입니다. 하위 명령어:

- `list` — 표준 카탈로그의 모든 콤비네이터와 한 줄 의미 요약을 출력합니다.
- `explain` — 단일 콤비네이터에 대한 전체 구조화 문서를 출력합니다.
- `laws` — 표준 대수적 법칙 인벤토리를 출력합니다.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

LCF 스타일의 fail-closed LLM 택틱 제안기 — 제안은 커널 검사를 통과한 경우에만
인정되며 절대 직접 신뢰되지 않습니다. 하위 명령어:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

SMT 인증서 검사 및 어댑터 리포트입니다. 구조적 검사는 논리적 증명 리플레이가
아닙니다. [지원되는 동작](/ko/docs/tooling/cert-replay)을 참고하시기 바랍니다.
하위 명령어: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

클로저 해시 증분 검증 캐시입니다. 하위 명령어:

- `stat` — 요약 통계: 엔트리 수, 크기, 적중률.
- `list` — 캐싱된 모든 정리 이름.
- `get` — 단일 레코드(지문 + 판정).
- `clear` — 모든 캐시 엔트리를 제거합니다(멱등성 보장).
- `decide` — 캐시를 프로브하여 주어진 지문에 대해 Skip / Recheck를 보고합니다.

### `verum cubical <COMMAND>` {#verum-cubical}

Cubical / HoTT 원시 요소 카탈로그입니다. 하위 명령어:

- `primitives` — 모든 원시 요소와 한 줄 의미 요약을 출력합니다.
  `--category`로 `identity` / `path_ops` / `induction` / `transport` /
  `composition` / `glue` / `universe` 중 하나로 필터링합니다.
- `explain` — 단일 원시 요소에 대한 전체 구조화 문서를 출력합니다.
- `rules` — 모든 계산 / 축약 규칙을 출력합니다.
- `face` — face 공식(예: `i = 0 ∧ j = 1`)을 파싱하고 검증합니다.

## 프로파일링 {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

소스 파일 또는 현재 cog를 검사하고 컴파일러가 수행한 작업을 보고합니다.
섹션 플래그를 지정하지 않으면 사용 가능한 모든 섹션을 포함합니다.

| 옵션 | 리포트에 포함되는 근거 |
| --- | --- |
| `--cpu`, `--compilation` | 검사에 걸린 전체 경과 시간(wall-clock time)과 타이밍을 기록한 개별 컴파일러 단계의 시간입니다. |
| `--memory` | 컴파일러가 기록한 참조 티어와 소스 기준 함수별 CBGR 비용 추정치입니다. JSON 리포트에는 모델 가정이 포함됩니다. |
| `--cache` | 컴파일러의 CBGR 분석 캐시에 유지된 엔트리 수입니다. |
| `--all` | 한 번의 검사에서 세 섹션을 모두 포함합니다. |
| `--functions a,b` | 정확한 단순 이름 또는 정규화된(qualified) 이름으로 함수 추정치를 필터링합니다. 컴파일러 타이밍과 티어 횟수는 전체 검사를 대상으로 합니다. |
| `--hot-threshold PCT`, `--suggest` | 모델링된 CBGR 오버헤드가 임계값에 도달한 함수를 표시합니다. 기본값은 5퍼센트입니다. |
| `--precision us`, `--precision ns` | 경과 시간을 마이크로초 또는 나노초 단위로 표시합니다. |
| `--json`, `-o PATH` | stdout으로 단일 JSON 문서를 방출하거나 지정한 파일에 리포트를 기록합니다. 두 옵션을 함께 사용할 수 있습니다. |

프로젝트 모드는 일반 프로젝트 검사의 일부로 임포트와 설치된 의존성을 함께 검사합니다.
검사 오류가 발생하면 실패로 종료합니다. 프로그램의 실행 성능을 측정하려면 벤치마크를 사용하십시오.

## 문서 및 진단 {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

오류 코드(예: `E0312` 또는 접두사 없는 `0312`)에 대한 확장 설명을 출력합니다.

플래그: `--no-color`.

### `verum info` {#verum-info}

컴파일러 정보입니다.

플래그:
- `--features` — 활성화된 빌드 피처입니다.
- `--llvm` — LLVM 버전 / 피처입니다.
- `--all`.

### `verum diagnose` {#verum-diagnose}

`verum` 크래시 리포터가 수집한 크래시 리포트(패닉 및 치명적 시그널,
`~/.verum/crashes/`에 저장됨)를 조회하고 내보냅니다. 전체 형식, 민감 정보 마스킹 정책,
보존 규칙은 **[도구 → 크래시 진단](/ko/docs/tooling/diagnostics)**을 참고하시기 바랍니다.

모든 하위 명령어는 `VERUM_HOME`으로 재정의되지 않는 한 `~/.verum/crashes/`에서 읽습니다.

#### `verum diagnose list` {#verum-diagnose-list}

최근 리포트를 최신순으로 나열합니다.

플래그:
- `--limit <N>`(기본값 20) — 표시할 엔트리 수를 제한합니다.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

단일 리포트를 stdout에 출력합니다. 기본값은 가장 최근 리포트입니다.

플래그:
- `REPORT` — `.log` 또는 `.json` 파일 경로입니다.
- `--json` — 사람용 로그 대신 구조화된 형식을 출력합니다.
- `--scrub-paths` — 출력에서 `$HOME`을 `~`로, 현재 사용자 이름을 `<user>`로 치환합니다.
  디스크의 원본 리포트는 수정되지 않습니다.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

최근 리포트(쌍을 이루는 `.log` + `.json`)를 이슈 첨부에 적합한
단일 `.tar.gz`로 패키징합니다.

플래그:
- `-o, --output <path>`(기본값 `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>`(기본값 5).
- `--scrub-paths` — 아카이브에 포함되는 모든 파일의 경로를 정제합니다.
  `~/.verum/crashes/`의 원본은 그대로 유지됩니다.

#### `verum diagnose submit` {#verum-diagnose-submit}

`gh` CLI를 통해 최근 리포트로 새 GitHub 이슈를 엽니다. 업로드 전에 경로는 항상
정제되며, 사용자가 직접 첨부할 수 있도록 번들 경로가 출력됩니다(`gh` CLI는
이슈 생성 시점에 파일 첨부를 지원하지 않습니다).

플래그:
- `--repo <owner/name>`(기본값 `verum-lang/verum`).
- `--recent <N>`(기본값 3).
- `--dry-run` — 실행하지 않고 `gh` 명령만 출력합니다.

`gh auth login`이 필요합니다. `gh`가 설치되어 있지 않으면 명확한 오류와 함께 종료합니다.

#### `verum diagnose env` {#verum-diagnose-env}

리포터가 설치 시점에 캡처한 빌드/호스트 환경 스냅샷을 출력합니다 —
`verum` 버전, git SHA, 빌드 프로파일, target triple, `rustc --version`, OS, 아키텍처, CPU 코어 수.

플래그: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

크래시 디렉터리의 모든 리포트를 삭제합니다.

플래그:
- `--yes` — 확인 프롬프트를 건너뜁니다.

## 서비스 {#services}

### `verum lsp` {#verum-lsp}

언어 서버입니다.

플래그:
- `--transport <stdio|socket>`(기본값 `stdio`).
- `--port <N>`(`socket` 사용 시 필수).
- 언어 기능 재정의 옵션.

클라이언트는 `initializationOptions.verumStdlibSource`를 `true`로 설정할 수 있습니다. SDK에 일치하는 소스가 있고 서버가 `capabilities.experimental.verumStdlibSource`를 알리면 정의로 이동하거나 Peek으로 미리 볼 때 읽기 전용 `verum-stdlib://<id>/core/…` 문서를 열 수 있습니다. 내용을 가져오려면 서버가 반환한 URI를 그대로 `verum/stdlibSource`에 전달하세요.

### `verum dap` {#verum-dap}

디버그 어댑터입니다.

플래그: `lsp`와 동일한 형식입니다.

## 대화형 환경 {#interactive}

### `verum repl` {#verum-repl}

플래그:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (별칭 `verum playground`) {#verum-studio-workspace-alias-verum-playground}

로컬 또는 원격 개발, 빌드, GPU 노드에서 그래픽 워크스페이스를 엽니다.
`WORKSPACE`의 기본값은 현재 디렉터리(`.`)입니다.

플래그:
- `--host <IP_OR_HOST>` — 바인딩할 인터페이스 IP 또는 호스트 이름입니다(기본값 `127.0.0.1`;
  `VERUM_STUDIO_HOST`도 지원). 원격 노드 호스팅에는 `0.0.0.0`, `::`, 또는 특정 LAN / WireGuard /
  Tailscale IP를 사용하십시오.
- `--port <PORT>` — TCP 수신 포트입니다(`0`은 사용 가능한 임시 포트를 선택합니다).
- `--public-origin <ORIGIN>`(반복 가능) — 리버스 프록시 호스팅을 위한 명시적 공개 오리진입니다
  (예: `https://studio.node1.example.com`; 쉼표로 구분된 `VERUM_STUDIO_PUBLIC_ORIGIN`도 지원).
  허용되는 `Host` 및 `Origin` 헤더를 고정합니다.
- `--token <TOKEN>` — 선택적 사전 공유 Bearer 세션 토큰입니다(`>= 24`자의 공백 없는 출력 가능 문자;
  `VERUM_STUDIO_TOKEN`도 지원). 생략하면 Studio가 시작 시 256비트 CSPRNG 토큰을 새로 생성합니다.
- `--codex <PATH>` / `--agy <PATH>` — 로컬 Codex 또는 Antigravity CLI 실행 파일을 선택합니다.
- `--proof <PATH>` — `verum-source-replay` 소스 증명 워커를 선택합니다.

`--public-origin` 없이 와일드카드 주소(`0.0.0.0` 또는 `::`)에 바인딩된 경우,
Studio는 브라우저의 `Origin` 호스트와 포트가 `Host`와 일치할 것을 요구합니다. Studio는
바인딩된 리스너에서 일반 HTTP로 서비스하므로, 루프백 외부로 Studio를 노출할 때는
HTTPS 리버스 프록시, WireGuard/Tailscale, 또는 SSH 포트 포워딩을 통해 TLS를 종단하십시오.

**[Verum Studio](/ko/studio)** 및 **[Studio 레퍼런스 매뉴얼](../tooling/studio.md#local-and-remote-node-hosting)**을 참고하시기 바랍니다.

### `verum cache <COMMAND>` {#verum-cache}

디스크에 저장된 VBC 캐시를 조회하고 관리합니다. 스크립트와 로컬 프로젝트는 같은 디렉터리에 별도의 항목을 저장합니다. 기본 디렉터리는 `$HOME/.verum/script-cache`입니다. 모든 하위 명령에서 `--root <DIR>`로 다른 디렉터리를 지정할 수 있습니다.

외부 의존성이 없고 환경 변수로 설정을 재정의하지 않은 로컬 프로젝트는 이전 검사에서 오류와 경고가 없었다면 인터프리터가 바이트코드를 재사용할 수 있습니다. 재사용하기 전에 Verum은 매니페스트, 소스 파일 목록, 각 파일의 내용이 바뀌지 않았는지 확인합니다.

하위 명령어:
- `path` — 해석된 캐시 루트 디렉터리를 출력합니다.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — 캐싱된 엔트리를 표시합니다(`--limit 0`은 무제한, `--json`은 NDJSON 방출).
- `clear [-y|--yes]` — 캐시의 모든 엔트리를 삭제합니다(`--yes`는 확인 건너뜀).
- `gc [--max-size BYTES] [--dry-run]` — 총 크기가 `--max-size` 이하가 될 때까지 가장 오래전에 접근된 엔트리부터 축출합니다(`K`/`M`/`G` 이진 접미사 지원; 기본값 `256M`).
- `show <KEY>` — 64자 BLAKE3 16진수 키 또는 고유한 접두사(최소 4자리 16진수 문자)로 단일 엔트리의 메타데이터를 표시합니다.

### `verum serve --agent` {#verum-serve-agent}

`Content-Length` 프레이밍을 사용하는 JSON-RPC를 통해 stdio로 기계용 에이전트 프로토콜(Agent Protocol)을
서비스합니다(`stdout`은 프로토콜 프레임만 방출합니다).

### `verum hooks <COMMAND>` {#verum-hooks}

현재 저장소에 대해 Verum이 관리하는 git 훅을 관리합니다.

하위 명령어:
- `install` — `verum lint --since HEAD --severity error` 및 `verum fmt --check`를 실행하는 `.git/hooks/pre-commit`을 설치합니다.
- `uninstall` — Verum이 관리하는 pre-commit 훅을 제거합니다(Verum이 관리하지 않는 훅의 삭제는 거부합니다).
- `status` — 훅이 설치되어 있고 Verum에 의해 관리되는지 여부를 보고합니다.

## 진단, 동등성 및 아키텍처 {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

툴체인 설치 상태 점검(health check)을 실행합니다.

플래그:
- `--json` — 사람용 출력 대신 점검 항목당 하나의 NDJSON 객체를 방출합니다.
- `--strict` — 실패뿐만 아니라 경고가 발생해도 0이 아닌 값으로 종료합니다.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

`.vr` 파일을 VBC 인터프리터와 LLVM AOT로 한 번씩 실행합니다. 실행에 실패하거나 실행 경로를 확인할 수 없거나 `stdout`이 한 바이트라도 다르면 종료 코드 `3`을 반환합니다.

플래그:
- `--json` — 기계 판독용 동등성 리포트를 방출합니다.

### `verum inspect <BINARY>` {#verum-inspect}

소스 파일 없이 컴파일된 Verum AOT 바이너리에 내장된 ATS-V `Shape` 매니페스트를
읽습니다.

플래그:
- `--json` — 원시 매니페스트 JSON을 출력합니다.

### `verum arch <COMMAND>` {#verum-arch}

ATS-V 아키텍처 타입 시스템(Architectural Type System) 작업입니다.

하위 명령어:
- `query` — 추론된 전이적 기능 권한 표면, `@arch_module` 핀, 양방향 판정을 검사합니다(`--json`은 기계 계약을 방출합니다).
- `explain` — cog에 대한 구조화된 `Shape` 데이터, 안티패턴 탐지 결과, 제안을 출력합니다.
- `catalog` — 표준 안티패턴 코드(`ATS-V-AP-NNN`)를 나열합니다.
- `check` — `.vr` 파일을 파싱하고, `@arch_module(...)` 속성을 추출하며, 안티패턴 카탈로그를 실행하여 위반 사항을 보고합니다.

### `verum benchmark <COMMAND>` {#verum-benchmark}

증명 시스템 전반에 걸쳐 형식 검증 벤치마크 스위트를 실행하고 비교합니다.

하위 명령어:
- `run` — 단일 시스템을 대상으로 스위트를 실행하고 원시 결과를 방출합니다.
- `compare` — 여러 시스템에서 실행하고(`--system`으로 대상 필터링) 비교 행렬을 방출합니다.
- `metrics` — 지원되는 메트릭과 각 메트릭의 `higher_is_better` 방향을 나열합니다.

## 패키징 {#packaging}

### `verum package publish` {#verum-package-publish}

레지스트리에 배포합니다.

플래그:
- `--dry-run`.
- `--allow-dirty` — 커밋되지 않은 변경 사항이 있어도 배포합니다.

### `verum package search <query>` {#verum-package-search}

플래그: `--limit <N>`(기본값 10).

### `verum package install <name>` {#verum-package-install}

플래그: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

표준 라이브러리 자체를 굽는 데 사용되는 것과 동일한 전역 등록 파이프라인을
로컬 cog에 적용하여 `.vbca` 아카이브로 사전 컴파일합니다. `Verum.toml`에서
cog 이름과 버전을 읽고 소스 트리를 순회한 뒤, 표준 레지스트리 경로인
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`에 아카이브를 기록합니다.
사전 컴파일된 cog를 배포하면 형식과 선언 메타데이터가 소비 측 툴체인과 호환될 때
소비자가 소스를 다시 컴파일하는 과정을 건너뛸 수 있습니다.

컴파일러가 알 수 없는 아카이브 필드 가시성(unknown archived field visibility),
모호한 문자열 식별자(ambiguous string identity), 또는 누락된 호출 가능 선언 권한(missing callable declaration authority)을
보고하는 경우, 현재 툴체인을 사용하여 `verum cog precompile --cog-dir <DIR>`로
선언 cog를 다시 빌드하십시오. 소스 디렉터리에는 `Verum.toml`이 포함되어 있어야 합니다.
다시 빌드하면 현재 스키마에 맞는 컴파일러 메타데이터 캐시도 재생성됩니다. 버전 헤더를 편집하는 것만으로는
누락된 필드 정책, 소스 타입 등식, 또는 캡처 소유권을 복구할 수 없습니다.
[아카이브 호환성](/ko/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility)을 참고하시기 바랍니다.

플래그:
- `--cog-dir <DIR>` — `Verum.toml`이 포함된 cog 디렉터리입니다(기본값: 현재 디렉터리).
- `--out <FILE>` — 출력 `.vbca` 경로를 재정의합니다.
- `--target <TRIPLE>` — 컴파일 대상 target triple입니다(기본값: 호스트).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

레지스트리에서 배포된 `.vbca`가 해당 소스의 새로운 로컬 사전 컴파일 결과와
**바이트 단위로 동일한지** 검증합니다(재현성 / 변조 검사). 세 가지 모드가 있습니다:

- **로컬:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **타르볼:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **원격:** `<name>@<version> [--registry <URL>]` — 레지스트리에서 소스 타르볼과
  기준 아카이브를 모두 가져와 로컬에서 사전 컴파일한 뒤 바이트 단위로 비교합니다.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Cog 배포 레지스트리 작업입니다.

하위 명령어: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

표준 라이브러리 `.vbca` 아카이브 및 로컬 SDK 소스 관리입니다. 일반
`verum build`, `verum run`, `verum test` 명령어는 인접한 `core/` 소스 트리 없이도
바이너리에 내장된 사전 컴파일 아카이브를 직접 사용합니다. 로컬 SDK 소스 트리는
소스를 순회하는 도구(`verum audit`, LSP 정의로 이동, 디버거 단계별 실행)에만 필요합니다.

하위 명령어:
- `check` — 선택한 타겟의 선언에 대해 지정한 표준 라이브러리 모듈을 타입 검사합니다.
- `precompile` — `core/`를 `.vbca` 아카이브로 사전 컴파일합니다(기본값 `target/precompiled-stdlib/runtime.vbca`; `--stdlib-path`로 소스 경로 재정의).
- `install` — 소스 순회 도구(`verum audit`, LSP, 디버거)를 위해 일치하는 표준 라이브러리 SDK 소스 트리를 `~/.verum/sdk-<blake3-prefix>/core/`에 설치합니다.
- `verify` — 디스크상의 SDK blake3 다이제스트를 다시 계산해 실행 중인 컴파일러의 내장 아카이브 접두사와 비교하고 불일치 시 0이 아닌 값으로 종료합니다.
- `list` — `~/.verum/` 아래에 설치된 Verum SDK 트리를 나열하며, 실행 중인 바이너리와 일치하는 항목을 표시합니다.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

`.vbc` / `.vbca` 아카이브 헤더 또는 바이트코드 페이로드를 검사합니다.

플래그:
- `--raw` — 스크립팅용 단일 행 `key=value` 출력을 방출합니다.
- `--dump-fn <SUBSTRING>` — 이름에 `<SUBSTRING>`이 포함된 모든 함수의 바이트코드를 덤프합니다.
- `--string <ID>` — 문자열 테이블 식별자(예: `CallM` 메서드 선택자)를 해당 이름으로 해석합니다.

### `verum tree` {#verum-tree}

의존성 트리입니다.

플래그:
- `--duplicates`.
- `--depth <N>`.

## 워크스페이스 {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

모든 워크스페이스 멤버에서 명령어를 실행합니다.

## 설정 {#configuration}

### `verum config show` {#verum-config-show}

`verum config show`는 명령줄 옵션을 적용한 뒤 `verum.toml`을 검증합니다. `debug_info`를 명시하면 `-Z codegen.debug_info=<MODE>`로 재정의한 내용까지 반영해 표시합니다. 지정하지 않으면 `[profile.dev].debug`가 `true`일 때 `line`을, `false`일 때 `none`을 표시합니다. JSON 필드는 `features.codegen.debug_info`입니다.

플래그:
- `--json` — 기계 판독용 출력입니다(릴리스 전반에서 안정 스키마 유지).
- `-Z key=val` — 지원되는 언어 기능 설정을 재정의합니다.
- `--tier interpret|aot` — 티어 재정의 효과를 미리 봅니다.
- 기타 모든 언어 기능 재정의(`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …)도 반영됩니다.

### `verum config validate` {#verum-config-validate}

빌드하지 않고 `verum.toml`을 검증합니다. 성공 시 0으로 종료하고,
잘못된 값이 있으면 진단 메시지와 함께 0이 아닌 값으로 종료합니다(열거형 오타에 대한 "이것을 의도하셨나요(did you mean)" 제안 포함).

플래그:
- `-Z key=val` 및 언어 기능 재정의 — 병합된 유효 설정을 대상으로 검증이 실행되므로
  CLI 플래그로 인한 비호환 조합도 함께 포착됩니다.

## 증명 내보내기 {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

단일 소스 파일에 대한 버전 지정 타입드 IR(`typed-ir`) 또는 프로젝트에 대한
OWL 2 함수형 구문 온톨로지(`owl2-fs`)를 내보냅니다. 외부 증명 보조기 대상
(`dedukti`, `coq`, `lean`, `agda`, `metamath`)은 명제 보존적인 정확한 증명 변환이
불가능하므로 출력 파일을 생성하거나 교체하기 전에 인식되어 거부됩니다.

`verum export-proofs`는 동일한 형식 제한과 증명 대상 거부를 가지는 `verum export`의 별칭입니다 —
[증명 내보내기](../verification/proof-export.md) 및
[검증 CLI 워크플로](../verification/cli-workflow.md)를 참고하시기 바랍니다.

플래그:
- `--to <FORMAT>` — `typed-ir`(버전 지정 타입드 AST) 또는 `owl2-fs`(온톨로지).
- `[FILE]` — `typed-ir`의 필수 소스 파일입니다. `owl2-fs`에서는 사용되지 않습니다.
- `-o <PATH>` / `--output <PATH>` — 출력 파일 경로입니다(기본값: `typed-ir`은 `<source>.vtir`,
  `owl2-fs`는 `certificates/owl2-fs/export.ofn`).
- `--with-provenance` — `<output>.provenance.json`에 온톨로지 출처(provenance) 사이드카를
  방출합니다(검사된 정리가 아닌 소스 귀속을 기록하며, `typed-ir`에서는 사용되지 않습니다).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

`verum export`의 인바운드 대응 명령어 — 다른 증명 시스템*으로부터* 정리 명세를
Verum으로 가져옵니다. `coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle`,
또는 `hol`의 소스 파일을 파싱하고 발견된 선언을 렌더링합니다.

플래그:
- `--from <SYSTEM>` — 소스 시스템입니다(위 목록 참고).
- `--out <PATH>` — stdout 대신 파일에 렌더링된 출력을 기록합니다.
- `--format <FORMAT>` — `skeleton`(기본값 — `.vr` 소스 방출),
  `json`(도구용 구조화 페이로드), 또는 `summary`(사람이 읽을 수 있는 목록).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

지식 베이스 형식을 Verum 타입으로 임포트합니다. 지원되는 소스 형식은
**OWL 2** 함수형 구문(`--from owl2-fs`, 또는 `ofn`)입니다. 임포터는 온톨로지의 클래스와 관계를
Verum 선언으로 모델링하는 `.vr` 파일(기본값 `<input>.vr`, `-o/--output`으로 재정의)을 방출합니다.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

프로젝트 전반의 `@extract` / `@extract_witness` / `@extract_contract` 마커를 순회하고
`<DIR>/<decl>.<ext>`(기본값 `extracted/`)에 대상별 프로그램 파일(Verum, OCaml, Lean, 또는 Coq)을 방출합니다.

이것은 *프로그램* 추출(Curry-Howard 계산 내용)이며, 외부 증명기용 *증명 인증서*를
방출하는 `verum export`와는 다릅니다.

플래그:
- `[FILE]` — 선택적 명시적 `.vr` 입력입니다. 생략하면 매니페스트 디렉터리 아래의
  모든 `.vr` 파일을 스캔합니다.
- `--output <DIR>` — 출력 디렉터리입니다(기본값 `extracted/`).

동작:
- 각 마커는 대상당 하나의 파일을 방출합니다. 여러 `@extract(<target>)` 속성을 가진 선언은
  대상마다 하나의 파일을 생성합니다.
- 임의의 `@extract*` 속성에 `realize="<fn_name>"` 키워드를 지정하면 본문 합성을
  단락(short-circuit)하고 지정된 네이티브 함수에 위임하는 얇은 래퍼를 방출합니다 —
  검증된 표면을 런타임 내장 함수(intrinsic)에 바인딩할 때 유용합니다.

전체 가이드는 **[검증 → 프로그램 추출](/ko/docs/verification/program-extraction)**을 참고하시기 바랍니다.

### `verum completions <SHELL>` {#verum-completions}

셸 자동 완성 스크립트를 생성합니다.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

지원 셸: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## 버전 {#version}

### `verum version` {#verum-version}

플래그: `--verbose`.

상세 출력에는 내장된 Git 리비전과 dirty 상태, Unix 초 단위의 빌드 타임스탬프,
실제 Rust 컴파일러 버전 및 target triple이 포함됩니다. 이들은 크래시 리포트에 사용되는 것과
동일한 애플리케이션 소유 값입니다. Git 없는 소스 빌드에서는 리비전과 dirty 상태를 `unknown`으로 보고합니다.

## 언어 기능 재정의 {#language-feature-overrides}

코드를 컴파일하거나 검사하는 모든 명령어(`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`)는 동일한 언어 기능 재정의 옵션 집합을 지원합니다:

:::caution{title="verum verify는 해당하지 않습니다"}
`verum verify`는 컴파일 기능 재정의 플래그를 받지 않습니다 —
`verum verify --tier interpret file.vr`은 `error: unexpected argument '--tier' found`와 함께 종료됩니다.
대신 자체 검증 축(`--mode`, `--solver`, `--timeout`, `--budget`)을 사용합니다.
[검증 → CLI 워크플로](../verification/cli-workflow.md)를 참고하시기 바랍니다.
:::

**상위 수준 플래그:**

| 플래그 | verum.toml 대응 항목 |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**범용 탈출구(escape hatch):**

```
-Z <section>.<field>=<value>
```

매니페스트 내의 임의의 점 표기 경로입니다(예: `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**우선순위**(낮음 → 높음): 기본값 < `verum.toml` < 상위 수준 플래그 < `-Z` 재정의.

유효하지 않은 `-Z` 키는 모든 유효한 접두사를 나열하는 설명적 오류를 생성합니다.
오타가 있으면 "이것을 의도하셨나요(did you mean)" 제안을 표시합니다.

## 환경 변수 {#environment-variables}

```
VERUM_HOME                  # 툴체인 루트(기본값 ~/.verum)
VERUM_LOG                   # 로그 수준(trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # 패키지 배포용 Bearer 토큰
VERUM_NO_CHECK_CACHE        # 1로 설정 시 verum check 영구 CheckCache 우회
VERUM_STUDIO_HOST           # verum studio / verum-studio의 기본 --host
VERUM_STUDIO_PUBLIC_ORIGIN  # Studio 리버스 프록시용 쉼표로 구분된 --public-origin 목록
VERUM_STUDIO_TOKEN          # 사전 공유 Studio 세션 토큰(>= 24자)
```

SMT 라우팅 텔레메트리는 환경 변수가 아니라 `verum build --smt-stats` 또는
`verum.toml`의 `[verify].enable_telemetry` / `[verify].persist_stats`를 통해
구성합니다.

`verum package publish`는 자격 증명 파일보다 `VERUM_REGISTRY_TOKEN`을 먼저 읽습니다.
인증 및 배포 요구사항은 [Cog 패키지](/ko/docs/tooling/cog-packages#publishing)를 참고하시기 바랍니다.

## 함께 보기 {#see-also}

- **[도구 → CLI](/ko/docs/tooling/cli)** — 사용 중심 개요입니다.
- **[검증 → 점진적 검증](/ko/docs/verification/gradual-verification)** — verify `--mode` 전략입니다.
- **[아키텍처 → SMT 통합](/ko/docs/architecture/smt-integration)** — `smt-info` / `smt-stats` 내부 동작입니다.
