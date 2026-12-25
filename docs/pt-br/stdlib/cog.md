---
sidebar_position: 9
title: cog
description: "APIs de biblioteca Verum para manifestos, inspeção de arquivos compilados, assinaturas e resolução de dependências."
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/pt-br/docs/stdlib/cog"
---

# `core.cog` — Subsistema de ferramentas Cog {#core-cog-cog-tooling-subsystem}

`core.cog` fornece APIs de biblioteca Verum para analisar manifestos, inspecionar arquivos
`.vbca` compilados, assinar bytes de manifesto e código-fonte e resolver dependências.

A CLI de pacotes do hospedeiro usa implementações em Rust em
[`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli).
Ela publica tarballs de código-fonte por meio do
[fluxo de trabalho de pacotes](/pt-br/docs/tooling/cog-packages). Essas APIs de biblioteca têm esquemas
e limites de integração separados; sua presença não estabelece que um comando da
CLI ou serviço de registro as utilize.

## Estrutura {#layout}

| Arquivo | O que contém |
|---|---|
| `mod.vr` | reexportações |
| `manifest.vr` | analisador e formatador de `CogManifest` |
| `archive.vr` | inspeção de cabeçalho `.vbca`, índice de módulos e carga útil |
| `sign.vr` | assinaturas Ed25519 sobre hashes de manifesto e código-fonte |
| `resolve.vr` | resolução de dependências no estilo Pubgrub |

## Manifesto {#manifest}

A tabela de identidade é `[cog]`, não `[package]`, e dependências são um
MAPA de nome para especificação em vez de uma lista que carrega seu próprio nome. Não
há campo `build`, `publish` ou `workspace`.

```verum
public type CogManifest is {
    cog:                CogIdentity,               // a tabela `[cog]`
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // `[meta]` de forma livre
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // expressão SPDX
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // ex.: "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// O nome é a CHAVE DO MAPA, portanto a especificação não o repete, e a
// restrição de versão é opcional porque uma origem path/git/workspace
// carrega sua versão implicitamente.
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` analisa TOML em `Result<CogManifest, ManifestError>`;
`parse_value(&value)` aceita um `ConfigValue` existente. `format_text(&manifest)`
retorna `Result<Text, ManifestError>`, e `format_value(&manifest)` produz um
`ConfigValue`. Campos obrigatórios ausentes retornam `ManifestError.MissingField`.
`default_features` é preenchido a partir da chave `"default"` dentro de `[features]`,
valores `[language].profile` omitidos ou não reconhecidos assumem o padrão
`LanguageProfile.Application`, e `is_valid_cog_name(&name)` verifica a
sintaxe de `CogName` explicitamente (`parse_text` não a executa nos nomes analisados).

A biblioteca lê `[dev-dependencies]` e `[build-dependencies]`, enquanto o
[manifesto da CLI do hospedeiro](/pt-br/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)
usa sublinhados. A biblioteca também representa origens de registro por dependência e de
workspace que o analisador de dependências da CLI recusa. Trate-os como
esquemas separados ao construir ferramentas; converter entre eles exige validação
explícita de cada campo.

Código-fonte: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr).

## Formato de arquivo (`.vbca`) {#archive-format-vbca}

O cabeçalho de 32 bytes em little-endian contém o número mágico `VBCA`, versões maior
e menor, sinalizadores, contagem de módulos, deslocamento do índice e tamanho do índice. A versão 1.0 armazena
as cargas úteis dos módulos entre o cabeçalho e o índice. Escritores antigos da 1.0 deixavam
o tamanho do índice em zero. Leitores podem determinar sua extensão a partir do comprimento do arquivo.

Cada entrada do índice contém um nome UTF-8 prefixado com seu comprimento em bytes de 32 bits,
três campos de 64 bits sem sinal (deslocamento da carga útil, tamanho armazenado e hash de conteúdo)
e uma contagem de dependências de 32 bits seguida por índices de módulos de 32 bits.
O escritor computa o hash do módulo a partir dos primeiros oito bytes do resumo BLAKE3
do módulo original, interpretados como um `UInt64` em little-endian.

| Sinalizador de cabeçalho | Valor |
| --- | --- |
| Biblioteca padrão | 0x01 |
| Cargas úteis comprimidas | 0x02 |
| Informações de depuração | 0x04 |
| Mapa de código-fonte | 0x08 |
| Nomes de campos removidos | 0x10 |
| Nomes de variantes removidos | 0x20 |
| Restrições removidas | 0x40 |
| Detalhes de protocolo removidos | 0x80 |

`read_header(&bytes)` retorna `Result<ArchiveHeader, ArchiveError>`.
`read_archive_bytes(&bytes)` valida o índice, incluindo nomes UTF-8,
nomes duplicados, índices de dependências e limites de carga útil, retornando
`Result<CogArchive, ArchiveError>`. O `CogArchive` resultante expõe
`header()` e `sha256()`, o SHA-256 hexadecimal em minúsculas de toda a entrada.
`find_module` retorna `Maybe<&ModuleEntry>`, e `module_bytes` retorna
`Maybe<&List<Byte>>` tomando emprestados seus bytes armazenados, incluindo o prefixo
de compressão em um arquivo comprimido. `total_payload_size` soma os tamanhos armazenados.
Os auxiliares de sinalizador de cabeçalho `is_stdlib`, `is_compressed`, `has_debug_info`,
`has_source_map` e `is_stripped` inspecionam `ArchiveHeader.flags`.

`dependency_graph` mapeia nomes de módulos para os nomes de suas dependências.
`topological_order` retorna `Result<List<Text>, Text>` em ordem de dependência primeiro
e relata ciclos. A função assíncrona `read_archive(&path)` lê através de
`core.io.file.read_async`. Erros de arquivo carregam seu `StreamError` original em
`ArchiveError.IoFailure`, para que os chamadores possam inspecionar seu `kind()`.

[Leitor em Verum](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)
e [escritor de arquivos](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs).

## Assinatura Ed25519 {#ed25519-signing}

O módulo de assinatura aceita bytes canônicos de JSON de manifesto e bytes de arquivo de
código-fonte separadamente:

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

`CogSignature` carrega `public_key`, `signature`, `manifest_sha256`,
`source_sha256` e `signed_at`. A mensagem assinada é a concatenação dos
dois resumos SHA-256 brutos, com o resumo do manifesto primeiro. O chamador fornece a
representação JSON canônica; a função de assinatura não canonicaliza JSON.
O carimbo de data/hora é registrado no envelope e não faz parte da mensagem assinada.

`verify_cog` recomputa ambos os resumos, compara-os com o envelope e verifica
a assinatura usando sua chave pública. O chamador deve estabelecer separadamente que
essa chave pertence a um publicador autorizado.
`verify_cog_precomputed_hashes` aceita dois resumos `&[Byte; 32]` existentes e
pula o cálculo de hash dos bytes de entrada; o chamador detém a proveniência desses resumos.
`signing_message` computa e retorna a carga útil de resumo concatenada de 64 bytes
assinada por `sign_cog`.

Essas assinaturas de biblioteca não são aceitas pelo
[protocolo de publicação de código-fonte](/pt-br/docs/tooling/cog-packages#source-archive).

Código-fonte: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr).

## Resolução de dependências {#dependency-resolution}

A resolução é assíncrona e obtém informações de pacotes de um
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

O provedor implementa `list_versions` e `get_dependencies`. Ele também pode
controlar a prioridade do pacote e a escolha de versão. O solucionador usa intervalos de versão,
propagação de restrições e explicações de conflito para selecionar versões concretas.
Ele não busca nem autentica bytes de arquivo.

`range_from_constraint(&requirement, available)` recebe o catálogo do provedor por valor. Ele retorna um intervalo unitário para cada precedência de versão distinta aceita por `matches_default`. O catálogo pode estar fora de ordem e conter duplicatas. Para um requisito como `1.2.*`, um catálogo contendo apenas `1.2.1` e `1.2.3` produz esses dois pontos. Uma versão posterior `1.2.2` torna-se selecionável quando o chamador avalia o requisito contra o catálogo atualizado. A admissão de pré-lançamentos segue cada alternativa no requisito analisado.

Seu registro `Dependency` contém apenas um pacote e um intervalo de versão. Ativação
de funcionalidades e política de dependências de desenvolvimento devem ser tratadas antes de produzir
essas arestas; elas não são representadas no `Lockfile` retornado. Esse valor de
biblioteca também difere do esquema do arquivo de bloqueio (lockfile) em disco da CLI do hospedeiro.

Código-fonte: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr).

## Status {#status}

| Arquivo | Status |
|---|---|
| `mod.vr` | **não documentado** — reexportações — ainda sem suíte de conformidade |
| `manifest.vr` | **somente regressão** — análise e formatação de manifesto — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **não verificado** — leitura de arquivo — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **não verificado** — assinatura + verificação Ed25519 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **não verificado** — resolução orientada a provedor; política de funcionalidades e arestas de desenvolvimento são responsabilidades do chamador — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## Fronteiras de integração {#integration-boundaries}

Use a [referência de manifesto do hospedeiro](/pt-br/docs/reference/verum-toml) e
[comandos de pacotes](/pt-br/docs/tooling/cog-packages) ao trabalhar com a CLI.
Use os tipos e declarações de código-fonte desta biblioteca ao implementar ferramentas Verum.
Um analisador, leitor de arquivos, resolvedor ou auxiliar de assinatura que passa em suas próprias verificações
não estabelece um fluxo completo de publicação, instalação e compilação.
