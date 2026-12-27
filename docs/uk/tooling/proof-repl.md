---
sidebar_position: 18
title: REPL доведень
description: "Документація Verum: інтерактивний REPL доведень."
locale: "uk"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/uk/docs/tooling/proof-repl"
---

# `verum proof-repl` — Інтерактивний REPL доведень із покроковим зворотним зв’язком {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` — це неінтерактивний пакетний драйвер для скінченного
автомата REPL доведень. Застосовуйте тактики, переміщуйтесь історією за
допомогою undo / redo, запитуйте підказки та експортуйте отримане дерево
доведення у форматі Graphviz DOT — усе з командного рядка, із повноцінним
зворотним зв’язком рівня довіреного ядра на кожному кроці.

Інструмент створений для трьох аудиторій:

- **Математиків**, які покроково розробляють доведення у файлі скрипту та
  детерміновано відтворюють його.
- **Інтеграцій з IDE / TUI** (природного продакшн-споживача), які
  вбудовують той самий скінченний автомат і виводять його у вигляді панелі.
- **CI-скриптів**, які фіксують транскрипти доведень як регресійні тести.

## Швидкий старт {#quick-start}

Невелика арифметична лема та виконувана перевірка, готові до покрокового проходження у `verum proof-repl`:

```verum
/// A small arithmetic lemma suitable for stepwise replay in `verum proof-repl`.
lemma add_comm_int(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}

fn sum_pair(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let lhs = sum_pair(13, 29);
    let rhs = sum_pair(29, 13);
    assert_eq(lhs, rhs);
    print(f"proof-repl lemma checked: {lhs} == {rhs}");
}
```

## Ментальна модель {#mental-model}

Сесія REPL складається з трьох речей:

1. **Теореми** (назва + сфокусоване твердження) та **області видимості лем**,
   яку перевіряльник ядра використовує для валідації кроків `apply NAME`.
2. **Стеку історії** прийнятих тактик — кожен успішний `apply` додає запис
   на вершину стеку. `undo` знімає верхній елемент у стек повтору (redo);
   новий `apply` після `undo` очищує стек повтору.
3. **Дерева доведення** — орієнтованого ациклічного графа прийнятих кроків,
   придатного для візуалізації через Graphviz DOT.

Кожна команда повертає типізовану відповідь зі знімком нового стану та
вердиктом кроку (Accepted / Rejected із зазначенням причини / NoOp / Hints /
Tree). Відхилені кроки **не змінюють стан** — контракт fail-closed у стилі
LCF діє наскрізно.

Пакетна CLI-сесія (`DefaultReplSession`) перевіряє кожен крок тактики за
допомогою `PatternKernelChecker` (перевіряючи канонічні форми тактик і
розв’язуючи `apply NAME` у переданій області видимості `--lemma`). Повне
семантичне закриття доведень виконують `verum verify` та
`verum elaborate-proof`.

## Довідник підкоманд {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Виконує послідовність команд REPL неінтерактивно. Команди надходять із
файлу (`--commands`) та/або повторюваних прапорців `--cmd`; обидва потоки
об’єднуються в порядку CLI (спочатку файл, потім вбудовані команди).

#### Синтаксис командного скрипту {#command-script-syntax}

Одна команда на рядок. Порожні рядки та коментарі з `#` пропускаються.

| Рядок | Команда |
|---|---|
| `apply <tactic>` (або просто `<tactic>`) | Застосувати тактику. |
| `undo` | Скасувати останній прийнятий крок. |
| `redo` | Повторно застосувати щойно скасований крок. |
| `status` | Вивести знімок відкритих цілей. |
| `show-goals` | Те саме, що `status` (псевдонім). |
| `show-context` | Те саме, що `status` (гіпотези + леми в області видимості). |
| `visualise` (або `visualize`) | Візуалізувати поточне дерево доведення у форматі DOT. |
| `hint` | До 5 відранжованих пропозицій наступного кроку. |
| `hint <N>` | До `N` пропозицій. |
| `# anything` | Коментар, пропускається. |

Рядки без ключового слова для зручності трактуються як `apply <line>` —
`intro` та `apply intro` еквівалентні.

#### Звичайний текстовий вивід {#plain-output}

```bash
$ verum proof-repl batch \
    --theorem succ_pos \
    --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --cmd "intro h" \
    --cmd "apply succ_pos_lemma" \
    --cmd "auto" \
    --cmd visualise
REPL transcript (4 command(s) executed):

  [  1] ✓ apply  intro h  (0ms)  history=1
  [  2] ✓ apply  apply succ_pos_lemma  (0ms)  history=2
  [  3] ✓ apply  auto  (0ms)  history=3
  [  4] visualise:
         digraph proof_tree { ... }

Summary:
  Accepted      3
  Tree          1

Final state:
  history_depth : 3
  redo_depth    : 0
  applied_steps : 3 step(s)
```

#### Вивід у форматі JSON {#json-output}

Структурований вивід придатний для споживання в IDE / CI:

