---
sidebar_position: 18
title: "REPL для доказательств"
description: "Документация Verum: REPL для доказательств."
locale: "ru"
canonicalId: "tooling/proof-repl"
canonicalSha256: "008b0170a7937cc2"
slug: "/ru/docs/tooling/proof-repl"
---

# `verum proof-repl` — Интерактивный REPL доказательств с пошаговой обратной связью {#verum-proof-repl-live-proof-repl-with-stepwise-feedback}

`verum proof-repl` — это неинтерактивный пакетный драйвер для конечного автомата REPL доказательств. Применяйте тактики, перемещайтесь с помощью undo / redo, запрашивайте подсказки и выводите полученное дерево доказательств в формате Graphviz DOT — всё это из командной строки с полноценной обратной связью уровня ядра на каждом шаге.

Он создан для трёх аудиторий:

- **Математики**, прорабатывающие доказательство шаг за шагом в файле сценария и детерминированно воспроизводящие его.
- **Интеграции с IDE / TUI** (естественный продакшен-потребитель), встраивающие тот же конечный автомат и отображающие его в виде панели.
- **CI-сценарии**, фиксирующие протоколы доказательств в качестве регрессионных тестов.

## Быстрый старт {#quick-start}

Небольшая арифметическая лемма и исполняемая проверка, готовые к пошаговому разбору в `verum proof-repl`:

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

## Ментальная модель {#mental-model}

Сессия REPL состоит из трёх сущностей:

1. **Теорема** (имя + сфокусированное утверждение) и **область видимости лемм**, которую средство проверки ядра использует для валидации шагов `apply NAME`.
2. **Стек истории** принятых тактик — каждый успешный вызов `apply` помещает шаг в стек. Команда `undo` переносит верхний элемент в стек повтора; новый `apply` после `undo` очищает стек повтора.
3. **Дерево доказательства** — ориентированный ациклический граф принятых шагов, пригодный для визуализации в формате Graphviz DOT.

Каждая команда возвращает типизированный ответ, содержащий снимок нового состояния и вердикт шага (Accepted / Rejected с причиной / NoOp / Hints / Tree). Отклонённые шаги **не изменяют состояние** — сохраняется контракт LCF с безопасным отказом при ошибке.

Пакетная сессия CLI (`DefaultReplSession`) проверяет каждый шаг тактики через `PatternKernelChecker` (проверяя канонические формы тактик и разрешая `apply NAME` в переданной области видимости `--lemma`). Полная семантическая проверка доказательства выполняется командами `verum verify` и `verum elaborate-proof`.

## Справочник подкоманд {#subcommand-reference}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]

verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

### `batch` {#batch}

Запускает последовательность команд REPL в неинтерактивном режиме. Команды поступают из файла (`--commands`) и/или повторяемых флагов `--cmd`; оба потока объединяются в порядке CLI (сначала файл, затем встроенные команды).

#### Синтаксис командного сценария {#command-script-syntax}

Одна команда на строку. Пустые строки и комментарии `#` пропускаются.

| Строка | Команда |
|---|---|
| `apply <tactic>` (или просто `<tactic>`) | Применить тактику. |
| `undo` | Отменить последний принятый шаг. |
| `redo` | Повторно применить последний отменённый шаг. |
| `status` | Вывести снимок открытых целей. |
| `show-goals` | То же, что `status` (псевдоним). |
| `show-context` | То же, что `status` (гипотезы + леммы в области видимости). |
| `visualise` (или `visualize`) | Отрисовать текущее дерево доказательства в формате DOT. |
| `hint` | До 5 ранжированных предложений следующего шага. |
| `hint <N>` | До `N` предложений. |
| `# anything` | Комментарий, пропускается. |

Голые строки, не совпадающие с ключевым словом, для удобства трактуются как `apply <line>` — команды `intro` и `apply intro` эквивалентны.

#### Обычный вывод {#plain-output}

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

#### Вывод JSON {#json-output}

Структурированный вывод подходит для использования в IDE и CI:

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

#### Код возврата {#exit-code}

`batch` завершается с ненулевым кодом при **любом отклонении ядром** — это контракт, удобный для CI: регрессия, нарушающая ранее принятый протокол, приводит к падению сборки.

### `tree` {#tree}

Применяет последовательность флагов `--apply <STEP>` и выводит результирующее дерево доказательства в формате Graphviz DOT. По смыслу эквивалентно `batch`, где все команды являются `apply`, а в конце следует `visualise`, но выводит только DOT — без протокола и сводки. Направляйте вывод в Graphviz через конвейер:

