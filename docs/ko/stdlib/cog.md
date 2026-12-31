---
sidebar_position: 9
title: "코그 (cog)"
description: "코그 매니페스트(verum.toml), 컴파일된 .vbca 아카이브 검사, Ed25519 서명 봉투 및 PubGrub 의존성 해결을 위한 Verum 라이브러리 API."
status: partial
status_detail: "인터프리터 적합성 테스트가 core.cog.{manifest,sign,resolve} 전반에서 통과합니다(매니페스트 파싱 및 TOML 왕복, Ed25519 서명/검증 및 CogSignature 접근자, Dependency와 함께하는 PubGrub VersionRange/Term/PartialSolution 대수). 인터프리터에서의 완전한 .vbca read_header 디코딩과 비동기 resolve() 루프는 별도로 추적되며, 이 라이브러리 API들은 호스트 CLI의 Rust 구현과는 별개로 유지됩니다."
locale: "ko"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/ko/docs/stdlib/cog"
---

# `core.cog` — Cog 도구 하위 시스템 {#core-cog-cog-tooling-subsystem}

**계층:** Ring 4 (`language-services`) · **마운트:** `mount core.cog.*;` 또는 하위 모듈별 `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog`는 코그 매니페스트 파싱 및 포매팅, 컴파일된 `.vbca` 바이트코드 아카이브 검사, 매니페스트와 소스 아카이브에 대한 Ed25519 서명 봉투 생성 및 검증, 그리고 PubGrub 스타일 의존성 해결기(resolver) 실행을 위한 순수 Verum 라이브러리 API를 제공합니다.

호스트 패키지 CLI는 [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)에 있는 Rust 구현을 사용하며 [패키지 워크플로](../tooling/cog-packages.md)를 통해 소스 타르볼(tarball)을 게시합니다. 이러한 라이브러리 API들은 독립적인 스키마와 통합 경계를 가지며, 이들의 존재가 CLI 명령이나 레지스트리 서비스가 이를 직접 호출함을 의미하지는 않습니다.

## Cog API 선택하기 {#choosing-a-cog-api}

| 필요한 기능 | 사용할 항목 | 모듈 |
| --- | --- | --- |
| 순수 Verum으로 `verum.toml` `[cog]` 매니페스트 파싱, 검증 및 포매팅 | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| 컴파일된 `.vbca` 아카이브 헤더, 모듈 테이블 및 의존성 그래프 검사 | `ArchiveHeader`, `ModuleEntry`, `.vbca` 리더 | `core.cog.archive` |
| 매니페스트 및 소스 아카이브의 SHA-256 다이제스트에 대한 Ed25519 봉투 서명 또는 검증 | `CogSignature`, 서명 및 검증 헬퍼 | `core.cog.sign` |
| PubGrub 범위 대수 및 충돌 설명을 이용한 버전 제약 해결 | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| 명령줄에서 패키지 빌드, 테스트 및 게시 | 호스트 `verum` CLI ([패키지 워크플로](../tooling/cog-packages.md)) | 호스트 툴체인 (`verum_cli`) |

## 빠른 시작 {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## 모듈 구조 {#module-layout}

| 하위 모듈 | 용도 |
| --- | --- |
| `core.cog` (`mod.vr`) | `manifest`, `archive`, `sign`, `resolve`의 평탄한 재내보내기 |
| `core.cog.manifest` | `CogManifest` TOML/`ConfigValue` 파서, 검증기 및 포매터 |
| `core.cog.archive` | `.vbca` 헤더, 모듈 인덱스, 페이로드 및 의존성 그래프 검사 |
| `core.cog.sign` | 매니페스트 및 소스 아카이브의 SHA-256 다이제스트에 대한 Ed25519 서명 봉투 |
| `core.cog.resolve` | PubGrub 의존성 솔버, 버전 범위 집합 대수 및 충돌 설명 |

## 매니페스트 {#manifest}

