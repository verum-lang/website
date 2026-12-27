---
sidebar_position: 15
title: Generatore automatico di articoli
description: "Documentazione di Verum: Generatore automatico di articoli."
locale: "it"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/it/docs/tooling/auto-paper"
---

# `verum doc-render` — Generatore automatico di documentazione per articoli {#verum-doc-render-auto-paper-documentation-generator}

Un corpus Verum funge sia da prova formale sia da bozza di articolo.
**`verum doc-render` rende il corpus `.vr` l'unica fonte di verità**:
attraversa ogni dichiarazione `theorem`, `lemma`, `corollary` e `axiom`
nel progetto (oppure soltanto le dichiarazioni `public` con `--public`),
proietta ciascun elemento in un `DocItem` tipizzato ed emette Markdown,
LaTeX o HTML direttamente dai file `.vr`.

## Avvio rapido {#quick-start}

Un teorema autonomo e un helper eseguibile in un file `.vr` che `verum doc-render` proietta direttamente in LaTeX, Markdown, HTML o in un grafo delle citazioni:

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

## Cosa si ottiene {#what-you-get}

- **LaTeX** — corpo della bozza dell'articolo compatibile con i template
  arXiv / Zenodo. Ogni dichiarazione utilizza l'ambiente canonico
  `theorem` / `lemma` / `corollary` / `axiom` con una `\label`
  referenziabile tramite riferimenti incrociati. Gli assiomi non emettono `\begin{proof}`.
- **Markdown** — output web compatibile con CommonMark con indice
  in cima alla pagina, ID di ancoraggio, elenchi numerati dei passi di
  prova e richiami opzionali per l'hash di chiusura.
- **HTML** — `<article class="verum-item verum-{kind}">` semantico
  per ciascuna dichiarazione, con ID di ancoraggio e navigazione di primo
  livello. Pronto da inserire in un generatore di siti statici.
- **Grafo delle citazioni DOT / JSON** — tutti gli archi di citazione di
  ciascuna dichiarazione come grafo orientato Graphviz (o JSON con lista di archi).
- **Audit dei riferimenti incrociati interrotti** — gate CI che valida
  le citazioni del corpus ed esce con codice diverso da zero in presenza
  di qualsiasi riferimento pendente.

## Riferimento dei sottocomandi {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Alias dei formati:

- `md` → `markdown`
- `tex` → `latex`

`--public` limita il corpus alle sole dichiarazioni con visibilità
pubblica (per impostazione predefinita viene emesso tutto ciò che è
raggiungibile, inclusi i lemmi interni al progetto).

`--out <PATH>` scrive il corpus renderizzato su disco; senza questa
opzione l'output viene inviato su stdout.

### `render` {#render}

Renderizza l'intero corpus come un unico documento. Esempio di output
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

Output LaTeX per lo stesso elemento:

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

L'output HTML emette blocchi `<article>` corrispondenti con attributi
`id` derivati da `<kind>:<name>` (Markdown normalizza i caratteri non
alfanumerici in `-`, LaTeX effettua l'escape degli underscore in
`\label`, mentre HTML mantiene `<kind>:<name>`).

Nell'attuale proiezione CLI (`crates/verum_cli/src/commands/doc_render.rs`),
le firme sono formattate come `<kind> <name>(...)`, le clausole
`requires` / `ensures` e fino a 50 righe del corpo della prova vengono
proiettate dall'AST analizzato, gli attributi `@framework(...)` popolano
le citazioni di framework e `docstring`, `closure_hash` e `source_line`
assumono rispettivamente i valori predefiniti vuoto / `None` / `1`, a meno
che non siano forniti su `DocItem` tramite l'API di libreria
`verum_verification::doc_render`.

### `graph` {#graph}

Il grafo delle citazioni: `citing → cited`. I nodi sono colorati in base
al tipo di elemento:

- theorem → azzurro (`lightblue`)
- lemma → verde chiaro (`lightgreen`)
- corollary → giallo chiaro (`lightyellow`)
- axiom → grigio chiaro (`lightgrey`)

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

Invia tramite pipe a Graphviz per produrre SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

L'output JSON è una lista di archi — utile per strumenti di
visualizzazione personalizzati:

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

