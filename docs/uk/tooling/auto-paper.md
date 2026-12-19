---
sidebar_position: 15
title: Автоматичний генератор публікацій
description: "Документація Verum: Автоматичний генератор публікацій."
locale: "uk"
canonicalId: "tooling/auto-paper"
canonicalSha256: "c25171b75b70b0e1"
slug: "/uk/docs/tooling/auto-paper"
---

# `verum doc-render` — Автоматичний генератор документації для публікацій {#verum-doc-render-auto-paper-documentation-generator}

Корпус Verum — це ОДНОЧАСНО формальне доведення І чернетка наукової статті. До появи цього інструмента проєкту доводилося підтримувати файл `paper.tex` паралельно з `.vr`-корпусом — два джерела істини й ризик розсинхронізації під час ручного узгодження формального доведення та людського опису. **`verum doc-render` робить корпус єдиним джерелом істини**: він обходить кожне публічне оголошення `@theorem` / `@lemma` / `@corollary` / `@axiom`, проєктує його в типізований запис і формує Markdown / LaTeX / HTML безпосередньо з ваших `.vr`-файлів.

## Що ви отримуєте {#what-you-get}

- **LaTeX** — чернетка статті, сумісна із шаблонами arXiv / Zenodo. Кожне оголошення використовує канонічне середовище `theorem` / `lemma` / `corollary` / `axiom` із міткою `\label` для перехресних посилань. Для аксіом `\begin{proof}` не генерується.
- **Markdown** — сумісний із CommonMark вебформат зі змістом на початку сторінки, ідентифікаторами якорів, нумерованими списками кроків доведення та вбудованими виносками з хешем замикання.
- **HTML** — семантичний блок `<article class="verum-item verum-{kind}">` для кожного оголошення з ідентифікаторами якорів та навігацією верхнього рівня. Готовий до вбудовування в генератор статичних сайтів.
- **Граф цитувань DOT / JSON** — транзитивне замикання цитувань кожної теореми у вигляді орієнтованого графа Graphviz (або JSON зі списком ребер).
- **Аудит битих перехресних посилань** — CI-перевірка, що завершується з ненульовим кодом у разі будь-якої підвислої цілі `apply X;` / `\ref{X}`.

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

**Cites:** [`yoneda_lemma`](#ref:yoneda_lemma)

**Framework citations:**

- *lurie_htt*: HTT 6.2.2.7

**Closure hash:** `7b2a90c4…` (re-check with `verum cache-closure decide yoneda_full_faithful …`)

*Source:* `src/categories/yoneda.vr:42`
````

Виведення в LaTeX для того самого елемента:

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

Виведення в HTML формує відповідні блоки `<article>` з ідентифікаторами якорів, що збігаються з `\label` у LaTeX та якорями в Markdown — **стабільні перехресні посилання працюють в усіх трьох форматах**.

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

Проводить аудит битих цитувань: кожен виклик `apply X;` у тілі доведення, чиє `X` не розв’язується в інший елемент корпусу, є підвислим посиланням. Зручно для CI: ненульовий код повернення за наявності бодай одного битого цитування.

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

Кожне згенероване твердження містить необов’язковий **хеш замикання** — той самий хеш, який використовує кеш [`cache-closure`](/uk/docs/tooling/incremental-cache). Читачі згенерованої статті можуть виконати:

```bash
verum cache-closure decide yoneda_full_faithful \
    --signature "<copied from paper>" \
    --body "<copied from paper>" \
    --cite framework_lurie_htt
```

…щоб переконатися, що твердження, яке вони читають, є тим самим твердженням, яке перевірило ядро. Це усуває ризик подвійного джерела (LaTeX / Verum): розбіжність між викладеним твердженням та артефактом ядра неможлива, оскільки обидва походять від одного відбитка.

## Видобування цитувань {#citation-extraction}

Генератор видобуває цитування з тіл доведень за формою імен:

- Ідентифікатори, що закінчуються на `_lemma`, `_thm`, `_theorem`, `_axiom`.
- Ідентифікатори, що починаються з `lemma_`, `thm_`.

Хибнонегативні спрацьовування є прийнятними (граф цитувань радше недораховує, ніж перераховує). Хибнопозитивні спрацьовування виявляються валідатором як биті посилання (імена, що не розв’язуються). Це означає, що варто дотримуватися домовленості *іменувати леми з упізнаваним суфіксом або префіксом* — ваші доведення документуватимуть себе автоматично.

## Фільтрація за видимістю {#visibility-filtering}

`--public` — найпоширеніший параметр для продуктивного використання: він обмежує виведення оголошеннями, позначеними як `public`. Внутрішні леми проєкту залишаються в корпусі (ваше IDE й надалі їх бачить), але не потрапляють до опублікованої статті.

```verum
public theorem yoneda_full_faithful(...)
    ensures /* ... */
    proof by /* ... */;

// Внутрішній помічник, не експортується до чернетки статті.
lemma yoneda_internal_step(...)
    ensures /* ... */
    proof by /* ... */;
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

Релізний робочий процес можна вбудувати в те саме завдання, яке запускає `verum verify --closure-cache`, щоб кожен прогін CI формував повторно перевірену чернетку статті.

## Перехресні посилання {#cross-references}

- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — кожен комбінатор має стабільний `doc_anchor`; генератор використовує їх для стабільних міжформатних гіперпосилань під час вбудовування кроків доведення.
- **[Інкрементальний кеш](/uk/docs/tooling/incremental-cache)** — хеш замикання, що забезпечує роботу конверта відтворюваності.
- **[Верифікація → корпуси доведень](/uk/docs/verification/proof-corpora)** — домовленості на рівні корпусу (структура файлів, атрибуція фреймворків, чесність доведень).
- **[Верифікація → експорт доведень](/uk/docs/verification/proof-export)** — ортогональний конвеєр експорту (сертифікати лише для тверджень для Coq / Lean / Dedukti / Metamath).
