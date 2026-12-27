---
sidebar_position: 17
title: Протокол LLM-тактик
description: "Документація Verum: протокол LLM-тактик."
locale: "uk"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/uk/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — відмовозакритий генератор пропозицій доведень LLM у стилі LCF {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum — перший асистент доведень, у якому допомога LLM є
гарантовано коректною *за побудовою*. LLM може пропонувати послідовності тактик
для будь-якої цілі, але пропозицію **завжди повторно перевіряє
ядро** перед фіксацією. Якщо ядро відхиляє будь-який
крок, пропозиція відкидається, а журнал аудиту фіксує
відхилення.

LLM ніколи не обходить ядро. Це узагальнений принцип
LCF: кожен терм перевіряється ядром незалежно від того,
хто або що його запропонувало.

## Швидкий старт {#quick-start}

Верифікована арифметична ціль, протокол доведення якої можна запропонувати, перевірити в журналі аудиту та відтворити через `verum llm-tactic`:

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

## Ментальна модель {#mental-model}

Протокол складається з чотирьох частин:

1. **Зведення цілі** — типізована проєкція сфокусованого стану
   доведення (ім'я теореми + твердження + гіпотези + леми в
   області видимості + нещодавня історія тактик + аксіоми фреймворку в області видимості).
2. **Адаптер LLM** — пропонує послідовність тактик для цілі.
   Повертає ідентифікатор моделі + хеш запиту (prompt) + хеш
   завершення (completion) + розібрану послідовність тактик.
3. **Засіб перевірки ядра** — повторно перевіряє кожен запропонований крок щодо
   цілі. Відмовозакритий (fail-closed): будь-який крок, коректність якого перевірка не може *довести*,
   відхиляється.
4. **Журнал аудиту** — журнал подій у режимі лише додавання (append-only), індексований за ідентифікатором моделі +
   хешем запиту + хешем завершення, щоб кожне доведення було відтворюваним
   за журналом.

`verum llm-tactic propose` оркеструє один раунд протоколу
від початку до кінця.

## Довідник підкоманд {#subcommand-reference}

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

Виконує один раунд: запитує в налаштованого адаптера послідовність тактик;
повторно перевіряє кожен крок через шлюз; видає вердикт. Передання
`--hint <TEXT>` запускає адаптер `echo` (позначений прапорцем `--model`,
який за замовчуванням дорівнює `mock`); без `--hint` запускається адаптер
`mock` зі своєю типовою послідовністю (`intro`, `auto`).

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

Сміттєва пропозиція:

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

(Відхилення ядром дає ненульовий код виходу; CI перехоплює це
автоматично.)

### `audit-trail` {#audit-trail}

Зчитує кожну зафіксовану подію з диска:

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

Кожна подія містить **model_id + prompt_hash +
completion_hash**, тож доведення є відтворюваним: повторний запуск
адаптера з тим самим запитом має дати те саме завершення,
яке ядро повторно перевіряє ідентичним чином.

### `models` {#models}

Виводить перелік доступних адаптерів:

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

## Чотири види подій {#the-four-event-kinds}

Кожен раунд протоколу породжує 1–2 події аудиту:

| Подія | Коли виникає |
|---|---|
| `LlmInvoked` | До адаптера звернулися, і він повернув пропозицію (незалежно від вердикту ядра). |
| `KernelAccepted` | Ядро успішно повторно перевірило кожен крок. |
| `KernelRejected` | Ядро відхилило щонайменше один крок (містить `failed_step_index` + `reason`). |
| `ProtocolError` | Помилка самого адаптера (транспорт / конфігурація / відмова). |

Успішні раунди генерують `LlmInvoked` + `KernelAccepted`. Відхилені
раунди генерують `LlmInvoked` + `KernelRejected`. Збої адаптера генерують
лише `ProtocolError`.

## Контракт валідації — `verum llm-tactic propose` {#validation-contract}

| Правило | Помилка |
|---|---|
| `--theorem` порожній | `--theorem must be non-empty` |
| `--goal` порожній | `--goal must be non-empty` |
| `--format` не `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` некоректний (немає `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` порожнє ім'я або сигнатура | `--lemma name + signature must be non-empty` |
| `--hyp` некоректний (немає `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` порожнє ім'я або тип | `--hyp name + type must be non-empty` |
| Ядро відхилило пропозицію | ненульовий код виходу, `kernel rejected the LLM proposal` |

## Збереження журналу {#persistence}

За замовчуванням журнал аудиту залишається в пам'яті лише на час одного
виклику `propose`. Передайте `--persist`, щоб скидати події на диск:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Без `--audit` типовий шлях —
`target/.verum_cache/llm-proofs.jsonl` (відносно каталогу
маніфесту проєкту).

## Контракт відмовозакритості {#the-fail-closed-contract}

Визначальний інваріант протоколу: **вердикт ядра є
авторитетним**. Незалежно від того, що пропонує LLM, і що
записано в журналі аудиту, єдиний спосіб зафіксувати послідовність тактик у
тілі вашого доведення — це прийняття кожного кроку ядром.

Це означає:

- Несправна LLM (яка галюцинує неіснуючі тактики) завжди
  породжує події `KernelRejected`. Тіло доведення не змінюється.
- Зловмисний адаптер (який намагається вставити `apply axiom_of_choice`, щоб
  довести `False`) не може досягти успіху, якщо тільки `axiom_of_choice` вже не є
  легітимним посиланням фреймворку в області видимості — у цьому разі за таку
  довіру відповідає сам користувач.
- Збій мережі (хмарна LLM недоступна) породжує подію
  `ProtocolError`. Тіло доведення залишається незмінним; користувач
  може повторити спробу або змінити адаптер.

За будь-якого режиму відмови **єдиним джерелом істини є ядро**.

### Межа перевірки {#checking-boundary}

У CLI команда `verum llm-tactic propose` запускає `PatternKernelChecker`
із `verum_verification::llm_tactic`, який перевіряє заголовок тактики
кожного кроку за канонічним реєстром тактик і переконується, що кожна
ціль `apply NAME` присутня у переданому списку `--lemma`. Споживачі на
рівні бібліотеки та компілятора, які мають активний
`verum_kernel::AxiomRegistry`, можуть використовувати `KernelInferChecker`
для примусового розв'язання `apply NAME`, засвідченого ядром, за
зареєстрованими аксіомами й визначеннями; повне семантичне закриття
доведень виконується через `verum verify` та `verum elaborate-proof`.

## Локальне та хмарне виконання {#local-vs-cloud}

Наразі CLI постачається з двома еталонними адаптерами (`mock` для
детермінованих тестових прогонів та `echo` для послідовностей, поданих
вручну через `--hint`). Зовнішні локальні адаптери на пристрої або
віддалені HTTP-адаптери інтегруються через той самий Rust-інтерфейс
`verum_verification::llm_tactic::LlmTacticAdapter` і проходять через ту
саму повторну перевірку `KernelGate` та запис у JSONL `AuditTrail`
(`model_id`, `prompt_hash` і `completion_hash`).

## Використання в CI {#ci-usage}

Зафіксуйте кількість подій у журналі аудиту для корпусу регресійних тестів, щоб
майбутня регресія пропозицій виявлялася негайно:

```bash
# Після запису пропозицій командою `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

Журнал аудиту також є основою для **аудиту історії
доведень**: рецензент може запустити `verum llm-tactic audit-trail`, щоб
побачити, які саме кроки були запропоновані якою моделлю, що дає змогу
ухвалювати обґрунтовані рішення щодо довіри до доведень за участі LLM у корпусі.

## Пов'язані розділи {#cross-references}

- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — поверхня
  комбінаторів, якої має дотримуватися кожна запропонована тактика.
- **[Складання доведень](/uk/docs/tooling/proof-drafting)** — шлях
  ранжованих підказок без LLM; корисний для панелей наведення в IDE, де
  модель у циклі не потрібна.
- **[Виправлення доведень](/uk/docs/tooling/proof-repair)** — коли ядро
  відхиляє крок, запитайте у рушія виправлення ранжовані структуровані виправлення.
- **[Верифікація → контрприклади](/uk/docs/verification/counterexamples)**
  — коли SMT повертає SAT на відхиленому ядром кроці, модель є
  деталлю збою.