---
sidebar_position: 15
title: Автоматичний генератор публікацій
description: "Документація Verum: Автоматичний генератор публікацій."
locale: "uk"
canonicalId: "tooling/auto-paper"
canonicalSha256: "f516c0e3439fd1b5"
slug: "/uk/docs/tooling/auto-paper"
---

# `verum doc-render` — Автоматичний генератор документації для публікацій {#verum-doc-render-auto-paper-documentation-generator}

Корпус Verum слугує водночас формальним доведенням і чернеткою наукової статті. **`verum doc-render` робить `.vr`-корпус єдиним джерелом істини**: він обходить кожне оголошення `theorem`, `lemma`, `corollary` та `axiom` у проєкті (або лише `public`-оголошення з прапорцем `--public`), проєктує кожен елемент у типізований `DocItem` і формує Markdown, LaTeX або HTML безпосередньо з ваших `.vr`-файлів.

## Швидкий старт {#quick-start}

Самодостатня теорема та виконувана допоміжна функція у `.vr`-файлі, які `verum doc-render` безпосередньо проєктує в LaTeX, Markdown, HTML або граф цитувань:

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

## Що ви отримуєте {#what-you-get}

- **LaTeX** — чернетка статті, сумісна із шаблонами arXiv / Zenodo. Кожне оголошення використовує канонічне середовище `theorem` / `lemma` / `corollary` / `axiom` із міткою `\label` для перехресних посилань. Для аксіом `\begin{proof}` не генерується.
- **Markdown** — сумісний із CommonMark вебформат зі змістом на початку сторінки, ідентифікаторами якорів, нумерованими списками кроків доведення та необов’язковими виносками з хешем замикання.
- **HTML** — семантичний блок `<article class="verum-item verum-{kind}">` для кожного оголошення з ідентифікаторами якорів та навігацією верхнього рівня. Готовий до вбудовування в генератор статичних сайтів.
- **Граф цитувань DOT / JSON** — ребра цитувань кожного оголошення у вигляді орієнтованого графа Graphviz (або JSON зі списком ребер).
- **Аудит битих перехресних посилань** — CI-перевірка, яка валідує цитування в корпусі та завершується з ненульовим кодом у разі будь-якого підвислого посилання.

## Довідник підкоманд {#subcommand-reference}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Псевдоніми форматів:

- `md` → `markdown`
- `tex` → `latex`

`--public` обмежує корпус лише оголошеннями з публічною видимістю (за замовчуванням виводиться все досяжне, зокрема внутрішні леми проєкту).

`--out <PATH>` записує згенерований корпус на диск; без цього параметра виведення спрямовується у stdout.

### `render` {#render}

Рендерить увесь корпус як єдиний документ. Приклад виведення в Markdown:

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

Виведення в LaTeX для того самого елемента:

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

Виведення в HTML формує відповідні блоки `<article>` з атрибутами `id`, утвореними з `<kind>:<name>` (Markdown нормалізує неалфавітно-цифрові символи на `-`, LaTeX екранує підкреслення в `\label`, а HTML зберігає `<kind>:<name>`).

У поточній проєкції CLI (`crates/verum_cli/src/commands/doc_render.rs`) сигнатури форматуються як `<kind> <name>(...)`, клаузи `requires` / `ensures` та до 50 рядків тіла доведення проєктуються з розібраного AST, атрибути `@framework(...)` заповнюють цитування фреймворків, а `docstring`, `closure_hash` і `source_line` за замовчуванням мають значення порожній рядок / `None` / `1`, якщо їх не задано на `DocItem` через бібліотечний API `verum_verification::doc_render`.

### `graph` {#graph}

Граф цитувань: `citing → cited`. Вузли розфарбовано за типом елемента:

- theorem → світло-блакитний
- lemma → світло-зелений
- corollary → світло-жовтий
- axiom → світло-сірий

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

Перенаправте виведення у Graphviz, щоб отримати SVG / PNG:

```bash
verum doc-render graph --format dot | dot -Tsvg -ocitations.svg
```

Виведення в JSON являє собою список ребер — зручно для власних інструментів візуалізації:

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

