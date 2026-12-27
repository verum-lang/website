---
sidebar_position: 3
title: "Ментальна модель і Розеттський камінь"
description: "Перехід з Rust, TypeScript, Go або C++ — порівняльна таблиця синтаксису та п’ять ключових парадигмальних зсувів у Verum."
locale: "uk"
canonicalId: "getting-started/mental-model"
canonicalSha256: "832cc84ad849ebd6"
slug: "/uk/docs/getting-started/mental-model"
---

# Ментальна модель і Розеттський камінь {#mental-model-rosetta-stone}

Якщо ви вже пишете на Rust, TypeScript, Go або C++, то знаєте майже все про
керування потоком виконання та моделювання даних у Verum. Найшвидший спосіб
стати продуктивним — один раз зіставити поверхневий синтаксис і зрозуміти
п’ять місць, де Verum свідомо робить інший проєктний компроміс.

## Швидкий старт {#quick-start}

Оцініть уніфікований синтаксис Verum `type ... is` (newtype, запис, сумарний тип),
семантичні колекції (`List`, `Text`), перевірку зіставлення `is` та інтерполяцію
`f"..."` в одній виконуваній програмі:

```verum
type UserId is (Int);

type Account is {
    id: UserId,
    name: Text,
    roles: List<Text>,
};

type Access is Granted | Denied(Text);

fn check_admin(a: &Account) -> Access {
    if a.roles.contains(&"admin") {
        Access.Granted
    } else {
        Access.Denied(f"{a.name} lacks admin role")
    }
}

fn main() {
    let acct = Account {
        id: UserId(101),
        name: "Ada",
        roles: List.from(["admin", "reviewer"]),
    };
    assert(check_admin(&acct) is Access.Granted);
    print(f"mental-model ok: id={acct.id.0}, name={acct.name}");
}
```

## Порівняльна таблиця синтаксису {#side-by-side-syntax-rosetta-stone}

Verum використовує **єдину уніфіковану форму `type ... is`** для типів-записів,
сумарних типів, нових типів (newtypes), уточнень і протоколів, **семантичні
імена** для базових колекцій (`List`, `Map`, `Text`), **жодних макросів із
суфіксом `!`** та **конструкції часу компіляції з префіксом `@`**.

| Концепція | Rust | TypeScript | Go | Verum |
|-----------|------|------------|----|-------|
| Запис / структура | `struct Point { x: f64, y: f64 }` | `type Point = { x: number; y: number }` | `type Point struct { X, Y float64 }` | `type Point is { x: Float, y: Float };` |
| Сумарний тип / теговане об’єднання | `enum Opt<T> { None, Some(T) }` | `type Opt<T> = { tag: "none" } \| { tag: "some"; v: T }` | тегована структура / інтерфейс | `type Opt<T> is None \| Some(T);` |
| Протокол / типаж / інтерфейс | `trait Show { fn show(&self) -> String; }` | `interface Show { show(): string }` | `type Show interface { Show() string }` | `type Show is protocol { fn show(&self) -> Text; };` |
| Блок реалізації | `impl Show for Point { ... }` | `class Point implements Show { ... }` | неявний отримувач `func (p Point) Show() string` | `implement Show for Point { ... }` |
| Узагальнення й обмеження | `fn dup<T: Clone>(x: &T) -> T` | `function dup<T extends Cloneable>(x: T): T` | `func Dup[T any](x T) T` | `fn dup<T: Clone>(x: &T) -> T` |
| Списки, відображення й текст | `Vec<T>`, `HashMap<K, V>`, `String` | `T[]`, `Map<K, V>`, `string` | `[]T`, `map[K]V`, `string` | `List<T>`, `Map<K, V>`, `Text` |
| Виділення в купі | `Box::new(x)` | автоматичний GC | автоматичний GC / `&T{}` | `Heap.new(x)` |
| Інтерполяція рядків | `format!("x={x}")` | `` `x=${x}` `` | `fmt.Sprintf("x=%v", x)` | `f"x={x}"` |
| Опційні значення та значення з можливістю помилки | `Option<T>`, `Result<T, E>` | `T \| null`, винятки | `(*T, bool)`, `(T, error)` | `Maybe<T>`, `Result<T, E>` |
| Імпорти й корінь пакета | `use foo::bar::Baz;`, `crate::...` | `import { Baz } from "./foo/bar"` | `import "foo/bar"` | `mount foo.bar.Baz;`, `cog....` |
| Видимість | `pub fn`, `pub(crate)` | `export function` | з великої літери `Exported` | `public fn`, `public(cog)` |
| Атрибути часу компіляції | `#[derive(Clone, Eq)]`, `#[cfg(...)]` | декоратори / плагіни збирання | теги структур / `//go:build` | `@derive(Clone, Eq)`, `@cfg(...)` |
| Вивід і твердження | `println!("{x}")`, `assert_eq!(a, b)` | `console.log(x)`, `assert.strictEqual(a, b)` | `fmt.Println(x)`, `t.Fatalf(...)` | `print(f"{x}")`, `assert_eq(a, b)` |