```bash
verum proof-repl tree \
    --theorem succ_pos --goal "succ(x) > 0" \
    --lemma "succ_pos_lemma:::forall x. x > 0 -> succ(x) > 0" \
    --apply "intro h" \
    --apply "apply succ_pos_lemma" \
    --apply auto \
| dot -Tsvg -oproof.svg
```

Ненулевой код возврата при любом отклонении ядром.

## Контракт валидации — `verum proof-repl batch` {#validation-contract}

| Правило | Ошибка |
|---|---|
| `--theorem` пустой | `--theorem must be non-empty` |
| `--goal` пустой | `--goal must be non-empty` |
| `--format` не `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` некорректен (нет `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` с пустым именем или сигнатурой | `--lemma name + signature must be non-empty` |
| Голый `apply` без тактики | `line <N>: apply: tactic must be non-empty` |
| Синтаксическая ошибка в командном сценарии | `line <N>: <error>` |
| Любое отклонение в режиме `batch` | ненулевой код выхода, ``REPL rejected `<tactic>`: <reason>`` |
| Любое отклонение в режиме `tree` | ненулевой код выхода, ``tree: kernel rejected `<tactic>`: <reason>`` |

## Область видимости лемм {#lemma-scope}

Флаг `--lemma name:::signature[:::lineage]` повторяет интерфейс **[черновиков доказательств](/ru/docs/tooling/proof-drafting)**: каждая лемма в области видимости распознаётся средством проверки ядра как допустимая цель для `apply NAME`. По умолчанию `lineage` равен `repl`.

```bash
--lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core"
--lemma "add_comm:::∀ a b. a + b = b + a:::corpus"
```

## Формат DOT для дерева доказательства {#the-proof-tree-dot-format}

Каждый принятый шаг становится узлом; рёбра связывают последовательные шаги:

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

Направьте вывод в `dot -Tsvg` / `dot -Tpng` для визуализации; отрисованный граф можно встроить в вывод авто-генератора статей (см. **[Авто-генератор статей](/ru/docs/tooling/auto-paper)**).

## Использование в CI {#ci-usage}

Зафиксируйте протокол доказательства, чтобы любое будущее изменение в корпусе проявлялось немедленно:

```bash
# .github/workflows/proof-regression.yml
verum proof-repl batch \
    --theorem ring_add_comm \
    --goal "forall a b. a + b = b + a" \
    --commands proofs/ring_add_comm.repl
```

Любая регрессия на уровне ядра или переименование цели `apply` приводит к ненулевому коду возврата и падению сборки. Файл `.repl` представляет собой человекочитаемый сценарий доказательства — его легко сравнивать в diff и удобно рецензировать.

## Краткое резюме ментальной модели {#mental-model-summary}

- Сессия REPL проводит стек открытых целей от исходной теоремы до пустого стека, по одному `apply` за шаг.
- Каждая команда возвращает типизированный ответ (`Accepted` / `Rejected` / `Undone` / `Redone` / `NoOp` / `Hints` / `Tree` / `Status` / `Error`).
- Стек истории (с поддержкой повтора `redo`) делает интерактивное исследование дешёвым: отмените неверный шаг и попробуйте другой.
- Дерево доказательства фиксирует каждый принятый шаг для визуализации и документации.
- `batch` — это неинтерактивный драйвер; интерактивный TUI является отдельным потребителем того же конечного автомата.

## Перекрёстные ссылки {#cross-references}

- **[Каталог тактик](/ru/docs/tooling/tactic-catalogue)** — интерфейс комбинаторов, которому должна соответствовать каждая тактика.
- **[Черновики доказательств](/ru/docs/tooling/proof-drafting)** — когда вы застряли на цели, команда `hint` в REPL использует тот же движок предложений.
- **[Исправление доказательств](/ru/docs/tooling/proof-repair)** — когда шаг завершается сбоем, движок исправлений выдаёт ранжированные структурированные исправления.
- **[Протокол LLM-тактик](/ru/docs/tooling/llm-tactic)** — цикл в стиле LCF с безопасным отказом при ошибке, позволяющий LLM предлагать тактики; средство проверки ядра в REPL представляет собой ту же поверхность.
- **[Авто-генератор статей](/ru/docs/tooling/auto-paper)** — каждая отрисованная теорема может встраивать своё дерево доказательства (DOT) в черновик статьи.
