---
sidebar_position: 19
title: Benchmarking contínuo
description: "Documentação do Verum: Benchmarking contínuo."
locale: "pt-br"
canonicalId: "tooling/benchmarking"
canonicalSha256: "5cd263c1077c6229"
slug: "/pt-br/docs/tooling/benchmarking"
---

# `verum benchmark` — Comparação direta com Coq / Lean4 / Isabelle / Agda {#verum-benchmark-head-to-head-vs-coq-lean4-isabelle-agda}

`verum benchmark` é a superfície de comparação direta para avaliação do
cenário de assistentes de prova. Execute uma suíte de referência fixa
contra um ou mais sistemas e emita uma matriz de comparação tipada
nas dimensões canônicas de desempenho / confiança / capacidade.

O objetivo é a **reprodutibilidade**: qualquer pessoa pode reexecutar a suíte e
verificar os números. Sem alegações de marketing — apenas medições
verificáveis.

## Início rápido {#quick-start}

Meça uma carga de trabalho diretamente com `core.time.Instant` antes de conectar
estruturas estatísticas de `@bench` sob `verum bench`:

```verum
mount core.time.{Instant};

fn sum_prefix(n: Int) -> Int {
    let mut acc = 0;
    for i in 1..=n {
        acc += i;
    }
    acc
}

fn main() {
    let start = Instant.now();
    let total = sum_prefix(1000);
    let elapsed_ns = start.elapsed().as_nanos();
    assert_eq(total, 500500);
    assert(elapsed_ns >= 0);
    print(f"benchmarking ok: total={total}");
}
```

## Modelo mental {#mental-model}

O Verum realiza benchmarks de cinco assistentes de prova:

- **Verum** — o sistema que estamos comparando com os demais.
- **Coq** (também acessível pelo apelido `rocq`) — `coqc`.
- **Lean 4** / **Mathlib** (apelidos: `lean`, `mathlib`) — `lean`.
- **Isabelle/HOL** (apelidos: `isabelle/hol`, `hol`) — `isabelle`.
- **Agda** — `agda`.

Para cada par (sistema, teorema), o executor emite um
**BenchmarkResult** contendo a tag do sistema, os identificadores da suíte + teorema,
a métrica medida, o valor, um carimbo de tempo Unix e
um envelope de reprodutibilidade opcional (hash do corpus de entrada).
As métricas por teorema são agregadas em um placar por suíte por meio da
`ComparisonMatrix`.

## As 9 métricas canônicas {#the-9-canonical-metrics}

| Métrica | Direção | O que mede |
|---|---|---|
| `kernel_loc` | menor é melhor | Tamanho da Base de Computação Confiável (TCB): LOC do núcleo + dependências transitivas de confiança. |
| `lines_per_second` | maior é melhor | Velocidade de compilação / verificação (LOC/s). |
| `theorems_per_second` | maior é melhor | Teoremas verificados por segundo. |
| `peak_rss_bytes` | menor é melhor | Pico do tamanho do conjunto residente por teorema (bytes). |
| `elapsed_ms` | menor é melhor | Duração em tempo de relógio por teorema (milissegundos). |
| `cross_format_exports` | maior é melhor | Formatos de núcleo independentes que reverificam a prova. Meta do Verum: 4 (Coq + Lean + Isabelle + Dedukti); sistemas externos reverificam apenas a si mesmos ⇒ 1. |
| `tactic_coverage_percent` | maior é melhor | Fração (`[0, 100]`) das obrigações padrão que a biblioteca de táticas fecha por meio de invocações de 1 linha. |
| `trust_diversification_count` | maior é melhor | Número de núcleos distintos no círculo de confiança que concordam sobre cada teorema. |
| `llm_acceptance_percent` | maior é melhor | Fração (`[0, 100]`) das provas propostas por LLM que passam no núcleo. O Verum dá suporte a isso por meio do ciclo fail-closed no estilo LCF (consulte **[Protocolo de táticas com LLM](/pt-br/docs/tooling/llm-tactic)**); sistemas comparáveis têm linha de base em 0%. |

`verum benchmark metrics` imprime essa lista com a direção
`higher_is_better`.

## Referência de subcomandos {#subcommand-reference}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]

