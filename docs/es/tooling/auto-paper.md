---
sidebar_position: 15
title: Generador automático de artículos
description: "Documentación de Verum: Generador automático de artículos."
locale: "es"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/es/docs/tooling/auto-paper"
---

# `verum doc-render` — Generador automático de documentación y artículos {#verum-doc-render-auto-paper-documentation-generator}

Un corpus de Verum sirve tanto como prueba formal como borrador de artículo.
**`verum doc-render` convierte el corpus `.vr` en la única fuente de verdad**:
recorre cada declaración `theorem`, `lemma`, `corollary` y `axiom` del proyecto
(o solo las declaraciones `public` con `--public`), proyecta cada elemento en
un `DocItem` tipado y emite Markdown, LaTeX o HTML directamente desde sus
archivos `.vr`.

## Inicio rápido {#quick-start}

Un teorema autocontenido y una función auxiliar ejecutable en un archivo `.vr` que `verum doc-render` proyecta directamente en LaTeX, Markdown, HTML o un grafo de citas:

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

## Qué obtiene {#what-you-get}

- **LaTeX** — borrador de artículo compatible con plantillas de arXiv / Zenodo.
  Cada declaración utiliza el entorno canónico
  `theorem` / `lemma` / `corollary` / `axiom` con una etiqueta
  `\label` referenciable de forma cruzada. Los axiomas no emiten `\begin{proof}`.
- **Markdown** — salida web compatible con CommonMark con una
  tabla de contenido al inicio de la página, identificadores de ancla, listas
  numeradas de pasos de prueba y avisos opcionales del hash de clausura.
- **HTML** — un bloque semántico `<article class="verum-item verum-{kind}">`
  por declaración, con identificadores de ancla y navegación de nivel superior.
  Listo para integrar en un generador de sitios estáticos.
- **Grafo de citas DOT / JSON** — las aristas de citación de cada declaración
  como un grafo dirigido de Graphviz (o una lista de aristas en JSON).
- **Auditoría de referencias cruzadas rotas** — compuerta de CI que valida las
  citas del corpus y finaliza con código distinto de cero ante cualquier
  referencia colgante.

## Referencia de subcomandos {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Alias de formato:

- `md` → `markdown`
- `tex` → `latex`

`--public` restringe el corpus únicamente a declaraciones de visibilidad pública
(por defecto se emite todo lo alcanzable, incluidos los
lemas internos del proyecto).

`--out <PATH>` escribe el corpus renderizado en disco; sin esta opción, la
salida se envía a stdout.

### `render` {#render}

Renderiza el corpus completo como un único documento. Ejemplo de salida en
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

Salida en LaTeX para el mismo elemento:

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

La salida en HTML emite los bloques `<article>` correspondientes con atributos
`id` derivados de `<kind>:<name>` (Markdown normaliza los caracteres no
alfanuméricos a `-`, LaTeX escapa los guiones bajos en `\label` y HTML conserva
`<kind>:<name>`).

En la proyección actual de la CLI (`crates/verum_cli/src/commands/doc_render.rs`),
las firmas se formatean como `<kind> <name>(...)`, las cláusulas `requires` /
`ensures` y hasta 50 líneas del cuerpo de la prueba se proyectan desde el AST
analizado, los atributos `@framework(...)` rellenan las citas de marco, y
`docstring`, `closure_hash` y `source_line` toman por defecto cadena vacía /
`None` / `1` salvo que se suministren en `DocItem` a través de la API de
biblioteca `verum_verification::doc_render`.

### `graph` {#graph}

El grafo de citas: `citing → cited`. Los nodos están coloreados según el tipo de
elemento:

- theorem → azul claro
- lemma → verde claro
- corollary → amarillo claro
- axiom → gris claro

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

Redirija la salida a Graphviz para generar SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

La salida en JSON es una lista de aristas, útil para herramientas de visualización
personalizadas:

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

