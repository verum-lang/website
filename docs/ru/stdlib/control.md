---
sidebar_position: 4
title: control
description: "Ограниченные продолжения — алгебра термов shift / reset."
status: partial
status_detail: "Тесты соответствия в интерпретаторе в core-tests/control/continuation покрывают построение CcTerm, анализ свободных переменных, подстановку с предотвращением захвата, малошаговую редукцию, нормализацию с бюджетом шагов и альфа-эквивалентность. Обобщённый подъём shift через контекст вычисления и паритет нативного AOT отслеживаются отдельно."
locale: "ru"
canonicalId: "stdlib/control"
canonicalSha256: "48a9c6456d5ee581"
slug: "/ru/docs/stdlib/control"
---

# `core.control` — Ограниченные продолжения {#core-control-delimited-continuations}

Алгебра термов и малошаговый редуктор для **ограниченных продолжений** с помощью `shift` и `reset`.

Модуль предоставляет исчисление продолжений в виде структуры данных вместе с анализом свободных переменных, подстановкой с предотвращением захвата, малошаговой редукцией, нормализацией с бюджетом шагов и α-эквивалентностью. Собственные примитивы параллелизма Verum — `async fn`, функции-генераторы (`fn*`) и лестница ошибок `Result` — не используют продолжения первого класса; они компилируются напрямую. Этот модуль даёт вам возможность **моделировать**, **доказывать свойства** или **переносить** код с языков, где применяются `shift`/`reset`: обработчики эффектов OCaml, ограниченное `call/cc` в Scheme, ограниченные промпты (delimited prompts) в Racket, вычислительные выражения F\# и системы алгебраических эффектов.

Используйте этот модуль, когда вам нужно:

- Изучать операционную семантику исчисления ограниченных продолжений.
- Транслировать программу с обработчиками эффектов в код Verum без использования `shift`/`reset` во время выполнения.
- Верифицировать свойства программ с потоком управления высшего порядка.

## Выбор механизма управления потоком {#choosing-a-control-flow-mechanism}

| Задача | Что использовать | Почему |
|---|---|---|
| Восстановимые ошибки и ранний возврат | `Result<T, E>` + `?` ([`core.base`](./base.md)) | Компилируется напрямую без выделения продолжений |
| Кооперативная конкурентность и структурированная отмена | `async fn` + `Nursery` ([`core.async`](./async.md)) | Понижение в конечный автомат, интегрированное с исполнителем |
| Ленивые потоки с запросом элементов (pull) и сопрограммы | Функции-генераторы (`fn*`) + `Iterator` | Прямое понижение в конечный автомат без захвата в куче |
| Моделирование, доказательство свойств или трансляция исчислений `shift` / `reset` | `core.control.continuation` | AST `CcTerm` на чистом Verum, подстановка с предотвращением захвата и малошаговый редуктор с бюджетом шагов |

## Структура модуля {#module-shape}

| Файл | Содержимое |
|---|---|
| `continuation.vr` | `CcTerm`, `CcStep`, умные конструкторы, `cc_is_value`, `cc_occurs_free`, `cc_substitute`, `cc_step`, `cc_normalise`, `cc_alpha_eq` |

Модуль `core.control.continuation` является отражением на уровне исходного кода аналитического ядра компилятора `verum_types::continuation_calculus`, поставляя как алгебру термов, так и исполняемый малошаговый редуктор на чистом Verum.

## Быстрый старт {#quick-start}

```verum
mount core.control.continuation.{
    cc_app, cc_const, cc_lam, cc_var, cc_reset, cc_shift,
    cc_normalise, cc_alpha_eq,
};

fn main() {
    // 1. Редукция β-редекса внутри reset: reset ((λx. x) "ok") -> "ok"
    let id = cc_lam("x", cc_var("x"));
    let beta_term = cc_reset(cc_app(id, cc_const("ok")));
    let (nf, steps) = cc_normalise(beta_term, 16);
    assert(steps >= 1);
    assert(cc_alpha_eq(nf, cc_const("ok")));

    // 2. Однократный захват shift: reset (shift k. k "yielded") -> "yielded"
    let shift_term = cc_reset(cc_shift("k", cc_app(cc_var("k"), cc_const("yielded"))));
    let (shifted, _) = cc_normalise(shift_term, 32);
    assert(cc_alpha_eq(shifted, cc_const("yielded")));
    print("control quick start ok\n");
}
```

