---
sidebar_position: 15
title: Автогенератор статей
description: "Документация Verum: автогенератор статей."
locale: "ru"
canonicalId: "tooling/auto-paper"
canonicalSha256: "c25171b75b70b0e1"
slug: "/ru/docs/tooling/auto-paper"
---

# `verum doc-render` — Автогенератор документации и статей {#verum-doc-render-auto-paper-documentation-generator}

Корпус на Verum — это ОДНОВРЕМЕННО формальное доказательство И черновик научной статьи. До появления этого инструмента проекту приходилось поддерживать `paper.tex` параллельно с корпусом `.vr` — два источника истины, риск ручной рассинхронизации между формальным доказательством и текстом для читателя. **`verum doc-render` делает корпус единым источником истины**: он обходит каждое публичное объявление `@theorem` / `@lemma` / `@corollary` / `@axiom`, проецирует его в типизированную запись и формирует Markdown / LaTeX / HTML напрямую из ваших файлов `.vr`.

## Что вы получаете {#what-you-get}

- **LaTeX** — черновик статьи, совместимый с шаблонами arXiv / Zenodo. Каждое объявление использует каноническое окружение `theorem` / `lemma` / `corollary` / `axiom` с перекрёстно-ссылаемой меткой `\label`. Для аксиом блок `\begin{proof}` не выводится.
- **Markdown** — вывод для веба, совместимый с CommonMark, с оглавлением в начале страницы, идентификаторами якорей, нумерованными списками шагов доказательства и встроенными выносками с хешами замыкания.
- **HTML** — семантический элемент `<article class="verum-item verum-{kind}">` для каждого объявления, с идентификаторами якорей и навигацией верхнего уровня. Готово к встраиванию в генератор статических сайтов.
- **Граф цитирования DOT / JSON** — транзитивное замыкание цитирований каждой теоремы в виде ориентированного графа Graphviz (или списка рёбер в JSON).
- **Аудит битых перекрёстных ссылок** — проверка для CI, которая завершается с ненулевым кодом возврата при любой висячей цели `apply X;` / `\ref{X}`.

## Справочник подкоманд {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Псевдонимы форматов:

- `md` → `markdown`
- `tex` → `latex`

Флаг `--public` ограничивает корпус только объявлениями с публичной видимостью (по умолчанию выводится всё достижимое, включая внутренние леммы проекта).

Флаг `--out <PATH>` записывает отрендеренный корпус на диск; без него вывод направляется в stdout.

### `render` {#render}

Рендерит весь корпус в виде единого документа. Пример вывода в Markdown:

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

Вывод LaTeX для того же элемента:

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

Вывод HTML формирует соответствующие блоки `<article>` с идентификаторами якорей, совпадающими с `\label` в LaTeX и якорями Markdown — **стабильные перекрёстные ссылки работают во всех трёх форматах**.

### `graph` {#graph}

Граф цитирования: `citing → cited`. Узлы раскрашены по виду элемента:

- theorem → светло-голубой (light blue)
- lemma → светло-зелёный (light green)
- corollary → светло-жёлтый (light yellow)
- axiom → светло-серый (light grey)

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

Перенаправьте в Graphviz для получения SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

Вывод JSON представляет собой список рёбер — полезен для пользовательских инструментов визуализации:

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

Проверяет наличие битых цитирований: каждый вызов `apply X;` в теле доказательства, где `X` не разрешается в другой элемент корпуса, считается висячей ссылкой. Удобно для CI: ненулевой код возврата при любом битом цитировании.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Вывод JSON:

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

## Конверт воспроизводимости {#reproducibility-envelope}

Каждое отрендеренное утверждение содержит необязательный **хеш замыкания** (closure hash) — тот же самый хеш, который использует кэш [`cache-closure`](/ru/docs/tooling/incremental-cache). Читатели отрендеренной статьи могут выполнить:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

…чтобы подтвердить, что читаемое ими утверждение является именно тем утверждением, которое прошло проверку ядром. Это устраняет риск расхождения двух источников LaTeX / Verum: между отрендеренным утверждением и артефактом ядра невозможен дрейф, поскольку оба происходят от одного и того же отпечатка.

## Извлечение цитирований {#citation-extraction}

Рендерер извлекает цитирования из тел доказательств с помощью сопоставления по форме имени:

- Идентификаторы, заканчивающиеся на `_lemma`, `_thm`, `_theorem`, `_axiom`.
- Идентификаторы, начинающиеся с `lemma_`, `thm_`.

Ложноотрицательные срабатывания допустимы (граф цитирования скорее недоучитывает связи, чем добавляет лишние). Ложноположительные проявляются в валидаторе как битые ссылки (неразрешаемые имена). Это означает, что соглашение об *именовании лемм с узнаваемым суффиксом или префиксом* стоит соблюдать — ваши доказательства будут документировать себя автоматически.

## Фильтрация по видимости {#visibility-filtering}

`--public` — наиболее частая опция для публикации: она ограничивает вывод объявлениями, помеченными как `public`. Внутренние леммы проекта остаются в корпусе (ваша IDE по-прежнему их видит), но не попадают в публикуемую статью.

```verum
public theorem yoneda_full_faithful(...)
    ensures /* ... */
    proof by /* ... */;

// Внутренний вспомогательный шаг, не экспортируемый в черновик статьи.
lemma yoneda_internal_step(...)
    ensures /* ... */
    proof by /* ... */;
```

## Типичный рабочий процесс CI {#typical-ci-workflow}

```bash
# Проверка перед слиянием: битые цитирования прерывают сборку.
verum doc-render check-refs

# При релизе: перегенерировать артефакты статьи.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Релизный рабочий процесс можно встроить в ту же задачу CI, которая запускает `verum verify --closure-cache`, чтобы каждый прогон CI выдавал заново проверенный черновик статьи.

## Перекрёстные ссылки {#cross-references}

- **[Каталог тактик](/ru/docs/tooling/tactic-catalogue)** — каждый комбинатор снабжён стабильным `doc_anchor`; рендерер использует их для стабильных межформатных гиперссылок при встраивании шагов доказательства.
- **[Инкрементальный кэш](/ru/docs/tooling/incremental-cache)** — хеш замыкания, обеспечивающий работу конверта воспроизводимости.
- **[Верификация → корпусы доказательств](/ru/docs/verification/proof-corpora)** — соглашения на уровне корпуса (структура файлов, атрибуция фреймворков, честность доказательств).
- **[Верификация → экспорт доказательств](/ru/docs/verification/proof-export)** — ортогональный конвейер экспорта (сертификаты только для утверждений для Coq / Lean / Dedukti / Metamath).
