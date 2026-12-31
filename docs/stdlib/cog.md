---
sidebar_position: 9
title: cog
description: Verum library APIs for cog manifests (verum.toml), compiled .vbca archive inspection, Ed25519 signature envelopes, and PubGrub dependency resolution.
status: partial
status_detail: "Interpreter conformance tests pass across core.cog.{manifest,sign,resolve} (manifest parsing and TOML round-trips, Ed25519 signing/verification and CogSignature accessors, and PubGrub VersionRange/Term/PartialSolution algebra with Dependency). Full .vbca read_header decoding and the async resolve() loop on the interpreter remain tracked separately, and these library APIs remain separate from the host CLI's Rust implementations."
---

# `core.cog` — Cog tooling subsystem

**Layer:** Ring 4 (`language-services`) · **Mount:** `mount core.cog.*;` or per-submodule `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` provides pure-Verum library APIs for parsing and formatting cog manifests, inspecting compiled `.vbca` bytecode archives, creating and verifying Ed25519 signature envelopes over manifests and source archives, and running a PubGrub-style dependency resolver.

The host package CLI uses Rust implementations in [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) and publishes source tarballs through the [package workflow](../tooling/cog-packages.md). These library APIs have independent schemas and integration boundaries; their presence does not imply that a CLI command or registry service invokes them directly.

## Choosing a cog API {#choosing-a-cog-api}

| Need | Use | Module |
| --- | --- | --- |
| Parse, validate, and format `verum.toml` `[cog]` manifests in pure Verum | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Inspect compiled `.vbca` archive headers, module tables, and dependency graphs | `ArchiveHeader`, `ModuleEntry`, `.vbca` readers | `core.cog.archive` |
| Sign or verify Ed25519 envelopes over manifest and source-archive SHA-256 digests | `CogSignature`, signing & verification helpers | `core.cog.sign` |
| Solve version constraints with PubGrub range algebra and conflict explanations | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Build, test, and publish packages from the command line | Host `verum` CLI ([package workflow](../tooling/cog-packages.md)) | Host toolchain (`verum_cli`) |

## Quick start {#quick-start}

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

## Module layout

| Submodule | Purpose |
| --- | --- |
| `core.cog` (`mod.vr`) | Flat re-exports of `manifest`, `archive`, `sign`, and `resolve` |
| `core.cog.manifest` | `CogManifest` TOML/`ConfigValue` parser, validator, and formatter |
| `core.cog.archive` | `.vbca` header, module index, payload, and dependency-graph inspection |
| `core.cog.sign` | Ed25519 signature envelopes over SHA-256 digests of manifest and source archive |
| `core.cog.resolve` | PubGrub dependency solver, version-range set algebra, and conflict explanations |

## Manifest {#manifest}

The identity table is `[cog]` (not `[package]`), and dependencies are maps from package name to `DependencySpec`. There is no `build`, `publish`, or `workspace` top-level field.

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

### Manifest functions and errors

| Function | Signature | Behavior |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Parses TOML text via `core.configuration.toml` and delegates to `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Decodes an existing `ConfigValue` table into `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Formats `CogManifest` as pretty-printed TOML (comments are not preserved) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Serializes `CogManifest` to `ConfigValue` (uses short string form for canonical registry specs) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Checks `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` explicitly (`parse_text` does not run it automatically) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Returns `"application"`, `"systems"`, or `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Parses a profile tag (`parse_value` defaults missing or unknown tags to `LanguageProfile.Application`) |

| `ManifestError` variant | Trigger |
| --- | --- |
| `InvalidToml(Text)` | TOML syntax or serialization failure |
| `MissingField(Text)` | Required table or field absent (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Value has wrong `ConfigValue` type (`ManifestError` implements `Display` and `Debug`) |
| `InvalidName(Text)` | Malformed cog name |
| `InvalidVersion(Text)` | `SemVer.parse` failure on `cog.version` |
| `InvalidConstraint(Text)` | Invalid `SemVerConstraint` on a dependency |
| `InvalidLanguageProfile(Text)` | Invalid language profile |
| `InvalidDependencySource(Text)` | Malformed dependency source |
| `InvalidLicense(Text)` | Invalid SPDX license expression |

Notes on parsing semantics:

- `default_features` is extracted from the `"default"` key inside `[features]`.
- In table-form dependency specs, source precedence is `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- The library reads `[dev-dependencies]` and `[build-dependencies]` (hyphenated), whereas the [host CLI manifest](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) uses underscores and refuses per-dependency registry/workspace fields. Treat these as distinct schemas when bridging tools.

