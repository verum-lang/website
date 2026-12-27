---
sidebar_position: 21
title: Registro local de manifestos cog
description: "Documentação do Verum: Registro local de manifestos cog."
locale: "pt-br"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/pt-br/docs/tooling/cog-registry"
---

# Registro local de manifestos cog {#local-cog-manifest-registry}

`verum cog-registry` armazena e pesquisa manifestos JSON para conteúdo de
matemática verificada em diretórios locais. Cada manifesto descreve um cog, suas
dependências declaradas, um envelope de reprodutibilidade, atestações e tags de descoberta.

Para publicar pacotes de código-fonte em um registro em rede e gerenciar dependências
de projeto, use os [comandos de pacote cog](/pt-br/docs/tooling/cog-packages).
O catálogo local de manifestos possui seu próprio formato JSON e armazenamento. Ele não
envia arquivos de código-fonte, não instala dependências nem verifica um fechamento de dependências.

## Início rápido {#quick-start}

Compare versões publicadas de cogs usando a ordenação de `core.base.semver.SemVer` para
verificar a compatibilidade entre atualizações menores:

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

## O que os comandos verificam {#what-the-commands-verify}

`publish` e `verify` verificam se o hash de cadeia registrado no envelope pode ser
recomputado a partir de suas três strings de hash componentes. Eles não recomputam essas
strings de hash componentes a partir de arquivos-fonte, ambientes de build ou artefatos compilados.
Um envelope consistente estabelece, portanto, uma relação interna entre
valores armazenados, sem estabelecer reprodutibilidade nem correção matemática.

As atestações são armazenadas como metadados fornecidos. A CLI pode relatar ou filtrar por
tipo de atestação, mas não autentica signatários, não verifica assinaturas Ed25519,
não executa verificação de provas nem reproduz certificados. Um manifesto sem atestações pode
passar tanto em `publish` quanto em `verify`.

## Comandos e armazenamento {#commands-and-storage}

Todos os subcomandos aceitam `--output plain|json|markdown`; o padrão é `plain`.
A seguir está a sintaxe dos comandos, com argumentos opcionais entre colchetes:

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

`--root` seleciona um diretório no sistema de arquivos. Sem ele, a CLI pesquisa o diretório
atual e seus ancestrais por `Verum.toml`, aceitando `verum.toml` legado, e
usa `<project>/target/.verum_cache/cog-registry`. Fora de um projeto, forneça uma
raiz explícita. Abrir uma raiz cria o diretório caso ele não exista,
inclusive para comandos de lookup e mirror.

`--registry-id` tem padrão `local`. Ele rotula o registro local; não
seleciona um serviço de rede, não autentica um publicador nem altera o caminho de armazenamento.
Os manifestos são armazenados em `<root>/<sanitized-name>/<version>.json`, onde
caracteres fora de alfanuméricos ASCII, `.`, `-` e `_` são substituídos por `_`.

`--version` recebe `major.minor.patch` com um sufixo `-prerelease` opcional não vazio.
Os três componentes numéricos devem caber em inteiros sem sinal de 32 bits. Esses
comandos recebem uma versão exata, não um intervalo de versão de dependência.

### `publish` {#publish}

Lê um arquivo JSON `CogManifest` e o armazena sob a raiz selecionada:

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

O comando rejeita um envelope inconsistente. Se um manifesto existente for encontrado
no mesmo caminho de armazenamento, um hash de cadeia diferente produz `VersionConflict` e
saída diferente de zero. O mesmo hash de cadeia é aceito como no-op: ele deixa o manifesto
armazenado inalterado, incluindo sua descrição, tags e atestações.

Essa comparação diz respeito ao hash do envelope registrado. Ela não compara arquivos de
código-fonte nem faz hash do manifesto inteiro, e os arquivos JSON permanecem arquivos
comuns editáveis em disco. Publish não resolve nem valida dependências declaradas.

### `lookup` {#lookup}

Lê o manifesto em um nome e versão exatos:

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

Uma entrada ausente, arquivo ilegível ou JSON inválido produz uma saída diferente de zero.
Uma saída JSON bem-sucedida é um resultado de busca com `"kind": "Found"` e um campo
`"manifest"` aninhado, em vez de um manifesto puro adequado para `publish --manifest`.
Lookup não exige um envelope válido nem verifica se o nome e a versão armazenados
correspondem ao caminho solicitado.

### `search` {#search}

Combine qualquer um dos filtros opcionais. Todos os filtros fornecidos devem corresponder:

| Opção | Correspondência |
|---|---|
| `--name` | Substring sensível a maiúsculas/minúsculas do nome do manifesto |
| `--paper-doi` | Entrada exata em `tags.paper_doi` |
| `--framework` | Entrada exata em `tags.framework_lineage` |
| `--theorem` | Entrada exata em `tags.theorem_catalogue` |
| `--require-attestation` | Presença do tipo de atestação especificado |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

Sem filtros, search lista os manifestos que consegue ler. Entradas ilegíveis ou malformadas
são ignoradas. Search é uma operação de descoberta: uma correspondência não estabelece
validade do envelope nem veracidade de uma atestação.

### `verify` {#verify}

