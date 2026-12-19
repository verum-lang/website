---
sidebar_position: 16
title: Імпорт із зовнішніх систем
description: "Документація Verum: імпорт із зовнішніх систем."
locale: "uk"
canonicalId: "tooling/foreign-import"
canonicalSha256: "f0fa73c56dc9f6be"
slug: "/uk/docs/tooling/foreign-import"
---

# `verum foreign-import` — читання теорем із Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` є **зворотною операцією до міжформатного експорту**.
Вона зчитує вихідний файл Coq / Lean4 / Mizar / Isabelle та генерує
каркас `.vr` для Verum з одним оголошенням із тілом `@axiom` для кожної
імпортованої теореми, прив'язаним до першоджерела через
`@framework(<system>, "<source>:<line>")`.

Далі користувач або LLM-тактика заповнює тіло доведення тактиками
Verum, або ж залишає `@axiom` і розглядає зовнішню систему як межу
довіри. У будь-якому разі **ланцюжок цитування зберігається**:
`verum audit --framework-axioms` виявляє кожну теорему з посиланням на
зовнішню систему в корпусі.

## Ментальна модель {#mental-model}

Корпус Verum та зовнішній корпус описують ті самі теореми з різних
фундаментальних позицій. Імпорт робить зовнішній корпус
**доступним із вихідного коду Verum**: файл Lean4 `Mathlib.Algebra.Group.Basic`
перетворюється на файл `.vr` з одним каркасом теореми Verum на кожну теорему
Lean, готовим для (а) доведення тактикою Verum або (б) прийняття через
`@axiom` зі збереженням Lean як межі довіри.

## Підкоманда {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Тег системи `--from` {#from-system-tag}

Канонічні назви та псевдоніми:

| Канонічна назва | Псевдоніми | Розширення вихідного файлу |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

### `--format` {#format}

| Формат | Вивід |
|---|---|
| `skeleton` (за замовчуванням) | Повний вихідний файл `.vr`, який можна скопіювати до вашого проєкту. |
| `json` | Структурований формат для інструментів — кожна імпортована теорема з полями `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Людиночитний підрахунок + список імен. |

### `--out` {#out}

Без `--out` результат виводиться в stdout. Із `--out <PATH>` він
записується на диск.

## Приклади {#examples}

### Імпорт файлу Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Автоматично імпортовано з вихідного коду coq: algebra.v
// Витягнуто оголошень: 3. Тіла доведень прийнято як
// `@axiom`; замініть їх доведенням Verum, щоб закрити
// кожне посилання.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: перекладіть наведене вище зовнішнє твердження */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: перекладіть наведене вище зовнішнє твердження */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: перекладіть наведене вище зовнішнє твердження */ true
    proof by axiom;
```

Після цього ви перекладаєте оригінальні твердження Coq (збережені у
коментарях) на предикати Verum і замінюєте `proof by axiom`
на тіло доведення тактиками Verum.

### Імпорт файлу Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr тепер містить одне оголошення Verum
# із тілом `@axiom` на кожну теорему Mathlib із прив'язкою до
# оригінальних номерів рядків.
```

### Вивід JSON для інструментарію {#json-output-for-tooling}

```bash
$ verum foreign-import --from lean4 src.lean --format json
{
  "schema_version": 1,
  "system": "lean4",
  "source": "src.lean",
  "count": 1,
  "theorems": [
    { "name": "add_comm", "kind": "theorem", "line": 1,
      "statement": "∀ a b : Nat, a + b = b + a",
      "framework_citation": "src.lean:1" }
  ]
}
```

### Стислий підсумковий вивід {#summary-output}

```bash
$ verum foreign-import --from coq algebra.v --format summary
Imported 3 declaration(s) from coq source `algebra.v`:

  By kind:
    axiom        1
    lemma        1
    theorem      1

  Names:
    algebra.v:1  add_comm
    algebra.v:4  succ_pos
    algebra.v:7  choice
