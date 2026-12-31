---
sidebar_position: 9
title: cog
description: "APIs de biblioteca Verum para manifestos de cog (verum.toml), inspeção de arquivos .vbca compilados, envelopes de assinatura Ed25519 e resolução de dependências PubGrub."
status: partial
status_detail: "Testes de conformidade do interpretador passam em core.cog.{manifest,sign,resolve} (análise de manifesto e ida e volta TOML, assinatura/verificação Ed25519 e acessores de CogSignature, e álgebra PubGrub de VersionRange/Term/PartialSolution com Dependency). A decodificação completa de read_header de .vbca e o laço assíncrono resolve() no interpretador permanecem acompanhados separadamente, e essas APIs de biblioteca permanecem separadas das implementações em Rust da CLI do hospedeiro."
locale: "pt-br"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/pt-br/docs/stdlib/cog"
---

# `core.cog` — Subsistema de ferramentas Cog {#core-cog-cog-tooling-subsystem}

**Camada:** Anel 4 (`language-services`) · **Mount:** `mount core.cog.*;` ou por submódulo `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` fornece APIs de biblioteca em Verum puro para analisar e formatar
manifestos de cog, inspecionar arquivos de bytecode `.vbca` compilados, criar e
verificar envelopes de assinatura Ed25519 sobre manifestos e arquivos de
código-fonte e executar um resolvedor de dependências no estilo PubGrub.

A CLI de pacotes do hospedeiro usa implementações em Rust em
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli)
e publica tarballs de código-fonte por meio do
[fluxo de trabalho de pacotes](../tooling/cog-packages.md). Essas APIs de
biblioteca têm esquemas e fronteiras de integração independentes; sua presença
não implica que um comando da CLI ou serviço de registro as invoque
diretamente.

## Escolhendo uma API de cog {#choosing-a-cog-api}

| Necessidade | Use | Módulo |
| --- | --- | --- |
| Analisar, validar e formatar manifestos `verum.toml` `[cog]` em Verum puro | `CogManifest`, `parse_text`, `format_text`, `is_valid_cog_name` | `core.cog.manifest` |
| Inspecionar cabeçalhos de arquivos `.vbca` compilados, tabelas de módulos e grafos de dependências | `ArchiveHeader`, `ModuleEntry`, leitores `.vbca` | `core.cog.archive` |
| Assinar ou verificar envelopes Ed25519 sobre digests SHA-256 de manifesto e arquivo de código-fonte | `CogSignature`, auxiliares de assinatura e verificação | `core.cog.sign` |
| Resolver restrições de versão com álgebra de intervalos PubGrub e explicações de conflito | `VersionRange`, `Term`, `PartialSolution`, `Dependency` | `core.cog.resolve` |
| Compilar, testar e publicar pacotes pela linha de comando | CLI `verum` do hospedeiro ([fluxo de trabalho de pacotes](../tooling/cog-packages.md)) | Toolchain do hospedeiro (`verum_cli`) |

## Início rápido {#quick-start}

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

## Estrutura do módulo {#module-layout}

| Submódulo | Finalidade |
| --- | --- |
| `core.cog` (`mod.vr`) | Reexportações planas de `manifest`, `archive`, `sign` e `resolve` |
| `core.cog.manifest` | Analisador, validador e formatador TOML/`ConfigValue` de `CogManifest` |
| `core.cog.archive` | Inspeção de cabeçalho `.vbca`, índice de módulos, carga útil e grafo de dependências |
| `core.cog.sign` | Envelopes de assinatura Ed25519 sobre digests SHA-256 de manifesto e arquivo de código-fonte |
| `core.cog.resolve` | Solucionador de dependências PubGrub, álgebra de conjuntos de intervalos de versão e explicações de conflito |

## Manifesto {#manifest}

A tabela de identidade é `[cog]` (não `[package]`), e dependências são mapas de
nome de pacote para `DependencySpec`. Não há campo de nível superior `build`,
`publish` ou `workspace`.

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