Source: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Archive format (`.vbca`, `core.cog.archive`)

A VBCA v1.0 archive consists of a 32-byte little-endian header, stored module payloads, and a trailing module index. Each index entry stores a 32-bit UTF-8 name length and name bytes, three 64-bit unsigned fields (payload offset, stored size, content hash—the first 8 BLAKE3 digest bytes interpreted as little-endian `UInt64`), and a 32-bit dependency count followed by 32-bit module indices. Older v1.0 writers left `index_size` as `0`, in which case the index extends to EOF.

### Constants and flags

| Constant | Value | Meaning |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Supported major format version |
| `ARCHIVE_VERSION_MINOR` | `0` | Supported minor format version |
| `ARCHIVE_HEADER_SIZE` | `32` | Fixed header size in bytes |
| `FLAG_IS_STDLIB` | `0x01` | Standard-library archive |
| `FLAG_COMPRESSED` | `0x02` | Payloads carry compression framing |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Debug metadata included |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Source map included |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Record field names stripped |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Sum variant names stripped |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Constraints stripped |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Protocol details stripped |

### Types and error variants

| Type | Fields / Methods |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (64-char lowercase hex SHA-256 of the entire archive) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, method `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Archive functions

| Function | Signature | Behavior |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Cheap header-only validation (magic, version, module count cap) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Validates full index (UTF-8, duplicate names, dependency bounds, payload bounds), copies stored payloads, computes archive SHA-256 |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Reads file asynchronously via `core.io.file.read_async` and decodes; I/O errors surface in `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Linear lookup by fully-qualified module name |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Borrows stored payload bytes (including compression prefix if `FLAG_COMPRESSED` is set) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Sums `data_size` across all module entries |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Resolves index-based dependencies to module names |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Dependency-first topological sort; returns `Result.Err` naming any cycle |
| Flag helpers | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Bitmask checks over `ArchiveHeader.flags` |

Source: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) and [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ed25519 signing (`core.cog.sign`)

`core.cog.sign` binds a manifest and source archive together with a single Ed25519 signature over the 64-byte concatenation `SHA-256(manifest_canonical_json) || SHA-256(source_archive)`. Callers supply the canonical JSON representation; `sign_cog` does not canonicalize JSON. The `signed_at` timestamp is metadata stored in the envelope and is not part of the signed message.

### Types

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // private; Ed25519 public key (hex)
    signature:       Text { self.len() == 128 },  // private; Ed25519 signature (hex)
    manifest_sha256: Text { self.len() == 64 },   // private; SHA-256 of canonical manifest JSON
    source_sha256:   Text { self.len() == 64 },   // private; SHA-256 of source archive
    signed_at:       Rfc3339Time,                 // private
};
```

`CogSignature` also implements `Clone` and exposes read-only accessors `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text`, and `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` implements `Display` and `Debug`.

| `CogSignatureError` variant | Meaning |
| --- | --- |
| `InvalidPublicKey(Text)` | Hex key wrong length or invalid hex |
| `InvalidSignature(Text)` | Hex signature wrong length or invalid hex |
| `InvalidManifestHash(Text)` | Malformed manifest digest |
| `InvalidSourceHash(Text)` | Malformed source digest |
| `HashMismatch { public expected, public computed }` | Recomputed or supplied digest does not match envelope |
| `SignatureFailed(Ed25519Error)` | Underlying Ed25519 signing error |
| `VerificationFailed` | Cryptographic Ed25519 verification failed |
| `EncodingError(Text)` | Envelope encoding error |

### Functions

| Function | Signature | Behavior |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Computes both SHA-256 digests, signs their 64-byte concatenation, and stamps `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Independently recomputes both digests, checks `HashMismatch`, decodes hex key/sig, and runs strict Ed25519 verification |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Verifies envelope against caller-supplied 32-byte digests without re-hashing input bytes |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Returns the exact 64-byte concatenated digest payload signed by `sign_cog` |

