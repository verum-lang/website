---
sidebar_position: 15
title: Gerador automático de artigos
description: "Documentação do Verum: Gerador automático de artigos."
locale: "pt-br"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/pt-br/docs/tooling/auto-paper"
---

# `verum doc-render` — Gerador automático de documentação para artigos {#verum-doc-render-auto-paper-documentation-generator}

Um corpus Verum serve simultaneamente como prova formal e como rascunho de artigo.
**`verum doc-render` torna o corpus `.vr` a fonte única de verdade**:
ele percorre cada declaração `theorem`, `lemma`, `corollary` e `axiom`
no projeto (ou apenas declarações `public` com `--public`), projeta
cada item em um `DocItem` tipado e emite Markdown, LaTeX ou HTML
diretamente a partir dos seus arquivos `.vr`.

## Início rápido {#quick-start}

Um teorema autocontido e uma função auxiliar executável em um arquivo `.vr` que `verum doc-render` projeta diretamente em LaTeX, Markdown, HTML ou em um grafo de citações:

```verum
/// Additivity of nonnegative sums — a theorem declaration projected by `verum doc-render`.
theorem add_zero_right(n: Int)
    ensures n + 0 == n
{
    proof by auto
}

fn sum_range(limit: Int) -> Int {
    let mut acc = 0;
    let mut i = 1;
    while i <= limit {
        acc = acc + i;
        i = i + 1;
    }
    acc
}

fn main() {
    let total = sum_range(5);
    assert_eq(total, 15);
    print(f"auto-paper corpus item verified: sum(1..=5) = {total}");
}
```

## O que você obtém {#what-you-get}

- **LaTeX** — corpo de rascunho de artigo compatível com modelos do arXiv / Zenodo.
  Cada declaração usa o ambiente canônico `theorem` / `lemma` / `corollary` / `axiom`
  com um `\label` referenciável por referências cruzadas. Axiomas não emitem `\begin{proof}`.
- **Markdown** — saída web compatível com CommonMark com sumário no topo
  da página, IDs de âncora, listas numeradas de passos de prova e
  chamadas opcionais de hash de fechamento.
- **HTML** — `<article class="verum-item verum-{kind}">` semântico
  por declaração, com IDs de âncora e uma navegação de nível superior.
  Pronto para inserir em um gerador de sites estáticos.
- **Grafo de citações DOT / JSON** — cada aresta de citação das declarações
  como um dígrafo Graphviz (ou JSON de lista de arestas).
- **Auditoria de referências cruzadas quebradas** — porta de validação de CI que
  verifica citações do corpus e encerra com código diferente de zero em qualquer referência pendente.

## Referência de subcomandos {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Apelidos de formato:

- `md` → `markdown`
- `tex` → `latex`

`--public` restringe o corpus apenas a declarações de visibilidade pública
(o padrão emite tudo o que é alcançável, incluindo lemas internos
do projeto).

`--out <PATH>` grava o corpus renderizado em disco; sem essa opção, a
saída vai para stdout.

### `render` {#render}

Renderiza o corpus inteiro como um único documento. Exemplo de saída
Markdown:

````markdown
# Verum corpus — formal statements

Auto-generated from 142 declaration(s).  Each statement carries a
kernel-cert hash; readers can re-check via `verum cache-closure decide`.

## Table of contents

