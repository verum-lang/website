---
sidebar_position: 12
title: Черновики доказательств
description: "Документация Verum: Черновики доказательств."
locale: "ru"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/ru/docs/tooling/proof-drafting"
---

# `verum proof-draft` — Создание черновиков доказательств без лишних усилий {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` — это интерфейс IDE / REPL / CI для
**движка ранжированных предложений тактик** Verum. Получая имя теоремы +
описание текущей цели + список доступных лемм, он выдаёт
ранжированные предложения следующего шага тактики с обоснованиями, оценками и
категориями — именно те данные, которые ваша IDE показывает при наведении на
открытую цель доказательства.

## Быстрый старт {#quick-start}

Запускаемый файл с ограниченной леммой и теоремой, открытые цели которых можно напрямую передать в `verum proof-draft`:

```verum
lemma succ_strictly_greater(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + 1 > n
{
    proof by auto
}

theorem double_nonneg(n: Int)
    requires n >= 0 && n < 1000000
    ensures n + n >= 0
{
    proof by auto
}

fn clamp_nonneg(x: Int) -> Int {
    if x < 0 { 0 } else { x }
}

fn main() {
    let v = clamp_nonneg(7);
    assert(v + 1 > v);
    assert(v + v >= 0);
    print(f"proof-draft goal checked: v={v}");
}
```

## Ментальная модель {#mental-model}

Состояние текущей цели доказательства включает:

- **Цель (goal)** — пропозицию, которую вы пытаетесь доказать прямо сейчас.
- **Имя теоремы** — владельца тела доказательства, используемого для диагностической
  атрибуции.
- Набор **доступных лемм** в области видимости, каждая со своим именем,
  сигнатурой и происхождением (`core` / `corpus` / локальная для проекта).

Движок предложений проецирует это состояние в ранжированный список
**предложений**. Каждое предложение содержит:

- `snippet` — готовый вызов тактики (например, `apply succ_pos`).
- `rationale` — однострочное обоснование.
- `score` — правдоподобие в диапазоне `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

CLI выступает транспортным уровнем: ваш редактор / сборочный скрипт /
оболочка запускает процесс и считывает структурированный вывод. Те же
предложения появляются во всплывающих панелях IDE, списках действий с кодом и
элементах автодополнения.

## Подкоманда {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Флаг `--lemma` можно указывать многократно; он использует `:::` в качестве
разделителя компонентов (выбран во избежание коллизий с
идентификаторами, типами и распространёнными метасимволами оболочки):

```text
--lemma name:::signature[:::lineage]

  name      — стабильный идентификатор (имя, которое вы укажете в `apply name`)
  signature — отформатированное представление типа / пропозиции
  lineage   — тег происхождения, по умолчанию "corpus", если отсутствует
```

Пример:

```bash
$ verum proof-draft \
    --theorem thm \
    --goal "forall x. x > 0 -> succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0:::core" \
    --max 5
Goal: forall x. x > 0 -> succ(x) > 0
Theorem: thm
Suggestions (5):

  1. [1.00 | lemma] apply succ_pos;
     ↪ lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0
  2. [0.60 | navigation] intro h;
     ↪ goal is a Π-type / implication — introduce the hypothesis as `h`
  3. [0.20 | tactic] apply auto;
     ↪ automated formal verification + tactic-registry search (verify=formal)
  4. [0.18 | tactic] apply lia;
     ↪ linear-integer-arithmetic decision procedure (kernel-checkable witness)
  5. [0.16 | tactic] apply decide;
     ↪ boolean-tautology truth-table decision (kernel-checkable witness)