```

## Контракт витягування для кожної системи {#per-system-extraction-contract}

Імпортери версії V0 витягують **твердження** (сигнатура + пропозиція);
тіла доведень приймаються як `@axiom`. Витягування на рівні тверджень
достатньо для наповнення корпусу Verum реєстром зовнішніх теорем;
повний переклад термів доведення є наступним етапом.

### Coq {#coq}

Розпізнає ключові слова верхнього рівня `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`. Твердження тягнеться від `:` після імені
до завершальної `.` (роздільника тверджень у Coq). Коментарі `(* ... *)`
вилучаються перед витягуванням.

### Lean 4 {#lean-4}

Розпізнає `theorem` / `lemma` / `axiom` / `def`. Твердження тягнеться
від `:` після імені до `:=` (роздільника доведення). Зупиняється на
кінці рядка, якщо `:=` відсутній (аксіоми). Однорядкові коментарі `-- ...`
вилучаються перед витягуванням.

### Mizar {#mizar}

Розпізнає `theorem` / `definition`. Твердження тягнеться до наступної
`;` (роздільника тверджень у Mizar). Однорядкові коментарі `:: ...`
вилучаються перед витягуванням.

### Isabelle/HOL {#isabelle-hol}

Розпізнає `theorem` / `lemma` / `axiomatization`. Твердження
триває до наступного ключового слова `proof` / `by` / `apply` (де починається
тіло доведення). Блокові коментарі `(* ... *)` вилучаються перед
витягуванням.

## Контракт валідації — `verum foreign-import` {#validation-contract}

| Правило | Помилка |
|---|---|
| `--from` не в канонічному списку / списку псевдонімів | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` не є `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Вихідний файл не існує | Помилка вводу/виводу виводиться у stderr, ненульовий код завершення. |

## Конверт відтворюваності {#reproducibility-envelope}

Атрибуція `@framework(<system>, "<source>:<line>")` зберігається
у конвеєрі аудиту Verum: `verum audit --framework-axioms` перелічує
кожну імпортовану теорему, згруповану за вихідною системою, тож рецензенти бачать,
які саме теореми Verum делегує якій зовнішній
фундаментальній системі. У поєднанні з генератором автостатей ваші опубліковані
артефакти посилаються на зовнішню систему як на повноцінну межу
довіри.

## Двонаправлена відтворюваність {#bidirectional-reproducibility}

Разом із `verum export` ця команда замикає
нейтральний щодо фундаменту цикл:

```text
   зовнішній код                  корпус Verum                    зовнішня ціль
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Тіло доведення з боку Verum
                                      │  (або збережено як @axiom)
```

Теорему, доведену у Verum, можна експортувати в Lean; теорему, доведену
в Lean, можна імпортувати у Verum і (пере)довести ядром Verum.
Розбіжність на будь-якому кроці означає помилку десь у ланцюжку —
**перевірка міжсистемної узгодженості** використовує тотожність туди-і-назад, щоб
виявляти помилки в ядрі будь-якої із систем.

## Використання в CI {#ci-usage}

```bash
# Щоденний імпорт Mathlib: підтягнути останню версію Mathlib, перегенерувати
# каркаси аксіом Verum, запустити `verum audit --framework-axioms`, щоб побачити
# різницю порівняно з учорашнім імпортом.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Пов'язані розділи {#cross-references}

- **[Верифікація → експорт доведень](/uk/docs/verification/proof-export)**
  — зворотний напрямок (Verum → зовнішні системи).
- **[Верифікація → аксіоми фреймворку](/uk/docs/verification/framework-axioms)**
  — що означає атрибуція `@framework(...)` і як її використовують
  інструменти аудиту.
- **[Генератор автостатей](/uk/docs/tooling/auto-paper)** — кожна
  імпортована теорема з'являється у згенерованій статті разом зі своєю
  атрибуцією вихідної системи.
- **[Верифікація → корпуси доведень](/uk/docs/verification/proof-corpora)**
  — домовленості на рівні корпусу (розташування файлів, атрибуція, гігієна).