## Термы {#terms}

```verum
public type CcTerm is
    | Const { payload: Text }                                       // атомарное значение
    | Var   { name: Text }                                          // x
    | Lam   { param: Text, body: Heap<CcTerm> }                     // λx. body
    | App   { func: Heap<CcTerm>, arg: Heap<CcTerm> }               // f arg
    | Reset { inner: Heap<CcTerm> }                                 // reset M
    | Shift { binder: Text, body: Heap<CcTerm> };                   // shift k. M
```

- `Const` — атомарное значение. Поле `Text` является произвольной меткой; исчисление полиморфно по области значений.
- `Var`, `Lam`, `App` — обычное ядро λ-исчисления.
- `Reset` — **разделитель**. Вычисление `reset M` полностью вычисляет `M`, и любой `shift` внутри `M` захватывает контекст вплоть до этой границы.
- `Shift` — **захват продолжения**. Внутри `reset` конструкция `shift k. M` захватывает окружающее вычисление как `k` (значение-продолжение) и вычисляет `M` со связанным `k`.

`CcTerm` реализует `PartialEq`, `Eq`, `Display` и `Debug`. `PartialEq` / `Eq` проверяют синтаксическое равенство (`λx. x` и `λy. y` оказываются неравны); для α-эквивалентности используйте `cc_alpha_eq`.

### Форма полей {#field-shape}

Потомки `Lam`, `App`, `Reset` и `Shift` хранятся в `Heap<T>`, потому что `CcTerm` рекурсивен. Косвенная адресация в куче обеспечивает представление с известным размером для неограниченного синтаксического дерева.

## Умные конструкторы {#smart-constructors}

```verum
public fn cc_const(payload: Text) -> CcTerm;                 // атомарная константа
public fn cc_var(name: Text) -> CcTerm;                      // свободная переменная
public fn cc_lam(param: Text, body: CcTerm) -> CcTerm;       // λ-абстракция
public fn cc_app(f: CcTerm, x: CcTerm) -> CcTerm;            // применение
public fn cc_reset(m: CcTerm) -> CcTerm;                     // reset M
public fn cc_shift(binder: Text, body: CcTerm) -> CcTerm;    // shift k. M
```

Используйте умные конструкторы вместо сырых литералов вариантов: все поля вариантов `CcTerm` являются приватными для модуля `core.control.continuation`, а умные конструкторы берут на себя оборачивание в `Heap<T>`.

## Предикаты {#predicates}

### `cc_is_value(t: CcTerm) -> Bool` {#ccisvalue-t-ccterm-bool}

Терм является **значением**, если он не может далее редуцироваться сам по себе. В этом исчислении значениями являются только `Const` и `Lam`. Переменные, применения, `reset` и `shift` значениями не являются.

```verum
assert(cc_is_value(cc_const("42")));
assert(cc_is_value(cc_lam("x", cc_var("x"))));
assert(!cc_is_value(cc_app(cc_lam("x", cc_var("x")), cc_const("y"))));
```

### `cc_occurs_free(t: CcTerm, name: Text) -> Bool` {#ccoccursfree-t-ccterm-name-text-bool}

Возвращает `true`, если `name` входит в `t` свободно — то есть не связано объемлющим `Lam` или `Shift` с тем же именем. Используется внутри подстановки с предотвращением захвата, чтобы определить, когда требуется α-переименование.

```verum
assert(cc_occurs_free(cc_var("x"), "x"));
assert(!cc_occurs_free(cc_lam("x", cc_var("x")), "x"));
assert(!cc_occurs_free(cc_shift("k", cc_var("k")), "k"));
```

## Подстановка с предотвращением захвата {#capture-avoiding-substitution}

### `cc_substitute(t: CcTerm, from: Text, to: CcTerm) -> CcTerm` {#ccsubstitute-t-ccterm-from-text-to-ccterm-ccterm}

