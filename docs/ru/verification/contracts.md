---
sidebar_position: 4
title: Контракты
description: "Документация Verum: контракты."
locale: "ru"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/ru/docs/verification/contracts"
---

# Контракты {#contracts}

Контракты прикрепляют предусловия, постусловия и инварианты к
функциям и циклам. Они служат мостом между «я думаю, что это выполняется»
и «компилятор доказал, что это выполняется».

:::note{title="verum check не запускает проход SMT-обязательств"}
`verum check` выполняет проверку типов и для всего, что не удаётся
разрешить статически, откатывается к проверке во время выполнения — он не
вызывает решатель, поэтому не может сообщить ни о каком нарушении контракта.
`verum verify` — это выделенная точка входа, которая разрешает
обязательства `requires`/`ensures`/типов-уточнений через SMT и может
завершиться ошибкой на них. Если вы пытаетесь увидеть нарушение контракта, а
`verum check` ничего не сообщает, это ожидаемо — используйте `verum verify`.
:::

## Выбор формы контракта {#choosing-a-contract-form}

| Форма | Куда прикрепляется | Лучше всего подходит для |
|---|---|---|
| Тип-уточнение (`Int { self != 0 }`) | Определение типа или параметр | Инвариантов, которые сопровождают значение везде, куда оно передаётся или где хранится |
| `requires` | Сигнатура функции | Предусловий, связывающих несколько аргументов (например, `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Сигнатура функции | Постусловий на `result` и связей с входными аргументами |
| `old(expr)` | Внутри `ensures` | Связывания изменённого состояния после вызова с состоянием до вызова (например, `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | Циклы `while` / `for` и рекурсия | Индуктивных свойств циклов и фундированных мер завершения |

## Быстрый старт — прохождение проверки и контрпример {#quick-start}

Напишите функцию с предусловием и постусловием, затем запустите
`verum verify`, чтобы SMT-решатель доказал (или опроверг) обязательство:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

Запуск `verum verify` доказывает постусловие для всех входных значений,
удовлетворяющих `hi >= 0`:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Если сломать ветку `else if` (`if x < 0 { 0 } else { x }`), решатель
построит конкретный контрпример вместо скрытой ошибки во время выполнения:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Исполняемая проверка контракта {#runnable-contract-check}

Запустите функцию, защищённую секциями `requires` и `ensures`, которые верификатор проверяет до выполнения:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Краткий обзор синтаксиса секций {#clause-syntax-at-a-glance}

Verum принимает секции контрактов в двух эквивалентных формах.

**Голая форма** — каждое ключевое слово секции вводит один или несколько
разделённых запятыми предикатов (`requires_clause` / `ensures_clause` в
`grammar/verum.ebnf`). Повторение ключевого слова на отдельной строке
является соглашением, принятым во всей stdlib и в спецификациях соответствия
VCS в `vcs/specs/L1-core/proof/contracts/`:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

Списки через запятую в одной секции `requires` или `ensures`
(например, `requires pre1, pre2` или `ensures post1, post2`) разбираются тем же
правилом и соединяются в конъюнкцию идентичным образом.

**Форма `where`** — допускается для постусловий (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Учитывайте, что `where requires` не разбирается парсером — всегда записывайте
предусловия с помощью голого ключевого слова `requires` в сигнатуре.

## `requires` — предусловия {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Несколько предусловий могут либо повторять ключевое слово `requires`, либо
перечислять предикаты через запятую в одной секции `requires`:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Семантически секции `requires` принимаются в качестве гипотез при верификации
тела вызываемой функции и задают предусловие, ожидаемое от вызывающих сторон.

:::note{title="Текущая граница контроля на стороне вызывающего"}
`verum verify` принимает секции `requires` при проверке тела вызываемой
функции, однако проверка выполнения секций `requires` на стороне вызывающего
во всех точках вызова пока не обеспечивается единообразно. Когда требуется
немедленное отклонение в точке вызова, прикрепляйте тип-уточнение
непосредственно к параметру (например, `b: Int { self != 0 }`) или явно
ограничивайте вызов.
:::

Предусловия естественно сочетаются с типами-уточнениями. Приведённый выше пример
эквивалентен следующему:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Предпочитайте форму с типом-уточнением, когда предусловие касается одного
параметра; предпочитайте секцию `requires`, когда оно охватывает несколько
параметров или обращается к внешнему состоянию:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — постусловия {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Каждая секция `ensures` принимает одно или несколько булевых выражений,
разделённых запятыми; повторение `ensures` соединяет все постусловия в
конъюнкцию. `result` ссылается на возвращаемое значение.

## Инвариант цикла `invariant` и мера завершения `decreases` {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** выполняется при входе и после каждой итерации.
- **`decreases`** — вполне обоснованная мера, которая строго убывает
  на каждой итерации и доказывает завершение.

Без явного `decreases` компилятор пытается вывести его из
формы цикла (`while i < n` с `i += 1`). Если вывод не удаётся,
меру нужно задать вручную.

## `throw` и фрейм ошибок {#throw-and-the-error-frame}

Функция с `throws(E)` берёт на себя контракт для своих ошибочных веток:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` в контрактах {#forall-exists-in-contracts}

Ограниченные кванторы являются конструкциями первого класса:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Неограниченные кванторы (`forall i: Int. ...`) допустимы, но могут
ухудшить производительность доказательства; решателю часто потребуются триггеры.

## `old()` — обращение к предыдущему состоянию {#old-referring-to-prior-state}

В постусловиях мутирующих методов `old(self.field)` ссылается на
значение поля на момент входа в вызов:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Наследование контрактов {#contract-inheritance}

Протокол может объявлять контракты; реализации обязаны им удовлетворять:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Каждый `implement Stack<T> for X` обязан удовлетворять этим
контрактам; компилятор порождает по одному обязательству на метод на
реализацию.

## Контракты как документация {#contracts-as-documentation}

Контракты, прошедшие верификацию, одновременно служат документацией. Инструмент
генерации документации (`verum doc`) извлекает их в генерируемый справочник:

```verum
/// Переводит `amount` с `from` на `to`, предполагая, что оба счёта
/// различны и у `from` достаточно средств.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Логика разделения (отдельные случаи) {#separation-logic-selected-cases}

Утверждения разделения выражают точное владение ячейками кучи и дизъюнктную
композицию. Явным SMT API служит
`verum_smt::separation_logic::SepLogicEncoder`. Он проверяет импликации
между утверждениями; сам по себе он не доказывает обращения к памяти в теле
функции и не предоставляет воспроизводимого сертификата ядра. Вызовы в исходном
коде сохраняют свои объявленные значения; имя функции не выбирает
пространственную семантику.

Поддерживаемое ядро охватывает пустые кучи, владение одиночной ячейкой,
разделяющую конъюнкцию и ограниченную скалярную логику. Общие разбиения массивов
и рекурсивные раскладки памяти этим кодировщиком не устанавливаются. См.
[Логика разделения](./separation-logic.md) для точной семантики,
неподдерживаемых случаев и границы интеграции с исходным кодом.

## См. также {#see-also}

- **[Постепенная верификация](/ru/docs/verification/gradual-verification)** —
  когда проверяется каждый контракт.
- **[Отражение уточнений](/ru/docs/verification/refinement-reflection)**
  — расширение словаря контрактов отражёнными предикатами.
- **[Доказательства](/ru/docs/verification/proofs)** — когда контрактам
  требуется ручное доказательство.