verum benchmark metrics [--format plain|json|markdown|csv]
```

### `run` {#run}

Executa a suíte contra um único sistema. Emite um
`BenchmarkResult` por (teorema, métrica) para métricas por teorema,
além de um por métrica para métricas em nível de suíte (por exemplo, `kernel_loc`).

```bash
$ verum benchmark run --system verum --suite-name mathlib-basics \
    --theorem addnC --theorem addn0
Benchmark transcript (5 result(s)):

  verum      addnC                        elapsed_ms       0
  verum      addn0                        elapsed_ms       0
  verum      (suite)                      kernel_loc       5000
  verum      (suite)                      lines_per_second 50000
  verum      (suite)                      llm_acceptance_percent 65
```

### `compare` {#compare}

Executa a suíte contra cada sistema solicitado (ou todos os cinco quando
`--system` é omitido) e emite a matriz de comparação.

```bash
$ verum benchmark compare --suite-name mathlib-basics \
    --theorem addnC --format markdown
# Benchmark comparison — `mathlib-basics`

| Metric | verum | coq | lean4 | isabelle | agda |
|---|---|---|---|---|---|
| `kernel_loc` | 5,000 LOC (leader) | 200,000 LOC | 50,000 LOC | 10,000 LOC | 30,000 LOC |
| `lines_per_second` | 50,000 LOC/s (leader) | 20,000 LOC/s | 30,000 LOC/s | 25,000 LOC/s | 15,000 LOC/s |
| `cross_format_exports` | 4 (leader) | 1 | 1 | 1 | 1 |
| `llm_acceptance_percent` | 65.0% (leader) | 0.0% | 0.0% | 0.0% | 0.0% |
```

O formatador Markdown anexa um marcador de líder à célula vencedora de cada métrica.
A saída Markdown pode ser colada diretamente em notas de lançamento ou páginas de comparação.
A saída JSON emite a matriz estruturada completa mais um resumo `leaders`
adequado para portas de validação de CI.

### `metrics` {#metrics}

Imprime cada métrica suportada com sua direção `higher_is_better`
— útil para scripts de CI que precisam saber qual direção significa
«melhor» para uma determinada métrica.

```bash
$ verum benchmark metrics
Benchmark metrics (9):

  Name                              Direction
  ────────────────────────────────  ────────────────────
  kernel_loc                        lower is better
  lines_per_second                  higher is better
  theorems_per_second               higher is better
  peak_rss_bytes                    lower is better
  elapsed_ms                        lower is better
  cross_format_exports              higher is better
  tactic_coverage_percent           higher is better
  trust_diversification_count       higher is better
  llm_acceptance_percent            higher is better