```json
{
  "schema_version": 1,
  "count": 4,
  "responses": [
    { "kind": "Accepted", "tactic": "intro h", "elapsed_ms": 0,
      "snapshot": { "theorem_name": "succ_pos", "goals": [...], "focused_goal_id": 0,
        "focused_proposition": "succ(x) > 0", "open_goals": ["succ(x) > 0"],
        "applied_steps": ["intro h"], "history_depth": 1, "redo_depth": 0 } },
    { "kind": "Accepted", "tactic": "apply succ_pos_lemma", "elapsed_ms": 0, ... },
    { "kind": "Accepted", "tactic": "auto", "elapsed_ms": 0, ... },
    { "kind": "Tree", "dot": "digraph proof_tree {\n  ...\n}" }
  ],
  "summary": { "Accepted": 3, "Tree": 1 },
  "final_state": { "theorem_name": "succ_pos", "goals": [], "focused_goal_id": null,
    "focused_proposition": "", "open_goals": [],
    "applied_steps": ["intro h", "apply succ_pos_lemma", "auto"],
    "history_depth": 3, "redo_depth": 0 }
}
```

#### Код завершення {#exit-code}

`batch` завершується з ненульовим кодом у разі **будь-якого відхилення ядром** —
це дружній до CI контракт: регресія, що ламає раніше прийнятий (`Accepted`)
транскрипт, одразу провалює збірку.

### `tree` {#tree}

Застосовує послідовність прапорців `--apply <STEP>` і виводить отримане
дерево доведення у форматі Graphviz DOT. За задумом еквівалентно `batch`,
де всі команди — `apply`, а наприкінці виконується `visualise`, але виводить
лише DOT — без транскрипту і зведення. Результат можна передати в Graphviz:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Повертає ненульовий код завершення у разі будь-якого відхилення ядром.

## Контракт валідації — `verum proof-repl batch` {#validation-contract}

| Правило | Помилка |
|---|---|
| Порожній `--theorem` | `--theorem must be non-empty` |
| Порожній `--goal` | `--goal must be non-empty` |
| `--format` не `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| Некоректний `--lemma` (без `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| Порожнє ім’я або сигнатура `--lemma` | `--lemma name + signature must be non-empty` |
| Голий `apply` без тактики | `line <N>: apply: tactic must be non-empty` |
| Синтаксична помилка командного скрипту | `line <N>: <error>` |
| Будь-яке відхилення у `batch` | ненульовий вихід, ``REPL rejected `<tactic>`: <reason>`` |
| Будь-яке відхилення у `tree` | ненульовий вихід, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Область видимості лем {#lemma-scope}

Прапорець `--lemma name:::signature[:::lineage]` повторює інтерфейс
**[чернеток доведень](/uk/docs/tooling/proof-drafting)**: кожна лема в
області видимості розпізнається перевіряльником ядра як допустима ціль для
`apply NAME`. Походження (`lineage`) за замовчуванням дорівнює `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Формат DOT для дерева доведення {#the-proof-tree-dot-format}

Кожен прийнятий крок стає вузлом; ребра з’єднують наступників:

```dot
digraph proof_tree {
  rankdir=TB;
  node [shape=box, style=rounded];
  goal_root [label="goal: succ(x) > 0", style="rounded,filled", fillcolor=lightblue];
  step_1 [label="1: intro h\n(0ms)"];
  step_2 [label="2: apply succ_pos_lemma\n(0ms)"];
  step_3 [label="3: auto\n(0ms)"];
  goal_root -> step_1;
  step_1 -> step_2;
  step_2 -> step_3;
}
```

Передайте вивід у `dot -Tsvg` / `dot -Tpng` для візуалізації; згенерований
граф можна вбудувати в результати автогенерації статей (див.
**[Автогенератор статей](/uk/docs/tooling/auto-paper)**).

## Використання в CI {#ci-usage}

Зафіксуйте транскрипт доведення, щоб будь-яка майбутня зміна корпусу
виявлялася негайно:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Будь-яка регресія на рівні ядра або перейменування цілі `apply` призводить
до ненульового коду завершення і зупиняє збірку. Файл `.repl` — це
людиночитаний скрипт доведення, який легко переглядати у diff і на рев’ю.

## Підсумок ментальної моделі {#mental-model-summary}

- Сесія REPL проводить стек відкритих цілей від початкової теореми до
  порожнього стеку, крок за кроком через `apply`.
- Кожна команда повертає типізовану відповідь (Accepted / Rejected /
  Undone / Redone / NoOp / Hints / Tree / Status / Error).
- Стек історії (із підтримкою повтору redo) здешевлює інтерактивний пошук:
  скасуйте хибний крок, спробуйте інший.
- Дерево доведення фіксує кожен прийнятий крок для візуалізації та
  документування.
- `batch` — це неінтерактивний драйвер; інтерактивний TUI є окремим
  споживачем того самого скінченного автомата.

## Перехресні посилання {#cross-references}

- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — інтерфейс
  комбінаторів, якого має дотримуватися кожна тактика.
- **[Чернетки доведень](/uk/docs/tooling/proof-drafting)** — коли
  виникає затримка на меті, команда REPL `hint` використовує той самий
  рушій підказок.
- **[Виправлення доведень](/uk/docs/tooling/proof-repair)** — коли крок
  зазнає невдачі, рушій виправлення формує відранжовані структуровані
  виправлення.
- **[Протокол LLM-тактик](/uk/docs/tooling/llm-tactic)** — цикл
  fail-closed у стилі LCF, що дозволяє LLM пропонувати тактики;
  перевіряльник ядра в REPL використовує той самий інтерфейс.
- **[Автогенератор статей](/uk/docs/tooling/auto-paper)** — кожна
  відображена теорема може вбудовувати своє дерево доведення (DOT) у
  чернетку статті.
