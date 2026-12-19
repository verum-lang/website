---
sidebar_position: 15
title: Generador automático de artículos
description: "Documentación de Verum: Generador automático de artículos."
locale: "es"
canonicalId: "tooling/auto-paper"
canonicalSha256: "c25171b75b70b0e1"
slug: "/es/docs/tooling/auto-paper"
---

# `verum doc-render` — Generador automático de documentación y artículos {#verum-doc-render-auto-paper-documentation-generator}

Un corpus de Verum ES tanto una prueba formal COMO un borrador de artículo. Antes de esta herramienta,
un proyecto debía mantener `paper.tex` junto al corpus `.vr`:
dos fuentes de verdad, con el riesgo de desincronización manual entre la prueba formal y la
prosa humana. **`verum doc-render` convierte el corpus en la única
fuente de verdad**: recorre cada declaración pública `@theorem` / `@lemma` /
`@corollary` / `@axiom`, la proyecta en un registro tipado
y emite Markdown / LaTeX / HTML directamente desde sus archivos `.vr`.

## Qué obtiene {#what-you-get}

- **LaTeX** — borrador de artículo compatible con plantillas de arXiv / Zenodo.
  Cada declaración utiliza el entorno canónico
  `theorem` / `lemma` / `corollary` / `axiom` con una etiqueta
  `\label` referenciable de forma cruzada. Los axiomas no emiten `\begin{proof}`.
- **Markdown** — salida web compatible con CommonMark con una
  tabla de contenido al inicio de la página, identificadores de ancla, listas numeradas de pasos de prueba y avisos en línea del
  hash de clausura.
- **HTML** — un bloque semántico `<article class="verum-item verum-{kind}">`
  por declaración, con identificadores de ancla y navegación de nivel superior.
  Listo para integrar en un generador de sitios estáticos.
- **Grafo de citas DOT / JSON** — la clausura transitiva de citas de cada teorema
  como un grafo dirigido de Graphviz (o una lista de aristas en JSON).
- **Auditoría de referencias cruzadas rotas** — compuerta de CI que falla con código distinto de cero ante
  cualquier destino colgante de `apply X;` / `\ref{X}`.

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

**Cites:** [`yoneda_lemma`](#ref:yoneda_lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

Salida en LaTeX para el mismo elemento:

```latex
\begin{theorem}[yoneda\_full\_faithful]
\label{theorem:yoneda_full_faithful}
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

La salida en HTML incluye los bloques `<article>` correspondientes con
identificadores de ancla que coinciden con las etiquetas `\label` de LaTeX y las anclas de Markdown:
**las referencias cruzadas estables funcionan en los tres formatos**.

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

Audita citas rotas: cada `apply X;` dentro del cuerpo de una prueba cuya
`X` no se resuelva hacia otro elemento del corpus es una referencia
colgante. Apto para CI: salida distinta de cero ante cualquier cita rota.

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

Cada enunciado renderizado incluye un **hash de clausura** opcional:
el mismo hash que utiliza la caché
[`cache-closure`](/es/docs/tooling/incremental-cache).
Quienes lean el artículo renderizado pueden ejecutar:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

…para confirmar que el enunciado que están leyendo es el mismo que
fue comprobado por el núcleo. Esto elimina el riesgo de doble fuente entre LaTeX y
Verum: no hay posibilidad de deriva entre la afirmación renderizada y el
artefacto del núcleo, porque ambos provienen de la misma huella digital.

## Extracción de citas {#citation-extraction}

El renderizador extrae citas de los cuerpos de prueba mediante coincidencia de forma de
nombres:

- Identificadores terminados en `_lemma`, `_thm`, `_theorem`, `_axiom`.
- Identificadores que comienzan por `lemma_`, `thm_`.

Los falsos negativos son aceptables (el grafo de citas subestima
en lugar de sobreestimar). Los falsos positivos aparecen como referencias rotas
en el validador (nombres que no se resuelven). Esto significa que conviene
seguir la convención de *nombrar sus lemas con un sufijo o prefijo reconocible*:
sus pruebas se autodocumentan.

## Filtrado de visibilidad {#visibility-filtering}

`--public` es la opción de producción más habitual: restringe la
salida a las declaraciones marcadas como `public`. Los lemas internos del proyecto
permanecen en el corpus (su IDE los sigue viendo), pero no aparecen
en el artículo publicado.

```verum
public theorem yoneda_full_faithful(...)
    ensures /* ... */
    proof by /* ... */;

// Auxiliar interno, no exportado al borrador del artículo.
lemma yoneda_internal_step(...)
    ensures /* ... */
    proof by /* ... */;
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
`verum verify --closure-cache` para que cada ejecución de CI produzca un
borrador de artículo vuelto a comprobar.

## Referencias cruzadas {#cross-references}

- **[Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)** — cada
  combinador lleva un `doc_anchor` estable; el renderizador los utiliza
  para hipervínculos estables entre formatos cuando se incrustan pasos de
  prueba.
- **[Caché incremental](/es/docs/tooling/incremental-cache)** — el
  hash de clausura que impulsa la envolvente de reproducibilidad.
- **[Verificación → corpus de pruebas](/es/docs/verification/proof-corpora)**
  — convenciones a nivel de corpus (organización de archivos, atribución de marcos,
  honestidad de pruebas).
- **[Verificación → exportación de pruebas](/es/docs/verification/proof-export)**
  — canalización ortogonal de exportación (certificados solo de enunciados para
  Coq / Lean / Dedukti / Metamath).