- [theorem — yoneda_full_faithful](#theorem-yoneda-full-faithful)
- [lemma — succ_pos_lemma](#lemma-succ-pos-lemma)
- ...

---

## <a id="theorem-yoneda-full-faithful"></a>Theorem `yoneda_full_faithful`

The Yoneda embedding `Y : C -> [C^op, Set]` is fully faithful.

**Signature:**

```verum
theorem yoneda_full_faithful(...)
```

**Statement (ensures):**

- `forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))`

**Proof:**

1. `intro`
2. `apply yoneda_lemma`
3. `auto`

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

Saída LaTeX para o mesmo item:

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda\_full\_faithful}
The Yoneda embedding ...

\(\text{forall (X Y: C). hom(X, Y) ≃ Nat(Y(X), Y(Y))}\)
\end{theorem}
\begin{proof}
\begin{enumerate}
\item \texttt{intro}
\item \texttt{apply yoneda\_lemma}
\item \texttt{auto}
\end{enumerate}
\end{proof}
\textbf{Framework citations:} \emph{lurie\_htt}: HTT 6.2.2.7
\textit{Closure hash:} \texttt{7b2a90c4...}
```

A saída HTML emite blocos `<article>` correspondentes com atributos `id`
derivados de `<kind>:<name>` (o Markdown normaliza caracteres não alfanuméricos
para `-`, o LaTeX escapa sublinhados em `\label` e o HTML mantém
`<kind>:<name>`).

Na projeção atual da CLI (`crates/verum_cli/src/commands/doc_render.rs`),
as assinaturas são formatadas como `<kind> <name>(...)`, as cláusulas
`requires` / `ensures` e até 50 linhas do corpo da prova são projetadas a partir
da AST analisada, os atributos `@framework(...)` preenchem as citações de
framework, e `docstring`, `closure_hash` e `source_line` assumem por padrão
vazio / `None` / `1`, a menos que sejam fornecidos em `DocItem` por meio da API
da biblioteca `verum_verification::doc_render`.

### `graph` {#graph}

O grafo de citações: `citing → cited`. Os nós são coloridos pelo tipo
de item:

- theorem → azul-claro
- lemma → verde-claro
- corollary → amarelo-claro
- axiom → cinza-claro

```bash
$ verum doc-render graph --format dot
digraph corpus_citations {
  rankdir=LR;
  node [shape=box, style=filled];
  "yoneda_full_faithful" [fillcolor=lightblue, label="yoneda_full_faithful (theorem)"];
  "yoneda_lemma" [fillcolor=lightgreen, label="yoneda_lemma (lemma)"];
  "yoneda_full_faithful" -> "yoneda_lemma";
}
```

Direcione para o Graphviz para gerar SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

A saída JSON é uma lista de arestas — útil para ferramentas personalizadas de
visualização:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "edges": [
    { "from": "yoneda_full_faithful", "to": "yoneda_lemma" },
    { "from": "yoneda_full_faithful", "to": "presheaf_completeness_lemma" }
  ]
}
```

### `check-refs` {#check-refs}

Valida referências cruzadas em todo o corpus usando
`DocCorpus::validate_cross_refs`: qualquer alvo de citação que não corresponda a
outro item do corpus é reportado como quebrado e encerra com código diferente de zero. Observe que,
quando a CLI constrói um corpus a partir de arquivos `.vr`, seu coletor de AST em duas passagens
filtra citações de prova com base na lista de permissões projetada do corpus; chamadores
que constroem ou desserializam `DocCorpus` diretamente via
`verum_verification::doc_render` também podem validar listas arbitrárias de
citações.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Saída JSON:

```json
{
  "schema_version": 1,
  "item_count": 142,
  "broken_count": 2,
  "broken": [
    { "citing_item": "yoneda_full_faithful",
      "broken_target": "presheaf_completeness_lemma" },
    { "citing_item": "msfs_theorem_10_4",
      "broken_target": "ac_oc_lemma" }
  ]
}
```

## Envelope de reprodutibilidade {#reproducibility-envelope}

Cada `DocItem` carrega um **hash de fechamento** (`closure_hash`) opcional —
o mesmo formato de hash usado por [`verum cache-closure`](/pt-br/docs/tooling/incremental-cache).
Quando preenchido nos itens renderizados, leitores do artigo renderizado podem executar:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

para verificar a declaração em relação a um cache de fechamento local. A projeção
`verum doc-render render` da CLI atualmente deixa `closure_hash` não definido
(`None`); preencha `DocItem.closure_hash` via `verum_verification::doc_render`
ao incorporar hashes de fechamento na saída renderizada.

## Extração de citações {#citation-extraction}

A extração de citações é executada em duas passagens sobre a AST analisada:

1. **Construção da lista de permissões** (`build_citation_allowlist`) — coleta
   o nome simples de cada `theorem`, `lemma`, `corollary` e `axiom` projetado
   no corpus (sujeito a `--public`, se habilitado).
2. **Percorrimento da prova na AST** (`collect_proof_citations`) — visita cada corpo
   de prova em posições de tática (`apply`, `rewrite`, `exact`, `simp`,
   `auto with [...]`, `unfold`, passos estruturados `have`/`show`/`suffices`/
   `calc`/`cases` e expressões), projeta caminhos qualificados para o seu
   segmento final, filtra pela lista de permissões do corpus e descarta
   autocitações.

Como a extração opera sobre a AST tipada em vez de heurísticas de nomenclatura
de identificadores, as declarações não precisam de prefixos ou sufixos especiais
para aparecer no grafo de citações.

## Filtragem de visibilidade {#visibility-filtering}

`--public` restringe a saída às declarações marcadas como `public`.
Lemas internos do projeto permanecem no corpus (seu IDE continua os enxergando),
mas não aparecem no artigo publicado.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Auxiliar interno, excluído quando --public é passado.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Fluxo típico de CI {#typical-ci-workflow}

```bash
# Porta pré-merge: citações quebradas falham o build.
verum doc-render check-refs

# No lançamento: regenera os artefatos do artigo.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

O fluxo de lançamento pode ser conectado ao mesmo job que executa
`verum verify --closure-cache` para que toda execução de CI verifique o corpus
antes de regenerar as saídas renderizadas.

## Referências cruzadas {#cross-references}

- **[Catálogo de táticas](/pt-br/docs/tooling/tactic-catalogue)** — referência para
  combinadores de táticas usados dentro de corpos de prova (o renderizador padrão emite
  passos de prova como itens de código simples).
- **[Cache incremental](/pt-br/docs/tooling/incremental-cache)** — o
  hash de fechamento que sustenta o envelope de reprodutibilidade.
- **[Verificação → corpora de provas](/pt-br/docs/verification/proof-corpora)**
  — convenções em nível de corpus (organização de arquivos, atribuição de framework,
  honestidade de provas).
- **[Verificação → exportação de provas](/pt-br/docs/verification/proof-export)**
  — status de exportação e fronteiras de artefatos (`verum export` atualmente
  habilita `typed-ir` e `owl2-fs` e recusa alvos de prova estrangeiros como Coq,
  Lean, Dedukti, Agda e Metamath antes de gravar; use
  [reprodução de provas nativas](/pt-br/docs/tooling/native-proof-replay) para
  termos de prova nativos verificados).
