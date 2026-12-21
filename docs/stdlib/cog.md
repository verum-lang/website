---
sidebar_position: 9
title: cog
description: Verum library APIs for manifests, compiled archive inspection, signatures and dependency resolution.
status: regression-only
---

# `core.cog` — Cog tooling subsystem

`core.cog` provides Verum library APIs for parsing manifests, inspecting compiled
`.vbca` archives, signing manifest and source bytes, and resolving dependencies.

The host package CLI uses Rust implementations in
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
It publishes source tarballs through the
[package workflow](/docs/tooling/cog-packages). These library APIs have separate
schemas and integration limits; their presence does not establish that a CLI
command or registry service uses them.

## Layout

| File | What's in it |
|---|---|
| `mod.vr` | re-exports |
| `manifest.vr` | `CogManifest` parser and formatter |
| `archive.vr` | `.vbca` header, module index and payload inspection |
| `sign.vr` | Ed25519 signatures over manifest and source hashes |
| `resolve.vr` | Pubgrub-style dependency resolution |

## Manifest

The identity table is `[cog]`, not `[package]`, and dependencies are a
MAP from name to spec rather than a list carrying its own name. There is
no `build`, `publish` or `workspace` field.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // the `[cog]` table
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // free-form `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // SPDX expression
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // e.g. "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// The name is the MAP KEY, so the spec does not repeat it, and the
// version constraint is optional because a path/git/workspace source
// carries its version implicitly.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` parses TOML into `Result<CogManifest, ManifestError>`;
`parse_value(&value)` accepts an existing `ConfigValue`. `format_text(&manifest)`
returns `Result<Text, ManifestError>`, and `format_value(&manifest)` produces a
`ConfigValue`. Missing required fields return `ManifestError.MissingField`.
`default_features` is populated from the `"default"` key inside `[features]`,
omitted or unrecognized `[language].profile` values default to
`LanguageProfile.Application`, and `is_valid_cog_name(&name)` checks the
`CogName` syntax explicitly (`parse_text` does not run it on parsed names).

The library reads `[dev-dependencies]` and `[build-dependencies]`, while the
[host CLI manifest](/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
uses underscores. The library also represents per-dependency registry and
workspace sources that the CLI dependency parser refuses. Treat these as
separate schemas when building tools; converting between them requires explicit
validation of every field.

Source: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Archive format (`.vbca`)

The 32-byte, little-endian header contains the `VBCA` magic, major and minor
versions, flags, module count, index offset and index size. Version 1.0 stores
the module payloads between the header and the index. Older 1.0 writers left
the index size at zero. Readers can determine its extent from the file length.

Each index entry contains a UTF-8 name prefixed with its 32-bit byte length,
three unsigned 64-bit fields (payload offset, stored size and content hash),
and a 32-bit dependency count followed by 32-bit module indices.
The writer computes the module hash from the first eight BLAKE3 digest bytes
of the original module, interpreted as a little-endian `UInt64`.

| Header flag | Value |
| --- | --- |
| Standard library | 0x01 |
| Compressed payloads | 0x02 |
| Debug information | 0x04 |
| Source map | 0x08 |
| Field names stripped | 0x10 |
| Variant names stripped | 0x20 |
| Constraints stripped | 0x40 |
| Protocol details stripped | 0x80 |

`read_header(&bytes)` returns `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` validates the index, including UTF-8 names,
duplicate names, dependency indices and payload bounds, returning
`Result<CogArchive, ArchiveError>`. The resulting `CogArchive` exposes
`header()` and `sha256()`, the lowercase hex SHA-256 of the entire input.
`find_module` returns `Maybe<&ModuleEntry>`, and `module_bytes` returns
`Maybe<&List<Byte>>` borrowing its stored bytes, including the compression
prefix in a compressed archive. `total_payload_size` sums the stored sizes.
Header flag helpers `is_stdlib`, `is_compressed`, `has_debug_info`,
`has_source_map` and `is_stripped` inspect `ArchiveHeader.flags`.

`dependency_graph` maps module names to the names of their dependencies.
`topological_order` returns `Result<List<Text>, Text>` in dependency-first order
and reports cycles. The asynchronous `read_archive(&path)` reads through
`core.io.file.read_async`. File errors carry their original `StreamError` in
`ArchiveError.IoFailure`, so callers can inspect its `kind()`.

[Verum reader](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
and [archive writer](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Ed25519 signing

The signing module accepts canonical manifest JSON bytes and source archive
bytes separately:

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

`CogSignature` carries `public_key`, `signature`, `manifest_sha256`,
`source_sha256`, and `signed_at`. The signed message is the concatenation of the
two raw SHA-256 digests, with the manifest digest first. The caller supplies the
canonical JSON representation; the signing function does not canonicalize JSON.
The timestamp is recorded in the envelope and is not part of the signed message.

`verify_cog` recomputes both digests, compares them with the envelope, and checks
the signature using its public key. The caller must separately establish that
this key belongs to an authorized publisher.
`verify_cog_precomputed_hashes` accepts two existing `&[Byte; 32]` digests and
skips hashing the input bytes; the caller owns the provenance of those digests.
`signing_message` computes and returns the 64-byte concatenated digest payload
signed by `sign_cog`.

These library signatures are not accepted by the
[source publication protocol](/docs/tooling/cog-packages#source-archive).

Source: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Dependency resolution

Resolution is asynchronous and obtains package information from a
`DependencyProvider`:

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

The provider implements `list_versions` and `get_dependencies`. It can also
control package priority and version choice. The solver uses version ranges,
constraint propagation, and conflict explanations to select concrete versions.
It does not fetch or authenticate archive bytes.

`range_from_constraint(&requirement, available)` takes the provider’s catalogue by value. It returns one singleton interval for each distinct version precedence accepted by `matches_default`. The catalogue can be unsorted and contain duplicates. For a requirement such as `1.2.*`, a catalogue containing only `1.2.1` and `1.2.3` yields those two points. A later release of `1.2.2` becomes selectable when the caller evaluates the requirement against the updated catalogue. Prerelease admission follows each alternative in the parsed requirement.

Its `Dependency` record contains only a package and version range. Feature
activation and development-dependency policy must be handled before producing
those edges; they are not represented in the returned `Lockfile`. This library
value also differs from the host CLI's on-disk lockfile schema.

Source: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status

| File | Status |
|---|---|
| `mod.vr` | **undocumented** — re-exports — no conformance suite yet |
| `manifest.vr` | **regression-only** — manifest parsing and formatting — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **unverified** — archive reading — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **unverified** — Ed25519 sign + verify — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **unverified** — provider-driven resolution; feature and development-edge policy are caller responsibilities — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Integration boundaries

Use the [host manifest reference](/docs/reference/verum-toml) and
[package commands](/docs/tooling/cog-packages) when working with the CLI.
Use this library's types and source declarations when implementing Verum tools.
A parser, archive reader, resolver, or signature helper passing its own checks
does not establish a complete publish, install, and build workflow.
