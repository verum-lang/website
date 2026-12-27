---
sidebar_position: 3
title: Cog Packages
description: "Verum documentation: Cog Packages."
---

# Cog Packages

A **cog** is Verum's unit of package distribution. The package CLI publishes
source archives and metadata to a configured HTTP registry. Compiled `.vbca`
archives have a separate [precompilation workflow](/docs/reference/cli-commands#verum-cog-precompile).

The reference registry implements bearer authentication, archive admission,
and immutable release records. Operators can use the default filesystem store or select PostgreSQL.
To check your cog locally, run `verum package publish --dry-run`.

A macOS interpreter built with an older standard-library archive can bind its
TCP port and accept connections without returning an HTTP response. Before
uploading a package to a self-hosted instance, send an unauthenticated
`GET /api/v1/cogs/publish`. A functioning publication route returns
`405 Method Not Allowed` with `Allow: POST`. This checks the HTTP route.
For a persistence check, publish to a test registry, restart it with the same
store, and retrieve the release by name and version.

For PostgreSQL, apply both registry schema migrations in order, give its runtime
role `SELECT` and `INSERT` on `public.verum_publications`, and set
`VERUM_REGISTRY_STORAGE=postgres`. The projection migration refuses a populated
legacy table; it does not invent missing release metadata.

The adapter stores the complete record and its name, version and index projection
in one insert. An identical retry must match the original bytes and projection;
different content at the same coordinate returns a conflict. PostgreSQL-level
checks exercise concurrent writes, rollback and recovery after an unclean restart.
The rebuilt Verum adapter and the full HTTP publication-to-installation workflow
still require end-to-end validation. See the
[registry configuration and test commands](https://github.com/verum-lang/registry/blob/main/README.md).

## Quick Start {#quick-start}

Parse and inspect semantic package versions using `core.base.semver.SemVer`
matching the version strings declared in `Verum.toml`:

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## Configure a registry

Set the registry base URL explicitly in the project's `Verum.toml`:

```toml
[registry]
index = "https://registry.example.com"
```

Replace the example URL with your registry's address. Despite the field name,
this is the base URL: package operations append `/api/v1` and their endpoint.
Do not include `/api/v1` in `index`.

`verum package publish`, `search`, and `install` use this setting. An invalid
project manifest causes an error instead of silently selecting another registry.
Without an explicit setting, manifest-backed and projectless operations use the
same default base, `https://vcogs.io`. Configure a URL when using a self-hosted
registry. Selecting a default address does not establish service availability.

The [local cog registry](/docs/tooling/cog-registry) is a separate catalogue of
verification manifests, with its own `verum cog-registry` commands.

## Publishing

Run these commands from the cog project:

```bash
verum package publish --dry-run
verum package publish
```

A dry run validates the manifest and publication dependencies, creates the
source archive, calculates its SHA-256 digest, and checks the publication
metadata and size limits. It does not upload or require an authentication token.
It removes the temporary archive after validation.

Archive creation checks completion of the tar stream, the gzip stream and the
final output flush. An error at any of these stages fails the command before
upload, including during a dry run.

A real upload reads `VERUM_REGISTRY_TOKEN` or the credentials file
(`<config_dir>/verum/credentials`, looking for a `token = "..."` line) and
sends a bearer-authenticated request. Supply the token through your shell or
CI secret configuration. The CLI has no `login` subcommand.

Publishing from a Git working tree with uncommitted changes is refused unless
`--allow-dirty` is supplied. A dry run permits a dirty tree. Compilation, tests,
linting, and compatibility with an earlier release are separate checks; the
publish command does not perform them.

The client accepts success only when the registry returns a JSON receipt whose
name, version, and archive checksum match the request. Publication redirects are
refused. A matching receipt acknowledges those bytes and coordinates; it does
not certify source correctness or prove durable storage.

### Admission and immutable releases

The reference publishing implementation checks the archive digest, complete gzip
and tar streams, resource limits, safe relative paths, and agreement between the
root `Verum.toml` and the submitted source metadata before writing a release.
Archive paths must remain distinct after ASCII case folding. For example,
`Verum.toml` and `verum.toml` cannot both appear in one archive. A regular file
and a directory cannot occupy the same path, including when a child entry
implies its parent directory. The registry also refuses links, incomplete
streams, and mismatched metadata.

One immutable record stores the exact archive, full metadata, authenticated
publisher and authority, and a server timestamp. A success receipt follows file
and directory synchronization. An identical retry by the same publisher and
authority retains the original record and timestamp, including after credential
rotation or a restart. A second valid publication with different metadata, archive
bytes, publisher, or authority at the same name and version produces a conflict.
Unreadable or corrupt stored records produce an error; they are never treated as
absent releases.

### Source archive

The package command creates a gzip-compressed tar archive containing:

```text
Verum.toml
src/               # files from the source directory, when present
README.md          # first available README variant, when present
LICENSE            # first available LICENSE variant, when present
```

The manifest entry is always `Verum.toml`, including for projects using the
legacy lowercase filename. Symlinks and non-regular files in `src/` or at the
archived root entries are refused. Compiled bytecode, generated API
documentation and proof certificates are not generated by this command.

Publication metadata carries identity, descriptive fields, dependencies,
features, and the SHA-256 checksum of the exact archive bytes. The default
client limits are 256 KiB of serialized metadata and 64 MiB of archive data.

Source publication accepts no signature, proof, profile, IPFS or derived-artifact
claims. The package command still discovers existing signing keys automatically;
if a key produces a signature, publication and its dry run fail with an
unsupported-claims error. Signed publication requires further integration.

## Dependencies

Entries in `[dependencies]` can use a version requirement or a detailed declaration:

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

Publication metadata projects the normal `[dependencies]` table; development
and build dependency tables remain in the archived manifest. Their publication
validation and consumer handling are not yet integrated. Publishing preserves
`features`, `optional`, and `default-features`, including
explicit empty lists and `false` values. `default_features` is also accepted in
the manifest. A detailed published dependency must contain an explicit valid
version requirement; an explicit `"*"` is allowed, but a missing version is an
error.

Check a [publication requirement](/docs/reference/verum-toml#version-requirements)
with [`parse_cargo`](/docs/stdlib/base#version-requirements). The extended grammar
of `parse` accepts additional expressions. Parsing alone does not resolve or install
a dependency.

Local and Git sources can be declared for development:

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

The source publication format cannot represent `path`, `git`, `branch`, `tag`,
or `rev`. Publishing refuses a dependency containing any of them, even when it
also supplies a version. Replace development sources with registry dependencies
explicitly before publishing; there is no automatic path-to-version rewrite.

Unknown detailed dependency fields are errors during manifest loading. Fields
such as `ipfs`, `registry`, `package`, and `workspace` are not accepted by the
CLI dependency schema.

Preserving feature declarations in publication metadata does not establish
complete feature activation in the consumer. Optional dependencies, default
features, and transitive feature unification still need end-to-end integration.
See the [manifest reference](/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
for the project schema.

## Search and install

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

Use an exact version with `--version`. Although the argument is parsed as a
version requirement, this command passes the supplied text to the version
endpoint; it does not select a matching release from a range. Omitting the flag
uses the registry's latest-version endpoint.

Installation obtains metadata and the archive from the configured registry,
checks the archive checksum, and verifies a signature if metadata includes one.
It then updates the project dependency and lockfile. The archive cache is under
the operating system's cache directory, in `verum/cogs`.

Installation of one requested package does not establish a resolved, verified
transitive dependency closure. Run the project's build and tests after changing
its dependencies; a successful download alone is not build acceptance.

## Trust model

A checksum comparison establishes agreement with the retrieved metadata. It
does not independently authenticate the publisher. Signature verification, when
metadata includes a signature, is separate from deciding which publisher keys
to trust. There is no package option that requires a trusted publisher or a
specified verification level.

Before downloading an archive, installation requests a vulnerability report
from the configured registry for the selected cog and version. An unsuccessful
HTTP response, transport failure, malformed report, or report naming a different
cog or version stops installation. These failures occur before downloading or
caching an archive and before changing the project manifest or lockfile.

A valid report containing advisories produces warnings and installation
continues. "No known vulnerabilities" is printed only for a successful response
with a valid, matching, empty report. It describes the registry's report; it
does not establish that the package is safe.

See [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs)
for report validation and
[`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
for the installation sequence.

## Dependency management

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` accepts `--version` (defaulting to `"*"` when omitted) and `--dev`
or `--build` to select `[dev_dependencies]` or `[build_dependencies]` instead
of `[dependencies]`. `deps remove` removes from only the selected table when
`--dev` or `--build` is given, or from all three tables when neither flag is
supplied. `deps list` prints `[dependencies]` and `[dev_dependencies]` (not
`[build_dependencies]`). `deps update` operates on `[dependencies]` and
optionally accepts one package name. These commands expose no
`--require-verification` flag.

`deps update` requires a successful version-index response. Network and HTTP
failures, malformed responses, and a lack of matching non-yanked versions are
errors, not an indication that dependencies are current. Registry reads and
resolution finish before the command writes the manifest or lockfile; a failure
at this stage leaves both files unchanged.

The client requests `GET /api/v1/cogs/{name}/index`, retaining any configured
base-path prefix and encoding the cog name as one path segment. It requires
HTTP `200`, matching package identity, valid exact versions and SHA-256 checksums,
and complete feature and yank fields. Duplicate versions or JSON keys, partial
responses, and redirects are errors. The complete response is limited to 1 MiB
and 1024 versions; exceeding either limit fails instead of returning a truncated
version set.

The reference server does not yet provide the version-index endpoint needed by
`deps update`. Publishing an immutable release does not by itself establish
that dependency updates are available.

## Workspace publishing

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

Run these commands from the workspace root. They select `Verum.toml` first,
with legacy `verum.toml` as a fallback when the canonical file is absent. An
invalid canonical manifest is an error even if a valid legacy file also exists.
`workspace add` validates the member before adding its path; `workspace remove`
accepts a member path or package name. Both persist membership changes to the
selected workspace manifest.

`workspace exec` runs the supplied command sequentially in each declared member's
directory. A missing or invalid member manifest, a command that cannot start, or
a nonzero child exit makes the overall command fail. Other members are still
attempted, so a failed invocation can have completed work in some members.

Each invocation of `package publish` applies its own manifest and dependency
checks. It does not rewrite member dependencies or provide an atomic
multi-package release.

## Implementation references

The executable dispatch is in
[`PackageCommands` and `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs).
The [package handler](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs)
owns archive creation and installation;
[publication dependency projection](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs),
[request encoding](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs),
and [receipt checking](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs)
define the client admission boundary.

## See also

- [Build system](/docs/tooling/build-system)
- [Manifest reference](/docs/reference/verum-toml)
- [Cog library APIs](/docs/stdlib/cog)
- [VBC bytecode](/docs/architecture/vbc-bytecode)