식별 테이블은 `[package]`가 아니라 `[cog]`이며, 의존성은 패키지 이름에서 `DependencySpec`으로 가는 맵입니다. `build`, `publish`, `workspace` 최상위 필드는 없습니다.

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### 매니페스트 함수 및 오류 {#manifest-functions-and-errors}

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | `core.configuration.toml`을 통해 TOML 텍스트를 파싱하고 `parse_value`에 위임합니다 |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | 기존 `ConfigValue` 테이블을 `CogManifest`로 디코딩합니다 |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | `CogManifest`를 보기 좋게 인쇄된 TOML로 포매팅합니다(주석은 보존되지 않음) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | `CogManifest`를 `ConfigValue`로 직렬화합니다(표준 레지스트리 명세에는 짧은 문자열 형식 사용) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$`를 명시적으로 검사합니다(`parse_text`가 자동으로 실행하지는 않음) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | `"application"`, `"systems"` 또는 `"research"`를 반환합니다 |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | 프로파일 태그를 파싱합니다(`parse_value`는 누락되거나 알 수 없는 태그를 `LanguageProfile.Application`으로 기본 설정함) |

| `ManifestError` 배리언트 | 트리거 |
| --- | --- |
| `InvalidToml(Text)` | TOML 구문 또는 직렬화 실패 |
| `MissingField(Text)` | 필수 테이블 또는 필드 부재 (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | 값이 잘못된 `ConfigValue` 타입을 가짐 (`ManifestError`는 `Display`와 `Debug`를 구현함) |
| `InvalidName(Text)` | 잘못된 형식의 코그 이름 |
| `InvalidVersion(Text)` | `cog.version`에서 `SemVer.parse` 실패 |
| `InvalidConstraint(Text)` | 의존성의 유효하지 않은 `SemVerConstraint` |
| `InvalidLanguageProfile(Text)` | 유효하지 않은 언어 프로파일 |
| `InvalidDependencySource(Text)` | 잘못된 형식의 의존성 소스 |
| `InvalidLicense(Text)` | 유효하지 않은 SPDX 라이선스 표현식 |

파싱 시맨틱 참고 사항:

- `default_features`는 `[features]` 내부의 `"default"` 키에서 추출됩니다.
- 테이블 형식 의존성 명세에서 소스 우선순위는 `path` > `git`(`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`입니다.
- 라이브러리는 하이픈이 들어간 `[dev-dependencies]` 및 `[build-dependencies]`를 읽는 반면, [호스트 CLI 매니페스트](../reference/verum-toml.md#dependencies-devdependencies-builddependencies)는 밑줄을 사용하며 의존성별 레지스트리/워크스페이스 필드를 거부합니다. 도구를 연동할 때는 이들을 별개의 스키마로 취급하십시오.

소스: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## 아카이브 형식 (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

VBCA v1.0 아카이브는 32바이트 리틀 엔디안 헤더, 저장된 모듈 페이로드 및 후행 모듈 인덱스로 구성됩니다. 각 인덱스 항목은 32비트 UTF-8 이름 길이와 이름 바이트, 세 개의 64비트 부호 없는 필드(페이로드 오프셋, 저장된 크기, 콘텐츠 해시 — 리틀 엔디안 `UInt64`로 해석된 BLAKE3 다이제스트의 첫 8바이트), 그리고 32비트 의존성 개수와 뒤따르는 32비트 모듈 인덱스들을 저장합니다. 구형 v1.0 작성기는 `index_size`를 `0`으로 남겼으며, 이 경우 인덱스는 EOF까지 이어집니다.

### 상수 및 플래그 {#constants-and-flags}

| 상수 | 값 | 의미 |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | 지원되는 주 형식 버전 |
| `ARCHIVE_VERSION_MINOR` | `0` | 지원되는 부 형식 버전 |
| `ARCHIVE_HEADER_SIZE` | `32` | 고정 헤더 크기(바이트) |
| `FLAG_IS_STDLIB` | `0x01` | 표준 라이브러리 아카이브 |
| `FLAG_COMPRESSED` | `0x02` | 페이로드에 압축 프레이밍 포함 |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | 디버그 메타데이터 포함 |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | 소스 맵 포함 |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | 레코드 필드 이름 제거됨 |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | 합 타입 배리언트 이름 제거됨 |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | 제약 조건 제거됨 |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | 프로토콜 세부 정보 제거됨 |

### 타입 및 오류 배리언트 {#types-and-error-variants}

| 타입 | 필드 / 메서드 |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (전체 아카이브의 64자 소문자 16진수 SHA-256) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, 메서드 `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### 아카이브 함수 {#archive-functions}

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | 비용이 적은 헤더 전용 검증 (매직 넘버, 버전, 모듈 개수 상한) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | 전체 인덱스(UTF-8, 중복 이름, 의존성 경계, 페이로드 경계)를 검증하고, 저장된 페이로드를 복사하며, 아카이브 SHA-256을 계산합니다 |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | `core.io.file.read_async`를 통해 파일을 비동기로 읽고 디코딩합니다. I/O 오류는 `ArchiveError.IoFailure`로 표면화됩니다 |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | 정규화된 모듈 이름으로 선형 조회합니다 |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | 저장된 페이로드 바이트를 대여합니다(`FLAG_COMPRESSED`가 설정된 경우 압축 접두사 포함) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | 모든 모듈 항목의 `data_size` 합계를 구합니다 |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | 인덱스 기반 의존성을 모듈 이름으로 해석합니다 |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | 의존성 우선 위상 정렬을 수행하며, 순환이 있으면 해당 순환을 명시한 `Result.Err`를 반환합니다 |
| 플래그 도우미 | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | `ArchiveHeader.flags`에 대한 비트마스크 검사 |

