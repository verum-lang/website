---
sidebar_position: 17
title: Протокол LLM-тактик
description: "Документация Verum: Протокол LLM-тактик."
locale: "ru"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/ru/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — Отказоустойчивый генератор предложений доказательств LLM в стиле LCF {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum — первый ассистент доказательств, где помощь LLM гарантированно
корректна *по построению*. LLM может предлагать последовательности тактик
для любой цели, но предложение **всегда перепроверяется ядром**
перед фиксацией. Если ядро отклоняет любой шаг, предложение
отбрасывается, а журнал аудита регистрирует отказ.

LLM никогда не обходит ядро. Это обобщённый принцип
LCF: каждый терм проверяется ядром независимо от
того, кто или что его предложило.

## Быстрый старт {#quick-start}

Верифицируемая арифметическая цель, транскрипт доказательства которой можно предложить, проверить в аудите и воспроизвести через `verum llm-tactic`:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## Ментальная модель {#mental-model}

Протокол состоит из четырёх частей:

1. **Сводка цели (Goal summary)** — типизированная проекция текущего
   состояния доказательства (имя теоремы + пропозиция + гипотезы + леммы в
   области видимости + недавняя история тактик + аксиомы фреймворка в области видимости).
2. **Адаптер LLM** — предлагает последовательность тактик для цели.
   Возвращает идентификатор модели + хеш промпта + хеш
   завершения (completion) + разобранную последовательность тактик.
3. **Проверяющий ядра (Kernel checker)** — перепроверяет каждый предложенный шаг для
   цели. Отказоустойчивый (fail-closed): любой шаг, корректность которого проверяющий
   не может *доказать*, отклоняется.
4. **Журнал аудита (Audit trail)** — журнал событий только для добавления (append-only) с ключами
   по идентификатору модели + хешу промпта + хешу завершения, чтобы каждое доказательство
   можно было воспроизвести из журнала.

`verum llm-tactic propose` координирует один раунд протокола
от начала до конца.

## Справочник подкоманд {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Выполнить один раунд: запросить у настроенного адаптера последовательность тактик;
перепроверить каждый шаг через шлюз проверки; вывести вердикт. Передача
`--hint <TEXT>` запускает адаптер `echo` (с меткой из `--model`, по умолчанию
`mock`); при отсутствии `--hint` запускается адаптер `mock` с его
последовательностью по умолчанию (`intro`, `auto`).

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Некорректное предложение:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(Отклонение ядром даёт ненулевой код выхода; CI перехватывает это
автоматически.)

### `audit-trail` {#audit-trail}

Прочитать все записанные события с диска:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Каждое событие содержит **model_id + prompt_hash +
completion_hash**, поэтому доказательство воспроизводимо: повторный запуск
адаптера с тем же промптом должен выдать то же завершение,
которое ядро перепроверит идентичным образом.

### `models` {#models}

Выводит список доступных адаптеров:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## Четыре типа событий {#the-four-event-kinds}

Каждый раунд протокола порождает 1–2 события аудита:

| Событие | Когда |
|---|---|
| `LlmInvoked` | К адаптеру был выполнен запрос, и он вернул предложение (независимо от исхода проверки ядром). |
| `KernelAccepted` | Ядро успешно перепроверило каждый шаг. |
| `KernelRejected` | Ядро отклонило как минимум один шаг (содержит `failed_step_index` + `reason`). |
| `ProtocolError` | Произошла ошибка в самом адаптере (транспорт / конфигурация / отказ). |

Успешные раунды порождают `LlmInvoked` + `KernelAccepted`. Отклонённые
раунды порождают `LlmInvoked` + `KernelRejected`. Сбои адаптера порождают
только `ProtocolError`.

## Контракт валидации — `verum llm-tactic propose` {#validation-contract}

| Правило | Ошибка |
|---|---|
| `--theorem` пуст | `--theorem must be non-empty` |
| `--goal` пуст | `--goal must be non-empty` |
| `--format` не `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` некорректен (нет `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` с пустым именем или сигнатурой | `--lemma name + signature must be non-empty` |
| `--hyp` некорректен (нет `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` с пустым именем или типом | `--hyp name + type must be non-empty` |
| Ядро отклонило предложение | ненулевой код выхода, `kernel rejected the LLM proposal` |

## Персистентность {#persistence}

По умолчанию журнал аудита хранится в памяти на время одного
вызова `propose`. Передайте `--persist`, чтобы сбросить события на диск:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Без `--audit` путь по умолчанию —
`target/.verum_cache/llm-proofs.jsonl` (относительно каталога
манифеста проекта).

## Отказоустойчивый контракт {#the-fail-closed-contract}

Определяющий инвариант протокола: **вердикт ядра
является авторитетным**. Что бы ни предложила LLM и что бы ни
содержал журнал аудита, единственный способ зафиксировать последовательность тактик
в теле доказательства — добиться принятия каждого шага ядром.

Это означает:

- Ошибающаяся LLM (галлюцинирующая несуществующие тактики) всегда
  порождает события `KernelRejected`. Тело доказательства не изменяется.
- Вредоносный адаптер (пытающийся внедрить `apply axiom_of_choice` для
  доказательства `False`) не сможет добиться успеха, если только `axiom_of_choice` уже
  не является легитимным цитированием фреймворка в области видимости — и тогда
  ответственность за это доверие несёт пользователь.
- Сетевой сбой (облачная LLM недоступна) порождает событие
  `ProtocolError`. Тело доказательства не изменяется; пользователь
  может повторить попытку или переключить адаптер.

При любом режиме отказа **источником истины является ядро**.

### Граница проверки {#checking-boundary}

В CLI команда `verum llm-tactic propose` запускает `PatternKernelChecker`
из `verum_verification::llm_tactic`, который проверяет заголовок тактики
каждого шага по каноническому реестру тактик и убеждается, что каждая цель
`apply NAME` присутствует в переданном списке `--lemma`. Потребители
библиотеки и компилятора, располагающие активным
`verum_kernel::AxiomRegistry`, могут использовать `KernelInferChecker` для
принудительного разрешения `apply NAME` с аттестацией ядра по
зарегистрированным аксиомам и определениям; полная семантическая проверка
доказательства выполняется через `verum verify` и `verum elaborate-proof`.

## Локальные и облачные модели {#local-vs-cloud}

В настоящее время CLI поставляется с двумя эталонными адаптерами (`mock` для
детерминированных тестовых прогонов и `echo` для последовательностей,
передаваемых вручную через `--hint`). Внешние локальные (на устройстве) или
удалённые HTTP-адаптеры интегрируются через тот же Rust-интерфейс
`verum_verification::llm_tactic::LlmTacticAdapter` и проходят через ту же
перепроверку `KernelGate` и запись в JSONL-журнал `AuditTrail` (`model_id`,
`prompt_hash` и `completion_hash`).

## Использование в CI {#ci-usage}

Зафиксируйте число событий в журнале аудита для регрессионного корпуса тестов, чтобы
будущая регрессия предложений обнаруживалась немедленно:

```bash
# После записи предложений с помощью `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

Журнал аудита также служит основой для **аудита истории
доказательств**: рецензент может выполнить `verum llm-tactic audit-trail`, чтобы
увидеть, какие именно шаги и какой моделью были предложены, что позволяет
принимать обоснованные решения о доверии к доказательствам в корпусе, созданным с помощью LLM.

## Перекрёстные ссылки {#cross-references}

- **[Каталог тактик](/ru/docs/tooling/tactic-catalogue)** —
  поверхность комбинаторов, которую должна соблюдать каждая предложенная тактика.
- **[Черновики доказательств](/ru/docs/tooling/proof-drafting)** — путь
  ранжированных подсказок без участия LLM; полезен для всплывающих панелей IDE, где
  не требуется модель в цикле.
- **[Исправление доказательств](/ru/docs/tooling/proof-repair)** — когда ядро
  отклоняет доказательство, запросите у движка исправлений ранжированные структурированные правки.
- **[Верификация → Контрпримеры](/ru/docs/verification/counterexamples)** —
  когда SMT возвращает SAT на отклонённом ядром шаге, модель является
  подробным описанием сбоя.