Callers must independently check publisher trust by comparing `sig.public_key()` against a pinned or trusted publisher key alongside cryptographic verification. These library envelopes are distinct from the [source publication protocol](../tooling/cog-packages.md#source-archive).

Source: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Dependency resolution (`core.cog.resolve`)

`core.cog.resolve` implements an asynchronous PubGrub constraint solver: canonical version-range set algebra, positive/negative terms, conflict-driven incompatibility derivation with backjumping, and structured conflict explanations.

### Core types and protocol

| Type | Shape / Variants | Role |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Opaque package identifier (bare or `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Interval endpoint |
| `Interval` | `{ lo: Bound, hi: Bound }` | Single contiguous version interval |
| `VersionRange` | `{ public intervals: List<Interval> }` | Canonical sorted list of disjoint, non-adjacent intervals |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(private fields)* | Positive (must be in `range`) or negative (must be outside `range`) constraint |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(private variant fields)* | Derivation tree node for human-readable conflict explanations |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(private fields)* | Conflict clause (conjunction of terms that cannot simultaneously hold) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(private variant fields)* | Entry in the partial solution stack |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(private fields)* | Running record of solver decisions and unit-propagated derivations |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, constructor `Dependency.new(package, constraint)`) | Single dependency edge returned by a provider |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Provider response for `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Provider failure surfaced inside `ResolveError.Provider` |
| `DependencyProvider` | Protocol: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, default `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), default `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (highest allowed) | Boundary between pure solver logic and package indices/caches |
| `Lockfile` | Accessors `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Resolved transitive package-to-version map (excluding root) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Unsatisfiable dependency graph or provider failure |

### Algebra and solver functions

| Group | Functions |
| --- | --- |
| Range constructors | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Range predicates & ops | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Terms | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Incompatibilities | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Partial solutions | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Top-level solver | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` accepts the provider's catalogue by value (unsorted lists and duplicates are normalized) and produces one singleton interval per distinct precedence accepted by `matches_default`, preserving prerelease rules per branch.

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

`Dependency` carries only a package name and `VersionRange`: feature unification and dev-dependency filtering must be applied by the caller before generating edges, and `Lockfile` does not fetch or verify archive bytes.

Source: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status

| Submodule | Status | Conformance suite |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (umbrella re-exports of verified submodules) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) and [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — wire constants, flags, and `IoFailure`/`io_error_kind` covered; full `.vbca` `read_header` decoding under the interpreter tracked separately |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution`, and `Dependency` covered; async `resolve()` loop under the interpreter tracked separately |

## Integration boundaries

Use the [host manifest reference](../reference/verum-toml.md) and [package commands](../tooling/cog-packages.md) when operating the `verum` CLI. Use `core.cog` when building Verum-native tooling, registries, or validators. Passing unit checks on an individual parser, archive reader, signature helper, or resolver does not establish an end-to-end publish, install, and build workflow.

## See also

- [Cog manifest reference (`verum.toml`)](../reference/verum-toml.md) — host CLI manifest schema.
- [Cog packages](../tooling/cog-packages.md) — CLI publish and install workflow.
- [`core.configuration`](./configuration.md) — `ConfigValue` and TOML adapter used by `core.cog.manifest`.
- [`core.security`](./security.md) — Ed25519 primitives used by `core.cog.sign`.
- [`core.hash`](./hash.md) — SHA-256 hashing used by `core.cog.archive` and `core.cog.sign`.
