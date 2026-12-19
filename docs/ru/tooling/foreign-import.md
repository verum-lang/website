---
sidebar_position: 16
title: Импорт из внешних систем
description: "Документация Verum: Импорт из внешних систем."
locale: "ru"
canonicalId: "tooling/foreign-import"
canonicalSha256: "f0fa73c56dc9f6be"
slug: "/ru/docs/tooling/foreign-import"
---

# `verum foreign-import` — чтение теорем Coq / Lean4 / Mizar / Isabelle {#verum-foreign-import-read-coq-lean4-mizar-isabelle-theorems}

`verum foreign-import` — это **операция, обратная кросс-форматному экспорту**.
Она считывает исходный файл Coq / Lean4 / Mizar / Isabelle и формирует
каркас `.vr` на Verum с одним объявлением с телом `@axiom` на каждую
импортированную теорему, снабжённым ссылкой на исходный код через
`@framework(<system>, "<source>:<line>")`.

Затем пользователь или LLM-тактика заполняют тело доказательства тактиками
Verum, либо оставляют `@axiom` и рассматривают внешнюю систему как
границу доверия. В любом случае **цепочка цитирования сохраняется**:
`verum audit --framework-axioms` выявляет каждую теорему в корпусе,
атрибутированную внешней системе.

## Ментальная модель {#mental-model}

Корпус на Verum и внешний корпус описывают одни и те же теоремы с
разных оснований математики. Импорт делает внешний корпус
**достижимым из исходного кода Verum**: файл Lean4 `Mathlib.Algebra.Group.Basic`
становится файлом `.vr` с одним каркасом теоремы Verum на каждую теорему
Lean, готовым (а) к доказательству тактикой Verum или (б) к принятию
через `@axiom` с сохранением Lean в качестве границы доверия.

## Подкоманда {#subcommand}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

### Тег системы `--from` {#from-system-tag}

Канонические имена и псевдонимы:

| Каноническое имя | Псевдонимы | Расширение исходников |
|---|---|---|
| `coq` | `rocq` | `.v` |
| `lean4` | `lean`, `mathlib`, `mathlib4` | `.lean` |
| `mizar` | `mml` | `.miz` |
| `isabelle` | `isabelle/hol`, `hol` | `.thy` |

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
// 3 declaration(s) extracted.  Proof bodies admitted as
// `@axiom`; replace with a Verum proof to discharge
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
    ensures /* TODO: translate the foreign statement above */ true
    proof by axiom;
```

После этого вы переводите исходные утверждения Coq (сохранённые в виде
комментариев) в пропозиции Verum и заменяете `proof by axiom`
на тело тактики Verum.

### Импорт файла Lean4 / Mathlib {#importing-a-lean4-mathlib-file}

```bash
$ verum foreign-import --from lean4 \
    Mathlib/Algebra/Group/Basic.lean \
    --out imports/algebra-group-basic.vr

# imports/algebra-group-basic.vr теперь содержит одно объявление Verum
# с телом `@axiom` на каждую теорему Mathlib с привязкой к исходным номерам строк.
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

Импортёры версии V0 извлекают **утверждения** (сигнатура + пропозиция);
тела доказательств принимаются через `@axiom`. Извлечения на уровне утверждений
достаточно для наполнения корпуса Verum перечнем внешних теорем;
полная трансляция термов доказательства является следующим этапом.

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

## Двусторонняя воспроизводимость {#bidirectional-reproducibility}

Вместе с `verum export` эта команда замыкает
независимый от фундаментальной теории цикл:

```text
   внешний исходник               корпус Verum                   внешняя цель
   (Coq / Lean4 /                                                (Coq / Lean4 /
    Mizar / Isabelle)                                             Dedukti / Metamath)
       │                              │                                │
       │  verum foreign-import        │  verum export                  │
       └────────────────────────────► │ ─────────────────────────────► │
                                      │
                                      │  Тело доказательства на стороне Verum
                                      │  (или сохранено как @axiom)
```

Теорему, доказанную в Verum, можно экспортировать в Lean; теорему, доказанную
в Lean, можно импортировать в Verum и (пере)доказать ядром Verum.
Расхождение на любом шаге указывает на ошибку где-то в цепочке —
**межсистемная проверка согласованности** использует это тождество прямого и обратного прохода для
выявления ошибок в ядре любой из систем.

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
  — обратное направление (Verum → внешняя система).
- **[Верификация → Аксиомы фреймворка](/ru/docs/verification/framework-axioms)**
  — что означает атрибуция `@framework(...)` и как её используют
  инструменты аудита.
- **[Автогенератор статей](/ru/docs/tooling/auto-paper)** — каждая
  импортированная теорема появляется в сгенерированной статье со своей
  ссылкой на исходную систему.
- **[Верификация → Корпуса доказательств](/ru/docs/verification/proof-corpora)**
  — соглашения уровня корпуса (структура файлов, атрибуция, гигиена).