Recomputa o hash de cadeia e relata quais tipos de atestação estão presentes:

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

O comando falha se o lookup falhar ou o envelope for inconsistente. Atestações ausentes
não fazem o comando falhar. Os valores de `attestations` no JSON são booleanos de presença,
não resultados de verificação de assinatura ou verificação de provas.

### `consensus` {#consensus}

Compara hashes de cadeia registrados entre raízes de diretório locais. Forneça ao menos um
`--mirror`; cada um é um caminho no sistema de arquivos, não uma URL:

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

A CLI usa a política padrão da biblioteca, que compara apenas manifestos retornados
como `Found`. Seu resultado tem estes limites:

| Resultados de lookup nos espelhos | `consensus` | `agreed_chain_hash` |
|---|---|---|
| Manifestos encontrados carregam todos o mesmo hash de cadeia | `true` | Esse hash |
| Manifestos encontrados carregam hashes de cadeia diferentes | `false` | `null` |
| Nenhum manifesto é encontrado | `true` | `null` |

`NotFound` e erros de lookup por espelho não quebram a concordância entre manifestos
encontrados. Uma raiz que não pode ser aberta falha o comando antes da comparação.
O comando retorna saída diferente de zero quando `consensus` é falso, mas mesmo um lookup
com tudo ausente pode terminar com sucesso. Inspecione `per_mirror` e exija os resultados
`Found` esperados antes de tratar a saída como evidência de disponibilidade.

A comparação não verifica validade do envelope, identidade armazenada de nome/versão,
assinaturas ou um número mínimo de espelhos bem-sucedidos. Hashes correspondentes por si sós
não estabelecem que todo espelho tenha o pacote ou que seu conteúdo seja confiável.
Não há flags da CLI para quórum ou chaves de publicador confiáveis.

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

Cria um exemplo em memória e imprime seu resultado de lookup. Nada é gravado em uma
raiz de registro local. O exemplo usa conteúdo sintético e dados fictícios de atestação;
é uma demonstração de metadados. Assim como em `lookup`, o JSON envolve o manifesto
dentro de um resultado `Found`.

## Envelope de reprodutibilidade {#reproducibility-envelope}

O produtor fornece os bytes representados por `input_hash`, `build_env_hash`
e `output_hash`. Esses campos destinam-se a descrever entradas, o ambiente de
build e saídas, respectivamente. O auxiliar `CogReproEnvelope::compute` da biblioteca
calcula o hash de cada sequência de bytes fornecida com BLAKE3 e codifica o resultado como
hexadecimal em minúsculas. Ele não descobre arquivos nem monta um registro de toolchain.

O hash de cadeia é calculado sobre as strings de componentes em UTF-8 com separadores
de nova linha e sem nova linha final:

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

A verificação de envelope da CLI aplica essa fórmula às strings no manifesto.
Ela não valida separadamente seu formato hexadecimal nem recomputa seus
bytes subjacentes. Outros campos do manifesto, incluindo dependências e atestações,
não são incluídos diretamente nessa fórmula.

## JSON do manifesto {#manifest-json}

Esta é a estrutura do manifesto, com marcadores ilustrativos de hash e assinatura.
Substitua-os por valores produzidos para o seu conteúdo antes de usar o arquivo com
`publish`.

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

Os carimbos de tempo são segundos Unix fornecidos no manifesto. Restrições de dependência são
strings armazenadas; nenhum comando desta família as resolve, percorre dependências
ou verifica um fechamento de dependências.

### Tipos de atestação {#attestation-kinds}

Os nomes de tipos aceitos descrevem a evidência declarada pelo publicador:

| Tipo | Categoria de evidência declarada |
|---|---|
| `verified_ci` | Verificação em CI |
| `honesty` | Auditoria de honestidade de provas |
| `coord` | Consistência de anotações de verificação/framework |
| `cross_format` | Verificação entre formatos ou verificações de exportação |
| `framework_soundness` | Auditoria de solidez do framework |

O tipo, rótulo do signatário, assinatura e carimbo de tempo são valores armazenados. Publicar
um desses registros não executa a auditoria nomeada. O filtro de busca `--require-attestation`
verifica apenas o tipo.

Para chamadores que integram a biblioteca Rust, `sign_attestation` e
`verify_attestation` fornecem operações Ed25519 com chaves fornecidas explicitamente.
`MultiMirrorClient::lookup_with_consensus_policy` também aceita requisitos explícitos de quórum,
identidade e chave de atestação. Essas são APIs separadas da biblioteca;
os comandos da CLI acima não habilitam essas verificações.

## Ferramentas relacionadas e implementação {#related-tools-and-implementation}

- [Pacotes cog](/pt-br/docs/tooling/cog-packages) descreve comandos de pacotes de código-fonte e
  dependências de projeto.
- [Inspeção de certificados SMT](/pt-br/docs/tooling/cert-replay) documenta ferramentas
  separadas de inspeção de certificados; o catálogo local de manifestos não as
  invoca.
- Os [tratadores da CLI](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs)
  definem validação de comandos, saída e comportamento de encerramento.
- A [biblioteca de registro](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs)
  define `CogManifest`, cálculo de envelope, armazenamento local e políticas de espelho.
