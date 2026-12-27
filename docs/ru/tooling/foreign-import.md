---
sidebar_position: 16
title: Импорт из внешних систем
description: "Документация Verum: Импорт из внешних систем."
locale: "ru"
canonicalId: "tooling/foreign-import"
canonicalSha256: "cccf185145a6061b"
slug: "/ru/docs/tooling/foreign-import"
---

# `verum foreign-import` — чтение теорем Coq / Lean 4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean-4-mizar-isabelle-theorems}

`verum foreign-import` считывает исходный файл Coq, Lean 4, Mizar или Isabelle
и формирует каркас объявления `.vr` на Verum для каждого извлечённого
утверждения, снабжая его ссылкой на исходный файл и строку через
`@framework(<tag>, "<source>:<line>")`.

Каркасы теорем, лемм и следствий (corollary) выводятся с заглушкой тела
`proof by axiom;`. Затем вы переводите каждое внешнее утверждение
(сохранённое в виде комментариев) в пропозицию Verum и заменяете
`proof by axiom;` на доказательство на Verum — либо оставляете объявление
допущенным и рассматриваете внешнюю систему как границу доверия. В любом
случае **цепочка цитирования сохраняется**: `verum audit --framework-axioms`
выявляет каждое объявление в корпусе, атрибутированное внешней системе.

## Быстрый старт {#quick-start}

Определите совместимую с C ABI структуру заголовка `@repr(C)` с беззнаковыми
полями фиксированной ширины (`UInt32`) и проверьте значения её размещения
непосредственно в Verum:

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

## Ментальная модель {#mental-model}

Корпус на Verum и внешний корпус описывают одни и те же теоремы с
разных оснований математики. Импорт делает перечень внешних теорем
**достижимым из исходного кода Verum**: файл Lean 4
`Mathlib.Algebra.Group.Basic` становится файлом `.vr` с одним каркасом
объявления Verum на каждую извлечённую теорему Lean, готовым (а) к
переводу и доказательству на Verum или (б) к сохранению как
атрибутированное внешней системе допущение с Lean в качестве явной границы
доверия.

## Подкоманда {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Тег системы `--from` {#from-system-tag}

Канонические имена, допустимые псевдонимы и выдаваемые теги `@framework`:

| Каноническое имя | Псевдонимы | Расширение исходников | Выдаваемый тег `@framework` |
|---|---|---|---|
| `coq` | `rocq` | `.v` | `coq` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` | `lean_mathlib4` |
| `mizar` | `mml` | `.miz` | `mizar_mml` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` | `isabelle_hol` |

Импортёр утверждений поставляется только для этих четырёх систем
(`verum foreign-import` не импортирует исходные файлы Agda, Dedukti или
Metamath).

### `--format` {#format}

| Формат | Вывод |
|---|---|
| `skeleton` (по умолчанию) | Полный исходник `.vr`, который можно скопировать в проект. |
| `json` | Структурированные данные для инструментов — каждая импортированная теорема с полями `name`, `kind`, `line`, `statement`, `framework_citation`. |
| `summary` | Человекочитаемое количество + список имён. |

### `--out` {#out}

Без `--out` вывод направляется в stdout. С `--out <PATH>` результат
записывается на диск.

## Примеры {#examples}

### Импорт файла Coq {#importing-a-coq-file}

```bash
$ cat algebra.v
Theorem add_comm : forall a b : nat, a + b = b + a.
Proof. admit. Qed.

Lemma succ_pos : forall n : nat, S n > 0.
Proof. admit. Qed.

Axiom choice : forall {A : Type}, (exists x : A, True) -> A.

$ verum foreign-import --from coq algebra.v
// Auto-imported from coq source: algebra.v
// 3 declaration(s) extracted. Translate each statement and
// replace `proof by axiom;` with a Verum proof to discharge
// each citation.

// imported from coq: algebra.v:1
//
//   forall a b : nat, a + b = b + a
@framework(coq, "algebra.v:1")
public theorem add_comm()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:4
//
//   forall n : nat, S n > 0
@framework(coq, "algebra.v:4")
public lemma succ_pos()
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;

// imported from coq: algebra.v:7
//
//   forall {A : Type}, (exists x : A, True) -> A
@framework(coq, "algebra.v:7")
public axiom choice()
    ensures /* TODO: translate the foreign statement above */ true;
```

:::warning{title="Редактирование импортированных объявлений axiom"}
В грамматике Verum (`axiom_decl`) объявление `axiom` завершается
непосредственно точкой с запятой `;` и **не** принимает конструкцию
`proof by` (тело доказательства принимают только объявления `theorem`,
`lemma` и `corollary`). Текущий генератор каркасов добавляет
`proof by axiom;` единообразно ко всем выводимым объявлениям — включая
каркасы `public axiom` — и упоминает `@axiom` в сгенерированном
комментарии заголовка (в Verum нет атрибута `@axiom`; `axiom` является
отдельным ключевым словом объявления). При компиляции импортированного
файла, содержащего записи `public axiom`, удалите завершающую конструкцию
`proof by axiom;`, чтобы каждое `axiom` заканчивалось точкой с запятой `;`.
:::

После этого вы переводите исходные утверждения Coq (сохранённые в виде
комментариев) в пропозиции Verum и заменяете `proof by axiom;` у теорем и
лемм на тело тактики Verum.

