---
sidebar_position: 9
title: "코그 (cog)"
description: "매니페스트, 컴파일된 아카이브 검사, 서명 및 의존성 해결을 위한 Verum 라이브러리 API입니다."
status: regression-only
locale: "ko"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/ko/docs/stdlib/cog"
---

# `core.cog` — Cog 도구 하위 시스템 {#core-cog-cog-tooling-subsystem}

`core.cog`는 매니페스트 파싱, 컴파일된 `.vbca` 아카이브 검사, 매니페스트 및 소스 바이트 서명, 그리고 의존성 해결을 위한 Verum 라이브러리 API를 제공합니다.

호스트 패키지 CLI는 [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)에 있는 Rust 구현을 사용합니다. 이 CLI는 [패키지 워크플로](/ko/docs/tooling/cog-packages)를 통해 소스 타르볼(tarball)을 배포합니다. 이러한 라이브러리 API들은 별도의 스키마와 통합 한계를 가지며, 이들의 존재가 CLI 명령이나 레지스트리 서비스가 이를 사용한다는 것을 입증하지는 않습니다.

## 구조 {#layout}

| 파일 | 포함된 내용 |
|---|---|
| `mod.vr` | 재내보내기 |
| `manifest.vr` | `CogManifest` 파서 및 포매터 |
| `archive.vr` | `.vbca` 헤더, 모듈 인덱스 및 페이로드 검사 |
| `sign.vr` | 매니페스트 및 소스 해시에 대한 Ed25519 서명 |
| `resolve.vr` | Pubgrub 스타일 의존성 해결 |

## 매니페스트 {#manifest}

식별 테이블은 `[package]`가 아니라 `[cog]`이며, 의존성은 자신의 이름을 포함하는 리스트가 아니라 이름에서 명세로 가는 맵(map)입니다. `build`, `publish` 또는 `workspace` 필드는 없습니다.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // `[cog]` 테이블
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // 자유 형식 `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // SPDX 표현식
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // 예: "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// 이름이 맵의 키이므로 명세는 이름을 반복하지 않으며,
// path/git/workspace 소스는 버전을 암묵적으로 수반하므로
// 버전 제약 조건은 선택 사항입니다.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)`는 TOML을 `Result<CogManifest, ManifestError>`로 파싱하며, `parse_value(&value)`는 기존의 `ConfigValue`를 받습니다. `format_text(&manifest)`는 `Result<Text, ManifestError>`를 반환하고 `format_value(&manifest)`는 `ConfigValue`를 생성합니다. 필수 필드가 누락되면 `ManifestError.MissingField`를 반환합니다. `default_features`는 `[features]` 내부의 `"default"` 키에서 채워지고, 생략되거나 인식되지 않은 `[language].profile` 값은 기본적으로 `LanguageProfile.Application`이 되며, `is_valid_cog_name(&name)`은 `CogName` 구문을 명시적으로 검사합니다(`parse_text`는 파싱된 이름에 대해 이 검사를 실행하지 않습니다).

라이브러리는 `[dev-dependencies]`와 `[build-dependencies]`를 읽는 반면, [호스트 CLI 매니페스트](/ko/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)는 밑줄(`_`)을 사용합니다. 또한 라이브러리는 CLI 의존성 파서가 거부하는 의존성별 레지스트리 및 워크스페이스 소스를 표현합니다. 도구를 구축할 때는 이들을 별개의 스키마로 취급하십시오. 둘 사이의 변환에는 모든 필드에 대한 명시적 검증이 필요합니다.

소스: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## 아카이브 형식 (`.vbca`) {#archive-format-vbca}

32바이트 리틀 엔디안 헤더는 `VBCA` 매직 넘버, 주(major) 및 부(minor) 버전, 플래그, 모듈 수, 인덱스 오프셋 및 인덱스 크기를 포함합니다. 버전 1.0은 모듈 페이로드를 헤더와 인덱스 사이에 저장합니다. 이전 1.0 작성기는 인덱스 크기를 0으로 남겨 두었습니다. 리더는 파일 길이로부터 그 범위를 결정할 수 있습니다.

각 인덱스 엔트리는 32비트 바이트 길이가 접두사로 붙은 UTF-8 이름, 세 개의 부호 없는 64비트 필드(페이로드 오프셋, 저장된 크기, 콘텐츠 해시), 그리고 32비트 의존성 개수에 뒤이은 32비트 모듈 인덱스들을 포함합니다. 작성기는 리틀 엔디안 `UInt64`로 해석된 원본 모듈의 처음 8개 BLAKE3 다이제스트 바이트로부터 모듈 해시를 계산합니다.

| 헤더 플래그 | 값 |
| --- | --- |
| 표준 라이브러리 | 0x01 |
| 압축된 페이로드 | 0x02 |
| 디버그 정보 | 0x04 |
| 소스 맵 | 0x08 |
| 필드 이름 제거됨 | 0x10 |
| 배리언트 이름 제거됨 | 0x20 |
| 제약 조건 제거됨 | 0x40 |
| 프로토콜 세부 정보 제거됨 | 0x80 |

