---
sidebar_position: 3
title: eval
description: Алгебра термов call-by-push-value — основы для работы с вычислительными свойствами и стратегиями вычислений.
status: partial
status_detail: "Тесты соответствия в интерпретаторе в core-tests/eval/cbpv покрывают алгебру CbpvTerm, классификацию родов, предикат канонического значения, подстановку с предотвращением захвата, малошаговую редукцию, нормализацию с бюджетом шагов и альфа-эквивалентность. Паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/eval"
canonicalSha256: "bdf2b62c9f8fcfb1"
slug: "/ru/docs/stdlib/eval"
---

# `core.eval` — Call-by-Push-Value {#core-eval-call-by-push-value}

Алгебра термов и малошаговый редуктор для **Call-by-Push-Value** (CBPV) — объединяющего формализма Леви, занимающего промежуточное положение между call-by-value и call-by-name. Этот модуль представляет собой пользовательское отражение ядра анализа CBPV в [`verum_types::cbpv`](/ru/docs/architecture/crate-map), поставляя синтаксическую алгебру, классификацию синтаксических категорий, подстановку с предотвращением захвата, малошаговую редукцию, нормализацию с бюджетом шагов и α-эквивалентность на чистом Verum.

Используйте этот модуль для:

- Изучения CBPV как исчисления.
- Трансляции между программами CBV и CBN.
- Построения промежуточных представлений (IR), требующих строгого обращения с отложенными (`thunk`) и форсированными (`force`) вычислениями.
- Верификации свойств трансляций стратегий вычисления.

## Зачем нужен CBPV? {#why-cbpv}

CBPV разделяет синтаксис на **значения** (values) и **вычисления** (computations):

- **Значение** чисто, копируемо и стираемо — это переменные, лямбды и отложенные вычисления (thunks).
- **Вычисление** — потенциально эффектное действие. Оно **должно** быть упорядочено в последовательность, чтобы дать значение; его нельзя произвольно дублировать.

Такое разделение даёт стратегиям вычислений чёткую модель. И call-by-value, и call-by-name кодируются в CBPV:

- CBV = сначала вычислить аргументы через `SeqTo`, затем передать значения.
- CBN = отложить аргументы как значения `thunk (return V)` и форсировать их (`force`) в каждой точке использования.

CBPV — предпочтительное промежуточное представление при совместном рассуждении о ленивости и строгости, поэтому компилятор Verum использует его для анализа `pure`-функций, понижения поэтапного метакода и проверки разделения `Async` / `IO`.

## Выбор модели вычислений {#choosing-an-evaluation-model}

| Модель | Представление в `core.eval.cbpv` | Типичное применение |
|---|---|---|
| **Call-by-value (CBV)** | Упорядочивание аргументов через `SeqTo`, затем передача термов `CbpvKind.Value` | Семантика энергичных вычислений и строгое понижение IR |
| **Call-by-name (CBN)** | Приостановка аргументов через `Thunk(Return(V))` и `Force` в каждой точке использования | Семантика ленивых вычислений и доказательства нестрогих трансляций |
| **Call-by-push-value (CBPV)** | Явное разделение `CbpvKind.Value` и `CbpvKind.Computation` | Унифицированный анализ смешения строгости и ленивости, чистоты и поэтапного выполнения |
| **Ограниченные продолжения** | [`core.control.continuation`](./control.md) (`shift` / `reset`) | Моделирование обработчиков эффектов и исчислений потока управления высшего порядка |

## Структура модуля {#module-shape}

| Файл | Содержимое |
|---|---|
| `cbpv.vr` | `CbpvKind`, `CbpvTerm`, `CbpvStep`, умные конструкторы, `cbpv_kind_of`, `cbpv_is_canonical`, `cbpv_occurs_free`, `cbpv_substitute`, `cbpv_step`, `cbpv_normalise`, `cbpv_alpha_eq` |

## Быстрый старт {#quick-start}

```verum
mount core.eval.cbpv.{
    CbpvKind, cbpv_force, cbpv_kind_of, cbpv_normalise,
    cbpv_return, cbpv_seq_to, cbpv_thunk, cbpv_var, cbpv_alpha_eq,
};

fn main() {
    // 1. force (thunk (return x)) редуцируется за один шаг в return x
    let probe = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    assert(cbpv_kind_of(probe) is CbpvKind.Computation);

    let term = cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))));
    let (nf, steps) = cbpv_normalise(term, 16);
    assert_eq(steps, 1);
    assert(cbpv_alpha_eq(nf, cbpv_return(cbpv_var("x"))));

    // 2. Последовательное связывание: (return v) to y. return y -> return v
    let seq = cbpv_seq_to(cbpv_return(cbpv_var("v")), "y", cbpv_return(cbpv_var("y")));
    let (seq_nf, seq_steps) = cbpv_normalise(seq, 16);
    assert_eq(seq_steps, 1);
    assert(cbpv_alpha_eq(seq_nf, cbpv_return(cbpv_var("v"))));
    print("eval quick start ok\n");
}
```

## Сорта {#kinds}

