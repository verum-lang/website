---
sidebar_position: 21
title: 로컬 cog 매니페스트 레지스트리
description: "Verum 문서: 로컬 cog 매니페스트 레지스트리."
locale: "ko"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/ko/docs/tooling/cog-registry"
---

# 로컬 cog 매니페스트 레지스트리 {#local-cog-manifest-registry}

`verum cog-registry`는 로컬 디렉터리에서 검증된 수학(verified-mathematics)
콘텐츠용 JSON 매니페스트를 저장하고 검색합니다. 각 매니페스트는 cog, 선언된
의존성, 재현성 엔벨로프, 증명(attestation) 및 탐색 태그를 기술합니다.

네트워크 레지스트리에 소스 패키지를 배포하고 프로젝트 의존성을 관리하려면
[cog 패키지 명령어](/ko/docs/tooling/cog-packages)를 사용하십시오.
로컬 매니페스트 카탈로그는 자체 JSON 형식과 저장소를 사용합니다. 소스 아카이브를
업로드하거나 의존성을 설치하거나 의존성 클로저를 검증하지는 않습니다.

## 빠른 시작 {#quick-start}

`core.base.semver.SemVer` 순서를 사용해 배포된 cog 버전을 비교하여
마이너 업그레이드 간 호환성을 검증하세요:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## 명령어가 검증하는 대상 {#what-the-commands-verify}

`publish`와 `verify`는 엔벨로프에 기록된 체인 해시(chain hash)를 세 개의 구성 해시
문자열로부터 다시 계산할 수 있는지 검사합니다. 소스 파일, 빌드 환경 또는 컴파일된
산출물로부터 해당 구성 해시들을 다시 계산하지는 않습니다. 따라서 일관된 엔벨로프는
저장된 값들 사이의 내부적 관계만 확인할 뿐, 재현성이나 수학적 정확성을 입증하지는 않습니다.

증명(attestation)은 전달된 메타데이터 그대로 저장됩니다. CLI는 증명 종류별로
보고하거나 필터링할 수 있지만, 서명자를 인증하거나 Ed25519 서명을 검증하거나
증명 검사를 실행하거나 인증서를 리플레이하지는 않습니다. 증명이 없는 매니페스트도
`publish`와 `verify`를 모두 통과할 수 있습니다.

## 명령어 및 저장소 {#commands-and-storage}