Подставляет `to` вместо каждого **свободного** вхождения переменной с именем `from` в `t`. Учитывает области видимости связывателей — пропускает затенённые подтермы под `Lam` или `Shift`, которые пересвязывают `from`, и α-переименовывает любой связыватель, который захватил бы свободную переменную из `to`.

```verum
let e = cc_lam("y", cc_app(cc_var("x"), cc_var("y")));
// e = λy. x y
let e_sub = cc_substitute(e, "x", cc_const("hello"));
// e_sub = λy. "hello" y
```

## Правила редукции {#reduction-rules}

Операционная семантика `shift`/`reset` из трёх правил:

```
(λx. M) N                  ↦ M[x := N]                      (β)
reset V                    ↦ V                              (если V — значение)
reset (E[shift k. M])      ↦ reset (M[k := λx. reset E[x]]) (shift-capture)
```

**β-редукция** — обычное применение функции.

**reset-value** гласит: как только ограниченное подвычисление достигает значения, разделитель снимается.

**shift-capture** — отличительное правило. `E` — это контекст вычисления, то есть всё, что находится строго снаружи `shift`, но внутри `reset`. Захваченное продолжение равно `λx. reset E[x]`: функция, которая при вызове с `x` подставляет `x` обратно в отверстие в `E` и сбрасывает результирующее вычисление с помощью `reset`, чтобы любой дальнейший `shift` внутри `E[x]` связывался с *этим* `reset`, а не с внешним. В `cc_step` правило непосредственного промпта срабатывает как `reset (shift k. M) ↦ reset (M[k := λx. reset x])`.

### Что делает `shift`/`reset` столь мощным {#what-makes-shift-reset-powerful}

Захваченное продолжение является **значением первого класса**:

- Его можно **вызвать ноль раз** (прервать продолжение).
- Его можно **вызвать один раз** (обычный случай — поведение в стиле `yield`).
- Его можно **вызвать много раз** (недетерминированный поиск, возврат с откатом, сопрограммы).

Почти любая конструкция управления потоком высшего порядка сводится к одному из этих паттернов.

## Кодирование операторов управления {#encoding-control-operators}

Три паттерна ниже иллюстрируют стандартные кодировки shift/reset в алгебре термов. Обратите внимание, что малошаговый редуктор `cc_step` в настоящее время применяет захват `shift` только непосредственно под `Reset` (`reset (shift k. M) ↦ reset (M[k := λx. reset x])`) с β-редукцией по вызову-по-имени на `App(Lam, arg)`, а не поднимает `shift` через произвольный окружающий контекст вычисления `E[...]`.

### `yield` (однократный захват) {#yield-one-shot-capture}

Терм, использующий `shift` непосредственно под `reset`, вызывает `k` один раз для возобновления с отданным значением:

```verum
// reset (shift k. k "yield-value")
let producer =
    cc_reset(
        cc_shift("k", cc_app(cc_var("k"), cc_const("yield-value")))
    );
```

При выполнении `cc_normalise(producer, 100)` переменная `k` связывается с `λx. reset x`, и терм чисто редуцируется к `cc_const("yield-value")`.

### Обработка исключений (нулевой захват) {#exception-handling-zero-shot-capture}

Прерывающий `shift` игнорирует захваченное продолжение `k`:

```verum
// reset (shift k. "error!")   (тело игнорирует k)
let with_exception =
    cc_reset(
        cc_shift("k", cc_const("error!"))
    );
```

Поскольку `k` не используется, захваченное продолжение отбрасывается, и `cc_normalise(with_exception, 100)` редуцируется напрямую к `cc_const("error!")`.

### Недетерминированный выбор (многократный захват) {#non-deterministic-choice-multi-shot-capture}

```verum
// reset (shift k. pair (k "left") (k "right"))
let non_det =
    cc_reset(
        cc_shift("k",
            cc_app(
                cc_app(cc_var("pair"),
                       cc_app(cc_var("k"), cc_const("left"))),
                cc_app(cc_var("k"), cc_const("right"))
            )
        )
    );
```