```verum
public type CbpvKind is
    | Value
    | Computation;
```

Каждый терм CBPV имеет единственную синтаксическую категорию (`CbpvKind.Value` или `CbpvKind.Computation`). `CbpvKind` реализует `PartialEq`, `Eq`, `Display` и `Debug`.

## Термы {#terms}

```verum
public type CbpvTerm is
    | Var    { name: Text }                                   // x              (V)
    | Lam    { param: Text, body: Heap<CbpvTerm> }            // λx. body       (V)
    | Thunk  { inner: Heap<CbpvTerm> }                        // thunk C        (V)
    | Return { value: Heap<CbpvTerm> }                        // return V       (C)
    | SeqTo  { producer: Heap<CbpvTerm>, binder: Text,
               body: Heap<CbpvTerm> }                         // V to x. C      (C)
    | Force  { value: Heap<CbpvTerm> }                        // force V        (C)
    | App    { func: Heap<CbpvTerm>, arg: Heap<CbpvTerm> };   // V₁ V₂          (C)
```

В едином кодировании `core.eval.cbpv` обе синтаксические категории разделяют один АТД, классифицируемый функцией `cbpv_kind_of`:

- `Var` — ссылка на переменную (**значение**).
- `Lam` — лямбда-**значение**, телом которого является вычисление.
- `Thunk` — приостановленное вычисление, упакованное как **значение**.
- `Return` — подъём значения в тривиальное **вычисление**.
- `SeqTo` — секвенирующее **вычисление**: выполнить производителя, связать его возвращённое значение с `binder`, продолжить телом `body`.
- `Force` — **вычисление**, запускающее отложенное вычисление (`thunk`).
- `App` — **вычисление**, применяющее функциональный терм к аргументу-значению.

`CbpvTerm` реализует `PartialEq`, `Eq`, `Display` и `Debug`. `PartialEq` / `Eq` проверяют синтаксическое равенство; для α-эквивалентности используйте `cbpv_alpha_eq`.

## Умные конструкторы {#smart-constructors}

Используйте их вместо сырых конструкторов вариантов — они оборачивают дочерние элементы в `Heap<T>`:

```verum
public fn cbpv_var(name: Text) -> CbpvTerm;
public fn cbpv_lam(param: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_thunk(c: CbpvTerm) -> CbpvTerm;
public fn cbpv_return(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_seq_to(producer: CbpvTerm, binder: Text, body: CbpvTerm) -> CbpvTerm;
public fn cbpv_force(v: CbpvTerm) -> CbpvTerm;
public fn cbpv_app(f: CbpvTerm, x: CbpvTerm) -> CbpvTerm;
```

## Предикаты {#predicates}

### `cbpv_kind_of(t: CbpvTerm) -> CbpvKind` {#cbpvkindof-t-cbpvterm-cbpvkind}

Возвращает синтаксическую категорию терма `t`. Никогда не завершается ошибкой — каждый корректно сформированный терм имеет единственный сорт (`Var`, `Lam`, `Thunk` → `CbpvKind.Value`; `Return`, `SeqTo`, `Force`, `App` → `CbpvKind.Computation`).

```verum
assert_eq(cbpv_kind_of(cbpv_var("x")), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_lam("x", cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_thunk(cbpv_return(cbpv_var("x")))), CbpvKind.Value);
assert_eq(cbpv_kind_of(cbpv_return(cbpv_var("x"))), CbpvKind.Computation);
```

### `cbpv_is_canonical(t: CbpvTerm) -> Bool` {#cbpviscanonical-t-cbpvterm-bool}

Возвращает `true`, если `t` является **каноническим значением** — конкретно `Lam` или `Thunk` (не неинстанцированной `Var` и не узлом вычисления вроде `Return`, `SeqTo`, `Force` или `App`).

```verum
assert(!cbpv_is_canonical(cbpv_var("x")));
assert(cbpv_is_canonical(cbpv_lam("x", cbpv_return(cbpv_var("x")))));
assert(cbpv_is_canonical(cbpv_thunk(cbpv_return(cbpv_var("x")))));
assert(!cbpv_is_canonical(cbpv_force(cbpv_thunk(cbpv_return(cbpv_var("x"))))));
```

## Правила редукции {#reduction-rules}

```
force (thunk C)               ↦   C                                  (force-thunk)
(return V) to x. C            ↦   C[x := V]                          (sequence-bind)
(λx. C) V                     ↦   C[x := V]                          (β)
```

Эти три правила полны для чистого CBPV. Функция `cbpv_step` применяет их на верхнем уровне и под конгруэнциями (под `Force`, под производителем `SeqTo`, под операндами `App` и под `Return`).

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

`CbpvStep` реализует `PartialEq`, `Eq`, `Display` и `Debug`.

