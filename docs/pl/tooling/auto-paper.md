---
sidebar_position: 15
title: Generator publikacji (auto-paper)
description: "Dokumentacja Verum: Generator publikacji (auto-paper)."
locale: "pl"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/pl/docs/tooling/auto-paper"
---

# `verum doc-render` — Generator publikacji naukowych {#verum-doc-render-auto-paper-documentation-generator}

Korpus Verum pełni jednocześnie rolę dowodu formalnego oraz szkicu publikacji naukowej.
**`verum doc-render` czyni korpus `.vr` jedynym źródłem prawdy**:
przechodzi przez każdą deklarację `theorem`, `lemma`, `corollary` i `axiom`
w projekcie (lub wyłącznie przez deklaracje `public` przy użyciu flagi `--public`), rzutuje
każdy element na typowaną strukturę `DocItem` i generuje kod Markdown, LaTeX lub HTML
bezpośrednio z plików `.vr`.

## Szybki start {#quick-start}

Samodzielne twierdzenie i wykonywalna funkcja pomocnicza w pliku `.vr`, które `verum doc-render` rzutuje bezpośrednio na LaTeX, Markdown, HTML lub graf cytowań:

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

## Co otrzymujesz {#what-you-get}

- **LaTeX** — treść szkicu publikacji kompatybilna z szablonami arXiv / Zenodo.
  Każda deklaracja używa kanonicznego środowiska
  `theorem` / `lemma` / `corollary` / `axiom` z etykietą `\label` umożliwiającą
  odwołania krzyżowe. Aksjomaty nie generują bloku `\begin{proof}`.
- **Markdown** — wyjście przyjazne dla CommonMark i publikacji w sieci, ze spisem
  treści na górze strony, identyfikatorami kotwic, numerowanymi listami kroków dowodu
  oraz opcjonalnymi wyróżnieniami skrótu domknięcia.
- **HTML** — semantyczny element `<article class="verum-item verum-{kind}">`
  dla każdej deklaracji, z identyfikatorami kotwic i nawigacją najwyższego poziomu.
  Gotowe do umieszczenia w generatorze stron statycznych.
- **Graf cytowań DOT / JSON** — wszystkie krawędzie cytowań między deklaracjami
  jako skierowany graf Graphviz (lub lista krawędzi w formacie JSON).
- **Audyt uszkodzonych odsyłaczy krzyżowych** — bramka CI weryfikująca cytowania
  w korpusie i kończąca działanie niezerowym kodem wyjścia w przypadku dowolnego
  wiszącego odwołania.

## Dokumentacja podpoleceń {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Aliasy formatów:

- `md` → `markdown`
- `tex` → `latex`

Flaga `--public` ogranicza korpus wyłącznie do deklaracji o widoczności publicznej
(domyślnie emitowane są wszystkie osiągalne deklaracje, w tym lematy
wewnętrzne projektu).

Flaga `--out <PATH>` zapisuje wyrenderowany korpus na dysk; bez niej
wynik trafia na standardowe wyjście (`stdout`).

### `render` {#render}

Renderuje cały korpus jako pojedynczy dokument. Przykład wyjścia w formacie Markdown:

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

Wyjście LaTeX dla tego samego elementu:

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

Wyjście HTML emituje odpowiadające bloki `<article>` z atrybutami `id`
wyprowadzonymi z `<kind>:<name>` (Markdown normalizuje znaki niealfanumeryczne
do `-`, LaTeX eskejpuje podkreślenia w `\label`, a HTML zachowuje postać
`<kind>:<name>`).

W bieżącej projekcji CLI (`crates/verum_cli/src/commands/doc_render.rs`)
sygnatury są formatowane jako `<kind> <name>(...)`, klauzule `requires` / `ensures`
oraz maksymalnie 50 wierszy ciała dowodu są rzutowane ze sparsowanego AST,
atrybuty `@framework(...)` wypełniają cytowania ram teoretycznych, a pola `docstring`,
`closure_hash` i `source_line` przyjmują domyślnie wartości puste / `None` / `1`, chyba że
zostaną dostarczone w strukturze `DocItem` przez API biblioteki `verum_verification::doc_render`.

### `graph` {#graph}

Graf cytowań: `cytujący → cytowany`. Węzły są kolorowane według rodzaju
elementu:

- theorem → jasnoniebieski
- lemma → jasnozielony
- corollary → jasnożółty
- axiom → jasnoszary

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

Przekieruj wyjście do narzędzia Graphviz, aby wygenerować plik SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

Wyjście JSON ma postać listy krawędzi — przydatnej dla własnych narzędzi
do wizualizacji:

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