```

`--max` ограничивает длину ранжированного списка (по умолчанию 5). `--format json`
выдаёт структурированный ответ, удобный для интеграции с IDE:

```json
{
  "schema_version": 1,
  "theorem": "thm",
  "goal": "forall x. x > 0 -> succ(x) > 0",
  "suggestion_count": 5,
  "suggestions": [
    { "snippet": "apply succ_pos;", "rationale": "lemma succ_pos (core) — score 1.00, signature forall x. x > 0 -> succ(x) > 0", "score": 1.0000, "category": "lemma" },
    { "snippet": "intro h;", "rationale": "goal is a Π-type / implication — introduce the hypothesis as `h`", "score": 0.6000, "category": "navigation" },
    { "snippet": "apply auto;", "rationale": "automated formal verification + tactic-registry search (verify=formal)", "score": 0.2000, "category": "tactic" },
    { "snippet": "apply lia;", "rationale": "linear-integer-arithmetic decision procedure (kernel-checkable witness)", "score": 0.1800, "category": "tactic" },
    { "snippet": "apply decide;", "rationale": "boolean-tautology truth-table decision (kernel-checkable witness)", "score": 0.1600, "category": "tactic" }
  ]
}
```

## Контракт ранжирования {#ranking-contract}

Движок по умолчанию следует трём правилам:

1. **Прямая унификация побеждает.** Лемма, чьё заключение структурно
   совпадает с целью, получает оценку 1.0 и ставится первой.
2. **Π-образные цели предлагают `intro`.** Когда цель представляет собой квантор или
   импликацию, движок выводит соответствующий шаг навигации
   (`intro h`, `witness e` и т. д.) с оценкой ≥ 0.6.
3. **Запасной вариант всегда присутствует.** Даже если прямого совпадения нет,
   движок выдаёт запасных кандидатов тактик (`apply auto;` с оценкой 0.20,
   `apply lia;` с оценкой 0.18 и `apply decide;` с оценкой 0.16), чтобы пользователь
   никогда не остался с пустым списком.

Предложения с нулевой оценкой отфильтровываются: леммы, чьи сигнатуры не
имеют общих структурных элементов с целью, отбрасываются (никакого
шума из `apply unrelated_lemma;`).

## Контракт валидации — `verum proof-draft` {#validation-contract}

Обработчик проверяет входные параметры заранее и выводит понятные
ошибки:

| Правило | Сообщение об ошибке |
|---|---|
| `--theorem` пуст | `--theorem must be non-empty` |
| `--goal` пуст | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` не `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` некорректен (нет `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| В `--lemma` пустой `name` | `--lemma name component must be non-empty` |
| В `--lemma` пустая `signature` | `--lemma signature component must be non-empty` |

Каждое правило приводит к ненулевому коду выхода, чтобы конвейеры CI могли полагаться на этот
контракт.

## Типичная интеграция с IDE {#typical-ide-integration}

Простой цикл оболочки, вызываемый из обработчика «показать предложения» любого редактора:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

Кэширование на стороне IDE является задачей потребителя; сам CLI
не сохраняет состояние (stateless).

## Использование предложений в доказательствах {#using-suggestions-in-your-proofs}

Когда IDE возвращает ранжированный список, естественный рабочий процесс —
применить лучшее предложение в открытом теле доказательства и повторить:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // предложение #1: apply succ_pos;
        apply succ_pos
    };
```

Если предложение #1 не закрывает цель, движок работал на
**исходном** состоянии — вызовите `verum proof-draft` повторно для новой
цели, полученной после частичного доказательства. Большинство интеграций с IDE
автоматически обновляются при каждом нажатии клавиши.

## Композиция пользовательских движков предложений {#composing-custom-suggestion-engines}

CLI `verum proof-draft` запускает `DefaultSuggestionEngine`. Библиотечные и
IDE-интеграции могут реализовывать и объединять дополнительные бэкенды
`verum_verification::proof_drafting::SuggestionEngine` — например, адаптер
предложений или нечёткий поиск по реестру — сливая и переранжируя их списки
`Suggestion` по оценке перед показом пользователю.

## Перекрёстные ссылки {#cross-references}

- **[Каталог тактик](/ru/docs/tooling/tactic-catalogue)** —
  базовая поверхность комбинаторов, из которой строится каждое предложение.
- **[Исправление доказательств](/ru/docs/tooling/proof-repair)** — когда цель
  *не прошла проверку*, запросите у движка исправлений ранжированные структурированные правки.
- **[Верификация → DSL тактик](/ru/docs/verification/tactic-dsl)** —
  синтаксис скриптов доказательств, в который компилируются предложения.
- **[Верификация → Доказательства](/ru/docs/verification/proofs)** — полная
  грамматика тел доказательств и модель исполнения.