Валідує перехресні посилання по всьому корпусу за допомогою `DocCorpus::validate_cross_refs`: будь-яка ціль цитування, що не збігається з іншим елементом корпусу, повідомляється як бита й призводить до ненульового коду виходу. Зверніть увагу, що коли CLI будує корпус із `.vr`-файлів, його двопрохідний збирач AST фільтрує цитування в доведеннях за списком дозволених спроєктованих елементів корпусу; сторонні виклики, що конструюють або десеріалізують `DocCorpus` безпосередньо через `verum_verification::doc_render`, також можуть перевіряти довільні списки цитувань.

```bash
$ verum doc-render check-refs
✗ Found 2 broken cross-reference(s):
  yoneda_full_faithful → presheaf_completeness_lemma
  msfs_theorem_10_4 → ac_oc_lemma
```

Виведення в JSON:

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

## Конверт відтворюваності {#reproducibility-envelope}

Кожен `DocItem` має необов’язковий **хеш замикання** (`closure_hash`) — той самий формат хеша, що використовує [`verum cache-closure`](/uk/docs/tooling/incremental-cache). Коли його заповнено в згенерованих елементах, читачі статті можуть виконати:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

щоб звірити твердження з локальним кешем замикань. Проєкція CLI `verum doc-render render` наразі залишає `closure_hash` незаданим (`None`); заповнюйте `DocItem.closure_hash` через `verum_verification::doc_render`, коли потрібно вбудувати хеші замикання у згенероване виведення.

## Видобування цитувань {#citation-extraction}

Видобування цитувань виконується у два проходи по розібраному AST:

1. **Побудова списку дозволених імен** (`build_citation_allowlist`) — збирає просте ім’я кожного спроєктованого оголошення `theorem`, `lemma`, `corollary` та `axiom` у корпусі (з урахуванням `--public`, якщо ввімкнено).
2. **Обхід доведення по AST** (`collect_proof_citations`) — відвідує кожне тіло доведення в усіх позиціях тактик (`apply`, `rewrite`, `exact`, `simp`, `auto with [...]`, `unfold`, структуровані кроки `have`/`show`/`suffices`/`calc`/`cases` та вирази), проєктує кваліфіковані шляхи на їхній останній сегмент, фільтрує за списком дозволених імен корпусу та відкидає самоцитування.

Оскільки видобування працює на типізованому AST, а не на евристиках іменування ідентифікаторів, оголошенням не потрібні спеціальні префікси чи суфікси, щоб потрапити до графа цитувань.

## Фільтрація за видимістю {#visibility-filtering}

`--public` обмежує виведення оголошеннями, позначеними як `public`. Внутрішні леми проєкту залишаються в корпусі (ваше IDE й надалі їх бачить), але не потрапляють до опублікованої статті.

```verum
public theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by omega
}

// Внутрішній помічник, виключається за наявності --public.
lemma add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by omega
}
```

## Типовий процес у CI {#typical-ci-workflow}

```bash
# Перевірка перед злиттям: биті цитування спричиняють збій збірки.
verum doc-render check-refs

# Під час релізу: перегенерувати артефакти статті.
verum doc-render render --format latex --out paper/sections/auto.tex --public
verum doc-render render --format html  --out site/theorems.html  --public
verum doc-render graph  --format dot   --public | dot -Tsvg -opaper/figs/citations.svg
```

Релізний робочий процес можна вбудувати в те саме завдання, яке запускає `verum verify --closure-cache`, щоб кожен прогін CI верифікував корпус перед повторною генерацією відрендерених вихідних файлів.

## Перехресні посилання {#cross-references}

- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — довідник комбінаторів тактик, що використовуються в тілах доведень (типовий генератор виводить кроки доведення як звичайні елементи коду).
- **[Інкрементальний кеш](/uk/docs/tooling/incremental-cache)** — хеш замикання, що забезпечує роботу конверта відтворюваності.
- **[Верифікація → корпуси доведень](/uk/docs/verification/proof-corpora)** — домовленості на рівні корпусу (структура файлів, атрибуція фреймворків, чесність доведень).
- **[Верифікація → експорт доведень](/uk/docs/verification/proof-export)** — статус експорту та межі артефактів (`verum export` наразі вмикає `typed-ir` і `owl2-fs` та відхиляє сторонні цілі доведень, як-от Coq, Lean, Dedukti, Agda й Metamath, ще до запису; для перевірених нативних термів доведення використовуйте [відтворення нативних доведень](/uk/docs/tooling/native-proof-replay)).
