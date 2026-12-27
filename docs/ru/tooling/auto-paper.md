---
sidebar_position: 15
title: Автогенератор статей
description: "Документация Verum: автогенератор статей."
locale: "ru"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/ru/docs/tooling/auto-paper"
---

# `verum doc-render` — Автогенератор документации и статей {#verum-doc-render-auto-paper-documentation-generator}

Корпус на Verum служит одновременно формальным доказательством и черновиком научной статьи. **`verum doc-render` делает корпус `.vr` единым источником истины**: он обходит каждое объявление `theorem`, `lemma`, `corollary` и `axiom` в проекте (или только `public`-объявления с флагом `--public`), проецирует каждый элемент в типизированный `DocItem` и формирует Markdown, LaTeX или HTML напрямую из ваших файлов `.vr`.

## Быстрый старт {#quick-start}

Автономная теорема и исполняемая вспомогательная функция в файле `.vr`, которые `verum doc-render` напрямую проецирует в LaTeX, Markdown, HTML или граф цитирования:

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

## Что вы получаете {#what-you-get}

- **LaTeX** — черновик статьи, совместимый с шаблонами arXiv / Zenodo. Каждое объявление использует каноническое окружение `theorem` / `lemma` / `corollary` / `axiom` с перекрёстно-ссылаемой меткой `\label`. Для аксиом блок `\begin{proof}` не выводится.
- **Markdown** — вывод для веба, совместимый с CommonMark, с оглавлением в начале страницы, идентификаторами якорей, нумерованными списками шагов доказательства и опциональными выносками с хешами замыкания.
- **HTML** — семантический элемент `<article class="verum-item verum-{kind}">` для каждого объявления, с идентификаторами якорей и навигацией верхнего уровня. Готово к встраиванию в генератор статических сайтов.
- **Граф цитирования DOT / JSON** — рёбра цитирования каждого объявления в виде ориентированного графа Graphviz (или списка рёбер в JSON).
- **Аудит битых перекрёстных ссылок** — проверка для CI, которая валидирует цитирования в корпусе и завершается с ненулевым кодом возврата при любой висячей ссылке.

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

**Cites:** [`yoneda_lemma`](#ref-yoneda-lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

Вывод LaTeX для того же элемента:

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

Вывод HTML формирует соответствующие блоки `<article>` с атрибутами `id`, образованными из `<kind>:<name>` (Markdown нормализует неалфавитно-цифровые символы в `-`, LaTeX экранирует подчёркивания в `\label`, а HTML сохраняет `<kind>:<name>`).

В текущей проекции CLI (`crates/verum_cli/src/commands/doc_render.rs`) сигнатуры форматируются как `<kind> <name>(...)`, предложения `requires` / `ensures` и до 50 строк тела доказательства проецируются из разобранного AST, атрибуты `@framework(...)` заполняют ссылки на фреймворки, а поля `docstring`, `closure_hash` и `source_line` по умолчанию имеют значения `""` / `None` / `1`, если не заданы на `DocItem` через библиотечный API `verum_verification::doc_render`.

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

Проверяет перекрёстные ссылки по всему корпусу с помощью `DocCorpus::validate_cross_refs`: любая цель цитирования, не совпадающая ни с одним другим элементом корпуса, сообщается как битая и приводит к ненулевому коду завершения. Обратите внимание: когда CLI строит корпус из файлов `.vr`, его двухпроходный сборщик по AST фильтрует цитирования в доказательствах по списку разрешённых спроецированных элементов корпуса; вызывающий код, который конструирует или десериализует `DocCorpus` напрямую через `verum_verification::doc_render`, также может валидировать произвольные списки цитирований.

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

Каждый `DocItem` содержит необязательный **хеш замыкания** (`closure_hash`) — тот же формат хеша, который использует [`verum cache-closure`](/ru/docs/tooling/incremental-cache). Когда он заполнен в отрендеренных элементах, читатели статьи могут выполнить:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

чтобы сверить утверждение с локальным кэшем замыканий. Проекция CLI `verum doc-render render` в настоящее время оставляет `closure_hash` незаданным (`None`); заполняйте `DocItem.closure_hash` через `verum_verification::doc_render`, если нужно встроить хеши замыкания в отрендеренный вывод.

## Извлечение цитирований {#citation-extraction}

Извлечение цитирований выполняется в два прохода по разобранному AST:

1. **Построение списка разрешённых имён** (`build_citation_allowlist`) — собирает простое имя каждого спроецированного объявления `theorem`, `lemma`, `corollary` и `axiom` в корпусе (с учётом `--public`, если флаг включён).
2. **Обход доказательства по AST** (`collect_proof_citations`) — посещает каждое тело доказательства по всем позициям тактик (`apply`, `rewrite`, `exact`, `simp`, `auto with [...]`, `unfold`, структурированные шаги `have`/`show`/`suffices`/`calc`/`cases` и выражения), проецирует квалифицированные пути к их последнему сегменту, фильтрует по списку разрешённых имён корпуса и отбрасывает самоцитирования.

Поскольку извлечение работает по типизированному AST, а не по эвристикам именования идентификаторов, объявлениям не нужны специальные префиксы или суффиксы, чтобы попасть в граф цитирования.

## Фильтрация по видимости {#visibility-filtering}

`--public` ограничивает вывод объявлениями, помеченными как `public`. Внутренние леммы проекта остаются в корпусе (ваша IDE по-прежнему их видит), но не попадают в публикуемую статью.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Внутренняя вспомогательная лемма, исключаемая при передаче --public.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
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

Релизный рабочий процесс можно встроить в ту же задачу CI, которая запускает `verum verify --closure-cache`, чтобы каждый прогон CI верифицировал корпус перед перегенерацией отрендеренных выходных файлов.

## Перекрёстные ссылки {#cross-references}

- **[Каталог тактик](/ru/docs/tooling/tactic-catalogue)** — справочник комбинаторов тактик, используемых внутри тел доказательств (рендерер по умолчанию выводит шаги доказательства как обычные элементы кода).
- **[Инкрементальный кэш](/ru/docs/tooling/incremental-cache)** — хеш замыкания, обеспечивающий работу конверта воспроизводимости.
- **[Верификация → корпусы доказательств](/ru/docs/verification/proof-corpora)** — соглашения на уровне корпуса (структура файлов, атрибуция фреймворков, честность доказательств).
- **[Верификация → экспорт доказательств](/ru/docs/verification/proof-export)** — статус экспорта и границы артефактов (`verum export` в настоящее время включает `typed-ir` и `owl2-fs` и отклоняет внешние цели доказательств, такие как Coq, Lean, Dedukti, Agda и Metamath, до записи на диск; для проверяемых нативных термов доказательств используйте [воспроизведение нативных доказательств](/ru/docs/tooling/native-proof-replay)).