모든 하위 명령은 `--output plain|json|markdown`을 허용하며, 기본값은 `plain`입니다.
다음은 명령어 구문이며, 대괄호 안의 인수는 선택 사항입니다:

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root`는 파일시스템 디렉터리를 선택합니다. 이 옵션이 없으면 CLI는 현재 디렉터리와
상위 디렉터리에서 `Verum.toml`(레거시 `verum.toml`도 허용)을 찾아
`<project>/target/.verum_cache/cog-registry`를 사용합니다. 프로젝트 외부에서는
명시적인 루트를 지정하십시오. 루트를 열 때 디렉터리가 존재하지 않으면
lookup 및 mirror 명령을 포함해 디렉터리를 새로 생성합니다.

`--registry-id`의 기본값은 `local`입니다. 이는 로컬 레지스트리를 구분하는 레이블일 뿐,
네트워크 서비스를 선택하거나 배포자를 인증하거나 저장 경로를 변경하지는 않습니다.
매니페스트는 `<root>/<sanitized-name>/<version>.json` 아래에 저장되며,
ASCII 영숫자, `.`, `-`, `_` 이외의 문자는 `_`로 치환됩니다.

`--version`은 선택적으로 비어 있지 않은 `-prerelease` 접미사를 가질 수 있는
`major.minor.patch` 형식을 받습니다. 세 개의 숫자 구성 요소는 부호 없는 32비트 정수
범위에 맞아야 합니다. 이 명령어들은 의존성 버전 범위가 아니라 정확한 버전을 받습니다.

### `publish` {#publish}

`CogManifest` JSON 파일을 읽어 선택한 루트 아래에 저장합니다:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

명령은 일관되지 않은 엔벨로프를 거부합니다. 동일한 저장 경로에 기존 매니페스트가 있고
체인 해시가 다르면 `VersionConflict`와 함께 0이 아닌 종료 코드가 반환됩니다.
체인 해시가 동일하면 아무 작업도 수행하지 않는(no-op) 것으로 간주하여 수락되며,
설명, 태그 및 증명을 포함한 저장된 매니페스트를 그대로 유지합니다.

이 비교는 기록된 엔벨로프 해시만을 대상으로 합니다. 소스 아카이브를 비교하거나
매니페스트 전체를 해시하지 않으며, JSON 파일은 디스크에 일반 편집 가능한 파일로 남습니다.
`publish`는 선언된 의존성을 해석하거나 검증하지 않습니다.

### `lookup` {#lookup}

정확한 이름과 버전 위치의 매니페스트를 읽습니다:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

항목이 없거나, 파일을 읽을 수 없거나, 유효하지 않은 JSON이면 0이 아닌 종료 코드를 반환합니다.
성공적인 JSON 출력은 `publish --manifest`에 바로 사용할 수 있는 단순 매니페스트가 아니라,
`"kind": "Found"`와 중첩된 `"manifest"`를 포함하는 조회 결과 객체입니다.
`lookup`은 유효한 엔벨로프를 요구하지 않으며, 저장된 이름 및 버전이 요청된 경로와
일치하는지도 검사하지 않습니다.

### `search` {#search}

선택적 필터를 원하는 대로 조합할 수 있습니다. 지정된 모든 필터가 일치해야 합니다:

| 옵션 | 일치 기준 |
|---|---|
| `--name` | 매니페스트 이름의 대소문자 구분 부분 문자열 |
| `--paper-doi` | `tags.paper_doi` 내 정확한 항목 |
| `--framework` | `tags.framework_lineage` 내 정확한 항목 |
| `--theorem` | `tags.theorem_catalogue` 내 정확한 항목 |
| `--require-attestation` | 지정된 증명 종류의 존재 여부 |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

필터가 없으면 `search`는 읽을 수 있는 모든 매니페스트를 나열합니다. 읽을 수 없거나
잘못된 형식의 항목은 건너뜁니다. `search`는 탐색 작업이므로, 일치 결과만으로
엔벨로프의 유효성이나 증명의 참 여부가 입증되지는 않습니다.

### `verify` {#verify}

체인 해시를 다시 계산하고 어떤 증명 종류가 존재하는지 보고합니다:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

조회(`lookup`)가 실패하거나 엔벨로프가 일관되지 않으면 명령이 실패합니다.
증명이 누락되어도 실패하지는 않습니다. JSON의 `attestations` 값은 서명 검증이나
증명 검사 결과가 아니라 존재 여부를 나타내는 불리언 값입니다.

### `consensus` {#consensus}

여러 로컬 디렉터리 루트에 걸쳐 기록된 체인 해시를 비교합니다. 하나 이상의
`--mirror`를 지정해야 하며, 각 값은 URL이 아니라 파일시스템 경로입니다:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

CLI는 `Found`로 반환된 매니페스트만 비교하는 라이브러리의 기본 정책을 사용합니다.
결과에는 다음과 같은 경계 조건이 적용됩니다:

| 미러 조회 결과 | `consensus` | `agreed_chain_hash` |
|---|---|---|
| 발견된 매니페스트들이 모두 동일한 체인 해시를 가짐 | `true` | 해당 해시 |
| 발견된 매니페스트들이 서로 다른 체인 해시를 가짐 | `false` | `null` |
| 매니페스트가 전혀 발견되지 않음 | `true` | `null` |

`NotFound` 및 미러별 조회 오류는 발견된 매니페스트 간의 합의를 깨뜨리지 않습니다.
열 수 없는 루트가 있으면 비교 전에 명령이 실패합니다. `consensus`가 false이면
0이 아닌 종료 코드를 반환하지만, 모든 미러에서 누락된 조회 결과도 정상 종료될 수 있습니다.
출력을 가용성의 증거로 간주하기 전에 `per_mirror`를 검사하고 예상되는 `Found`
결과가 있는지 확인하십시오.

이 비교는 엔벨로프 유효성, 저장된 이름/버전 일치 여부, 서명 또는 최소 성공 미러 수를
검사하지 않습니다. 일치하는 해시만으로는 모든 미러가 해당 패키지를 보유하고 있다거나
그 콘텐츠가 신뢰할 수 있음이 입증되지 않습니다. 정족수(quorum)나 신뢰할 수 있는
배포자 키를 지정하는 CLI 플래그는 없습니다.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

인메모리 샘플을 생성하고 그 조회 결과를 출력합니다. 로컬 레지스트리 루트에는
아무것도 기록되지 않습니다. 이 샘플은 합성 콘텐츠와 플레이스홀더 증명 데이터를 사용하는
메타데이터 시연용입니다. `lookup`과 마찬가지로 JSON은 매니페스트를 `Found` 결과
안에 감싸서 출력합니다.

## 재현성 엔벨로프 {#reproducibility-envelope}

생성자는 `input_hash`, `build_env_hash`, `output_hash`로 표현되는 바이트를 제공합니다.
이 필드들은 각각 입력, 빌드 환경, 출력을 기술하기 위한 것입니다. 라이브러리의
`CogReproEnvelope::compute` 헬퍼는 제공된 각 바이트 시퀀스를 BLAKE3로 해시하고
결과를 소문자 16진수로 인코딩합니다. 파일을 탐색하거나 툴체인 레코드를 조립하지는 않습니다.

체인 해시는 후행 줄바꿈 없이 줄바꿈 구분자를 사이에 둔 UTF-8 구성 문자열들에 대해
계산됩니다:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

CLI의 엔벨로프 검사는 매니페스트의 문자열들에 이 공식을 적용합니다.
16진수 형식을 별도로 검증하거나 기반 바이트를 다시 계산하지는 않습니다.
의존성과 증명을 포함한 다른 매니페스트 필드는 이 공식에 직접 포함되지 않습니다.

## 매니페스트 JSON {#manifest-json}

다음은 해시 및 서명 플레이스홀더를 포함한 매니페스트 구조입니다.
`publish`와 함께 파일을 사용하기 전에 실제 콘텐츠에 대해 생성된 값으로 교체하십시오.

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

타임스탬프는 매니페스트에 제공된 Unix 초 단위 값입니다. 의존성 제약 조건은
저장된 문자열일 뿐이며, 이 명령어 군의 어떤 명령도 이를 해석하거나 의존성을 순회하거나
의존성 클로저를 검사하지 않습니다.

### 증명 종류 {#attestation-kinds}

허용되는 종류 이름은 배포자가 선언한 증거 범주를 나타냅니다:

| 종류 | 선언된 증거 범주 |
|---|---|
| `verified_ci` | CI에서의 검증 |
| `honesty` | 증명 정직성(proof-honesty) 감사 |
| `coord` | 검증/프레임워크 주석 일관성 |
| `cross_format` | 교차 형식 검증 또는 내보내기 검사 |
| `framework_soundness` | 프레임워크 건전성 감사 |

종류, 서명자 레이블, 서명 및 타임스탬프는 저장된 값입니다. 이러한 레코드를
배포한다고 해서 해당 이름의 감사가 실행되는 것은 아닙니다. `--require-attestation`
검색 필터는 종류만 확인합니다.

Rust 라이브러리를 통합하는 호출자의 경우, `sign_attestation`과 `verify_attestation`이
명시적으로 제공된 키로 Ed25519 연산을 제공합니다. `MultiMirrorClient::lookup_with_consensus_policy`
또한 명시적인 정족수, 식별자 및 증명 키 요구 사항을 허용합니다. 이들은 별도의 라이브러리 API이며,
위 CLI 명령어들은 이러한 검사를 활성화하지 않습니다.

## 관련 도구 및 구현 {#related-tools-and-implementation}

- [Cog 패키지](/ko/docs/tooling/cog-packages)는 소스 패키지 명령어와 프로젝트 의존성을 설명합니다.
- [SMT 인증서 검사](/ko/docs/tooling/cert-replay)는 별도의 인증서 검사 도구를 문서화하며,
  로컬 매니페스트 카탈로그는 이를 호출하지 않습니다.
- [CLI 핸들러](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)가
  명령어 검증, 출력 및 종료 동작을 정의합니다.
- [레지스트리 라이브러리](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)가
  `CogManifest`, 엔벨로프 계산, 로컬 저장소 및 미러 정책을 정의합니다.
