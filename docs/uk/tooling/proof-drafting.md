---
sidebar_position: 12
title: Складання доведень
description: "Документація Verum: складання доведень."
locale: "uk"
canonicalId: "tooling/proof-drafting"
canonicalSha256: "5c97ea1bd813ebdb"
slug: "/uk/docs/tooling/proof-drafting"
---

# `verum proof-draft` — складання доведень без зайвого тертя {#verum-proof-draft-zero-friction-proof-drafting}

`verum proof-draft` — це інтерфейс IDE / REPL / CI для
**ранжованого рушія підказок тактик** у Verum. Отримавши ім'я теореми +
опис сфокусованої цілі + список доступних лем, він видає
ранжовані підказки наступного кроку тактики з обґрунтуваннями, оцінками та
категоріями — саме ті дані, які IDE показує при наведенні курсора на
відкриту ціль доведення.

## Швидкий старт {#quick-start}

Виконуваний файл з обмеженою лемою та теоремою, відкриті цілі яких можна передати безпосередньо до `verum proof-draft`:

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

## Ментальна модель {#mental-model}

Сфокусований стан доведення містить:

- **Ціль** — твердження, яке ви намагаєтеся довести просто зараз.
- **Ім'я теореми** — власника тіла доведення, використовується для діагностичної
  атрибуції.
- Набір **доступних лем** в області видимості, кожна з яких має ім'я,
  сигнатуру та походження (`core` / `corpus` / локальні для проєкту).

Рушій підказок проєктує цей стан у ранжований список
**пропозицій**. Кожна пропозиція містить:

- `snippet` — готовий виклик тактики (наприклад, `apply succ_pos`).
- `rationale` — однорядкове обґрунтування.
- `score` — імовірність у діапазоні `[0, 1]`.
- `category` — `lemma` / `tactic` / `navigation` / `rewrite` / `llm`.

CLI виступає транспортним шаром: ваш редактор / скрипт збірки /
оболонка викликає команду й зчитує структурований вивід. Ті самі
підказки з'являються у панелях наведення в IDE, списках дій коду (code actions) та
елементах автодоповнення.

## Підкоманда {#subcommand}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Прапорець `--lemma` можна повторювати; він використовує `:::` як
багатокомпонентний роздільник (обраний, щоб уникнути колізій з
ідентифікаторами, типами й будь-яким поширеним метасимволом оболонки):

```text
--lemma name:::signature[:::lineage]

  name      — стабільний ідентифікатор (ім'я, на яке ви посилатиметеся через `apply name`)
  signature — людиночитне представлення типу / твердження
  lineage   — тег походження, за замовчуванням "corpus", якщо відсутній
```

Приклад:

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

`--max` обрізає ранжований список (за замовчуванням 5). `--format json`
видає структурований формат, придатний для інтеграції з IDE:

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

## Контракт ранжування {#ranking-contract}

Типовий рушій дотримується трьох правил:

1. **Пряма уніфікація перемагає.** Лема, висновок якої структурно
   збігається з ціллю, отримує оцінку 1.0 і ставиться першою.
2. **Π-подібні цілі пропонують `intro`.** Коли ціллю є квантор або
   імплікація, рушій пропонує відповідний крок
   навігації (`intro h`, `witness e` тощо) з оцінкою ≥ 0.6.
3. **Завжди присутній запасний варіант.** Навіть коли прямого збігу немає,
   рушій видає запасні кандидати тактик (`apply auto;` з оцінкою 0.20,
   `apply lia;` з оцінкою 0.18 та `apply decide;` з оцінкою 0.16), щоб
   користувач ніколи не залишався з порожнім списком.

Пропозиції з нульовою оцінкою відфільтровуються: леми, чиї сигнатури не
мають спільних структурних елементів із ціллю, відкидаються (без
засмічення варіантами на кшталт `apply unrelated_lemma;`).

## Контракт валідації — `verum proof-draft` {#validation-contract}

Обробник перевіряє вхідні дані заздалегідь і повідомляє дієві
помилки:

| Правило | Повідомлення про помилку |
|---|---|
| `--theorem` порожній | `--theorem must be non-empty` |
| `--goal` порожній | `--goal must be non-empty` |
| `--max 0` | `--max must be > 0` |
| `--format` не `plain` / `json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` некоректний (немає `:::`) | ``--lemma must be `name:::signature[:::lineage]`, got `<value>` `` |
| `--lemma` порожній `name` | `--lemma name component must be non-empty` |
| `--lemma` порожній `signature` | `--lemma signature component must be non-empty` |

Кожне правило завершується з ненульовим кодом виходу, щоб конвеєри CI могли покладатися на цей
контракт.

## Типова інтеграція з IDE {#typical-ide-integration}

Простий цикл оболонки, який викликається з хуку «показати підказки» будь-якого редактора:

```bash
verum proof-draft \
  --theorem "$THEOREM" \
  --goal "$FOCUSED_GOAL" \
  --lemma "$LEMMA1:::$SIG1:::$LINEAGE1" \
  --lemma "$LEMMA2:::$SIG2:::$LINEAGE2" \
  --format json \
| jq -r '.suggestions[] | "\(.score)\t\(.snippet)"'
```

Кешування на рівні IDE є відповідальністю споживача; сам CLI
не зберігає стану.

## Використання підказок у ваших доведеннях {#using-suggestions-in-your-proofs}

Коли IDE повертає ранжований список, природний робочий процес полягає в тому, щоб
застосувати першу пропозицію до відкритого тіла доведення й повторити:

```verum
@verify(formal)
theorem succ_strictly_positive(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        // пропозиція #1: apply succ_pos;
        apply succ_pos
    };
```

Якщо пропозиція #1 не закриває ціль, рушій працював на
**початковому** стані — повторно викличте `verum proof-draft` для нової
цілі, яку утворило часткове доведення. Більшість інтеграцій з IDE
оновлюються автоматично з кожним натисканням клавіші.

## Компонування власних рушіїв підказок {#composing-custom-suggestion-engines}

CLI `verum proof-draft` запускає `DefaultSuggestionEngine`. Інтеграції на рівні
бібліотек та IDE можуть реалізовувати й компонувати додаткові бекенди
`verum_verification::proof_drafting::SuggestionEngine` — наприклад, адаптер
пропозицій або засіб нечіткого пошуку в реєстрі — об'єднуючи та
переранжовуючи їхні списки `Suggestion` за оцінкою перед показом користувачеві.

## Пов'язані розділи {#cross-references}

- **[Каталог тактик](/uk/docs/tooling/tactic-catalogue)** — базовий
  набір комбінаторів, із якого будується кожна підказка.
- **[Виправлення доведень](/uk/docs/tooling/proof-repair)** — коли ціль
  *провалилася*, запитайте в рушія виправлення ранжовані структуровані виправлення.
- **[Верифікація → DSL тактик](/uk/docs/verification/tactic-dsl)** —
  синтаксис сценаріїв доведення, у який компілюються підказки.
- **[Верифікація → доведення](/uk/docs/verification/proofs)** — повна
  граматика тіла доведення та модель виконання.