소스: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) 및 [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ed25519 서명 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign`은 64바이트 연결 값 `SHA-256(manifest_canonical_json) || SHA-256(source_archive)`에 대한 단일 Ed25519 서명으로 매니페스트와 소스 아카이브를 함께 묶습니다. 호출자가 정규 JSON(canonical JSON) 표현을 제공해야 하며, `sign_cog`는 JSON을 정규화하지 않습니다. `signed_at` 타임스탬프는 봉투에 저장되는 메타데이터이며 서명된 메시지의 일부가 아닙니다.

### 타입 {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // 비공개; Ed25519 공개 키 (16진수)
    signature:       Text { self.len() == 128 },  // 비공개; Ed25519 서명 (16진수)
    manifest_sha256: Text { self.len() == 64 },   // 비공개; 정규 매니페스트 JSON의 SHA-256
    source_sha256:   Text { self.len() == 64 },   // 비공개; 소스 아카이브의 SHA-256
    signed_at:       Rfc3339Time,                 // 비공개
};
```

`CogSignature`는 `Clone`도 구현하며 읽기 전용 접근자 `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text`, `signed_at(&self) -> &Rfc3339Time`을 노출합니다. `CogSignatureError`는 `Display`와 `Debug`를 구현합니다.

| `CogSignatureError` 배리언트 | 의미 |
| --- | --- |
| `InvalidPublicKey(Text)` | 16진수 키의 길이가 잘못되었거나 유효하지 않은 16진수 |
| `InvalidSignature(Text)` | 16진수 서명의 길이가 잘못되었거나 유효하지 않은 16진수 |
| `InvalidManifestHash(Text)` | 잘못된 형식의 매니페스트 다이제스트 |
| `InvalidSourceHash(Text)` | 잘못된 형식의 소스 다이제스트 |
| `HashMismatch { public expected, public computed }` | 재계산되거나 제공된 다이제스트가 봉투와 일치하지 않음 |
| `SignatureFailed(Ed25519Error)` | 기반 Ed25519 서명 오류 |
| `VerificationFailed` | 암호학적 Ed25519 검증 실패 |
| `EncodingError(Text)` | 봉투 인코딩 오류 |

### 함수 {#functions}

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | 두 SHA-256 다이제스트를 모두 계산하고, 64바이트 연결 값에 서명하며, `now_utc()`를 기록합니다 |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | 두 다이제스트를 독립적으로 재계산하고, `HashMismatch`를 확인하며, 16진수 키/서명을 디코딩하고 엄격한 Ed25519 검증을 실행합니다 |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | 입력 바이트를 다시 해싱하지 않고 호출자가 제공한 32바이트 다이제스트와 봉투를 대조 검증합니다 |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | `sign_cog`가 서명하는 정확한 64바이트 연결 다이제스트 페이로드를 반환합니다 |

호출자는 암호학적 검증과 함께 `sig.public_key()`를 고정되었거나 신뢰할 수 있는 게시자 키와 비교하여 게시자 신뢰 여부를 독립적으로 확인해야 합니다. 이러한 라이브러리 봉투는 [소스 게시 프로토콜](../tooling/cog-packages.md#source-archive)과는 별개입니다.

소스: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## 의존성 해결 (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve`는 비동기 PubGrub 제약 조건 솔버를 구현합니다: 정규 버전 범위 집합 대수, 긍정/부정 항, 백점핑(backjumping)을 갖춘 충돌 기반 비양립성(incompatibility) 도출, 그리고 구조화된 충돌 설명을 포함합니다.

### 핵심 타입 및 프로토콜 {#core-types-and-protocol}

| 타입 | 형태 / 배리언트 | 역할 |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | 불투명 패키지 식별자 (단일 이름 또는 `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | 구간 끝점 |
| `Interval` | `{ lo: Bound, hi: Bound }` | 단일 연속 버전 구간 |
| `VersionRange` | `{ public intervals: List<Interval> }` | 서로소이며 인접하지 않은 구간들의 정규 정렬 리스트 |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(비공개 필드)* | 긍정(`range` 안에 있어야 함) 또는 부정(`range` 밖에 있어야 함) 제약 조건 |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(비공개 배리언트 필드)* | 사람이 읽을 수 있는 충돌 설명을 위한 도출 트리 노드 |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(비공개 필드)* | 충돌 절 (동시에 성립할 수 없는 항들의 연언) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(비공개 배리언트 필드)* | 부분 해 스택의 항목 |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(비공개 필드)* | 솔버 결정 및 단위 전파된 도출의 실행 중 기록 |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, 생성자 `Dependency.new(package, constraint)`) | 프로바이더가 반환하는 단일 의존성 간선 |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | `package@version`에 대한 프로바이더 응답 |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | `ResolveError.Provider` 내부에 표면화되는 프로바이더 실패 |
| `DependencyProvider` | 프로토콜: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, 기본 구현 `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), 기본 구현 `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (허용된 최고 버전) | 순수 솔버 로직과 패키지 인덱스/캐시 간의 경계 |
| `Lockfile` | 접근자 `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | 해결된 전이적 패키지-버전 맵 (루트 제외) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | 충족 불가능한 의존성 그래프 또는 프로바이더 실패 |

### 대수 및 솔버 함수 {#algebra-and-solver-functions}

| 그룹 | 함수 |
| --- | --- |
| 범위 생성자 | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| 범위 술어 및 연산 | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| 항(Term) | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| 비양립성 | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| 부분 해 | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| 최상위 솔버 | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)`은 프로바이더의 카탈로그를 값으로 받아(정렬되지 않은 리스트와 중복 항목은 정규화됨) 분기별 프리릴리스 규칙을 보존하면서 `matches_default`가 수락하는 서로 다른 우선순위당 하나의 단일 원소 구간을 생성합니다.

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency`는 패키지 이름과 `VersionRange`만 담고 있습니다. 기능(feature) 통합과 개발 의존성 필터링은 간선을 생성하기 전에 호출자가 적용해야 하며, `Lockfile`은 아카이브 바이트를 가져오거나 검증하지 않습니다.

소스: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## 상태 {#status}

| 하위 모듈 | 상태 | 적합성 스위트 |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (검증된 하위 모듈의 엄브렐러 재내보내기) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) 및 [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — 와이어 상수, 플래그 및 `IoFailure`/`io_error_kind` 커버; 인터프리터에서의 완전한 `.vbca` `read_header` 디코딩은 별도 추적 |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` 및 `Dependency` 커버; 인터프리터에서의 비동기 `resolve()` 루프는 별도 추적 |

## 통합 경계 {#integration-boundaries}

`verum` CLI를 다룰 때는 [호스트 매니페스트 레퍼런스](../reference/verum-toml.md)와 [패키지 명령](../tooling/cog-packages.md)을 사용하십시오. Verum 네이티브 도구, 레지스트리 또는 검증기를 구축할 때는 `core.cog`를 사용하십시오. 개별 파서, 아카이브 리더, 서명 도우미 또는 해결기에 대한 단위 검사를 통과하는 것이 종단 간 게시, 설치 및 빌드 워크플로를 입증하는 것은 아닙니다.

## 함께 보기 {#see-also}

- [코그 매니페스트 레퍼런스 (`verum.toml`)](../reference/verum-toml.md) — 호스트 CLI 매니페스트 스키마.
- [코그 패키지](../tooling/cog-packages.md) — CLI 게시 및 설치 워크플로.
- [`core.configuration`](./configuration.md) — `core.cog.manifest`가 사용하는 `ConfigValue` 및 TOML 어댑터.
- [`core.security`](./security.md) — `core.cog.sign`이 사용하는 Ed25519 프리미티브.
- [`core.hash`](./hash.md) — `core.cog.archive`와 `core.cog.sign`이 사용하는 SHA-256 해싱.