### Funções e erros de manifesto {#manifest-functions-and-errors}

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | Analisa texto TOML via `core.configuration.toml` e delega para `parse_value` |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | Decodifica uma tabela `ConfigValue` existente em `CogManifest` |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | Formata `CogManifest` como TOML formatado (comentários não são preservados) |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | Serializa `CogManifest` para `ConfigValue` (usa forma de string curta para especificações canônicas de registro) |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | Verifica `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` explicitamente (`parse_text` não executa automaticamente) |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | Retorna `"application"`, `"systems"` ou `"research"` |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | Analisa uma tag de perfil (`parse_value` usa `LanguageProfile.Application` como padrão para tags ausentes ou desconhecidas) |

| Variante de `ManifestError` | Gatilho |
| --- | --- |
| `InvalidToml(Text)` | Falha de sintaxe ou serialização TOML |
| `MissingField(Text)` | Tabela ou campo obrigatório ausente (`cog`, `cog.name`, `cog.version`) |
| `TypeMismatch { public field, public expected, public found }` | Valor tem tipo `ConfigValue` incorreto (`ManifestError` implementa `Display` e `Debug`) |
| `InvalidName(Text)` | Nome de cog malformado |
| `InvalidVersion(Text)` | Falha de `SemVer.parse` em `cog.version` |
| `InvalidConstraint(Text)` | `SemVerConstraint` inválida em uma dependência |
| `InvalidLanguageProfile(Text)` | Perfil de linguagem inválido |
| `InvalidDependencySource(Text)` | Origem de dependência malformada |
| `InvalidLicense(Text)` | Expressão de licença SPDX inválida |

Notas sobre a semântica de análise:

- `default_features` é extraído da chave `"default"` dentro de `[features]`.
- Em especificações de dependência em forma de tabela, a precedência de origem é `path` > `git` (`branch` > `tag` > `rev` > `Default`) > `workspace = true` > `registry`.
- A biblioteca lê `[dev-dependencies]` e `[build-dependencies]` (com hífen), ao passo que o [manifesto da CLI do hospedeiro](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) usa sublinhados e recusa campos de registro/workspace por dependência. Trate-os como esquemas distintos ao integrar ferramentas.

