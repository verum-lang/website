---
sidebar_position: 10
title: "증분 컴파일"
description: "컴파일 캐시, 무효화 경계, 병렬 표준 라이브러리 검사 및 프로파일링입니다."
locale: "ko"
canonicalId: "architecture/incremental-compilation"
canonicalSha256: "8eb5fcf6603c4d82"
slug: "/ko/docs/architecture/incremental-compilation"
---

# 증분 컴파일 {#incremental-compilation}

Verum은 컴파일의 각 단계에서 여러 캐시를 사용합니다. 파싱된 모듈, 컴파일된 스크립트, 네이티브 오브젝트는 서로 다른 입력과 유효성 조건을 가집니다. 한 캐시에서의 적중이 나머지 빌드 과정을 생략할 수 있음을 보장하지는 않습니다.

## 빠른 시작 {#quick-start}

반복적인 증분 `verum check` / `verum build` 실행에서도 콘텐츠 지문이 안정적으로 유지되는 결정론적 순수 모듈을 실행해 봅니다:

```verum
/// Deterministic pure function whose module fingerprint stays stable across incremental builds.
fn fnv_step(hash: Int, byte_val: Int) -> Int {
    (hash * 31 + byte_val) % 1_000_000_007
}

fn main() {
    let mut h = 7;
    h = fnv_step(h, 118);
    h = fnv_step(h, 114);
    assert(h > 0);
    print(f"incremental-compilation fingerprint step = {h}");
}
```

## 캐시 경계 {#cache-boundaries}

| 캐시 | 재사용되는 작업 | 범위 |
|---|---|---|
| 파싱된 모듈 | 소스 파싱 | 소스 해시와 파일 메타데이터를 포함한 모듈 로더 상태 |
| 증분 분석 | 스팬 비의존(span-insensitive) 인터페이스 지문 및 항목 해시 | 컴파일러 및 LSP 분석. 본문만 수정한 경우 캐시된 소비자 검사를 재사용하고 변경되지 않은 소비자를 재타입검사하지 않으면서 정의 스팬을 갱신 |
| 영구 CLI `CheckCache` | 전체 프로젝트 `verum check`의 오류 없음 판정 및 경고 진단 | BLAKE3 프로젝트 지문으로 키가 지정되는 `target/.verum-check-cache/v1.bin` (`VERUM_NO_CHECK_CACHE=1`로 비활성화) |
| 표준 라이브러리 아카이브 및 `VRMETA2` 메타데이터 | 컴파일된 라이브러리 본문 및 샤딩된 `CoreMetadataIndex` 타입 메타데이터 | 검증된 `.vbca` 아카이브와 참조된 표준 라이브러리 모듈별로 필요 시 디코딩되는 제로 카피 샤딩 `VRMETA2` 메타데이터 |
| 스크립트 바이트코드 | 전체 스크립트 컴파일 | `verum run`과 기록된 의존성 클로저 |
| 네이티브 오브젝트 | LLVM 로워링(lowering) 및 오브젝트 생성 | 동일 입력에 대한 적격 반복 AOT 컴파일 |

이러한 메커니즘은 VBC(Verum 바이트코드), LLVM IR, 오브젝트 파일 및 증명 인증서에 대한 단일 함수 단위 캐시를 형성하지 않습니다. 증분 분석 인프라는 모든 명령이 변경되지 않은 모든 함수를 생략함을 보장하지 않습니다.

## 캐시 식별자 {#cache-identity}

스크립트 바이트코드, 영구 `CheckCache` 및 네이티브 오브젝트 캐시는 컴파일러 실행 파일의 콘텐츠 다이제스트를 포함합니다. 변경된 컴파일러는 버전, 파일 길이 및 타임스탬프가 일치한다는 이유만으로 기존 항목을 재사용할 수 없습니다. 다른 경로로 복사된 동일한 실행 파일은 동일한 콘텐츠 식별자를 유지합니다. 실행 파일은 실행 중 불변 상태를 유지해야 합니다.

### 영구 CLI `CheckCache` {#persistent-cli-checkcache}

`verum check`는 오류 없음(`0` errors) 프로젝트 검사 판정을 `target/.verum-check-cache/v1.bin`에 영구 저장합니다. BLAKE3 캐시 키는 다음을 포함합니다:

- 컴파일러 실행 파일의 콘텐츠 식별자,
- 해석된 표준 라이브러리 식별자 및 환경 변수 재정의(`VERUM_STDLIB_ARCHIVE`, `VERUM_CORE_DIR`, `VERUM_STDLIB_PATH`, `VERUM_FULL_STDLIB`, `VERUM_NO_STDLIB_SCOPE`, `VERUM_VERIFY_MODE`),
- 빌드 모드, 검증 모드, 타겟 트리플/CPU/기능, `cfg` 플래그 및 언어 기능,
- `Verum.toml` 매니페스트 바이트, 그리고
- 프로젝트 모듈 및 로컬 경로 의존성 cog 전반의 정렬된 모든 `(module_path, physical_path, content_blake3)` 항목.

실패한 실행은 캐시되지 않습니다. 경고를 생성한 정상 실행은 해당 `Diagnostic` 레코드를 직렬화하며 캐시 적중 시 이를 충실하게 재생합니다. 디스크 I/O 오류는 조용히 성능 저하로 처리되며, `VERUM_NO_CHECK_CACHE=1`을 설정하면 캐시를 완전히 우회합니다.

### 스팬 비의존 인터페이스 지문 및 샤딩된 `VRMETA2` 메타데이터 {#interface-fingerprinting-and-vrmeta2}

증분 IDE 및 컴파일러 분석 중 내보낸 모듈 인터페이스는 소스 바이트 오프셋 및 함수 본문과 무관하게 지문(fingerprint)이 생성됩니다. 의존성에서 본문만 변경되는 수정이 발생하면, 관찰된 인터페이스 지문이 변하지 않은 소비자는 캐시된 타입 검사 결과를 재사용하고 정의 스팬만 제자리에서 갱신합니다. 내보낸 시그니처, 타입 정의 또는 재내보내기(re-export)가 변경되면 인터페이스 지문이 무효화되어 의존하는 소비자를 다시 검사합니다.

표준 라이브러리 타입 메타데이터는 `CoreMetadataIndex`를 통해 열리는 샤딩된 `VRMETA2` 바이너리 형식으로 배포됩니다. 내장 또는 사이드카 `VRMETA2` 인덱스를 열면 처음에는 컴팩트한 최상위 모듈 디렉터리만 디코딩하고(내장 릴리스 사이드카의 경우 제로 카피), 개별 모듈 샤드는 첫 임포트 시 지연 로딩하여 콜드 검사나 LSP 시작 시 전체 표준 라이브러리를 역직렬화하는 일을 피합니다.

스크립트 키에는 소스 바이트, 컴파일 플래그 및 바이트코드 스키마도 포함됩니다. 조회 시 기록된 소스 및 의존성 메타데이터를 확인합니다. 컴파일러 식별자를 읽을 수 없으면 스크립트 키를 생성할 수 없습니다.

네이티브 오브젝트 키에는 입력 소스 바이트, 컴파일러 실행 파일 다이제스트, 선택된 내장 표준 라이브러리 아카이브 다이제스트와 일치하는 선언 메타데이터, 그리고 타겟 및 로워링 구성이 포함되므로, 독립 실행형 SDK 바이너리는 인접한 `core/` 소스 트리 없이도 캐시된 AOT 오브젝트를 재사용할 수 있습니다. 컴파일러 식별자를 사용할 수 없는 경우 해당 컴파일에 대해 오브젝트 재사용이 비활성화됩니다. 명시적 표준 라이브러리 소스 재정의, 주입된 선언, 병합된 프로젝트 모듈 또는 외부 cog, 내장 라이브러리 아카이브가 없는 빌드, 그리고 LTO나 IR 방출처럼 실시간 LLVM 출력이 필요한 모드 등 키가 컴파일을 포괄할 수 없는 경우에는 네이티브 캐시가 우회됩니다.