Valida i riferimenti incrociati in tutto il corpus utilizzando
`DocCorpus::validate_cross_refs`: qualsiasi bersaglio di citazione che
non corrisponda a un altro elemento del corpus viene segnalato come
interrotto e provoca l'uscita con codice diverso da zero. Si noti che,
quando la CLI costruisce un corpus da file `.vr`, il suo raccoglitore AST
a due passate filtra le citazioni nelle prove rispetto alla lista di
elementi consentiti del corpus proiettato; i chiamanti che costruiscono o
deserializzano `DocCorpus` direttamente tramite
`verum_verification::doc_render` possono anche validare liste di
citazioni arbitrarie.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Output JSON:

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

## Involucro di riproducibilità {#reproducibility-envelope}

Ogni `DocItem` trasporta un **closure hash** opzionale (`closure_hash`) —
lo stesso formato di hash utilizzato da [`verum cache-closure`](/it/docs/tooling/incremental-cache).
Quando è popolato sugli elementi renderizzati, i lettori dell'articolo
possono eseguire:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

per verificare l'enunciato rispetto a una cache di chiusura locale.
Attualmente la proiezione `verum doc-render render` della CLI lascia
`closure_hash` non impostato (`None`); popola `DocItem.closure_hash`
tramite `verum_verification::doc_render` quando intendi incorporare gli
hash di chiusura nell'output renderizzato.

## Estrazione delle citazioni {#citation-extraction}

L'estrazione delle citazioni avviene in due passate sull'AST analizzato:

1. **Costruzione dell'elenco consentito** (`build_citation_allowlist`) —
   raccoglie il nome semplice di ogni `theorem`, `lemma`, `corollary` e
   `axiom` proiettato nel corpus (soggetto a `--public` se abilitato).
2. **Attraversamento delle prove nell'AST** (`collect_proof_citations`) —
   visita il corpo di ciascuna prova nelle posizioni delle tattiche
   (`apply`, `rewrite`, `exact`, `simp`, `auto with [...]`, `unfold`,
   passi strutturati `have`/`show`/`suffices`/`calc`/`cases` ed
   espressioni), proietta i percorsi qualificati sul loro segmento finale,
   filtra rispetto all'elenco consentito del corpus ed elimina le
   autocitazioni.

Poiché l'estrazione opera sull'AST tipizzato anziché su euristiche basate
sui nomi degli identificatori, le dichiarazioni non richiedono prefissi o
suffissi speciali per comparire nel grafo delle citazioni.

## Filtraggio della visibilità {#visibility-filtering}

`--public` limita l'output alle dichiarazioni contrassegnate come `public`.
I lemmi interni al progetto rimangono nel corpus (l'IDE continua a
vederli), ma non compaiono nell'articolo pubblicato.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Helper interno, escluso quando viene passato --public.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Flusso di lavoro tipico in CI {#typical-ci-workflow}

```bash
# Gate pre-merge: le citazioni interrotte fanno fallire la build.
verum doc-render check-refs

# Al rilascio: rigenera gli artefatti dell'articolo.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Il flusso di lavoro di rilascio può essere collegato allo stesso job che
esegue `verum verify --closure-cache` in modo che ogni esecuzione CI
verifichi il corpus prima di rigenerare gli output renderizzati.

## Riferimenti incrociati {#cross-references}

- **[Catalogo delle tattiche](/it/docs/tooling/tactic-catalogue)** —
  riferimento per i combinatori di tattiche usati nei corpi delle prove
  (il renderer predefinito emette i passi della prova come semplici
  elementi di codice).
- **[Cache incrementale](/it/docs/tooling/incremental-cache)** —
  l'hash di chiusura su cui si basa l'involucro di riproducibilità.
- **[Verifica → corpora di prove](/it/docs/verification/proof-corpora)**
  — convenzioni a livello di corpus (struttura dei file, attribuzione ai
  framework, onestà delle prove).
- **[Verifica → esportazione delle prove](/it/docs/verification/proof-export)**
  — stato dell'esportazione e confini degli artefatti (`verum export`
  attualmente abilita `typed-ir` e `owl2-fs` e rifiuta prima della scrittura
  target di prova esterni come Coq, Lean, Dedukti, Agda e Metamath; usa il
  [replay nativo delle prove](/it/docs/tooling/native-proof-replay) per
  termini di prova nativi verificati).
