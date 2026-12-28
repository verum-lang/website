---
sidebar_position: 22
title: "Кількісні типи (Atkey QTT)"
description: "Документація Verum: Кількісні типи (Atkey QTT)."
locale: "uk"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/uk/docs/verification/quantitative-types"
---

# Кількісні типи — Atkey QTT у Verum {#quantitative-types-atkey-qtt-in-verum}

> Кожен зв'язувач (binder) у Verum може декларувати **кількість** `q ∈ {0, 1, ω}`,
> яка контролює, скільки разів його тіло може використовувати зв'язану змінну.
> Три рівні — *стертий* (0), *лінійний* (1), *необмежений* (ω) —
> дають єдину систему типів, що охоплює фантомні індекси, відстеження
> повноважень, лінійність файлових дескрипторів і примарний стан з нульовими витратами.


---

## Швидкий старт {#quick-start}

Моделюйте володіння ресурсом з одноразовим споживанням, передаючи значення у споживну функцію, яка повертає нову квитанцію:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. Три кількості {#1-the-three-quantities}

Теорія кількісних типів (Quantitative Type Theory) Atkey 2018 / McBride 2016 поділяє
зв'язувачі на три **класи ресурсів**:

| Кількість | Поверхневий запис | Кількість використань | Присутність у рантаймі | Варіант використання |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | рівно 0 | стертий | фантомні індекси, примарний стан, параметри лише для специфікації |
| `One` | `@quantity(1)` | рівно 1 | присутній у рантаймі | файлові дескриптори, м'ютекси, повноваження, транзакції |
| `Many` | `@quantity(omega)` | довільна (≥0) | присутній у рантаймі | стандартне значення за замовчуванням у функційному програмуванні |

У ядрі Verum значенням за замовчуванням є `Many` — без явної анотації кількості
зв'язувач є необмеженим, тож увесь наявний код продовжує
працювати. Кількість є *опційною*; користувачі, яким не потрібна лінійність, не сплачують
жодного ергономічного податку.

---

## 2. Поверхневі форми {#2-surface-forms}

### 2.1 Типізований атрибут `@quantity(...)` {#2-1-quantity-typed-attribute}

Канонічною формою є атрибут `@quantity(...)`, який додається
перед параметром:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Три поверхневі форми, які приймає парсер атрибута `@quantity`:

| Форма | Приклад | Зниження (Lowering) |
|---|---|---|
| Цілий літерал | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Ідентифікатор шляху | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | розбирається через `Quantity.parse` |
| Рядковий літерал | `@quantity("omega")` | розбирається через `Quantity.parse` |

Псевдоніми, які розпізнає `Quantity.parse`:

| Написання | Розв'язується в |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Невідомі написання (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) **відхиляються** у `QuantityAttr::from_attribute`
(повертаючи `Maybe.None`), а не мовчки зводяться до іншої кількості.

### 2.2 Шляхи відхилення {#2-2-reject-paths}

| Вхідні дані | Результат |
|---|---|
| `@quantity(2)` | відхилено — `2` не належить до `{0, 1, omega}` |
| `@quantity(affine)` | відхилено — `affine` є модифікатором *рівня типу* (див. §6), а не кількістю зв'язувача в Atkey QTT |
| `@quantity` (без аргументів) | відхилено — відсутній обов'язковий аргумент |
| `@quantity(0, 1)` | відхилено — потрібен рівно один аргумент |
| `@inline(0)` | інертний — `from_attribute` повертає `Maybe.None`, оскільки ім'я атрибута не є `quantity` |

Кожен із наведених вище шляхів відхилення покритий фікстурами тестів парсера в
наборі тестів обробки атрибутів компілятора, тож додавання нового псевдоніма
(або прийняття нової форми) вимагає як зміни коду, так і
супровідного тесту.

---

## 3. Розібрані приклади {#3-worked-examples}

### 3.1 Лінійність файлового дескриптора (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f використано рівно один раз — КОРЕКТНО
    bytes
}

// Позначається перевіряльником використання QTT (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f використано двічі
    (a, b)
}

