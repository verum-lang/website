---
sidebar_position: 3
title: eval
description: Алгебра термов call-by-push-value — основы для работы с эффектами и стратегиями вычислений.
status: regression-only
locale: "ru"
canonicalId: "stdlib/eval"
canonicalSha256: "37707d28933641dc"
slug: "/ru/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Алгебра термов для **Call-by-Push-Value** (CBPV) — объединяющего
формализма Леви, занимающего промежуточное положение между call-by-value
и call-by-name. Этот модуль представляет собой пользовательский интерфейс
к ядру анализа CBPV в [`verum_types.cbpv`](/ru/docs/architecture/crate-map);
Rust-крейт выполняет редукцию, а этот модуль на Verum предоставляет
синтаксическую алгебру.

Используйте этот модуль для:

- Изучения CBPV как исчисления.
- Трансляции между программами CBV и CBN.
- Построения промежуточных представлений (IR), требующих строгого
  обращения с отложенными (`thunk`) и форсированными (`force`) вычислениями.
- Верификации свойств трансляций, отслеживающих эффекты.

## Зачем нужен CBPV? {#why-cbpv}

CBPV разделяет синтаксис на **значения** (values) и **вычисления** (computations):

- **Значение** чисто, копируемо и стираемо. Функции, переменные,
  числовые литералы, отложенные вычисления (thunks) — всё это значения.
- **Вычисление** — потенциально эффектное действие. Оно **должно** быть
  упорядочено в последовательность, чтобы дать значение; его нельзя
  произвольно дублировать.

Такое разделение даёт эффектам и стратегиям вычислений чёткую модель.
И call-by-value, и call-by-name кодируются в CBPV:

- CBV = «каждый аргумент является вычислением `return V`».
- CBN = «каждый аргумент является значением `thunk (return V)`».

CBPV — предпочтительное промежуточное представление, когда важны
одновременно и ленивость, и строгость, поэтому компилятор Verum
использует его для анализа `pure`-функций, понижения поэтапного
метакода и верификации разделения `Async` / `IO`.

## Структура модуля {#module-shape}

| Файл | Содержимое |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, умные конструкторы, предикат сорта, предикат каноничности |

## Сорта {#kinds}

```verum
public type CbpvKind is Value | Computation;
```

Каждый терм CBPV имеет ровно один сорт (kind). Знание сорта терма
позволяет компилятору отвергать некорректные конструкции вроде прямого
форсирования вычисления или возврата отложенного вычисления как значения.

## Термы {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (C)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // C to x. C'     (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // C V            (C)
```

- `Var` — ссылка на переменную (**значение**).
- `Lam` — функциональная абстракция (**вычисление**). В отличие от
  обычного λ-исчисления, лямбда здесь является вычислением, а не
  значением, поскольку её применение выполняет тело.
- `Thunk` — приостановленное вычисление, хранимое как значение.
- `Return` — подъём значения в тривиальное вычисление.
- `SeqTo` — секвенирование: выполнить производителя, связать его
  возвращённое значение, продолжить телом.
- `Force` — запустить отложенное вычисление (`thunk`).
- `App` — применить функциональное вычисление к аргументу-значению.

## Умные конструкторы {#smart-constructors}

Используйте их вместо сырых конструкторов вариантов — они оборачивают
дочерние элементы в `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm
```

## Предикаты {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Возвращает синтаксический сорт терма `t`. Никогда не завершается ошибкой —
каждый корректно сформированный терм имеет единственный сорт.

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")),      CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Терм является **каноническим**, если находится в нормальной форме: `Var`,
`Lam`, `Thunk` или `Return(V)`, где `V` само канонично. Канонические термы —
это значения, которые наблюдатель может исследовать без дальнейшей
редукции.

```verum
assert(cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Правила редукции {#reduction-rules}

```
(λx. C) V                     ↦   C[x := V]                         (β)
force (thunk C)               ↦   C                                  (force/thunk)
(return V) to x. C            ↦   C[x := V]                         (bind)
```

Эти три правила полны для чистого CBPV. Эффекты расширяют их — реальная
реализация добавляет правила для `IO`, `State` и аналогичных конструкций;
приведённая выше чистая алгебра — это то, с чем работает проверка `pure`
в Verum.

## Подстановка и интерфейс редукции {#substitution-reduction-surface}

```verum
public fn cbpv_occurs_free(t: CbpvTerm, name: Text) -> Bool;
public fn cbpv_substitute(t: CbpvTerm, from: Text, to: CbpvTerm) -> CbpvTerm;

public type CbpvStep is
    | Stepped { next: CbpvTerm }
    | Normal  { term: CbpvTerm };

public fn cbpv_step(t: CbpvTerm) -> CbpvStep;
public fn cbpv_normalise(t: CbpvTerm, gas: Int) -> (CbpvTerm, Int);
public fn cbpv_alpha_eq(a: CbpvTerm, b: CbpvTerm) -> Bool;
```

- `cbpv_substitute` **избегает захвата переменных**: при спуске под
  связыватель, который мог бы захватить свободную переменную заменяющего
  терма, связыватель α-переименовывается в свежее имя.
- `cbpv_step` возвращает терм обратно в обеих ветвях
  (`Stepped` / `Normal`), поэтому итерация не требует `Clone` — АТД
  хранит дочерние элементы в `Heap<CbpvTerm>`, а владение передаётся
  через цикл.
- `cbpv_normalise(t, gas)` доводит малошаговый редуктор до неподвижной
  точки с жёстким бюджетом шагов. Возвращает `(final_term, steps_used)`;
  `steps_used < gas` означает достижение нормальной формы, а
  `steps_used == gas` означает исчерпание бюджета на незавершающейся
  редукции (например, `ω = thunk (force x)`).
- `cbpv_alpha_eq` сравнивает два терма с точностью до согласованного
  переименования связанных переменных через контексты переименования с
  отслеживанием глубины (подход уровня де Брёйна).

```verum
let prog   = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                      cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Разбор на примере — кодирование CBV и CBN {#worked-example-cbv-vs-cbn-encoding}

Рассмотрим выражение `(λx. x + x) (1 + 2)`.

### Кодирование CBV (аргумент — `return V`) {#cbv-encoding-argument-is-a-return-v}

```verum
// Исходное выражение: (λx. x + x) (1 + 2)
// CBV:                (1 + 2) to y. (λx. x + x) y

let arg = cbpv_return(/* 1 + 2 в закодированном виде */);
let fn_ = cbpv_lam("x", /* x + x */);

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_, cbpv_var("y")));
```

Аргумент **вычисляется первым**, затем связывается, затем передаётся в
функцию.

### Кодирование CBN (аргумент — `thunk (return V)`) {#cbn-encoding-argument-is-a-thunk-return-v}

```verum
// CBN: (λx. (force x) + (force x)) (thunk (return (1 + 2)))