Valida las referencias cruzadas en todo el corpus mediante
`DocCorpus::validate_cross_refs`: cualquier destino de citación que no coincida
con otro elemento del corpus se informa como roto y provoca una salida distinta
de cero. Tenga en cuenta que, cuando la CLI construye un corpus a partir de
archivos `.vr`, su recolector AST de dos pasadas filtra las citas de pruebas
con la lista de elementos proyectados del corpus; quienes construyan o
deserialicen `DocCorpus` directamente mediante `verum_verification::doc_render`
también pueden validar listas arbitrarias de citas.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Salida en JSON:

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

## Envolvente de reproducibilidad {#reproducibility-envelope}

Cada `DocItem` incluye un **hash de clausura** opcional (`closure_hash`): el
mismo formato de hash que utiliza [`verum cache-closure`](/es/docs/tooling/incremental-cache).
Cuando está rellenado en los elementos renderizados, quienes lean el artículo
pueden ejecutar:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

para comprobar el enunciado frente a una caché local de clausuras. La
proyección CLI de `verum doc-render render` actualmente deja `closure_hash` sin
establecer (`None`); rellene `DocItem.closure_hash` a través de
`verum_verification::doc_render` cuando desee incrustar hashes de clausura en
la salida renderizada.

## Extracción de citas {#citation-extraction}

La extracción de citas se ejecuta en dos pasadas sobre el AST analizado:

1. **Construcción de la lista permitida** (`build_citation_allowlist`) — recoge
   el nombre simple de cada `theorem`, `lemma`, `corollary` y `axiom` proyectado
   en el corpus (sujeto a `--public` si está habilitado).
2. **Recorrido AST de la prueba** (`collect_proof_citations`) — visita cada
   cuerpo de prueba a través de las posiciones de táctica (`apply`, `rewrite`,
   `exact`, `simp`, `auto with [...]`, `unfold`, pasos estructurados
   `have`/`show`/`suffices`/`calc`/`cases` y expresiones), proyecta las rutas
   calificadas a su segmento final, filtra frente a la lista permitida del
   corpus y descarta las autocitas.

Dado que la extracción opera sobre el AST tipado en lugar de heurísticas de
nombres de identificadores, las declaraciones no necesitan prefijos ni sufijos
especiales para aparecer en el grafo de citas.

## Filtrado de visibilidad {#visibility-filtering}

`--public` restringe la salida a las declaraciones marcadas como `public`. Los
lemas internos del proyecto permanecen en el corpus (su IDE los sigue viendo),
pero no aparecen en el artículo publicado.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Auxiliar interno, excluido cuando se pasa --public.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Flujo de trabajo típico en CI {#typical-ci-workflow}

```bash
# Compuerta previa al merge: las citas rotas hacen fallar la compilación.
verum doc-render check-refs

# En cada lanzamiento: regenerar los artefactos del artículo.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

El flujo de trabajo de lanzamiento puede conectarse al mismo trabajo que ejecuta
`verum verify --closure-cache` para que cada ejecución de CI verifique el corpus
antes de regenerar las salidas renderizadas.

## Referencias cruzadas {#cross-references}

- **[Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)** — referencia de
  los combinadores de tácticas usados dentro de los cuerpos de prueba (el
  renderizador predeterminado emite los pasos de prueba como elementos de código
  plano).
- **[Caché incremental](/es/docs/tooling/incremental-cache)** — el
  hash de clausura que impulsa la envolvente de reproducibilidad.
- **[Verificación → corpus de pruebas](/es/docs/verification/proof-corpora)**
  — convenciones a nivel de corpus (organización de archivos, atribución de marcos,
  honestidad de pruebas).
- **[Verificación → exportación de pruebas](/es/docs/verification/proof-export)**
  — estado de exportación y fronteras de artefactos (`verum export` habilita
  actualmente `typed-ir` y `owl2-fs` y rechaza objetivos de prueba externos
  como Coq, Lean, Dedukti, Agda y Metamath antes de escribir; use la
  [reproducción nativa de pruebas](/es/docs/tooling/native-proof-replay) para
  términos de prueba nativos comprobados).