- `cbpv_occurs_free` проверяет, входит ли `name` свободно в `t` (не связано объемлющим `Lam.param` или `SeqTo.binder`).
- `cbpv_substitute` **избегает захвата переменных**: при спуске под связыватель, который захватил бы свободную переменную заменяющего терма, связыватель α-переименовывается в свежее имя.
- `cbpv_step` возвращает терм обратно в обеих ветвях (`Stepped` / `Normal`), поэтому итерация не требует клонирования — АТД хранит дочерние элементы в `Heap<CbpvTerm>`, а владение передаётся через цикл.
- `cbpv_normalise(t, gas)` доводит малошаговый редуктор до неподвижной точки с жёстким бюджетом шагов. Возвращает `(final_term, steps_used)`; `steps_used < gas` означает достижение нормальной формы, а `steps_used == gas` означает исчерпание бюджета на незавершающейся редукции (например, `ω = thunk (force x)`).
- `cbpv_alpha_eq` сравнивает два терма с точностью до согласованного переименования связанных переменных с использованием параллельного стека областей видимости.

```verum
let prog = cbpv_app(cbpv_lam("x", cbpv_return(cbpv_var("x"))),
                    cbpv_var("y"));
let (norm, steps) = cbpv_normalise(prog, 100);
// norm ≡ return y; steps == 1.
```

## Разбор на примере — кодирование CBV и CBN {#worked-example-cbv-vs-cbn-encoding}

Рассмотрим применение функции `f` к вычислению-аргументу `arg`.

### Кодирование CBV (сначала вычислить `arg` через `SeqTo`) {#cbv-encoding-evaluate-arg-first-via-seqto}

```verum
// CBV: (return arg_val) to y. (λx. return x) y
let arg = cbpv_return(cbpv_var("arg_val"));
let fn_val = cbpv_lam("x", cbpv_return(cbpv_var("x")));

let program = cbpv_seq_to(arg, "y", cbpv_app(fn_val, cbpv_var("y")));
```

Производитель аргумента выполняется **первым**, связывает своё возвращённое значение с `y`, а затем передаёт `y` в `fn_val`.

### Кодирование CBN (отложить `arg` в виде `Thunk`) {#cbn-encoding-suspend-arg-as-a-thunk}

```verum
// CBN: (λx. force x) (thunk (return arg_val))
let arg = cbpv_thunk(cbpv_return(cbpv_var("arg_val")));
let fn_val = cbpv_lam("x", cbpv_force(cbpv_var("x")));

let program = cbpv_app(fn_val, arg);
```

В CBN аргумент откладывается в виде thunk; каждое применение `cbpv_force` к `x` внутри тела функции снова запускает отложенное вычисление.

CBPV делает обе формы синтаксически явными, чтобы анализы могли единообразно исследовать и преобразовывать строгое и ленивое вычисление.

## Использование компилятором Verum {#use-by-the-verum-compiler}

Компилятор отображает пользовательские конструкции в CBPV в модуле `verum_types::cbpv` для анализа порядка вычислений:

- тело `pure fn` → чистое вычисление CBPV.
- тело `async fn` → вычисление CBPV с вычислительными свойствами `IO`/`Async`.
- выражения `@const` → вычисления CBPV, выполняемые на этапе компиляции.
- операции `yield` в генераторе `fn*` → `SeqTo` CBPV с возобновляемым связывателем.

Внутреннее понижение компилятора не экспонируется как пользовательский API — данный модуль предоставляет соответствующую пользовательскую алгебру термов и редуктор.

## Ограничения {#limitations}

Модуль намеренно сфокусирован:

- Нет статического проверщика суждений о сортах и типах — `cbpv_kind_of` классифицирует отдельные узлы, тогда как полная проверка сортов и типов живёт в `verum_types::cbpv`.
- Нет слоя алгебраических эффектов — Verum отслеживает побочные действия с помощью **вычислительных свойств**, выводимых из кода, а не через операторы эффектов CBPV и не через систему алгебраических эффектов.

## Связь с `core.control` {#relationship-to-core-control}

Оба модуля предоставляют алгебры термов и малошаговые редукторы для исследований потока управления и стратегий вычислений:

| Модуль | Исчисление |
|---|---|
| `core.control` | Ограниченные продолжения (`shift`/`reset`). |
| `core.eval` | Call-by-push-value (CBPV). |

Они **ортогональны** — каждый подходит для своего класса семантических исследований. CBPV — каноническая основа для монадической семантики и анализа порядка вычислений; `shift`/`reset` — каноническая основа для выразительного ограниченного управления (сопрограммы, поиск с возвратом, обработчики).

## Статус {#status}

| Файл | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `mod.vr` | **partial** | — (зонтичные реэкспорты) |
| `cbpv.vr` | **partial** | [core-tests/eval/cbpv](https://github.com/verum-lang/verum/tree/main/core-tests/eval/cbpv) |

## См. также {#see-also}

- **[`stdlib/control`](/ru/docs/stdlib/control)** — ограниченные продолжения.
- **[Функции → модификаторы](/ru/docs/language/functions#function-modifiers)** — `pure` использует чистый фрагмент CBPV.
- **[Архитектура → конвейер компиляции](/ru/docs/architecture/compilation-pipeline)** — место CBPV на этапе понижения представления.
- Статья: *Call-by-Push-Value: A Subsuming Paradigm* (Paul Blain Levy, 2003).
