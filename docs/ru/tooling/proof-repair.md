---
sidebar_position: 13
title: "Исправление доказательств"
description: "Документация Verum: исправление доказательств."
locale: "ru"
canonicalId: "tooling/proof-repair"
canonicalSha256: "b8a03c61c26099a3"
slug: "/ru/docs/tooling/proof-repair"
---

# `verum proof-repair` — Структурированные предложения по исправлению {#verum-proof-repair-structured-repair-suggestions}

Когда ядро доказательств отклоняет терм или средство проверки типов не может разрешить обязательство, нижележащим инструментам (IDE / REPL / CLI) требуется не просто сообщение об ошибке — им нужны **практические предложения по исправлению**, ранжированные по вероятности, с подсказками по связанным теоремам, прямыми ссылками на документацию и структурированными полями, подходящими для code-actions в IDE.

`verum proof-repair` — это CLI-интерфейс этого движка.

## Быстрый старт {#quick-start}

Верифицированная функция, демонстрирующая усиленное предусловие, которое предлагает `verum proof-repair`, когда контракт вычитания не проходит верификацию:

```verum
/// A bounded counter illustrating a contract obligation that `verum proof-repair`
/// diagnoses when a guard is missing and verifies once strengthened.
fn safe_decrement(n: Int) -> Int
    requires n > 0
    ensures result >= 0
{
    n - 1
}

fn main() {
    let after = safe_decrement(5);
    assert_eq(after, 4);
    print(f"repaired contract holds: safe_decrement(5) = {after}");
}
```

## Ментальная модель {#mental-model}

Сбой доказательства или ядра классифицируется как один из девяти типизированных **видов сбоев** (**failure kinds**):

| Вид | Причина |
|---|---|
| `refine-depth`  | Правило `K-Refine` отклонено: строгое по глубине выделение нарушает `dp(P) < dp(A) + 1`. |
| `positivity`    | Правило `K-Pos` отклонено: нарушение строгой позитивности в индуктивном типе. |
| `universe`      | Правило `K-Univ` отклонено: несогласованность уровней универсумов. |
| `fwax-not-prop` | Правило `K-FwAx` отклонено: тело аксиомы фреймворка не принадлежит `Prop`. |
| `adjunction`    | Правило `K-Adj-Unit` / `K-Adj-Counit` отклонено: сбой замкнутости кругового обхода. |
| `type-mismatch` | Унификация типов не удалась. |
| `unbound-name`  | Ссылка на несвязанное имя. |
| `apply-mismatch`| Заключение применяемой леммы не соответствует цели. |
| `tactic-open`   | Тактика вернула `Open` — не удалось закрыть обязательство. |

Для каждого вида движок выдаёт от 1 до 4 ранжированных **предложений по исправлению**. Каждое предложение содержит:

- `snippet` — готовый фрагмент кода (IDE применяет его как code-action).
- `rationale` — однострочное обоснование.
- `applicability` — `machine_applicable` / `maybe_incorrect` / `has_placeholders` / `speculative`.
- `score` — вероятность в диапазоне `[0, 1]`.
- `doc_link` — необязательный символический URI ссылки (`null`, если опущен).

## Подкоманда {#subcommand}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Флаг `--field` можно указывать многократно. Обязательные поля для каждого вида проверяются заранее, а сообщение об ошибке называет отсутствующий ключ.

### Схема полей по видам {#field-schema-per-kind}

| Вид | Обязательные ключи `--field` |
|---|---|
| `refine-depth`  | `refined_type`, `predicate_depth` |
| `positivity`    | `type_name`, `constructor`, `position` |
| `universe`      | `source_universe`, `expected_universe` |
| `fwax-not-prop` | `axiom_name`, `body_sort` |
| `adjunction`    | `side` (должно быть `unit` или `counit`) |
| `type-mismatch` | `expected`, `actual` |
| `unbound-name`  | `name` |
| `apply-mismatch`| `lemma_name`, `actual_conclusion`, `goal` |
| `tactic-open`   | `tactic`, `reason` |

### Примеры {#examples}

```bash
$ verum proof-repair --kind apply-mismatch \
    --field lemma_name=add_comm \
    --field actual_conclusion="a + b == b + a" \
    --field goal="x + 0 == x"
Failure kind: apply-mismatch
Suggestions (2):

  1. [0.78 | has_placeholders] // `add_comm` concludes:  a + b == b + a
     ↪ applied lemma's conclusion does not unify with the current goal
  2. [0.35 | maybe_incorrect] apply auto;
     ↪ fall back to the auto tactic — automated proof search may discharge the goal automatically
```

