---
sidebar_position: 16
title: Імпорт із зовнішніх систем
description: "Документація Verum: імпорт із зовнішніх систем."
locale: "uk"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/uk/docs/tooling/foreign-import"
---

# `verum foreign-import` — читання теорем із Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` зчитує вихідний файл Coq, Lean 4, Mizar або
Isabelle та генерує каркас оголошення Verum `.vr` для кожного
витягнутого твердження, прив'язаний до початкового вихідного файлу й
рядка через `@framework(<tag>, "<source>:<line>")`.

Каркаси теорем, лем і наслідків генеруються із заглушкою тіла
`proof by axiom;`. Після цього ви перекладаєте кожне зовнішнє
твердження (збережене у вигляді коментарів) на предикат Verum і
замінюєте `proof by axiom;` доведенням Verum — або залишаєте
оголошення прийнятим без доведення та розглядаєте зовнішню систему як
межу довіри. У будь-якому разі **ланцюжок цитування зберігається**:
`verum audit --framework-axioms` виявляє кожне оголошення в корпусі з
посиланням на зовнішню систему.

## Швидкий старт {#quick-start}

Визначте сумісну з C-ABI структуру заголовка `@repr(C)` із беззнаковими
полями фіксованої ширини (`UInt32`) та перевірте значення її компонування
безпосередньо у Verum:

```verum
@repr(C)
type CHeader is {
    magic: UInt32,
    length: UInt32,
};

fn is_valid_header(h: &CHeader) -> Bool {
    h.magic == 0x56455255_u32 && h.length > 0_u32
}

fn main() {
    let hdr = CHeader { magic: 0x56455255_u32, length: 64_u32 };
    assert(is_valid_header(&hdr));
    print(f"foreign-import ok: len={hdr.length}");
}
```

## Ментальна модель {#mental-model}

Корпус Verum та зовнішній корпус описують ті самі теореми з різних
фундаментальних позицій. Імпорт робить реєстр зовнішніх теорем
**доступним із вихідного коду Verum**: файл Lean 4
`Mathlib.Algebra.Group.Basic` перетворюється на файл `.vr` з одним
каркасом оголошення Verum на кожну витягнуту теорему Lean, готовим для
(а) перекладу й доведення доведенням Verum або (б) збереження як
прийнятого твердження з прив'язкою до зовнішньої системи та Lean як явною
межею довіри.

## Підкоманда {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Тег системи `--from` {#from-system-tag}

Канонічні назви, прийнятні псевдоніми та генеровані теги `@framework`:

| Канонічна назва | Псевдоніми | Розширення вихідного файлу | Генерований тег `@framework` |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Лише ці чотири системи мають імпортер тверджень (`verum foreign-import`
не імпортує вихідні файли Agda, Dedukti або Metamath).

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
// Витягнуто оголошень: 3. Перекладіть кожне твердження й замініть
// `proof by axiom;` доведенням Verum, щоб закрити кожне
// посилання.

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
    ensures /* TODO: перекладіть наведене вище зовнішнє твердження */ true;
```

:::warning{title="Редагування імпортованих оголошень axiom"}
У граматиці Verum (`axiom_decl`) оголошення `axiom` завершується
безпосередньо крапкою з комою `;` і **не** приймає конструкції `proof by`
(тіло доведення приймають лише оголошення `theorem`, `lemma` та `corollary`).
Поточний генератор каркасів додає `proof by axiom;` однаково до всіх
згенерованих оголошень — включно з каркасами `public axiom` — і посилається на
`@axiom` у згенерованому заголовковому коментарі (у Verum немає атрибута
`@axiom`; `axiom` є простим ключовим словом оголошення). Під час компіляції
імпортованого файлу, який містить записи `public axiom`, видаліть
кінцеву конструкцію `proof by axiom;`, щоб кожне `axiom` закінчувалося на `;`.
:::

Після цього ви перекладаєте оригінальні твердження Coq (збережені у
коментарях) на предикати Verum і замінюєте `proof by axiom;` у
теоремах і лемах на тіло доведення тактиками Verum.

### Імпорт файлу Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr тепер містить одне каркасне
# оголошення Verum на кожен витягнутий елемент Mathlib із прив'язкою через
# @framework(lean_mathlib4, "<source>:<line>").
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

Імпортери витягують **твердження** (вид оголошення, ім'я, шлях
області видимості, рядок вихідного коду й дослівний текст зовнішнього
твердження); тіла доведень не перекладаються й генеруються як заглушки
`proof by axiom;` (причому елементи `Definition` / `def` відображаються
у непрозорі каркаси `axiom`). Витягування на рівні тверджень наповнює
корпус Verum реєстром зовнішніх теорем; повний переклад термів доведення
не реалізований.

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

## Зв'язок із `verum export` {#relationship-to-verum-export}

`verum foreign-import` — це **односторонній процес імпорту тверджень** із
зовнішніх файлів Coq, Lean 4, Mizar та Isabelle у каркаси `.vr` мови
Verum:

```text
   зовнішній код                  корпус Verum                     нативна перевірка Verum
   (Coq / Lean 4 /                (каркас .vr з атрибуцією         (verum verify /
    Mizar / Isabelle)              @framework)                     нативне відтворення доведень)
       │                              │                                │
       │  verum foreign-import        │  перекладіть твердження та     │
       └────────────────────────────► │  замініть `proof by axiom;` ─► │
```

Наразі він **не** утворює двонаправленого циклу туди-і-назад із
`verum export`. Команда `verum export` вмикає `typed-ir` і `owl2-fs` та
**відхиляє** зовнішні цілі доведень (`coq`, `lean`, `dedukti`, `agda` та
`metamath`) ще до створення вихідних файлів, оскільки точний переклад
доведень зі збереженням тверджень до цих цілей ще не реалізований. Див.
**[Верифікація → експорт доведень](/uk/docs/verification/proof-export)**
щодо меж експорту та
**[Нативне відтворення доведень](/uk/docs/tooling/native-proof-replay)**
щодо повторної нативної перевірки перекладених доведень у Verum.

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
  — поточні межі експорту (`verum export` вмикає `typed-ir` і `owl2-fs`
  та відхиляє зовнішні цілі доведень `coq`, `lean`, `dedukti`, `agda` і
  `metamath` перед записом).
- **[Верифікація → аксіоми фреймворку](/uk/docs/verification/framework-axioms)**
  — що означає атрибуція `@framework(...)` і як її використовують
  інструменти аудиту.
- **[Генератор автостатей](/uk/docs/tooling/auto-paper)** — кожна
  імпортована теорема з'являється у згенерованій статті разом зі своєю
  атрибуцією вихідної системи.
- **[Верифікація → корпуси доведень](/uk/docs/verification/proof-corpora)**
  — домовленості на рівні корпусу (розташування файлів, атрибуція, гігієна).