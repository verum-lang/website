---
sidebar_position: 14
title: Cache de verificação incremental
description: "Documentação do Verum: Cache de verificação incremental."
locale: "pt-br"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/pt-br/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Cache de verificação incremental por teorema {#verum-cache-closure-per-theorem-incremental-verification-cache}

Para corpora com centenas de teoremas (um corpus de pesquisa típico
varia de 30 a mais de 1000 teoremas), uma reverificação completa a cada
salvamento é inaceitável. O **cache incremental por hash de fechamento**
do Verum armazena registros por teorema `(fingerprint → veredito)` em
disco; quando uma execução de `verify` encontra uma correspondência de
impressão digital (fingerprint) para um veredito `Ok`, ela ignora
completamente a reverificação pelo núcleo / SMT.

## Início rápido {#quick-start}

Calcule uma constante determinística de impressão digital em tempo de compilação via `@const fn` e
confirme resultados idênticos em tempo de execução:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Modelo mental {#mental-model}

Todo teorema possui uma **impressão digital de fechamento** (closure
fingerprint) tipada:

```text
ClosureFingerprint = blake3(
    kernel_version       // fixada por lançamento do núcleo do Verum
    +  signature         // carga da assinatura do teorema
    +  body              // carga do corpo da prova
    +  citations         // citações @framework ordenadas e sem duplicatas
)
```

A impressão digital muda quando:

- A assinatura do teorema muda (renomeação, adição de uma cláusula
  `requires`, alteração de um tipo de retorno).
- O corpo da prova muda (adição de uma tática, troca de um alvo de
  `apply`).
- O conjunto transitivo de citações `@framework(name, "citation")` muda
  (ordenação + remoção de duplicatas ocorrem antes do hashing — a ordem
  é irrelevante).
- **A versão do núcleo muda.** Qualquer edição em regra do núcleo altera
  a versão fixada do núcleo, o que invalida TODOS os caches
  incondicionalmente — a fronteira de confiança foi deslocada.

A consulta ao cache retorna uma **decisão** tipada:

| Decisão | Significado |
|---|---|
| `Skip` | A impressão digital corresponde, o veredito em cache era Ok — ignora completamente a reverificação pelo núcleo. |
| `Recheck (no_cache_entry)` | Primeira vez que vemos este teorema. |
| `Recheck (fingerprint_mismatch)` | O teorema mudou desde que o cache foi gravado. |
| `Recheck (kernel_version_changed)` | Desvio de versão do núcleo — todo o cache invalidado. |
| `Recheck (previous_verdict_failed)` | O veredito em cache era uma falha; precisa reconfirmar (o núcleo pode ter aprendido novas regras). |

Toda reverificação é **rastreável a uma causa específica** — não há
passagem silenciosa. Esse é o cerne do contrato.

## Integração em produção {#production-wiring}

O cache é conectado ao pipeline de prova de teoremas do `verum verify`.
Duas flags o controlam:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — ativa o cache. Por padrão, fica desativado.
- `--closure-cache-root <PATH>` — sobrescreve a raiz do cache. Implica
  `--closure-cache`. O uso padrão em CI é apontar para um caminho NFS
  compartilhado para que múltiplos agentes reutilizem vereditos em
  cache.

Quando não definida, a raiz do cache assume como padrão:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— espelhando o layout de saída de compilação `target/` do Verum.

O resumo da execução de verificação inclui uma linha de taxa de acertos
do cache:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

O cache de fechamento é configurado por meio de flags da CLI
(`--closure-cache` e `--closure-cache-root` em `verum verify`, e `--root`
em `verum cache-closure`). A seção `[verify]` de `verum.toml` **não**
define chaves `closure_cache_*`; suas chaves `cache_dir`, `cache_max_size`,
`cache_ttl`, `distributed_cache` e `distributed_cache_trust` configuram o
cache geral de verificação separado (veja
[Referência → verum.toml](/pt-br/docs/reference/verum-toml)).

## Referência dos subcomandos {#subcommand-reference}

O subcomando `verum cache-closure` é a superfície de inspeção e controle
para o cache:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` sobrescreve o local padrão do cache (mesmo padrão da flag do
lado do `verify`). Todo subcomando cria automaticamente o diretório raiz
se ele estiver ausente.

### `stat` {#stat}

Estatísticas resumidas:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` e `misses` são contadores ativos gerenciados pela instância de
cache em processo; o subcomando `stat` relata o estado **em disco** mais
os contadores armazenados (que começam em 0 para manipuladores novos —
eles se destinam à telemetria por execução do pipeline de verificação).

### `list` {#list}

Todos os nomes de teoremas atualmente em cache, um por linha.

### `get <theorem>` {#get}

Imprime um único registro (impressão digital + veredito). Texto simples:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Retorna código diferente de zero para um nome de teorema ausente.

### `clear` {#clear}

Remove todas as entradas. Idempotente (limpar um cache vazio sai com
código zero e `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Sonda o cache: relata `Skip` / `Recheck` para a impressão digital
fornecida sem invocar o núcleo. As cargas de assinatura / corpo /
citações sofrem hash com `blake3` para produzir a impressão digital.
Qualquer serialização estável do teorema elaborado funciona (o pipeline
de verificação faz isso automaticamente); para uso pontual na CLI,
basta passar strings canônicas.

`--kernel-version` usa como padrão a versão do núcleo em execução.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Contrato de validação {#validation-contract}

<!-- Deliberadamente não atribuído a um único comando: as regras abaixo
     abrangem vários subcomandos desta família, de modo que o gate de flags
     da CLI não pode lê-las como tabela de opções de um único comando. -->

| Regra | Erro |
|---|---|
| `--format` diferente de `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` vazio | `--signature must be non-empty` |
| `decide --body` vazio | `--body must be non-empty` |
| `get <theorem>` ausente | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` são infalíveis (retornam saída 0 mesmo em uma
raiz de cache vazia — eles a criam automaticamente).

## Estrutura de armazenamento {#storage-layout}

O cache armazena um arquivo JSON por teorema sob a raiz do cache:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Nome do arquivo = `<sanitized_name>-<short_blake3>.json`. Os nomes são
sanitizados (alfanuméricos / `.` / `-` / `_` preservados; todo o resto
substituído por `_`); um sufixo `blake3` de 32 bits garante que nomes
distintos mapeiem para arquivos distintos mesmo quando os radicais
sanitizados colidem.

Formato do arquivo JSON:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Arquivos corrompidos ou ilegíveis são tratados silenciosamente como "sem
entrada" — falhas de análise sintática degradam graciosamente para uma
reverificação em vez de envenenar a execução.

## Cache distribuído (CI) {#distributed-cache-ci}

Para agentes de CI que compartilham um cache, aponte
`--closure-cache-root` para um caminho NFS montado (ou sincronize via
`rsync` / armazenamento de objetos):

```bash
# Agente de CI A, executado às 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# Agente de CI B, executado às 09:05 contra a mesma branch:
#   teorema 137 → SKIP (acerto da execução do agente A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

O padrão de raiz compartilhada funciona para qualquer backend de
armazenamento que exponha um diretório POSIX (disco local, NFS, ZFS,
EFS). Para cache de verificação baseado em armazenamento de objetos ou
Redis, use a camada de cache separada
`verum verify --distributed-cache URL` (`[verify].distributed_cache`).

## Políticas de invalidação de cache {#cache-invalidation-policies}

O cache invalida entradas automaticamente — não há etapa manual de
detecção de "entrada obsoleta". Os quatro gatilhos de invalidação:

1. **Desvio de versão do núcleo** — toda entrada cuja `kernel_version`
   armazenada difere do núcleo em execução é tratada como `Recheck`.
   Edições em regras do núcleo incrementam a versão, portanto os usuários
   reverificam automaticamente ao atualizar o conjunto de ferramentas.
2. **Incompatibilidade de impressão digital** — qualquer alteração na
   assinatura do teorema, no corpo da prova ou no conjunto de citações
   produz uma nova impressão digital.
3. **Falha anterior** — um veredito `Failed` em cache é reexecutado a
   cada verificação. Isso é intencional: o núcleo pode ter aprendido
   novas regras que fecham uma obrigação anteriormente aberta (`Open`);
   você não quer continuar acreditando na falha se o conjunto de
   ferramentas avançou.
4. **`clear` manual** — `verum cache-closure clear` remove todas as
   entradas; útil antes de medir o desempenho de uma compilação limpa.

## Referências cruzadas {#cross-references}

- **[Verificação → Fluxo de trabalho na CLI](/pt-br/docs/verification/cli-workflow)**
  — a matriz completa de flags do comando `verum verify`, incluindo a
  integração com `--closure-cache`.
- **[Arquitetura → Compilação incremental](/pt-br/docs/architecture/incremental-compilation)**
  — pipeline mais amplo de compilação incremental (cache de compilação,
  cache de VBC, cache de provas).
- **[Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)** — todo
  teorema renderizado carrega o mesmo hash de fechamento para o envelope
  de reprodutibilidade.