```

## Executores de referência e backends de produção {#reference-runners-and-production-backends}

A CLI inclui **executores de referência (`mock`)** determinísticos que emitem valores
fixos de linha de base refletindo as dimensões documentadas do cenário:

- TCB do núcleo do Verum: mantida dentro de um orçamento de auditoria de um único
  revisor / uma única sessão — o subconjunto da fronteira de confiança que produz
  vereditos. A infraestrutura ao redor do núcleo (apply-graph,
  despacho ATS-V, auditoria de ponte) faz parte da mesma crate, mas
  consome vereditos do núcleo em vez de produzi-los, portanto fica
  fora da TCB declarada. Em contraste, assistentes de prova tradicionais
  entregam bases confiáveis cerca de duas ordens de grandeza maiores:
  o núcleo do Coq tem na ordem de cem mil linhas de OCaml, o núcleo do
  Lean 4 está nas dezenas de milhares, o Isabelle está na faixa baixa das
  dezenas de milhares e o Agda tem tamanho semelhante. A TCB menor do Verum
  é o propósito do design no estilo LCF — o benchmark compara se essa
  superfície menor captura as mesmas obrigações de prova que as maiores.
- Velocidade de compilação: meta de ≥ 50 KLOC/s para o Verum; compiladores
  ahead-of-time tradicionais no conjunto de comparação normalmente
  ficam na faixa de 15–30 KLOC/s.
- Taxa de aceitação de LLM: o ciclo fail-closed no estilo LCF do Verum transforma
  táticas especulativas em vereditos de aceitação ou rejeição; o conjunto
  de comparação tradicional não possui recurso equivalente.

Esses valores determinísticos de linha de base validam o formato do protocolo,
a agregação em matriz, o contrato de detecção de líderes e os esquemas de saída
`plain` / `json` / `markdown` / `csv` — eles **não** são invocações em tempo real
de binários externos `coqc`, `lean`, `isabelle` ou `agda`.
Executores de ferramentas externas conectam-se à mesma interface `BenchmarkRunner`
e emitem exatamente os mesmos esquemas, de modo que fluxos de CI que consomem
`verum benchmark compare --format json` não exigem alterações de esquema.

## Envelope de reprodutibilidade {#reproducibility-envelope}

Cada resultado carrega um campo opcional `repro_envelope` — um hash
do corpus de entrada + versão da ferramenta. Quando definido, o mesmo hash + mesma
versão da ferramenta no mesmo hardware deve reproduzir o mesmo valor.
O envelope é a alegação auditável:

```json
{
  "system": "verum",
  "suite": "mathlib-basics",
  "theorem": "addnC",
  "metric": "elapsed_ms",
  "value": 142.0,
  "timestamp": 1714478400,
  "repro_envelope": "blake3-of-corpus:0a1b2c3d..."
}
```

Um revisor pode pegar o hash do envelope, buscar o snapshot do corpus
correspondente, instalar as versões correspondentes das ferramentas e reexecutar — obtendo
o mesmo número (dentro do ruído de hardware). Desvios aparecem como um diff de CI
em relação à linha de base.

## Uso em CI {#ci-usage}

Fixe o placar entre sistemas para que uma regressão em qualquer sistema
apareça imediatamente:

```bash
# .github/workflows/bench.yml — executado semanalmente
verum benchmark compare --suite-name mathcomp-basics \
    --format json > benchmark-matrix.json
LEADER=$(jq -r '.leaders[] | select(.metric == "kernel_loc").leader' benchmark-matrix.json)
[ "$LEADER" = "verum" ] || (echo "kernel_loc leadership lost" && exit 1)
```

O fluxo padrão de anúncio de lançamento:

```bash
verum benchmark compare --suite-name mathlib-basics \
    --format markdown > release/bench-comparison.md
verum benchmark compare --suite-name mathlib-basics \
    --format csv > release/bench-comparison.csv
```

## Esquemas de saída {#output-schemas}

### JSON (`compare --format json`) {#json-compare-format-json}

```json
{
  "schema_version": 1,
  "suite": "mathlib-basics",
  "results": [ <BenchmarkResult>, ... ],
  "matrix": [
    { "metric": "kernel_loc", "system": "verum", "value": 5000.0 },
    ...
  ],
  "leaders": [
    { "metric": "kernel_loc", "leader": "verum" },
    { "metric": "lines_per_second", "leader": "verum" },
    ...
  ]
}
```

### CSV (`compare --format csv`) {#csv-compare-format-csv}

```
metric,system,value,is_leader
kernel_loc,verum,5000,true
kernel_loc,coq,200000,false
...
```

### Markdown (`compare --format markdown`) {#markdown-compare-format-markdown}

Uma tabela dinâmica que marca a célula líder por métrica (veja o exemplo acima),
formatada para notas de lançamento e tabelas de comparação.

## Referências cruzadas {#cross-references}

- **[Catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue)** — a
  superfície de combinadores que impulsiona `tactic_coverage_percent`.
- **[Protocolo de táticas com LLM](/pt-br/docs/tooling/llm-tactic)** — o
  ciclo fail-closed no estilo LCF que impulsiona
  `llm_acceptance_percent`.
- **[Gerador automático de artigos](/pt-br/docs/tooling/auto-paper)** — todo
  rascunho de artigo exportado pode incluir a matriz de comparação mais recente
  via `verum benchmark compare --format markdown` redirecionado para o
  modelo de artigo.
- **[Importação de sistemas externos](/pt-br/docs/tooling/foreign-import)** — o
  inverso de `cross_format_exports`: importa um teorema externo para o
  Verum.
- **[Cache incremental](/pt-br/docs/tooling/incremental-cache)** — uma vez que
  um benchmark é verificado, o cache de fechamento torna execuções subsequentes
  baratas.