Weryfikuje odsyłacze krzyżowe w całym korpusie za pomocą funkcji
`DocCorpus::validate_cross_refs`: każdy cel cytowania, który nie odpowiada
innemu elementowi korpusu, jest zgłaszany jako uszkodzony i powoduje zakończenie
niezerowym kodem wyjścia. Należy pamiętać, że gdy CLI buduje korpus z plików `.vr`,
dwuprzebiegowy kolektor AST filtruje cytowania w dowodach względem listy dozwolonych
elementów rzutowanego korpusu; wywołujący, którzy konstruują lub deserializują
`DocCorpus` bezpośrednio przez `verum_verification::doc_render`, mogą również
weryfikować dowolne listy cytowań.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Wyjście JSON:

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

## Koperta odtwarzalności {#reproducibility-envelope}

Każdy obiekt `DocItem` zawiera opcjonalny **skrót domknięcia** (`closure_hash`) —
ten sam format skrótu, z którego korzysta [`verum cache-closure`](/pl/docs/tooling/incremental-cache).
Gdy jest on wypełniony w wyrenderowanych elementach, czytelnicy wygenerowanej publikacji mogą uruchomić:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<skopiowane z publikacji>" \
    --body "<skopiowane z publikacji>" \
    --cite framework_lurie_htt
```

aby sprawdzić twierdzenie względem lokalnej pamięci podręcznej domknięć. Projekcja
`verum doc-render render` w CLI pozostawia obecnie pole `closure_hash` nieustawione
(`None`); aby osadzić skróty domknięć w wyrenderowanym wyjściu, należy wypełnić
pole `DocItem.closure_hash` za pomocą `verum_verification::doc_render`.

## Ekstrakcja cytowań {#citation-extraction}

Ekstrakcja cytowań przebiega w dwóch przebiegach po sparsowanym AST:

1. **Budowa listy dozwolonych** (`build_citation_allowlist`) — zbiera
   prostą nazwę każdej rzutowanej deklaracji `theorem`, `lemma`, `corollary` i
   `axiom` w korpusie (z uwzględnieniem `--public`, jeśli flaga jest aktywna).
2. **Przejście po AST dowodu** (`collect_proof_citations`) — odwiedza każde ciało
   dowodu na wszystkich pozycjach taktyk (`apply`, `rewrite`, `exact`, `simp`,
   `auto with [...]`, `unfold`, strukturalne kroki `have`/`show`/`suffices`/
   `calc`/`cases` oraz wyrażenia), rzutuje ścieżki kwalifikowane na ich
   końcowy segment, filtruje względem listy dozwolonych korpusu i odrzuca
   autocytowania.

Ponieważ ekstrakcja działa na typowanym AST zamiast opierać się na heurystykach
nazewniczych identyfikatorów, deklaracje nie wymagają specjalnych prefiksów ani
sufiksów, aby pojawić się w grafie cytowań.

## Filtrowanie widoczności {#visibility-filtering}

Flaga `--public` ogranicza wyjście do deklaracji oznaczonych jako `public`.
Lematy wewnętrzne projektu pozostają w korpusie (IDE nadal je widzi),
ale nie trafiają do publikowanej pracy.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Pomocnik wewnętrzny, wykluczany po przekazaniu --public.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Typowy przepływ pracy w CI {#typical-ci-workflow}

```bash
# Bramka przed scaleniem: uszkodzone cytowania przerywają budowanie.
verum doc-render check-refs

# Przy wydaniu: ponowne wygenerowanie artefaktów publikacji.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Przepływ pracy wydania można wpiąć w to samo zadanie, które uruchamia
`verum verify --closure-cache`, dzięki czemu każde uruchomienie CI weryfikuje korpus
przed ponownym wygenerowaniem wyrenderowanych wyników.

## Odsyłacze krzyżowe {#cross-references}

- **[Katalog taktyk](/pl/docs/tooling/tactic-catalogue)** — opis kombinatorów
  taktyk używanych wewnątrz ciał dowodów (domyślny renderer emituje
  kroki dowodu jako zwykłe elementy kodu).
- **[Pamięć podręczna przyrostowa](/pl/docs/tooling/incremental-cache)** — skrót
  domknięcia stanowiący podstawę koperty odtwarzalności.
- **[Weryfikacja → korpusy dowodów](/pl/docs/verification/proof-corpora)**
  — konwencje na poziomie korpusu (układ plików, atrybucja ram teoretycznych,
  uczciwość dowodów).
- **[Weryfikacja → eksport dowodów](/pl/docs/verification/proof-export)**
  — status eksportu i granice artefaktów (`verum export` włącza obecnie
  `typed-ir` oraz `owl2-fs` i przed zapisem odrzuca obce cele dowodowe,
  takie jak Coq, Lean, Dedukti, Agda i Metamath; do sprawdzonych
  natywnych termów dowodowych użyj
  [natywnego odtwarzania dowodów](/pl/docs/tooling/native-proof-replay)).