```bash
$ verum proof-repair --kind refine-depth \
    --field refined_type=CategoricalLevel \
    --field predicate_depth=ω·2 \
    --format json
```

```json
{
  "schema_version": 1,
  "kind": "refine-depth",
  "suggestion_count": 2,
  "suggestions": [
    { "snippet": "// reduce the predicate's modal depth ...",
      "rationale": "K-Refine kernel rule requires the refinement predicate's depth to be strictly below the carrier-type's depth + 1",
      "applicability": "has_placeholders",
      "score": 0.85,
      "doc_link": "https://docs.verum.lang/kernel/k-refine" },
    { "snippet": "@require_extension(vfe_7) ...",
      "rationale": "Opt into the K-Refine-omega rule (ordinal-valued depth) when finite-depth refinement is too restrictive",
      "applicability": "speculative",
      "score": 0.45,
      "doc_link": "https://docs.verum.lang/kernel/k-refine-omega" }
  ]
}
```

:::note{title="Символические URI-заглушки doc_link"}
Строки `doc_link`, выдаваемые `DefaultRepairEngine` (например,
`https://docs.verum.lang/kernel/k-refine`), являются символическими URI
ссылок на правила, а не рабочими веб-URL на этом сайте. Актуальную
документацию по правилам ядра Verum см. в разделе
[Верификация → Доверенное ядро](/ru/docs/verification/trusted-kernel).
:::

## Контракт валидации — `verum proof-repair` {#validation-contract}

| Правило | Сообщение об ошибке |
|---|---|
| Неизвестный `--kind` | `unknown --kind 'X' (valid: refine-depth, positivity, …)` |
| Отсутствует обязательный `--field` | `--kind X requires --field <key>=<value>` |
| Некорректный формат `--field` (нет `=`) | `--field must be 'key=value', got '...'` |
| Пустой ключ `--field` | `--field key must be non-empty` |
| `adjunction --field side=garbage` | `--field side must be 'unit' or 'counit'` |
| `--max 0` | `--max must be > 0` |
| `--format` не `plain`/`json` | `--format must be 'plain' or 'json'` |

## Контракт ранжирования {#ranking-contract}

Предложения сортируются по убыванию оценки; при равенстве оценок используется порядок источников. Каждый вид порождает не менее 1 предложения, поэтому потребители в IDE никогда не получают пустой список.

## Каталог предложений по видам {#per-kind-suggestion-catalogue}

### `refine-depth` {#refine-depth}

Правило `K-Refine` отклоняет строгое по глубине уточнение, если модальная глубина предиката не строго меньше глубины типа-носителя + 1. Исправление предлагает:

1. **Уменьшить глубину предиката** (оценка 0.85, `has_placeholders`) — принципиальное исправление; переформулируйте предикат так, чтобы выполнялось `dp(P) < dp(A) + 1`.
2. **Включить K-Refine-omega** (оценка 0.45, `speculative`) — когда конечная глубина действительно слишком ограничительна, запросите правило с ординальной глубиной через `@require_extension(vfe_7)`.

### `positivity` {#positivity}

Правило `K-Pos` отклоняет не строго позитивную рекурсию (конструкция Берарди 1998 года позволяет вывести `False` из любого негативного вхождения).

1. **Переместить рекурсивную ссылку** (оценка 0.9, `has_placeholders`) — перенесите рекурсивный тип в строго позитивную позицию (справа от каждой стрелки, никогда внутри аргумента функционального типа).
2. **Объявить тип коиндуктивным** (оценка 0.35, `speculative`) — если
   требуется продуктивная (а не фундированная) самоссылка, используйте ключевое
   слово `coinductive` (`type T is coinductive { ... };`) вместо индуктивного
   объявления.

### `universe` {#universe}

Правило `K-Univ` требует, чтобы универсум источника был ≤ ожидаемого.

1. **Добавить явный подъём универсума** (оценка 0.8) — оберните в `Lift<T>(_)` или аннотируйте тип, чтобы повысить уровень универсума.

### `fwax-not-prop` {#fwax-not-prop}

Правило `K-FwAx` допускает только тела аксиом фреймворка с типом `Prop`. Всё остальное позволило бы пользователям постулировать произвольные вычислимые функции.