let arg  = cbpv_thunk(cbpv_return(/* 1 + 2 */));
let fn_  = cbpv_lam(
    "x",
    /* cbpv_force(x) + cbpv_force(x) — использует x дважды, вычисляет повторно */
);

let program = cbpv_app(fn_, arg);
```

В CBN аргумент отложен; каждое использование `x` в теле функции заново
форсирует thunk — вычисление `1 + 2` выполняется дважды.

CBPV делает обе формы синтаксически явными. Компилятор может выбрать
любое из кодирований — или анализ может решить, какое из них быстрее для
конкретного вызова.

## Использование компилятором Verum {#use-by-the-verum-compiler}

Компилятор отображает пользовательские конструкции в CBPV для верификации:

- тело `pure fn` → чистое вычисление CBPV.
- тело `async fn` → вычисление CBPV с эффектами `IO`/`Async`.
- `@const expr` → вычисление CBPV, выполняемое на этапе компиляции.
- `fn*` yield в генераторе → `SeqTo` CBPV с возобновляемым связывателем.

Само отображение не экспонируется как пользовательский API — данный
модуль представляет собой *алгебру термов*, которую порождают эти
трансляции.

## Ограничения {#limitations}

Модуль намеренно минималистичен:

- Нет встроенного драйвера редукции — при необходимости используйте
  `cbpv_is_canonical` и сопоставление с образцом для пошагового
  вычисления.
- Нет правил выведения типов — модуль предназначен для этапа после
  проверки типов (сорта уже проверяются ядром на Rust).
- Отсутствует слой эффектов — Verum отслеживает побочные эффекты с
  помощью ВЫЧИСЛИТЕЛЬНЫХ СВОЙСТВ, выводимых из кода, а не через
  операторы CBPV и не через систему эффектов.

## Связь с `core.control` {#relationship-to-core-control}

Оба модуля предоставляют алгебры термов для исследований потока управления:

| Модуль | Исчисление |
|---|---|
| `core.control` | Ограниченные продолжения (shift/reset). |
| `core.eval` | Call-by-push-value (CBPV). |

Они **ортогональны** — каждый подходит для своего класса семантических
исследований. CBPV — каноническая основа для монадической семантики и
анализа эффектов; shift/reset — каноническая основа для выразительного
управления потоком (сопрограммы, поиск с возвратом, обработчики).

## См. также {#see-also}

- **[`stdlib/control`](/ru/docs/stdlib/control)** — ограниченные продолжения.
- **[Функции → модификаторы](/ru/docs/language/functions#function-modifiers)**
  — `pure` использует чистый фрагмент CBPV.
- **[Архитектура → конвейер компиляции](/ru/docs/architecture/compilation-pipeline)**
  — место CBPV на этапе понижения представления.
- Статья: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