:::tip{title="Для тих, хто переходить із C++"}
Зіставляйте `struct` і `std::variant` з `type ... is`, `std::vector` / `std::unordered_map` / `std::string` з `List<T>` / `Map<K, V>` / `Text`, `std::unique_ptr<T>` з `Heap<T>`, а `concept` з C++20 — з `protocol`. Очищення при виході з області видимості використовує явні інструкції `defer` та `errdefer`; безпечні посилання за замовчуванням є посиланнями `&T` з перевіркою покоління, тоді як сирі вказівники (`*const T`, `*mut T`) залишаються доступними всередині блоків `unsafe` у профілі `systems`.
:::

## П’ять парадигмальних зсувів {#the-five-paradigm-shifts}

### 1. Копіювання за замовчуванням, опційні `affine` та `linear` {#1-copy-by-default-opt-in-affine-and-linear}

Звичайні значення у Verum є **необмеженими (unrestricted)** — передавання
типу-запису чи числа не спричиняє боротьби з borrow checker із першого дня.
Коли тип моделює реальний одноразовий ресурс, як-от файловий дескриптор,
охоронець блокування, сокет або транзакцію бази даних, увімкніть
субструктурні правила безпосередньо в оголошенні `type`:

```verum
type Point is { x: Float, y: Float };          // необмежений: вільно копіюйте/використовуйте
type affine FileHandle is { fd: Int };         // щонайбільше раз: лише переміщення, можна скидати
type linear Transaction is { tx_id: Int };     // рівно раз: мусить бути спожитий
```

- **`affine`** запобігає випадковому дублюванню (подібно до типів лише для
  переміщення в Rust), водночас дозволяючи скидати (drop) значення.
- **`linear`** іде на крок далі: компілятор відхиляє будь-яку гілку потоку
  керування, яка скидає значення без передавання його функції-споживачу,
  як-от `commit(tx)` або `rollback(tx)`.
- Лінійність автоматично поширюється крізь охоплюючі типи-записи та сумарні
  типи, а запозичення (`&handle`) ніколи не споживає власника.

Див. [Лінійні й афінні типи](/uk/docs/language/linearity) та
[Модель пам’яті](/uk/docs/language/memory-model).

### 2. Трирівневі посилання (`&T` → `&checked T` → `&unsafe T`) {#2-three-tier-references-t-checked-t-unsafe-t}

Безпека пам’яті у Verum побудована на **CBGR (посиланнях з поколіннями та
повноваженнями)**, а не на обов’язкових анотаціях часу життя в кожній
сигнатурі. Ви самі обираєте, скільки перевірок несе кожне посилання:

| Рівень | Синтаксис | Цільові накладні витрати | Як встановлюється безпека |
|--------|-----------|--------------------------|---------------------------|
| Рівень 0 (типово) | `&T`, `&mut T` | `< 15 нс` | Перевірка покоління при розіменуванні; анотації часу життя не потрібні. |
| Рівень 1 | `&checked T` | `0 нс` | Аналіз втечі (escape analysis) статично доводить, що об’єкт переживає посилання. |
| Рівень 2 | `&unsafe T` | `0 нс` | Потрібне ручне доведення безпеки всередині коду `unsafe` (профіль `systems`). |

Спочатку пишіть звичайні `&T`. Коли профілювання виявить гарячий внутрішній
цикл, підвищте доведені посилання до `&checked T` без переписування структур
даних навколо параметрів часу життя, а `&unsafe T` зарезервуйте для
низькорівневих меж FFI чи алокатора.

Див. [Посилання та CBGR](/uk/docs/language/references) і
[Внутрішня будова CBGR](/uk/docs/architecture/cbgr-internals).

### 3. Контексти (`using [...]`) та обчислювальні властивості {#3-contexts-using-vs-computational-properties}

Verum розділяє **впровадження залежностей часу виконання (DI)** та
**відстеження побічних ефектів часу компіляції** на два окремі механізми:

| Механізм | Синтаксис | Що відстежує | Фаза |
|----------|-----------|--------------|------|
| **Система контекстів** | `context`, `provide`, `using [...]` | Підмінювані залежності часу виконання (`Database`, `Logger`, `Clock`, `FileSystem`, власні сервіси) | Час виконання (явне DI) |
| **Обчислювальні властивості** | Виводяться автоматично (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) | Побічні ефекти, спостережувані в тілі функції та функціях, які вона викликає | Час компіляції (`0 нс` витрат під час виконання) |

```verum
context Logger {
    fn info(msg: Text);
}

fn process_order(id: Int) using [Logger] {
    Logger.info(f"processing order {id}");
}
```

Той, хто викликає функцію, надає конкретну реалізацію через `provide`
(наприклад, справжній структурований логер у продакшені або шпигуна в пам’яті
в модульному тесті). Вбудовані засоби компілятора на кшталт `print`, `assert`
і `panic` не вимагають конструкції `using [...]`.