Продолжение `k` вызывается дважды внутри тела `shift`, редуцируя обе ветви (`k "left"` и `k "right"`) в аргументы `pair`.

## Почему Verum поставляет это как библиотеку, а не как возможность языка {#why-verum-ships-this-as-a-library-not-a-language-feature}

Архитектура Verum выбирает **небольшой специализированный** набор механизмов управления потоком:

- `async fn` для приостановки (обессахаривается в конечный автомат, без продолжений).
- `fn*` / `async fn*` для генераторов (протокол итератора, без продолжений).
- `Result<T, E>` + `?` для восстановимых ошибок (суммарные типы, без раскрутки стека).
- `panic` + `recover` для раскрутки (в пределах задачи; без захвата продолжений).

Этот стек является **нулевым по накладным расходам (zero-cost)**, **совместимым с C** и **верифицируемым**. Ограниченные продолжения первого класса добавили бы накладные расходы во время выполнения — копирование стека вызовов при захвате — и нагрузку на верификацию. Предоставляя исчисление в виде чистой алгебры термов и редуктора, Verum позволяет рассуждать о программах на основе продолжений, сохраняя предсказуемую среду выполнения языка.

## Движок редукции {#reduction-engine}

Три правила редукции поставляются в виде малошагового редуктора вместе с анализом свободных переменных, подстановкой и α-эквивалентностью:

```verum
public type CcStep is
    | Stepped { next: CcTerm }
    | Normal  { term: CcTerm };

public fn cc_step(t: CcTerm) -> CcStep;
public fn cc_normalise(t: CcTerm, gas: Int) -> (CcTerm, Int);
public fn cc_alpha_eq(a: CcTerm, b: CcTerm) -> Bool;
```

`CcStep` также реализует `PartialEq`, `Eq`, `Display` и `Debug`.

- `cc_step` применяет правило β в вершине `App`, правило значения и правило непосредственного `Shift` внутри `Reset`, а также редуцирует под конгруэнциями (в голове и аргументе `App` и в теле `Reset`). Выражение `Shift` вне любого `Reset` остаётся застрявшим — в точном соответствии с операционной семантикой ограниченного управления.
- Захваченное продолжение в правиле непосредственного `shift` материализуется как `λx. reset x` со свежей переменной `x` (выбираемой так, чтобы не затенить свободную переменную внутри `body`).
- `cc_normalise(t, gas)` выполняет редукцию до неподвижной точки с жёстким бюджетом шагов, возвращая `(final, steps_used)`. Условие `steps_used < gas` гарантирует, что нормальная форма достигнута (достижение нормальной формы ровно на шаге `gas` возвращает `steps_used == gas`).
- `cc_alpha_eq` сравнивает термы с точностью до согласованного переименования связывателей `Lam` / `Shift` посредством параллельного обхода с отслеживанием областей видимости, аналогично [`cbpv_alpha_eq`](/ru/docs/stdlib/eval).

```verum
// reset (shift k. k '5) ↦ reset ((λx. reset x) '5) ↦ reset (reset '5) ↦ reset '5 ↦ '5
let t = cc_reset(cc_shift("k",
    cc_app(cc_var("k"), cc_const("5"))));
let (norm, steps) = cc_normalise(t, 100);
```

## Статус {#status}

| Файл | Статус | Набор тестов соответствия |
| --- | --- | --- |
| `mod.vr` | **partial** | — (зонтичные реэкспорты) |
| `continuation.vr` | **partial** | [core-tests/control/continuation](https://github.com/verum-lang/verum/tree/main/core-tests/control/continuation) |

## См. также {#see-also}

- **[Асинхронность и параллелизм](/ru/docs/language/async-concurrency)** — выбранная в Verum модель приостановки выполнения.
- **[`stdlib/eval`](/ru/docs/stdlib/eval)** — алгебра термов и малошаговый редуктор Call-by-Push-Value.
- **[`stdlib/logic`](/ru/docs/stdlib/logic)** — логика на уровне типов, ортогональная этой алгебре управления.
- Статья: *A Monadic Framework for Delimited Continuations* (Dybvig, Peyton Jones, Sabry).