캐시 수락이 프로그램의 검증 의무를 대체하지는 않습니다. 별도의 검증 경로에 대해서는 [검증 캐싱](/ko/docs/architecture/verification-pipeline#5-6-caching)을 참조하십시오.

## 표준 라이브러리 컴파일 {#standard-library-compilation}

표준 라이브러리 사전 컴파일러(precompiler)는 아카이브를 검사하고 생성하기 전에 소스 입력의 스냅샷을 생성합니다. 생성자 식별자(producer identity)는 로컬 Cargo 의존성 클로저와 지원되는 빌드 입력을 포함합니다. Cargo 매니페스트, 락파일, 로컬 의존성 소스 및 컴파일러 구성이 무효화에 관여합니다. 이는 임의의 빌드 스크립트 환경 변수나 외부 네이티브 도구에 대한 밀폐 실행(hermetic execution)을 보장한다는 의미가 아닙니다.

독립적인 원본 소스 검사는 격리된 타입 검사 상태와 제한된 워커 풀을 사용합니다. 로워링을 진행하기 전에 선택된 모든 모듈이 통과해야 합니다. 독립적인 실패는 함께 수집되며 최종 진단은 소스 순서를 유지합니다. 실패한 실행은 스테이징된 아카이브를 성공 결과로 게시하지 않습니다.

Verum 소스 체크아웃에서 워커 예산을 명시적으로 선택할 수 있습니다:

```bash
verum stdlib precompile --stdlib-path ./core --out ./target/precompiled-stdlib/runtime.vbca --threads 4
```

`--threads 1`은 순차 승인을 선택합니다. 이 옵션을 생략하면 컴파일러의 사용 가능 병렬성 기본값을 사용합니다. 워커 예산은 독립적인 소스 검사를 제어하며, 모든 코드 생성이나 링크 단계를 병렬화하지는 않습니다. 자동 컴파일러 빌드는 `VERUM_PRECOMPILE_THREADS`를 통해 동일한 예산을 받습니다.

아카이브는 일치하는 메타데이터 및 생성자 영수증과 함께 게시됩니다. 캐시된 아카이브는 해당 입력과 일치해야 하며, 오래된 성공 빌드가 다른 소스 트리나 컴파일러에 대해 유효성을 부여하지는 않습니다. 아카이브 생성 및 설치에 대해서는 [CLI 레퍼런스](/ko/docs/tooling/cli)를 참조하십시오.

## 검사 도구 {#inspection-tools}

```bash
verum build --timings
verum cache path
verum cache list --limit 20
verum cache gc --max-size 256M --dry-run
```

`verum cache`는 보통 `~/.verum/script-cache` 아래에 있는 스크립트 바이트코드 캐시를 관리합니다. 이 명령은 함수별 컴파일러 적중률을 보고하거나 네이티브 오브젝트 캐시를 관리하지 않습니다. 네이티브 오브젝트는 프로젝트의 `target/aot-object-cache` 디렉터리를 사용합니다.

컴파일러 조사를 위해 `RUST_LOG=verum_compiler::profile=info`를 설정하면 기록된 컴파일 단계 구간을 확인할 수 있습니다. `verum_compiler::phases::semantic_analysis=debug`를 추가하면 표준 라이브러리 소스 검사와 해당 워커를 식별할 수 있습니다. 측정 시에는 정확한 생성자, 소스 스냅샷, 타겟, 워커 수 및 프로세스 결과를 함께 기록하십시오.

## 성능 해석 {#interpreting-performance}

클린 빌드, 웜 캐시(warm-cache) 재빌드 및 실패한 진단 패스를 별도로 측정하십시오. 실패한 승인 패스는 전체 컴파일 시간이 아닙니다. 최적화되지 않은 컴파일러 빌드 역시 최적화된 배포 실행 파일과는 다른 측정치입니다.

검사가 독립적인 경우 워커 수를 늘리면 처리량이 향상될 수 있지만 동시 메모리 사용량도 증가합니다. 동일한 조건에서 전체 워크로드를 비교하십시오. 캐시 적중이나 소규모 병렬 픽스처만으로는 모든 네이티브 빌드에 대한 보편적 속도 향상이나 바이트 단위 결정론이 입증되지 않습니다.

## 함께 보기 {#see-also}

- [컴파일 파이프라인](/ko/docs/architecture/compilation-pipeline)
- [성능](/ko/docs/guides/performance)
- [모듈과 임포트](/ko/docs/language/modules)