:::info{title="Чому у Verum немає алгебраїчних ефектів"}
Verum свідомо **не** має алгебраїчних ефектів або поновлюваних обмежених
продовжень і ніколи не називає обчислювальні властивості «ефектами».
Відокремлення явного DI часу виконання (`using [...]`) від виведених
обчислювальних властивостей зберігає стеки викликів передбачуваними для
нативної AOT-генерації коду, усуває приховані нелокальні передачі керування
та дає командам пряму ментальну модель: `using [...]` перелічує, *які сервіси
мають бути надані*, тоді як обчислювальні властивості описують, *що функція
робить*.
:::

Див. [Система контекстів](/uk/docs/language/context-system).

### 4. Поступова верифікація (`check` → `verify` → `run --tier`) {#4-gradual-verification-check-verify-run-tier}

Верифікація у Verum вмикається вибірково для кожного типу й кожної функції.
Вам не потрібні формальні доведення, щоб почати постачати код:

1. **Швидко перевірте типи (`verum check`)** — ітеруйте зі звичайними
   типами-записами, сумарними типами та протоколами.
2. **Додайте уточнення та контракти (`verum verify`)** — обмежте доменні
   інваріанти уточненнями `{ self > 0 }` або конструкціями `requires` /
   `ensures` та зніміть їх через конвеєр SMT Verum там, де важлива
   коректність.
3. **Оберіть рівень виконання (`verum run --tier`)** — запускайте одразу
   на інтерпретаторі VBC (байткоду Verum) (Рівень 0) або компілюйте у
   нативний машинний код через LLVM AOT (Рівень 1):

```bash
verum check app.vr                     # швидка перевірка типів
verum verify app.vr                    # зняття уточнень і контрактів через SMT
verum run --tier interpret app.vr      # Рівень 0: інтерпретатор VBC (скорочення: --interp)
verum run --tier aot app.vr            # Рівень 1: нативний бінарний файл LLVM (скорочення: --aot)
```

Почніть із перевірок часу виконання у профілі `application`, підвищуйте
критичні модулі до `@verify(static)` або `@verify(formal)` і переходьте до
`@verify(certified)` лише на тих межах, які потребують сертифікатів доведення.

Див. [Поступова верифікація](/uk/docs/verification/gradual-verification) і
[Рівні виконання](/uk/docs/architecture/runtime-tiers).

### 5. Пастка 54 неприв’язуваних ключових слів {#5-the-54-unbindable-keywords-gotcha}

Специфікація мови Verum резервує лише **3 базові ключові слова** (`let`,
`fn`, `is`), залишаючи більшість словника граматики контекстним. Проте на
практиці парсер наразі відхиляє **54** токени ключових слів у позиціях
прив’язки змінних.

Прив’язка звичних англійських слів, таких як `view`, `checked`, `match`, `in`,
`as`, `async`, `move`, `with`, `type`, `try`, `defer`, `static`, `const`,
`unsafe`, `public`, `private`, `mount`, `extern`, `unknown`, `typeof`,
`affine`, `linear`, `tensor`, `throws`, `finally`, або слів керування потоком
(`if`, `else`, `for`, `while`, `loop`, `break`, `continue`, `return`)
спричиняє `error<E071>`:

```verum
let view = get_slice();       // error<E071>: 'view' is a reserved keyword
let checked = validate(x);    // error<E071>: 'checked' is a reserved keyword

let slice_view = get_slice(); // OK
let is_checked = validate(x); // OK
```

Крім того, `mut`, `ref`, `self`, `Self`, `true` та `false` не можуть
використовуватися як імена змінних. Щоразу, коли ви натрапляєте на `E071`,
перейменуйте прив’язку на конкретніший іменник або додайте завершальне
підкреслення (`view_`).

Див. [Довідник ключових слів](/uk/docs/reference/keywords) для повної
класифікації граматики та [Діагностику](/uk/docs/reference/diagnostics) для
пояснень помилок.

## Куди рухатися далі {#where-to-go-next}

- **[Ваша перша година](/uk/docs/getting-started/first-hour)** — відкрийте Studio,
  запустіть програму та скрипт і наскрізно верифікуйте обмежений контракт.
- **[Привіт, світе](/uk/docs/getting-started/hello-world)** — створіть
  каркас проєкту через `verum new`, доведіть тип-уточнення та запустіть тести.
- **[Огляд мови](/uk/docs/getting-started/tour)** — ознайомтеся з типами,
  протоколами, контекстами, конкурентністю, верифікацією та метапрограмуванням.
- **Посібники з міграції з інших мов:**
  - [Міграція з Rust](/uk/docs/migrating/from-rust)
  - [Міграція з TypeScript](/uk/docs/migrating/from-typescript)
  - [Міграція з Go](/uk/docs/migrating/from-go)
- **[Огляд стандартної бібліотеки](/uk/docs/stdlib/overview)** — дослідіть
  колекції, ввід/вивід, мережу, конкурентність і модулі верифікації.