Fonte: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Formato de arquivo (`.vbca`, `core.cog.archive`) {#archive-format-vbca-core-cog-archive}

Um arquivo VBCA v1.0 consiste em um cabeçalho little-endian de 32 bytes, cargas
úteis de módulos armazenadas e um índice final de módulos. Cada entrada do
índice armazena um comprimento de nome UTF-8 de 32 bits e bytes do nome, três
campos sem sinal de 64 bits (deslocamento da carga útil, tamanho armazenado,
hash de conteúdo — os primeiros 8 bytes do digest BLAKE3 interpretados como
`UInt64` little-endian) e uma contagem de dependências de 32 bits seguida de
índices de módulos de 32 bits. Escritores v1.0 mais antigos deixavam
`index_size` como `0`, caso em que o índice se estende até o EOF.

### Constantes e flags {#constants-and-flags}

| Constante | Valor | Significado |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | Versão principal de formato suportada |
| `ARCHIVE_VERSION_MINOR` | `0` | Versão secundária de formato suportada |
| `ARCHIVE_HEADER_SIZE` | `32` | Tamanho fixo do cabeçalho em bytes |
| `FLAG_IS_STDLIB` | `0x01` | Arquivo da biblioteca padrão |
| `FLAG_COMPRESSED` | `0x02` | Cargas úteis carregam enquadramento de compressão |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | Metadados de depuração incluídos |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | Mapa de código-fonte incluído |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | Nomes de campos de registro removidos |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | Nomes de variantes de soma removidos |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | Restrições removidas |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | Detalhes de protocolo removidos |

### Tipos e variantes de erro {#types-and-error-variants}

| Tipo | Campos / Métodos |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`, `public version_major: Int { >= 0, <= 65535 }`, `public version_minor: Int { >= 0, <= 65535 }`, `public flags: Int { >= 0, <= 4294967295 }`, `public module_count: Int { >= 0 }`, `public index_offset: Int { >= 0 }`, `public index_size: Int { >= 0 }` (`Debug`, `Eq`, `Clone`) |
| `ModuleEntry` | `public name: Text`, `public data_offset: Int { >= 0 }`, `public data_size: Int { >= 0 }`, `public content_hash: UInt64`, `public dependencies: List<Int>` (`Debug`, `Eq`, `Clone`) |
| `CogArchive` | `header(&self) -> &ArchiveHeader`, `sha256(&self) -> &Text` (SHA-256 hexadecimal minúsculo de 64 caracteres do arquivo inteiro) (`Debug`, `Clone`) |
| `ArchiveError` | `InvalidMagic { public expected, public found }`, `UnsupportedVersion { public major, public minor }`, `TruncatedHeader { public expected, public found }`, `TruncatedIndex { public offset, public size, public total }`, `TruncatedModule { public module, public offset, public size, public total }`, `InvalidIndexEncoding(Text)`, `IoFailure(StreamError)` (`Display`, `Debug`, método `io_error_kind(&self) -> Maybe<IoErrorKind>`) |

### Funções de arquivo {#archive-functions}

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | Validação barata apenas do cabeçalho (mágico, versão, limite de contagem de módulos) |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | Valida índice completo (UTF-8, nomes duplicados, limites de dependência, limites de carga útil), copia cargas úteis armazenadas e calcula o SHA-256 do arquivo |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | Lê arquivo assincronamente via `core.io.file.read_async` e decodifica; erros de E/S aparecem em `ArchiveError.IoFailure` |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | Busca linear pelo nome totalmente qualificado do módulo |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | Empresta bytes armazenados da carga útil (incluindo prefixo de compressão se `FLAG_COMPRESSED` estiver definido) |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | Soma `data_size` em todas as entradas de módulo |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | Resolve dependências baseadas em índice para nomes de módulos |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | Ordenação topológica com dependências primeiro; retorna `Result.Err` nomeando qualquer ciclo |
| Auxiliares de flag | `is_stdlib`, `is_compressed`, `has_debug_info`, `has_source_map`, `is_stripped` (`(&ArchiveHeader) -> Bool`) | Verificações de máscara de bits sobre `ArchiveHeader.flags` |

Fonte: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) e [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Assinatura Ed25519 (`core.cog.sign`) {#ed25519-signing-core-cog-sign}

`core.cog.sign` vincula um manifesto e um arquivo de código-fonte com uma única
assinatura Ed25519 sobre a concatenação de 64 bytes
`SHA-256(manifest_canonical_json) || SHA-256(source_archive)`. Os chamadores
fornecem a representação JSON canônica; `sign_cog` não canonicaliza JSON. O
timestamp `signed_at` é metadado armazenado no envelope e não faz parte da
mensagem assinada.

### Tipos {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // privado; chave pública Ed25519 (hex)
    signature:       Text { self.len() == 128 },  // privado; assinatura Ed25519 (hex)
    manifest_sha256: Text { self.len() == 64 },   // privado; SHA-256 do JSON canônico do manifesto
    source_sha256:   Text { self.len() == 64 },   // privado; SHA-256 do arquivo de código-fonte
    signed_at:       Rfc3339Time,                 // privado
};
```

`CogSignature` também implementa `Clone` e expõe os acessores somente leitura `public_key(&self) -> &Text`, `signature(&self) -> &Text`, `manifest_sha256(&self) -> &Text`, `source_sha256(&self) -> &Text` e `signed_at(&self) -> &Rfc3339Time`. `CogSignatureError` implementa `Display` e `Debug`.

| Variante de `CogSignatureError` | Significado |
| --- | --- |
| `InvalidPublicKey(Text)` | Chave hexadecimal com comprimento incorreto ou hex inválido |
| `InvalidSignature(Text)` | Assinatura hexadecimal com comprimento incorreto ou hex inválido |
| `InvalidManifestHash(Text)` | Digest do manifesto malformado |
| `InvalidSourceHash(Text)` | Digest do código-fonte malformado |
| `HashMismatch { public expected, public computed }` | Digest recalculado ou fornecido não coincide com o envelope |
| `SignatureFailed(Ed25519Error)` | Erro subjacente de assinatura Ed25519 |
| `VerificationFailed` | Verificação criptográfica Ed25519 falhou |
| `EncodingError(Text)` | Erro de codificação do envelope |

### Funções {#functions}

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | Calcula ambos os digests SHA-256, assina sua concatenação de 64 bytes e carimba `now_utc()` |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | Recalcula ambos os digests de forma independente, verifica `HashMismatch`, decodifica chave/assinatura hex e executa verificação Ed25519 estrita |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | Verifica o envelope contra digests de 32 bytes fornecidos pelo chamador sem recalcular o hash dos bytes de entrada |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | Retorna a carga útil exata de digest concatenado de 64 bytes assinada por `sign_cog` |

Os chamadores devem verificar independentemente a confiança do publicador comparando `sig.public_key()` com uma chave de publicador fixada ou confiável junto com a verificação criptográfica. Esses envelopes de biblioteca são distintos do
[protocolo de publicação de código-fonte](../tooling/cog-packages.md#source-archive).

Fonte: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Resolução de dependências (`core.cog.resolve`) {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` implementa um solucionador de restrições PubGrub assíncrono:
álgebra canônica de conjuntos de intervalos de versão, termos positivos/negativos,
derivação de incompatibilidades guiada por conflitos com backjumping e
explicações estruturadas de conflitos.

### Tipos centrais e protocolo {#core-types-and-protocol}

| Tipo | Formato / Variantes | Papel |
| --- | --- | --- |
| `PackageName` | `(Text)` (`Eq`, `Hash`, `Clone`, `Debug`, `Display`) | Identificador opaco de pacote (simples ou `@scope/name`) |
| `Bound` | `Included(SemVer)`, `Excluded(SemVer)`, `Unbounded` | Extremidade do intervalo |
| `Interval` | `{ lo: Bound, hi: Bound }` | Único intervalo contíguo de versões |
| `VersionRange` | `{ public intervals: List<Interval> }` | Lista ordenada canônica de intervalos disjuntos e não adjacentes |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *(campos privados)* | Restrição positiva (deve estar em `range`) ou negativa (deve estar fora de `range`) |
| `Cause` | `Root`, `NoVersions { package, term }`, `DependencyOf { dependent, dependent_version }`, `Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *(campos de variantes privados)* | Nó da árvore de derivação para explicações legíveis de conflitos |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *(campos privados)* | Cláusula de conflito (conjunção de termos que não podem valer simultaneamente) |
| `Assignment` | `Decision { package, version, level }`, `Derivation { term, level, cause: Heap<Incompatibility> }` *(campos de variantes privados)* | Entrada na pilha de solução parcial |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *(campos privados)* | Registro corrente das decisões do solucionador e derivações por propagação unitária |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }` (`Clone`, `Eq`, `Debug`, construtor `Dependency.new(package, constraint)`) | Única aresta de dependência retornada por um provedor |
| `Dependencies` | `Available(List<Dependency>)`, `Unknown`, `Unavailable(Text)` | Resposta do provedor para `package@version` |
| `ProviderError` | `NetworkError(Text)`, `NotFound { package }`, `Internal(Text)` (`Display`, `Debug`) | Falha do provedor exposta dentro de `ResolveError.Provider` |
| `DependencyProvider` | Protocolo: `async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`, `async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`, padrão `fn priority(&self, &PackageName, &VersionRange) -> Int` (`0`), padrão `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>` (maior permitida) | Fronteira entre lógica pura do solucionador e índices/caches de pacotes |
| `Lockfile` | Acessores `packages(&self) -> &Map<PackageName, SemVer>`, `version_of(&self, package: &PackageName) -> Maybe<SemVer>`, `len(&self) -> Int`, `is_empty(&self) -> Bool` | Mapa transitivo resolvido de pacote para versão (excluindo a raiz) |
| `ResolveError` | `NoSolution { explanation: List<Text> }`, `Provider(ProviderError)` (`Display`, `Debug`) | Grafo de dependências insatisfazível ou falha de provedor |

### Álgebra e funções do solucionador {#algebra-and-solver-functions}

| Grupo | Funções |
| --- | --- |
| Construtores de intervalo | `range_empty()`, `range_full()`, `range_exact(v)`, `range_higher_than(v)` (`>= v`), `range_strictly_higher(v)` (`> v`), `range_lower_than(v)` (`< v`), `range_at_most(v)` (`<= v`), `range_between(lo, hi)` (`[lo, hi)`), `range_from_constraint(&c, available: List<SemVer>)` |
| Predicados e ops de intervalo | `range_to_text(&r)`, `range_is_empty(&r)`, `range_is_full(&r)`, `range_contains(&r, &v)`, `range_intersect(&a, &b)`, `range_union(&a, &b)`, `range_complement(&r)`, `range_subtract(&a, &b)` |
| Termos | `term_positive(pkg, r)`, `term_negative(pkg, r)`, `term_negate(&t)`, `term_satisfies(&a, &b)`, `term_intersect(&a, &b) -> Maybe<Term>`, `term_allowed(&t) -> VersionRange` |
| Incompatibilidades | `incompat_root(t)`, `incompat_no_versions(pkg, term)`, `incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| Soluções parciais | `partial_solution_empty()`, `partial_solution_decide(&mut sol, pkg, ver)`, `partial_solution_derive(&mut sol, term, cause)`, `partial_solution_backtrack(&mut sol, target_level)`, `partial_solution_term(&sol, &pkg) -> Maybe<Term>`, `partial_solution_satisfies(&sol, &t)`, `partial_solution_has_decision(&sol, &pkg)` |
| Solucionador de nível superior | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` aceita o catálogo do provedor
por valor (listas não ordenadas e duplicatas são normalizadas) e produz um
intervalo unitário por precedência distinta aceita por `matches_default`,
preservando regras de pré-lançamento por ramo.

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

`Dependency` carrega apenas um nome de pacote e `VersionRange`: unificação de
recursos e filtragem de `dev-dependencies` devem ser aplicadas pelo chamador
antes de gerar arestas, e `Lockfile` não busca nem verifica bytes de arquivo.

Fonte: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status {#status}

| Submódulo | Status | Suíte de conformidade |
| --- | --- | --- |
| `core.cog` (`mod.vr`) | **partial** | — (reexportações guarda-chuva dos submódulos verificados) |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) e [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — constantes de formato (wire), flags e `IoFailure`/`io_error_kind` cobertos; decodificação completa de `read_header` de `.vbca` no interpretador acompanhada separadamente |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`, `VersionRange`, `Term`, `Incompatibility`, `PartialSolution` e `Dependency` cobertos; laço assíncrono `resolve()` no interpretador acompanhado separadamente |

## Fronteiras de integração {#integration-boundaries}

Use a [referência de manifesto do hospedeiro](../reference/verum-toml.md) e os
[comandos de pacotes](../tooling/cog-packages.md) ao operar a CLI `verum`. Use
`core.cog` ao construir ferramentas nativas de Verum, registros ou validadores.
Passar verificações unitárias em um analisador, leitor de arquivo, auxiliar de
assinatura ou resolvedor individual não estabelece um fluxo de trabalho ponta a
ponta de publicação, instalação e compilação.

## Veja também {#see-also}

- [Referência do manifesto Cog (`verum.toml`)](../reference/verum-toml.md) — esquema de manifesto da CLI do hospedeiro.
- [Pacotes Cog](../tooling/cog-packages.md) — fluxo de trabalho de publicação e instalação via CLI.
- [`core.configuration`](./configuration.md) — `ConfigValue` e adaptador TOML usados por `core.cog.manifest`.
- [`core.security`](./security.md) — primitivas Ed25519 usadas por `core.cog.sign`.
- [`core.hash`](./hash.md) — hashing SHA-256 usado por `core.cog.archive` e `core.cog.sign`.