// Позначається перевіряльником використання QTT (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — до f жодного разу не звернулися
}
```

### 3.2 Фантомна ширина (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width є `meta`-параметром часу компіляції (автоматично Quantity::Zero) —
    // використовується в типі, повністю стирається зі згенерованого коду.
    sha256_of(buf)
}

// Позначається перевіряльником використання QTT (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width має q=0
                                   // і не може з'являтися на позиції рівня значення
                                   // (обчислювальній).
}
```

### 3.3 Значення за замовчуванням (q=ω) {#3-3-default-q-ω}

```verum
// Необмежений — еквівалентно відсутності будь-якої анотації.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// За замовчуванням (без анотації) також q=ω. Наявні функції залишаються коректними:
public fn id<T>(x: T) -> T { x }    // x має неявне q=ω
```

### 3.4 Змішані кількості {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // стертий
    @quantity(1) capability:      Capability, // лінійний
    @quantity(omega) message:     Message,    // необмежений
) -> NewState {
    consume(capability);                       // лінійний: використано один раз
    log(message);                              // ω: довільна кількість разів
    log(message);                              // (досі коректно)
    next(message)                              // (і знову)
}
```

---

## 4. Забезпечення дотримання та поведінка фронтенду {#4-enforcement-current-behavior-and-design}

:::warning{title="Реєстрація у фронтенді та рекомендаційна перевірка використання"}

`@quantity` зареєстровано в таблиці відомих атрибутів парсера
(`crates/verum_fast_parser/src/attr_validation.rs`), тому `@quantity(...)` не
викликає попередження про невідомий атрибут (`W0400`). Межі забезпечення
дотримання такі:

- **Цільове розташування не обмежене в `attr_validation.rs`.** Розміщення
  `@quantity(...)` на елементі, який не є параметром, не відхиляється
  валідацією атрибутів.
- **Нерозпізнані аргументи зводяться до `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`) повертає
  `Maybe::None` для невідомих написань або неправильної арності; коли виведення
  типів викликає `extract_quantity_from_attrs`
  (`crates/verum_types/src/infer/helpers.rs`), параметр без коректно розібраного
  `@quantity(...)` за замовчуванням стає необмеженим (`Quantity::Omega`) без
  зупинки компіляції.
- **Голі числові форми не розбираються.** `@0` і `@1` завершуються помилкою
  парсера `error<E013>: invalid attribute: missing attribute name after @`;
  використовуйте форму атрибута `@quantity(...)`.
- **Перевірка використання в тілі видає рекомендаційні попередження.** Після
  виведення типів тіла функції (`crates/verum_types/src/infer/modules/function_scope.rs`)
  компілятор реєструє узагальнені параметри `meta` як `Quantity::Zero`, а
  звичайні параметри — із `@quantity(...)`, обходить інструкції та хвостові
  вирази (`walk_stmt_for_qtt_usage` і `qtt_walker::walk_expr`) та валідує
  використання за допомогою `verum_types::qtt_usage::check_usage`. Порушення
  (`OverUse`, `UnderUse`, `BranchDisagreement`, `ErasedUsedAtRuntime`)
  виводяться як рекомендаційні попередження трасування, а не жорсткі помилки
  компіляції.
:::

Усередині `verum_types::ty::Quantity` представляє `Zero`, `One`, `Omega`,
`AtMost(n)` і `Graded(n)` поруч із `Type::Quantified { inner, quantity }`.
Окремий відстежувач використання в `crates/verum_types/src/qtt_usage.rs`
дотримується McBride 2016: послідовна композиція підсумовує спостережені
лічильники рантайму, розгалужена композиція (`if` / `match`) бере максимум за
найгіршим випадком серед гілок, а `assert_branches_agree` перевіряє, щоб
лінійні (`One`) зв'язування споживалися однакову кількість разів на кожній
гілці.

---

## 5. Взаємодія з іншими можливостями системи типів {#5-interaction-with-other-type-system-features}

### 5.1 Підтипи-уточнення {#5-1-refinement-subtypes}

Кількість поєднується з підтипами-уточненнями ортогонально —
кількість відстежує *кількість використань*, тоді як уточнення відстежує *предикат
значення*. Обидва можуть декорувати один і той самий зв'язувач:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

Перевірка уточнень (`K-Refine` у `verum_kernel`) та обхід використання QTT
(`verum_types::qtt_usage`) працюють над тим самим вузлом AST без взаємного впливу.

### 5.2 Уточнення лінійного повноваження {#5-2-refinement-of-the-linear-capability}

Повноваження з `q=1` та уточненням звужує місце використання ще
більше:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

Лінійна дисципліна гарантує, що транзакцію буде спожито *рівно
один раз* (без подвійного витрачання); уточнення гарантує, що стан є `TxState.Open`
на вході та `TxState.Closed` на виході. Поєднання у Verum забезпечує те, що
F\* і Liquid Haskell роблять кожен окремо.

### 5.3 Безпека пам'яті CBGR {#5-3-cbgr-memory-safety}

Кількісні типи доповнюють CBGR на іншому рівні:
CBGR забезпечує *часову* безпеку пам'яті (відсутність використання після звільнення); кількість
забезпечує дисципліну *ресурсів* (використання рівно один раз). Функція може
приймати одночасно як посилання CBGR, так і лінійне значення:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Система контекстів {#5-4-context-system}

Кількість є **незалежною** від системи контекстів `using [...]`.
Лінійний зв'язувач може надходити з виклику функції, прив'язаної до контексту:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

Граф контекстів часу виконання повністю відокремлений від графа
лінійності зв'язувачів.

---

## 6. Відмінність від модифікаторів рівня типу `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