1. **Переформулировать как предикат со значением в `Prop`** или
2. **Использовать обычное определительное связывание** (`fn`, `const` или
   `type`) вместо объявления `axiom`, если требуется вычислимое определение.
   (Примечание: сырой фрагмент комментария, выдаваемый `DefaultRepairEngine`,
   использует `@def` как сокращение в тексте; в Verum нет атрибута `@def`.)

### `adjunction` {#adjunction}

Правила `K-Adj-Unit` / `K-Adj-Counit` обеспечивают тождество кругового обхода α ⊣ ε.

1. **Проверить тождество кругового обхода** (оценка 0.7) — убедитесь, что `alpha_of(epsilon(α)) ≡ α` (или двойственное утверждение на стороне коединицы) с точностью до калибровочной эквивалентности.

### `type-mismatch` {#type-mismatch}

Выведенный тип и ожидаемый тип различаются.

1. **Добавить явное преобразование / приведение** (оценка 0.75) или исправить окружающий терм.

### `unbound-name` {#unbound-name}

Указанный идентификатор не разрешается в текущей области видимости.

1. **Добавить `mount`** (оценка 0.8) — `mount <module>.{name};`.
2. **Запросить `verum proof-draft`** (оценка 0.5, `speculative`) для получения
   ранжированных кандидатов лемм и тактик с помощью
   `verum proof-draft --theorem <T> --goal <G> --lemma <name:::signature>`
   (примечание: сырой фрагмент комментария, выдаваемый `DefaultRepairEngine`,
   печатает заглушку-подсказку `verum proof-draft --suggest`, которая не
   является допустимым флагом CLI; см.
   [Черновики доказательств](/ru/docs/tooling/proof-drafting)).

### `apply-mismatch` {#apply-mismatch}

Заключение применяемой леммы не унифицируется с текущей целью.

1. **Инстанцировать лемму с явными аргументами** (оценка 0.78, `has_placeholders`) — см. `apply X with [a, b]`.
2. **Перейти к резервному `apply auto;`** (оценка 0.35, `maybe_incorrect`) — портфельный SMT-поиск может закрыть цель автоматически.

### `tactic-open` {#tactic-open}

Тактика не смогла закрыть цель; объедините альтернативы в цепочку или перейдите к ручному доказательству.

1. **Связать более строгую стратегию** (оценка 0.55, `speculative`) — `apply <tactic> || apply auto || apply lia`.

## Типичная интеграция с IDE {#typical-ide-integration}

```bash
# Когда запуск верификации завершается с отклонением по правилу ядра, IDE
# вызывает утилиту со структурированными данными сбоя и отображает
# лучшие предложения как code-actions.
verum proof-repair --kind unbound-name --field name=foo_lemma --format json \
| jq '.suggestions[0]'
```

Каждое предложение содержит поле `doc_link` (`null` или символический URI ссылки
на правило) наряду с `snippet`, `rationale`, `applicability` и `score` для
отрисовки code-actions в IDE.

## Композиция пользовательских движков исправления {#composing-custom-repair-engines}

Локальные для проекта движки подключаются наряду со стандартным каталогом — адаптеры исправления на базе LLM, адаптеры, учитывающие корпус MSFS, локальные для проекта каталоги сокращений. CLI-интерфейс остаётся неизменным; объединённые предложения повторно ранжируются по оценке с разрешением равенства по порядку источников.

## Область вызова {#future-integration}

Команда `verum proof-repair` принимает `--kind` и структурированные параметры `--field key=value` явно в командной строке и выдаёт ранжированные предложения по исправлению в обычном тексте или версионированном JSON (`schema_version: 1`). Интеграции с IDE и сценарии автоматизации вызывают эту команду напрямую, передавая метаданные сбоя, извлечённые из диагностик компилятора или верификации, а не через автоматическую встроенную проекцию внутри `verum verify`.

## Перекрёстные ссылки {#cross-references}

- **[Верификация → Контрпримеры](/ru/docs/verification/counterexamples)** — когда SMT возвращает SAT, модель представляет собой детали сбоя; данный движок исправлений является её *конструктивным* дополнением.
- **[Каталог тактик](/ru/docs/tooling/tactic-catalogue)** — многие фрагменты исправлений ссылаются на вызов тактики (`apply auto;`, `mount X;`); каталог является единым источником истины для форм тактик.
- **[Справочник → Глоссарий](/ru/docs/reference/glossary)** — перекрёстная ссылка на описания кодов ошибок.
