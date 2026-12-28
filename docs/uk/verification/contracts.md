---
sidebar_position: 4
title: "Контракти"
description: "Документація Verum: контракти."
locale: "uk"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/uk/docs/verification/contracts"
---

# Контракти {#contracts}

Контракти приєднують передумови, постумови та інваріанти до функцій і
циклів. Вони слугують мостом між «я думаю, що це виконується» та «компілятор
довів, що це виконується».

:::note{title="verum check не запускає прохід зобов'язань SMT"}
`verum check` виконує перевірку типів і для всього, що не може перевірити
статично, відкочується до перевірки під час виконання — він не викликає
розв'язувач, тому не може повідомити про жодне порушення контракту.
`verum verify` — це спеціалізована точка входу, яка розв'язує зобов'язання
`requires`/`ensures`/типів-уточнень через SMT і може завершитися помилкою
на них. Якщо ви намагаєтеся побачити порушення контракту, а `verum check`
нічого не повідомляє, це очікувано — скористайтеся `verum verify`.
:::

## Вибір форми контракту {#choosing-a-contract-form}

| Форма | Прикріплюється до | Найкраще підходить для |
|---|---|---|
| Тип-уточнення (`Int { self != 0 }`) | Визначення типу або параметра | Інваріантів, які супроводжують значення всюди, куди воно передається чи де зберігається |
| `requires` | Сигнатура функції | Передумов, що пов'язують кілька аргументів (напр. `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Сигнатура функції | Постумов на `result` та зв'язків із вхідними параметрами |
| `old(expr)` | Усередині `ensures` | Зв'язку зміненого стану після виклику зі станом до виклику (напр. `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | Цикли `while` / `for` та рекурсія | Індуктивних властивостей циклу та обґрунтованих мір завершення |

## Швидкий старт — проходження та контрприклад {#quick-start}

Напишіть функцію з передумовою та постумовою, а потім запустіть
`verum verify`, щоб SMT-розв'язувач довів (або спростував) зобов'язання:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

Запуск `verum verify` закриває постумову для всіх вхідних значень, що
задовольняють `hi >= 0`:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Якщо зламати гілку `else if` (`if x < 0 { 0 } else { x }`), розв'язувач
видасть конкретний контрприклад замість прихованої помилки часу виконання:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Виконувана перевірка контракту {#runnable-contract-check}

Запустіть функцію, захищену умовами `requires` та `ensures`, які верифікатор перевіряє перед виконанням:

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

## Синтаксис умов контракту з першого погляду {#clause-syntax-at-a-glance}

Verum приймає умови контракту у двох еквівалентних формах.

**Гола форма (bare form)** — кожне ключове слово умови запроваджує один або
кілька предикатів, розділених комою (`requires_clause` / `ensures_clause` у
`grammar/verum.ebnf`). Повторення ключового слова у власному рядку є
угодою, прийнятою в усій стандартній бібліотеці та у специфікаціях
відповідності VCS у `vcs/specs/L1-core/proof/contracts/`:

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

Списки через кому в межах однієї умови `requires` або `ensures`
(наприклад, `requires pre1, pre2` чи `ensures post1, post2`) розбираються
тим самим правилом граматики та поєднуються в кон'юнкцію ідентично.

**Форма `where`** — приймається для постумов (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Зверніть увагу, що `where requires` не розбирається — завжди пишіть
передумови з голим ключовим словом `requires` у сигнатурі.

## `requires` — передумови {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Кілька передумов можна задавати або повторенням ключового слова `requires`,
або переліком предикатів через кому в одній умові `requires`:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Семантично умови `requires` приймаються як гіпотези під час верифікації
тіла викликаної функції та задають передумову, очікувану від викликачів.

:::note{title="Поточна межа забезпечення на боці викликача"}
`verum verify` приймає умови `requires` як припущення під час перевірки тіла
викликаної функції, проте перевірка умов `requires` на боці викликача в
довільних місцях виклику ще не впроваджена рівномірно. Коли потрібне
негайне відхилення в місці виклику, прикріплюйте тип-уточнення
безпосередньо до параметра (наприклад, `b: Int { self != 0 }`) або явно
охороняйте виклик.
:::

Передумови природно компонуються з типами-уточненнями. Наведене вище
еквівалентне до:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Надавайте перевагу формі типу-уточнення, коли передумова стосується одного
параметра; надавайте перевагу умові `requires`, коли вона охоплює кілька
параметрів або посилається на зовнішній стан:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — постумови {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Кожна умова `ensures` приймає один або кілька розділених комою булевих
виразів; повторення `ensures` об'єднує всі постумови в кон'юнкцію. `result`
посилається на значення, яке повертається.

## Циклові `invariant` та `decreases` {#loop-invariant-and-decreases}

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

- **`invariant`** виконується на вході та після кожної ітерації.
- **`decreases`** — це добре обґрунтована міра, яка строго спадає на кожній
  ітерації — доводить завершення.

Без явного `decreases` компілятор намагається вивести його з форми циклу
(`while i < n` з `i += 1`). Коли виведення не вдається, його задаєте ви.

## `throw` та кадр помилки {#throw-and-the-error-frame}

Функція з `throws(E)` бере на себе контракт щодо своїх випадків помилки:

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

## `forall` / `exists` у контрактах {#forall-exists-in-contracts}

Обмежені квантори є об'єктами першого класу:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

Необмежені квантори (`forall i: Int. ...`) дозволені, але можуть погіршувати
продуктивність доведення; розв'язувачу часто знадобляться тригери.

## `old()` — звернення до попереднього стану {#old-referring-to-prior-state}

У постумовах методів, що мутують стан, `old(self.field)` посилається на
значення поля при вході у виклик:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Успадкування контрактів {#contract-inheritance}

Протокол може оголошувати контракти; реалізації повинні їх задовольняти:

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

Кожна реалізація `implement Stack<T> for X` зобов'язана задовольняти ці
контракти; компілятор генерує по одному зобов'язанню на метод на кожну
реалізацію.

## Контракти як документація {#contracts-as-documentation}

Контракти, що проходять верифікацію, водночас слугують документацією.
Інструмент docgen (`verum doc`) витягує їх у згенерований довідник:

```verum
/// Переказує `amount` з `from` на `to`, припускаючи, що обидва рахунки
/// різні, а `from` має достатній баланс.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Логіка розділення (окремі випадки) {#separation-logic-selected-cases}

Твердження розділення виражають точне володіння комірками купи та
неперетинну композицію. Явним API SMT є
`verum_smt::separation_logic::SepLogicEncoder`. Він перевіряє імплікації між
твердженнями; сам по собі він не доводить звернення до пам'яті в тілі
функції і не надає сертифіката ядра з можливістю відтворення. Виклики в
джерельному коді зберігають свої оголошені значення; назва функції не вибирає
просторову семантику.

Підтримуване ядро охоплює порожні купи, одиничне володіння, розділяючу
кон'юнкцію та скалярну логіку в межах області видимості. Загальні розбиття
масивів і рекурсивні розміщення в пам'яті цим кодувальником не встановлюються.
Див. [Логіка розділення](./separation-logic.md) для точної семантики,
непідтримуваних випадків і межі інтеграції з джерельним кодом.

## Див. також {#see-also}

- **[Поступова верифікація](/uk/docs/verification/gradual-verification)** —
  коли перевіряється кожен контракт.
- **[Відображення уточнень](/uk/docs/verification/refinement-reflection)** —
  розширення словника контрактів відображеними предикатами.
- **[Доведення](/uk/docs/verification/proofs)** — коли контрактам потрібне
  ручне розв'язання.