Verum має *дві* поверхні, пов'язані з лінійністю, які легко сплутати:

| Поверхня | Рівень | Гранулярність | Що відстежує |
|---|---|---|---|
| `type affine Foo is { ... };` (або `type linear`) | оголошення типу | на тип | значення типу `Foo` можна спожити щонайбільше один раз / рівно один раз |
| `fn f(@quantity(1) x: T)` | на зв'язувач | на параметр | це конкретне зв'язування `x` має використовуватися рівно один раз |

Модифікатор рівня типу (`type affine Foo` або `type linear Foo`)
обмежує *контракт знищення типу* — кожне значення афінного
типу несе одне й те саме правило «щонайбільше один раз» упродовж усього свого
часу життя.

Кількість на рівні зв'язувача (`@quantity(N)` згідно з цією сторінкою) обмежує
*це конкретне місце використання* — різні параметри однієї й тієї самої
функції можуть мати різні кількості, навіть якщо їхні типи
ідентичні.

Ці дві поверхні є **ортогональними** — функція може приймати аргумент афінного
типу з `q=ω` (функція використовує значення вільно; *викликач*
все одно повинен дотримуватися глобального правила «щонайбільше один раз») або
неафінний тип із `q=1` (це конкретне входження в цій
функції є лінійним; інші місця виклику значень цього типу не
обмежені).

---

## 7. Робочий процес CLI {#7-cli-workflow}

```bash
verum check                          # розбирає @quantity(...) і запускає обхід використання QTT після виведення типів
verum verify                         # запускає формальну верифікацію контрактів та уточнень у проєкті
verum verify src/main.vr             # верифікує окремий файл .vr
verum audit --epsilon                # @enact (Actic) незалежний від кількості
```

`verum audit --kernel-rules` перелічує 38 правил виведення, реалізованих у
`verum_kernel`; перевірка використання кількостей міститься у
`verum_types::qtt_usage` як прохід перевіряльника типів, а не окреме правило
виведення ядра.

---

## 8. Список літератури {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — числення QTT, якого дотримується поверхня Verum.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — операційне
  трактування `q ∈ {0, 1, ω}` плюс правила зв'язування зі зразками, що використовуються
  перевіркою лінійності на рівні тіла.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — взаємодія із залежними типами.
- Mai, Y. 2017. *On Strict Linearity.* — дисципліна лінійності
  (суворо q=1, без послаблення до афінності), яку Verum приймає за замовчуванням.

---

## 9. Подальше читання про Verum {#9-further-verum-reading}

- [Довірене ядро](trusted-kernel.md) — шар інваріантів рівня ядра,
  що інтегрується з перевіркою кількостей на рівні тіла.
- [Рефлексія уточнень](refinement-reflection.md) — підтипи-уточнення
  ортогонально поєднуються з кількістю.
- [CBGR](../language/cbgr.md) — безпека пам'яті в рантаймі; доповнює
  кількість на іншому рівні.