`read_header(&bytes)`는 `Result<ArchiveHeader, ArchiveError>`를 반환합니다. `read_archive_bytes(&bytes)`는 UTF-8 이름, 중복 이름, 의존성 인덱스 및 페이로드 경계를 포함하여 인덱스를 검증하고 `Result<CogArchive, ArchiveError>`를 반환합니다. 결과 `CogArchive`는 `header()`와 전체 입력의 소문자 16진수 SHA-256인 `sha256()`을 노출합니다. `find_module`은 `Maybe<&ModuleEntry>`를 반환하며, `module_bytes`는 압축된 아카이브의 압축 접두사를 포함하여 저장된 바이트를 차용하는 `Maybe<&List<Byte>>`를 반환합니다. `total_payload_size`는 저장된 크기들을 합산합니다. 헤더 플래그 헬퍼 `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map` 및 `is_stripped`는 `ArchiveHeader.flags`를 검사합니다.

`dependency_graph`는 모듈 이름을 해당 의존성들의 이름에 매핑합니다. `topological_order`는 의존성 우선 순서로 `Result<List<Text>, Text>`를 반환하며 순환을 보고합니다. 비동기 함수 `read_archive(&path)`는 `core.io.file.read_async`를 통해 읽습니다. 파일 오류는 `ArchiveError.IoFailure` 안에 원래의 `StreamError`를 전달하므로 호출자는 `kind()`를 검사할 수 있습니다.

[Verum 리더](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) 및 [아카이브 작성기](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ed25519 서명 {#ed25519-signing}

서명 모듈은 정규 매니페스트 JSON 바이트와 소스 아카이브 바이트를 별도로 받습니다.

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature`는 `public_key`, `signature`, `manifest_sha256`, `source_sha256` 및 `signed_at`을 포함합니다. 서명되는 메시지는 매니페스트 다이제스트가 먼저 오는 두 원시 SHA-256 다이제스트의 연결입니다. 호출자가 정규 JSON 표현을 제공해야 하며, 서명 함수는 JSON을 정규화하지 않습니다. 타임스탬프는 엔벨로프(envelope)에 기록되며 서명되는 메시지의 일부가 아닙니다.

`verify_cog`는 두 다이제스트를 재계산하여 엔벨로프와 비교한 뒤 공개 키를 사용해 서명을 검증합니다. 호출자는 이 키가 인가된 배포자의 것임을 별도로 입증해야 합니다. `verify_cog_precomputed_hashes`는 두 개의 기존 `&[Byte; 32]` 다이제스트를 받아 입력 바이트 해싱을 건너뛰며, 해당 다이제스트의 출처에 대한 책임은 호출자에게 있습니다. `signing_message`는 `sign_cog`가 서명하는 64바이트 연결 다이제스트 페이로드를 계산하여 반환합니다.

이러한 라이브러리 서명은 [소스 배포 프로토콜](/ko/docs/tooling/cog-packages#source-archive)에서 허용되지 않습니다.

소스: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## 의존성 해결 {#dependency-resolution}

해결은 비동기적으로 수행되며 `DependencyProvider`로부터 패키지 정보를 얻습니다.

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

제공자는 `list_versions`와 `get_dependencies`를 구현합니다. 또한 패키지 우선순위와 버전 선택을 제어할 수 있습니다. 솔버는 버전 범위, 제약 전파 및 충돌 설명을 사용하여 구체적인 버전을 선택합니다. 솔버는 아카이브 바이트를 가져오거나 인증하지 않습니다.

`range_from_constraint(&requirement, available)`은 제공자의 카탈로그를 값으로 받습니다. 이는 `matches_default`가 허용하는 각 고유 버전 우선순위마다 하나의 단일 원소 구간(singleton interval)을 반환합니다. 카탈로그는 정렬되어 있지 않아도 되며 중복을 포함할 수 있습니다. 예를 들어 `1.2.*`와 같은 요구 사항에 대해 `1.2.1`과 `1.2.3`만 포함된 카탈로그는 그 두 지점을 산출합니다. 이후 `1.2.2`가 릴리스되면 호출자가 갱신된 카탈로그에 대해 요구 사항을 평가할 때 선택 가능해집니다. 시험판(prerelease) 허용 여부는 파싱된 요구 사항의 각 대안을 따릅니다.

`Dependency` 레코드는 패키지와 버전 범위만 포함합니다. 피처 활성화와 개발 의존성 정책은 해당 간선들을 생성하기 전에 처리되어야 하며, 반환된 `Lockfile`에는 표현되지 않습니다. 이 라이브러리 값 역시 호스트 CLI의 디스크 상 락파일(lockfile) 스키마와 다릅니다.

소스: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## 상태 {#status}

| 파일 | 상태 |
|---|---|
| `mod.vr` | **미문서화(undocumented)** — 재내보내기 — 적합성 스위트 아직 없음 |
| `manifest.vr` | **회귀 테스트 전용(regression-only)** — 매니페스트 파싱 및 포매팅 — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **미검증(unverified)** — 아카이브 읽기 — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **미검증(unverified)** — Ed25519 서명 + 검증 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **미검증(unverified)** — 제공자 주도 해결; 피처 및 개발 간선 정책은 호출자 책임 — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## 통합 경계 {#integration-boundaries}

CLI로 작업할 때는 [호스트 매니페스트 참조](/ko/docs/reference/verum-toml)와 [패키지 명령](/ko/docs/tooling/cog-packages)을 사용하십시오. Verum 도구를 구현할 때는 이 라이브러리의 타입과 소스 선언을 사용하십시오. 파서, 아카이브 리더, 리졸버 또는 서명 헬퍼가 자체 검사를 통과하더라도 완전한 배포, 설치 및 빌드 워크플로가 입증되는 것은 아닙니다.