### Импорт файла Lean 4 / Mathlib {#importing-a-lean-4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr теперь содержит по одному каркасному
# объявлению Verum на каждый извлечённый элемент Mathlib, атрибутированному
# через @framework(lean_mathlib4, "<source>:<line>").
```

### Вывод JSON для инструментов {#json-output-for-tooling}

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

### Сводный вывод {#summary-output}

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

## Контракт извлечения по системам {#per-system-extraction-contract}

Импортёры извлекают **утверждения** (вид объявления, имя, путь области
видимости, строку исходного файла и дословный текст внешнего утверждения);
тела доказательств не транслируются и выводятся как заглушки
`proof by axiom;` (при этом элементы `Definition` / `def` отображаются в
непрозрачные каркасы `axiom`). Извлечение на уровне утверждений наполняет
корпус Verum перечнем внешних теорем; полная трансляция термов
доказательства не реализована.

### Coq {#coq}

Распознаёт ключевые слова верхнего уровня `Theorem` / `Lemma` / `Corollary` /
`Axiom` / `Definition`. Утверждение считывается от `:` после имени
до завершающей `.` (терминатора утверждения в Coq). Комментарии `(* ... *)`
удаляются перед извлечением.

### Lean 4 {#lean-4}

Распознаёт `theorem` / `lemma` / `axiom` / `def`. Утверждение считывается
от `:` после имени до `:=` (разделителя доказательства). Останавливается на
конце строки, если `:=` отсутствует (аксиомы). Строчные комментарии `-- ...`
удаляются перед извлечением.

### Mizar {#mizar}

Распознаёт `theorem` / `definition`. Утверждение считывается до следующей
`;` (терминатора утверждения в Mizar). Строчные комментарии `:: ...`
удаляются перед извлечением.

### Isabelle/HOL {#isabelle-hol}

Распознаёт `theorem` / `lemma` / `axiomatization`. Утверждение
продолжается до следующего ключевого слова `proof` / `by` / `apply` (где начинается
тело доказательства). Блочные комментарии `(* ... *)` удаляются перед
извлечением.

## Контракт валидации — `verum foreign-import` {#validation-contract}

| Правило | Ошибка |
|---|---|
| `--from` не входит в канонический список / псевдонимы | `--from must be one of coq / lean4 / mizar / isabelle (or aliases ...)` |
| `--format` не `skeleton`/`json`/`summary` | `--format must be 'skeleton', 'json', or 'summary'` |
| Исходный файл не существует | Ошибка ввода-вывода в stderr, ненулевой код возврата. |

## Конверт воспроизводимости {#reproducibility-envelope}

Атрибуция `@framework(<system>, "<source>:<line>")` сохраняется
вплоть до конвейера аудита Verum: `verum audit --framework-axioms` выводит
все импортированные теоремы, сгруппированные по исходной системе, чтобы рецензенты видели,
какие именно теоремы Verum делегирует какой внешней основе.
В сочетании с автогенератором статей ваши публикуемые
артефакты цитируют внешний источник как первоклассную границу
доверия.

## Связь с `verum export` {#relationship-to-verum-export}

`verum foreign-import` — это **однонаправленный рабочий процесс импорта
утверждений** из внешних файлов Coq, Lean 4, Mizar и Isabelle в каркасы
Verum `.vr`:

```text
   внешний исходник               корпус Verum                    нативная проверка Verum
   (Coq / Lean 4 /                (каркас .vr с                   (verum verify /
    Mizar / Isabelle)              атрибуцией @framework)          нативное воспроизведение)
       │                              │                                │
       │  verum foreign-import        │  перевод утверждения и замена  │
       └────────────────────────────► │  `proof by axiom;` ──────────► │
```

В настоящее время эта команда **не** образует двусторонний цикл обмена с
`verum export`. `verum export` включает `typed-ir` и `owl2-fs` и
**отклоняет** внешние целевые системы доказательств (`coq`, `lean`, `dedukti`,
`agda` и `metamath`) ещё до создания выходных файлов, поскольку точная
трансляция доказательств с сохранением утверждений для этих целей пока не
реализована. Границы экспорта описаны в разделе
**[Верификация → Экспорт доказательств](/ru/docs/verification/proof-export)**,
а повторная нативная проверка переведённых доказательств в Verum — в разделе
**[Нативное воспроизведение доказательств](/ru/docs/tooling/native-proof-replay)**.

## Использование в CI {#ci-usage}

```bash
# Ежедневный импорт Mathlib: загрузить последний Mathlib, перегенерировать каркасы
# аксиом Verum, запустить `verum audit --framework-axioms`, чтобы увидеть
# дельту относительно вчерашнего импорта.
git -C deps/mathlib pull
verum foreign-import --from lean4 deps/mathlib/Mathlib/Algebra/Group/Basic.lean \
    --out imports/mathlib-algebra-group-basic.vr
verum audit --framework-axioms --format json > today.json
diff yesterday.json today.json
```

## Перекрёстные ссылки {#cross-references}

- **[Верификация → Экспорт доказательств](/ru/docs/verification/proof-export)**
  — текущие границы экспорта (`verum export` включает `typed-ir` и
  `owl2-fs` и отклоняет внешние цели доказательств `coq`, `lean`, `dedukti`,
  `agda` и `metamath` перед записью файлов).
- **[Верификация → Аксиомы фреймворка](/ru/docs/verification/framework-axioms)**
  — что означает атрибуция `@framework(...)` и как её используют
  инструменты аудита.
- **[Автогенератор статей](/ru/docs/tooling/auto-paper)** — каждая
  импортированная теорема появляется в сгенерированной статье со своей
  ссылкой на исходную систему.
- **[Верификация → Корпуса доказательств](/ru/docs/verification/proof-corpora)**
  — соглашения уровня корпуса (структура файлов, атрибуция, гигиена).
