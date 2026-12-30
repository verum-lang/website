---
sidebar_position: 3
title: "Текст (text)"
description: "Text, Char, рядки форматування, регулярні вирази, теговані літерали, згортання регістру, TextBuilder, числові текстові представлення."
status: partial
status_detail: "API для тексту та символів мають часткове покриття в інтерпретаторі та нативній збірці. До охоплених засобів контролю модулів належать базовий текст, символи, згортання регістру, конструктор (builder), форматування, регулярні вирази, теговані літерали, байти, copy-on-write та сховище. Числове форматування та регресійні тести зі спільним процесом зберігають обмеження."
status_defects:
  - area: "текст (text)"
    summary: "Залишаються два зафіксовані дефекти, і обидва проявляються лише тоді, коли кілька тестів ділять один процес: сортування через порівняння, яке повертає Less, і згортка (fold), що будує форматований рядок. Жоден із них не відтворюється в окремій програмі."
  - area: "символи (char)"
    summary: "Збережено два зонди (probes): для нечутливого до регістру порівняння ASCII та для однієї класифікації загальної категорії."
  - area: "числові представлення (numeric)"
    summary: "decimal — найслабший модуль у дереві: заперечення (negation) на цілочисельному отримувачі не диспетчеризується, і подальші збої випливають саме з цього. bigint завершено."
locale: "uk"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/uk/docs/stdlib/text"
---

# `core.text` — текст UTF-8, `Char`, форматування, регулярні вирази {#core-text-utf-8-text-char-formatting-regex}

> **Легенда статусів.** Див. [систему значків статусу стандартної бібліотеки](/uk/docs/stdlib/overview#stdlib-status-badge-system).
>
> Отримувач `Text` є другим за частотою використання типом у стандартній бібліотеці після `Int`,
> тому будь-який дефект у `Text` поширюється широко. Набір тестів відповідності в
> `core-tests/text/` фіксує кожну публічну поведінку API за допомогою `@test`, кожен
> алгебраїчний закон за допомогою `@property`/вичерпних переборів, кожну міжмодульну
> інтеграцію стандартної бібліотеки за допомогою `@test`, а кожен активний дефект — за допомогою регресійного тесту з `@ignore`.
> Коли дефект усувається, вилучення `@ignore` має негайно зробити тест зеленим.

`Text` — це рядковий тип Verum у кодуванні UTF-8: змінюваний на місці через `&mut`, зі
зберіганням коротких рядків (small-string storage) для невеликих значень. Його поля у вихідному коді:
`{ptr: &unsafe Byte, len: Int, cap: Int}`. Середовище виконання також відстежує володіння
сховищем; сама по собі ємність не визначає алокатор і не дає права звільняти
буфер. Ці поля не визначають переносимий зовнішній ABI.

- **Розміщення в кільцях (`core/rings.toml`):** `text.text`, `text.char` та `text.binary64` (розбір десяткових чисел у binary64 за IEEE 754) містяться в **Кільці 0 (`primitive`)**, а `Text` автоматично реекспортується через `core.prelude`. Парасольковий модуль `core.text` разом із `format`, `regex`, `builder`, `case_fold`, `tagged_literals` та `numeric` містяться в **Кільці 2 (`data`)**.
- **Шлях підключення:** `Text` доступний без `mount`; підключайте додаткові допоміжні засоби з `core.text.{...}`, `core.text.prelude.*` або конкретних підмодулів (`core.text.regex`, `core.text.builder`, `core.text.case_fold`, `core.text.numeric.*`).

### Вибір текстового API {#choosing-a-text-api}

| Потреба | API / Підмодуль | Чому |
|---|---|---|
| Загальні рядки UTF-8 | `Text` (`core.prelude`) | Зміна на місці через `&mut`, вбудоване зберігання коротких рядків, повні зрізи UTF-8 та ітератори |
| Інкрементальне складання в циклах | `TextBuilder` (`core.text.builder`) | Попередньо виділений буфер, що дозволяє уникнути квадратичних переалокацій під час дописування |
| Пошук за шаблоном і видобування | `Regex` (`core.text.regex`) | Рушій регулярних виразів чистою Verum, незалежний від рівня виконання |
| Інтерполяція та власне форматування | `f"..."` / `core.text.format` | Літерали форматування часу компіляції, а також `Formatter`, перетворення систем числення та допоміжні засоби `Display`/`Debug` |
| Нечутливе до регістру порівняння ASCII | `core.text.case_fold` | Згортання регістру та порівняння ASCII, сумісне з `NOCASE` у SQLite |
| Числові рядки довільної точності | `core.text.numeric.{bigint, decimal, rational}` | Точні цілі (`BigInt`), десяткові (`Decimal`, `BigDecimal`) та раціональні числа |

## Швидкий старт {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### Короткий довідник перетворень {#text-conversions}

| З → У | Ідіоматичний вираз | Примітки |
|---|---|---|
| `Text` → `&Text` | `&s` (або `&"literal"`) | Запозичення без копіювання; потрібне для параметрів `&Text` |
| `Text` → `&[Byte]` | `s.as_bytes()` | Зріз байтів UTF-8 без алокації |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | Перевіряє коректність UTF-8 |
| Повторна конкатенація → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | Уникає квадратичних переалокацій у циклах |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | Перевірений розбір із поверненням `Result` |
| Цілі й десяткові числа довільної точності | `core.text.numeric.{bigint, decimal}` | `BigInt` (`complete`) та `Decimal` |

| Файл | Що всередині | Статус |
|---|---|---|
| [`text.vr`](#text) | UTF-8 API для `Text`, ітератори (`Chars`, `ByteIter`, `CharIndices`, `Lines`, `TextMatches`, `TextMatchIndices`), `Utf8Error`, `Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | Класифікація `Char`, кодування UTF-16, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `TextAlignment`, `Sign`, `FmtResult`, `DebugStruct`/`Tuple`/`List`/`Map`, `WriteError`/`WriteErrorKind`, `LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`, `int_to_text`/`int_to_text_radix`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — сім операцій на рушії чистою Verum (`regex_engine.vr`), незалежно від рівня виконання | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | валідатори часу виконання `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (лише ASCII, SQLite `NOCASE`) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — інкрементальна побудова рядків | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `modular` | **stable / partial** (`BigInt`, `modular`, `Rational` — stable; `Decimal`, `BigDecimal` — partial) — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Словник статусів — спільний з інвентарем відповідності (`core-tests/INVENTORY.md`); кожен рядок модуля вище й у розділі [Відповідність та відомі обмеження](#conformance-defects) веде безпосередньо до теки його набору тестів відповідності:

| Статус | Значення |
|---|---|
| **complete** | Усе, що вимагає **stable**, плюс поріг покриття, який інвентаризація відповідності встановлює для найвищої оцінки: алгебраїчні закони закріплені тестами властивостей, міжмодульну інтеграцію стандартної бібліотеки перевірено, а висновки аудиту модуля реалізовано або маршрутизовано. Модуль **stable** переходить до **complete**, коли ці пункти виконано — ці два статуси не є синонімами. |
| **stable** | Кожен публічний метод перевірено тестами відповідності. Алгебраїчні закони закріплено вичерпними тестами або тестами властивостей на великих областях визначення. Міжмодульну інтеграцію стандартної бібліотеки перевірено. Інтерпретатор і AOT узгоджуються на кожному тесті. Безпечно покладатися у промисловій експлуатації. |
| **partial** | Підмножина публічного API перевірена тестами відповідності й стабільна. Решта перевіряється в `regression_test.vr` через тести з `@ignore`, що фіксують конкретні дефекти, які блокують покриття. Непроігнорована частина поверхні API є безпечною; усе інше задокументовано по кожному модулю в розділі «Відповідність та відомі обмеження». |
| **regression-only** | Модуль заблокований вищестоящими дефектами стандартної бібліотеки або рівня мови. Тести публічного API ще не проходять — існують лише регресійні тести з `@ignore` для фіксації форм помилок. Уникайте використання у промисловій експлуатації до підвищення статусу. |
| **undocumented** | Документація в цьому довіднику є авторитетною, але модуль ще не було проведено крізь набір тестів відповідності `core-tests/`. Поточна сторінка є максимально точним знімком вихідного коду; вона може розходитися з поведінкою часу виконання. |
| **unverified** | Набір тестів відповідності не запускався для цього модуля, тож жоден показник у його рядку не є вимірюванням. На відміну від **undocumented**, модуль ВЖЕ маршрутизовано в `core-tests/`, але жодного результату не зафіксовано з моменту перевірки життєздатності, яка почала його вимагати. |

`Text` реалізує: `Clone`, `Drop`, `PartialEq`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Unpin`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&Text>`, `From<Char>`,
`FromStr` (а також `FromStr` для кожного примітивного типу через `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Створення {#construction}

```verum
let s: Text = "hello";                 // статичний літерал (cap = 0)
let s2 = Text.new();                   // порожній
let s3 = Text.with_capacity(64);       // попереднє виділення пам'яті; len() == 0
let s4 = Text.try_with_capacity(1024); // відповідник із поверненням помилки
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // псевдонім для from_utf8 (псевдонім сумісності)
let s6 = Text.from_utf8_lossy(bytes);  // замінює некоректний UTF-8 на U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD для непарних сурогатів
let s9 = Text.from_char('A');          // односимвольний Text
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // літерал форматування
```

### Довжина та ємність {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` підраховує ініціалізовані байти UTF-8, включно з вбудованими байтами NUL.
`char_count()` підраховує скалярні значення Unicode. `as_bytes()` запозичує ініціалізовані
байти. Запасна ємність і кінцевий нульовий термінатор NUL перебувають за межами цього представлення.

#### Відстеження ємності {#capacity-tracking}

`capacity()` — це кількість байтів, яку може вмістити поточне сховище. Фіксоване текстове
значення повідомляє свою байтову довжину. `Text.with_capacity(n)` створює порожній текст
із місцем щонайменше для `n` байтів, коли `n` додатне. Недодатні запити
створюють порожній текст із нульовою ємністю.

Додавання за межі зарезервованої ємності розширює те саме текстове значення. Наприклад,
додавання байтів для `a` та `b` у `Text.with_capacity(1)` залишає
значення рівним `"ab"` із байтовою довжиною два.

`Text.try_with_capacity(n)` повідомляє про збої виділення пам'яті через `AllocError`.
Якщо додавання термінатора призвело б до переповнення, воно повертає
`AllocError.CapacityOverflow { requested: n }` ще до виділення.
`Text.with_capacity(n)` викликає паніку в разі збою виділення.

Власницька копія зберігає ініціалізовані байти. Запасна ємність належить
конкретному буферу. Використовуйте `reserve` на копії, коли їй потрібно місце для додаткових байтів.

Нативне копіювання передбачає живий, валідний запис `Text` та опорний буфер; воно
не валідує довільні небезпечні вказівники. Локальні змінні та параметри у володінні
використовують типізоване очищення з урахуванням володіння сховищем, яке надає операція виділення.
Присвоєння локальним змінним у володінні та полям записів звільняють їхнє попереднє сховище; байти літералів із пулу
залишаються спільними. Повне вивільнення в усіх контейнерах та при виняткових виходах
досі не верифіковано. Див.
[копіювання власницьких значень](../language/references.md#copying-owned-values).

### Індексування (за байтами та символами) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // сирий байт
s.char_at(byte_idx)  -> Maybe<Char>            // символ, що починається з byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-й скаляр Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // байтовий зсув n-го символу
s.is_char_boundary(idx) -> Bool                // безпечна точка поділу за байтами
```

`Text` **не** індексується за символами — `s[i]` було б неоднозначним у UTF-8
і навмисно не надається.

### Ітерування {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (розбиття за '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — див. нижче
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — див. нижче
s.to_chars()     -> List<Char>     // швидкий збір у список, МАТЕРІАЛІЗОВАНИЙ
```

Список містить по одному елементу на кожне скалярне значення Unicode у вихідному порядку. Наприклад, `"Aλ🙂".to_chars()` повертає `['A', 'λ', '🙂']`. Порожній текст дає порожній список.

:::danger{title="matches і match_indices повертають ПОРОЖНІЙ результат на Рівні 0"}
Перевірено, і це хибна відповідь, а не аварійне завершення:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // виконується нуль разів
```

Ручний прогін ітератора показує, що вже перший виклик `next()` відповідає
`Maybe.None`, тоді як обидва кроки, які виконує його тіло — `slice`, а потім
`find` — завершуються успішно, якщо записані безпосередньо в місці виклику в тій самій
програмі. Тож код, який підраховує входження, отримує нуль і працює далі.

Використовуйте `find` у циклі, просуваючись після кожного збігу, доки це виправлення не з'явиться.
:::

`lines`, `matches` та `match_indices` повертають ВЛАСНИЦЬКИЙ `Text`, а не `&Text` —
`Lines.next` повертає `Maybe<Text>`. Кожен рядок є новим виділенням пам'яті, тож
розбиття великого файлу на рядки коштує повторного виділення всього файлу.
Отримувачем є `&self`, і він залишається запозиченим на час життя ітератора; саме
ЕЛЕМЕНТИ є власницькими.

Чотири основні типи ітераторів (`Chars`, `ByteIter`, `CharIndices`, `Lines`)
реалізують `Iterator`, `IntoIterator` і `FusedIterator`; `TextMatches` та
`TextMatchIndices` реалізують `Iterator` і `IntoIterator`.

### Зрізи {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // байтовий діапазон
s.substring(start_byte, end_byte) -> Text      // байтовий діапазон (делегує до slice)
s.split_at(mid: Int) -> (Text, Text)           // поділ за байтом
```

`slice(start_byte, end_byte)` перевіряє як байтовий діапазон (`0 <= start <= end <= s.len()`), так і межі символів UTF-8 на обох кінцях, спричиняючи паніку, якщо будь-який індекс виходить за межі або потрапляє всередину багатобайтової кодової точки:

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### Предикати {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // кожен символ задовольняє is_numeric
s.is_alphabetic() -> Bool              // кожен символ задовольняє is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // кожен символ задовольняє is_whitespace; "" → false
s.is_blank() -> Bool                   // порожній або лише з пробільних символів
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Пошук {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // перший байтовий індекс (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // останній байтовий індекс
s.find_char(ch: Char) -> Maybe<Int>            // перший байт символу
s.index_of(needle: &Text) -> Maybe<Int>        // псевдонім для find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // кількість неперекривних входжень
s.count_matches(pattern: &Text) -> Int         // псевдонім count
```

### Розбиття {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // частини СПРАВА НАЛІВО
s.rsplitn(n: Int, sep: &Text) -> List<Text> // справа наліво; нерозбитий
                                            //   залишок є ОСТАННІМ елементом
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // зберігати роздільник
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // псевдонім split_whitespace
s.lines() -> Lines
```

> **Контракт порядку `rsplit`.**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]`, а
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — галузевий стандартний
> порядок справа наліво, закріплений контрольними тестами `regression_z_rsplit*` у
> `core-tests/text/text/regression_test.vr`.

### Обрізання та видалення префіксів/суфіксів {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // один Char без виділення односимвольного Text
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(rest) у разі збігу, інакше None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // rest у разі збігу, інакше self
s.remove_suffix(suffix: &Text) -> Text
```

### Перетворення регістру {#case-conversion}

```verum
s.to_uppercase() -> Text                       // повний Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // псевдонім
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // швидше; лише ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // перший символ у верхньому регістрі
s.to_title_case() -> Text                      // кожне слово з великої літери
s.swapcase() -> Text                           // верхній↔нижній регістр
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // на місці, &mut self
s.make_ascii_lowercase()
```

> **Перетворення регістру на місці.** `make_ascii_*` реалізовано як
> перебудова-і-присвоєння (`*self = self.to_ascii_*()`), що є коректним
> для кожної форми `Text` (вбудоване SSO-значення, статичний літерал, запис у купі).
> Покриття розрізняє кожне представлення через
> `regression_z_make_ascii_*` (по одному захисному тесту на кожен клас представлення).

### Заміна {#replacement}

`Text.replace` шукає зліва направо й перестрибує за кожен збіг.
Наприклад, `"ababa".replace(&"aba", &"X")` повертає `"Xba"`. Порожній
шаблон зберігає вхідне значення без змін. Якщо алокатор відхиляє розмір
тексту заміни, виклик збуджує паніку виділення пам'яті.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // усі збіги
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Мутація (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Додає десяткові цифри зі знаком до поточного буфера. |
| `s.push_byte(b: Byte)` | передбачає контекст валідного UTF-8 |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### Доповнення та вирівнювання по центру {#padding-centering}

`pad_left`, `pad_right` і `pad_center` вимірюють ширину в скалярних значеннях
Unicode. Кожна позиція доповнення вміщує один повний `Char`. Доповнення `é7`
зліва до ширини чотири символом `界` дає `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // вирівнювання праворуч, заповнення зліва
s.pad_right(width: Int, fill: Char) -> Text    // вирівнювання ліворуч, заповнення справа
s.pad_start(width: Int, fill: Char) -> Text    // псевдонім для pad_left
s.pad_end(width: Int, fill: Char) -> Text      // псевдонім для pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // числове доповнення нулями
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size пробілів
```

### Конкатенація / об'єднання / повторення / реверс {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // за скалярами Unicode
```

### Розбір і перетворення {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // паніка у разі невалідності
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // споживає значення
s.encode_utf16() -> List<Int>
```

`parse_float()` приймає повне десяткове число зі знаком, необов'язковою крапкою та
експонентою. Воно округляється до найближчого значення binary64, обираючи парну
мантису на точній середині інтервалу. Наприклад, `"0.75"` представляється
точно, а `"5e-324"` округлюється до найменшого додатного субнормального числа. Значення
за межами порогу переповнення округлюються до нескінченності відповідного знака.

`to_float()` зчитує десятковий префікс після початкових пробільних символів. Наприклад,
`"  +.75tail".to_float()` повертає `0.75`. Той самий вхід дає
`ParseError` при виклику `parse_float()`.

`FromStr` реалізовано для `Int`, `Int8`, `Int16`, `Int32`, `Int128`,
`UInt8`, `UInt16`, `UInt32`, `UInt64`, `UInt128`, `Float`, `Float32`,
`Bool` і самого `Text` (`Int64`/`ISize`, `USize` та `Float64`
успадковують `FromStr` через свої псевдоніми когерентності протоколів `Int`,
`UInt64` і `Float`).

### Побудова (інкрементальна) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // через AddAssign

// Для інтенсивної конкатенації краще використовувати TextBuilder (див. нижче)
```

### Підводні камені {#pitfalls}

- **байтовий індекс ≠ символьний індекс** — `s.find(&"…") -> Maybe<Int>` повертає
  байтовий зсув. Для зрізу за символьним зсувом потрібні `byte_index_of_char`
  або `char_indices()`.
- **Сховище літералів є спільним** — `truncate` створює власницьке сховище перед
  укороченням значення, підкріпленого літералом. Воно зберігає межі символів UTF-8
  і відхиляє від'ємні довжини. `clear` використовує ту саму операцію усічення.
- **Вставка / вилучення у змінюваному `Text`** — методи вставки й видалення
  символів, що задіюють розіменування `&mut Char`, мають відомі обмеження на
  деяких шляхах диспетчеризації; під час поступового формування рядків віддавайте
  перевагу `TextBuilder` або побудові зі зрізів.

### Типи помилок {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // реалізує Display, Debug, Eq
public type Utf16Error is { index: Int };              // реалізує Display, Debug, Eq
public type ParseError is { public message: Text };    // реалізує Display, Debug, Eq
```

---

## `Char` {#char}

`Char` — це скалярне значення Unicode (до `U+10FFFF`, за винятком
сурогатів).

### Класифікація ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Класифікація Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Перетворення {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // повний Unicode
c.make_ascii_uppercase()                                        // &mut self, на місці
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Кодування UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 або 4
c.len_utf16() -> Int                 // 1 або 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // повертає кількість записаних байтів
c.encode_utf16(buf: &mut [Int])  -> Int     // повертає кількість записаних кодових одиниць
```

### Категорії Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` повертає одну з 30 категорій, визначених у Unicode 17.0.
Наприклад, `'ǅ'` — це літера заголовкового регістру (`GeneralCategory.Lt`), а `'Ⅻ'` —
літерне число (`GeneralCategory.Nl`). Категорія `Cs` описує сурогатні кодові
позиції, які лежать поза діапазоном валідних значень `Char`.
[Дані Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Літера
    | Mn | Mc | Me                                // Знак (модифікатор)
    | Nd | Nl | No                                // Число
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Пунктуація
    | Sm | Sc | Sk | So                           // Символ
    | Zs | Zl | Zp                                // Роздільник
    | Cc | Cf | Cs | Co | Cn;                     // Інше
```

Групові предикати (`public pure fn`): `is_letter()`, `is_mark()`,
`is_number()`, `is_punctuation()`, `is_symbol()`, `is_separator()`,
`is_other()`. Реалізує `Debug`.

### `CharPattern` — протокол символьного предиката {#charpattern-character-predicate-protocol}

`CharPattern` реалізується для `Char` (збігається із самим собою), `fn(Char) -> Bool`
(довільний предикат), `AnyChar` (створюється через `char_any_of(&[c1, c2, ...])`)
та `CharRange` (створюється через `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // псевдонім
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Перевірка окремих символів за допомогою CharPattern:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches приймає &Text; використовуйте trim_matches_char для одного Char:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## Рядки форматування — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // формат Debug
let hex = f"{byte:02X}";                 // 2-символьний шістнадцятковий у верхньому регістрі
let pct = f"{ratio:.2%}";                // відсотки з 2 знаками після коми
let pad = f"{name:>20}";                 // вирівнювання праворуч, ширина 20
let lz  = f"{n:05}";                     // доповнення нулями, ширина 5
```

### Граматика специфікатора формату {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Поле | Значення |
|---|---|
| `fill` | будь-який символ (за замовчуванням: пробіл) |
| `align` | `<` ліворуч, `>` праворуч, `^` по центру |
| `sign` | `+` завжди, `-` лише для від'ємних (за замовчуванням), пробіл для початкового пробілу |
| `#` | альтернативна форма (`0x` для шістнадцяткових, `0b` для двійкових, ...) |
| `0` | доповнення нулями для чисел |
| `width` | ціле число; або `*` для зчитування з наступного аргументу |
| `precision` | ціле число; керує кількістю знаків дробових чисел / обрізанням рядків |
| `type` | `?` Debug, `x`/`X` шістнадцятковий, `o` вісімковий, `b` двійковий, `e`/`E` науковий, `%` відсотковий |

### Приклади {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // обрізання до 5 символів
```

---

## Форматування {#formatting-write}

:::note{title="Протокол байтового приймача Write"}
`core.text.format` не визначає окремого протоколу `Write` — [`core.io.protocols.Write`](/uk/docs/stdlib/io) є єдиним протоколом байтового приймача в стандартній бібліотеці. `core.text.format` надає `WriteError` / `WriteErrorKind`, реекспортує канонічні типи форматування з `core.base.protocols` і визначає спеціалізовані протоколи форматування чисел та допоміжні функції виведення.
:::

### `WriteError` і `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` і `WriteError.buffer_full()` є публічними конструкторами.
`WriteErrorKind` і `WriteError` реалізують `PartialEq`, `Eq`, `Display` та `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // за замовчуванням Left
public type Sign is Minus | Plus | Space;                 // за замовчуванням Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| Операція | Результат |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Вирівнювання ліворуч, заповнення пробілами, знак мінус для від'ємних чисел і десяткове виведення цілих чисел. |
| `spec.with_width(w)` | Встановлює мінімальну ширину поля. |
| `spec.with_precision(p)` | Встановлює точність. |
| `spec.with_align(a)` | Обирає вирівнювання ліворуч, праворуч або по центру. |
| `spec.with_fill(c)` | Обирає символ-заповнювач. |
| `spec.zero_padded()` | Обирає вирівнювання праворуч і заповнення нулями. |
| `spec.with_type(t)` | Обирає систему числення для цілих чисел за допомогою `'b'`, `'o'`, `'x'` або `'X'`. |
| `spec.alternate_form()` | Додає префікс системи числення, навіть для нуля. |

Кожен метод-конструктор повертає оновлену специфікацію. Наприклад, форматувальник із
`FormatSpec.new().with_type('x').alternate_form()` записує `0x0` для нуля та
`-0x8000000000000000` для `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Отримувач у кожній реалізації `Display` / `Debug` (`TextFormatter` — це псевдонім `Formatter`, визначений у `core.base.protocols` і реекспортований через `core.text.format`). `Formatter` надає власні методи запису (`write_str`, `write_char`, `write_bytes`, `write_int`, `write_float`), аксесори специфікації (`width`, `precision`, `align`, `fill`, `alternate`) і структуровані конструктори налагодження (`debug`, `debug_struct`, `debug_tuple`, `debug_list`, `debug_map`).

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### Спеціалізовані протоколи форматування {#specialized-formatting-protocols}

`core.text.format` визначає шість спеціалізованих протоколів форматування для альтернативних числових представлень:

| Протокол | Специфікатор формату | Метод | Вбудована реалізація |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

Зручні функції форматування в `core.text.format`:

```verum
int_to_text(n: Int) -> Text                      // десяткове; безпечно обробляє Int.MIN
int_to_text_radix(n: Int, radix: Int) -> Text    // основа 2..=36, малі літери
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // типова точність 6
format_upper_exp(value: &Float) -> Text          // типова точність 6
```

### Допоміжні засоби налагодження {#debug-helpers}

Конструктор запозичує свій призначений потік до завершення форматування. Використовуйте `field` для
структури або кортежу, `entry` для списку або мапи та `finish()`, щоб записати
представлення. Порядок членів відповідає порядку, у якому ви додавали значення.

| Конструктор | Члени | Приклад виведення |
|---|---|---|
| `DebugStruct` | Іменовані поля | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Позиційні поля | `Pair(12, 7)` |
| `DebugList` | Значення | `[start, a, bc]` |
| `DebugMap` | Пари ключ/значення | `{left: 1, right: 2}` |

Наприклад, функція може приймати змінюваний конструктор кортежу й форматувати обидві
координати через їхні реалізації `Debug`.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Створіть конструктор викликом `let mut fields = out.debug_tuple("Pair")`, а потім передайте
`&mut fields` та обидві координати у `pair_fields`.

`DebugList.entries` приймає `Iterator`, елемент якого реалізує `Debug`.
Конструктори мапи форматують кожен ключ перед його значенням. Коли член повертає
`FormatError`, конструктор зберігає цю помилку, пропускає наступні члени
та повертає її з `finish()`. Призначення зберігає свій попередній текст.
У разі успіху цільовий форматувальник застосовує свою активну специфікацію формату
до кожного записаного компонента.

### Функції виведення (потребують `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // чиста функція
format_debug_text(s: &Text) -> Text                   // чиста функція; Text у лапках та з екрануванням
format_display<T: Display>(value: &T) -> Text         // чиста функція
dbg<T: Debug>(value: T) -> T                          // виводить у stderr, пропускає значення далі
```

`FmtResult` — це `Result<(), FormatError>`, канонічний тип повернення для
`Display.fmt` і `Debug.fmt_debug`.

### Константи модуля та `core.text.prelude` {#module-constants-and-core-text-prelude}

Визначено в `core/text/mod.vr`:

```verum
public const SSO_CAPACITY: Int = 23;                // ємність короткого рядка в байтах
public const MAX_UTF8_BYTES: Int = 4;               // максимум байтів UTF-8 на один Char
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

Для файлів з інтенсивним форматуванням та виведенням у stdout/stderr команда `mount core.text.prelude.*;` вводить у область видимості `Text`, `Chars`, `print`, `println`, `eprint`, `eprintln`, `dbg`, `Formatter` та `FormatSpec` одним підключенням.

---

## Регулярні вирази (Regex) {#regex}

`Regex.new(pattern)` компілює шаблон один раз. Вона повертає `Result<Regex, RegexError>`. Помилка розбору повідомляє байтовий зсув, на якому розбір зупинився. Зберігайте значення `Regex`, щоб шукати в кількох текстах або застосовувати кілька операцій до того самого тексту.

| Метод | Результат | Значення |
|-------|-----------|----------|
| `is_match(text)` | `Bool` | Чи існує збіг |
| `find(text)` | `Maybe<Text>` | Перший збіг |
| `find_all(text)` | `List<Text>` | Усі неперекривні збіги |
| `replace(text, replacement)` | `Text` | Замінити перший збіг |
| `replace_all(text, replacement)` | `Text` | Замінити кожен збіг |
| `split(text)` | `List<Text>` | Сегменти тексту між збігами |
| `captures(text)` | `Maybe<List<Text>>` | Повний збіг, за яким ідуть нумеровані групи захоплення |
| `as_str()` | `Text` | Початковий шаблон |

### Рушій {#engine}

Усі сім операцій зіставлення запозичують одну й ту саму скомпільовану програму. [Зіставляч написано мовою Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Зіставляч підтримує такі конструкції.

| Можливість | Примітки |
|------------|----------|
| літерали, `\.` `\$` `\\` `\n` `\t` `\r` | екрановані літерали |
| `[a-z]`, `[^…]` | діапазони + екранування всередині класів |
| `\d \w \s` / `\D \W \S` | семантика ASCII |
| `.` | будь-який байт, окрім `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | жадібні, над БУДЬ-ЯКИМ атомом, включно з групами |
| `(…)` | позиційні захоплення; квантифікатори над групами використовують захоплення останнього повторення |
| `a\|b` (на верхньому рівні та в групах) | альтернатива з пріоритетом лівого варіанта (leftmost-first) |
| `^` `$` | якорі |

Зіставляч використовує пошук із поверненням (backtracking). Неоднозначні повторення можуть потребувати експоненційного часу відносно довжини вхідного тексту.

### Синтаксис заміни {#replacement-syntax}

Обидва методи заміни зчитують `$0` як увесь збіг, `$1`, `$2` і наступні числа як групи захоплення, а `$$` як один літеральний символ долара. Вони поглинають усі послідовні десяткові цифри в номері групи. Відсутня або незадіяна група дає порожній рядок. Символ долара, за яким іде звичайний текст, наприклад `$x`, залишається літеральним.

### Групи захоплення {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

Група, що не брала участі в зіставленні, дає порожній рядок.

---

## Теговані літерали {#tagged-literals}

Валідатори часу компіляції та часу виконання для тегованих рядкових літералів.
Розпізнавані теги (кожен компілюється у перевірку часу виконання `validate_<tag>(literal_text)`; паніка при `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (екранування за замовчуванням)
url#"https://example.com/search?q=${q}"        // → Url (URL-кодований)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Валідатори часу виконання {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // має починатися з { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // має починатися з SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (без урахування регістру);
public fn validate_uri(s: Text)  -> Bool   // має містити ://;
```

Ці валідатори є перевірками **структурної форми**, а не повноцінними парсерами —
вони відхиляють явно некоректні вхідні дані, але не гарантують
синтаксичної валідності. Для повної валідації передайте значення до
спеціалізованого парсера (`json.parse(&t)`, `sql.parse(&t)`, ...).

Невідомі теги стають користувацькими через `@meta_macro` — див.
[метапрограмування](/uk/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Інкрементальна побудова тексту без повторних виділень пам'яті. Підтримується
єдиним буфером `Text`, що зростає; амортизовано O(1) на байт.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // додає '\n'

let s = b.build();                       // клонує буфер (конструктор можна використовувати повторно)
let s2 = b.into_text();                  // споживає конструктор
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // додає text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // клонування
b.into_text() -> Text                      // споживання
b.clone()     -> TextBuilder
```

Реалізує `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Порівняння без урахування регістру {#case-folded-comparison}

Згортання регістру для підмножини ASCII — відповідає задокументованій семантиці
зіставлення `NOCASE` у SQLite. Не-ASCII байти проходять без змін; для повного
згортання регістру Unicode (`CaseFolding.txt`, статус = C+S+T) підключіть
пакет `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Згортання регістру
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// Порівняння — без виділення пам'яті; побайтове без урахування регістру
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Функція | Поведінка |
|---------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; інакше без змін |
| `fold_byte_ascii(b)` | Байтовий варіант — викликач попередньо перевірив ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Перетворення всього рядка в нижній регістр ASCII; не-ASCII не змінюються |
| `compare_ascii_nocase(a, b)` | `Ordering` — лексикографічне порівняння за згорнутими байтами |
| `equal_ascii_nocase(a, b)` | Булева рівність, ранній вихід |

Використовується модулем `core.database.sqlite.native.l2_record.collation.NOCASE`,
що є стандартним зіставленням, яке нативний порт SQLite надає «з коробки».

---

## Числові текстові представлення {#numeric-text-representations}

П'ять підмодулів у складі `core.text.numeric` (див. [`core.text.numeric`](./decimal.md) щодо повного довідника):

| Модуль | Тип | Призначення |
|---|---|---|
| `decimal` | `Decimal` *(приватні `coefficient`, `scale`)* | Фіксована точність (масштаб 0..=18, 64-бітне знакове ціле `Int` як коефіцієнт). Кодек PG `NUMERIC`. Фінансові навантаження. |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | Знакове ціле довільної точності (фрагменти з основою `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal` *(приватні `coefficient`, `scale`)* | Аналог `Decimal` із коефіцієнтом `BigInt`. Масштаб до 1024. |
| `rational` | `Rational` *(приватні `numerator`, `denominator`)* | Точна раціональна арифметика в канонічній скоротній формі (НСД Евкліда). |
| `modular` | (вільні функції) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

Покриття стандартних протоколів у `core.text.numeric`:

- `Decimal` реалізує `Clone`, `Copy`, `Display`, `Debug`, `PartialEq`, `Eq` та `Ord`.
- `RoundingMode` реалізує `Clone`, `Copy`, `Display`, `Debug`, `PartialEq` та `Eq`.
- `BigInt`, `BigDecimal` і `Rational` реалізують `Clone`, `Display`, `Debug`, `PartialEq`, `Eq` та `Ord`.
- Усі п'ять типів помилок (`DecimalError`, `BigIntError`, `BigDecimalError`, `RationalError`, `ModularError`) реалізують `Clone`, `Display`, `Debug`, `PartialEq` та `Eq`.

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`. `RoundingMode` — це `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` — одне з:
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`.

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

Константи: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
Множення виконується класичним шкільним алгоритмом O(N×M); ділення використовує алгоритм D Кнута.

### `BigDecimal` {#bigdecimal}

Така сама поверхня API, як у `Decimal`, але з коефіцієнтом `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Точна раціональна арифметика. Завжди в канонічному (скороченому за НСД) вигляді. API включає
`add` / `sub` / `mul` / `div` / `reciprocal`, а також `parse_rational`.

### `modular` {#modular}

Теоретико-числові вільні функції над `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) де a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Примітки щодо реалізації {#implementation-notes}

- **Зберігання**: інтерпретатор може кодувати до шести байтів UTF-8 безпосередньо у
  значенні. Більші значення використовують дескриптор і байтове сховище. Нативне сховище
  має окреме представлення; жодна з цих схем не є переносимим ABI рівня вихідного коду.
- **Декодування UTF-8.** У разі збою `from_utf8` повертає `Utf8Error`, чий метод
  `valid_up_to()` дає довжину валідного префікса в байтах.
  `from_utf8_lossy` видає один символ U+FFFD для кожної максимальної підчастини некоректної
  послідовності. Наприклад, `E2 82 41` декодується як `�A`, а `FF FF` декодується як
  `��`. Публічний метод `push_byte` очікує, що викликач зберігатиме валідний
  UTF-8. Для довільних вхідних даних використовуйте байтову колекцію.
  [Стандарт Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` проти `Text`**: `&Text` — запозичена форма (дешева для передавання);
  `Text` — власницька. Протоколи на кшталт `AsRef<Text>` дають більшості API змогу приймати будь-яку з них.
- **Вартість конкатенації**: `s + &t` виділяє новий `Text`. Для інтенсивної
  побудови рядків використовуйте `TextBuilder`.

## Приклад — лічильник частоти слів {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## Відповідність та відомі обмеження {#conformance-defects}

Набір тестів `core-tests/text/` фіксує контракт для кожного підмодуля:

| Підмодуль | Статус | Набір тестів відповідності та поточні примітки |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — розрізнення імен у межах області видимості `mount` для `core.text.ParseError` проти `core.cli.error.ParseError` залишається обмеженим у користувацькому AOT-коді. |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — базова класифікація й кодування Unicode проходять під інтерпретатором; окремі граничні регресії залишаються на відстеженні. |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — згортання регістру лише для ASCII (семантика SQLite `NOCASE`; не-ASCII байти проходять без змін) проходить під інтерпретатором. |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — інкрементальна побудова тексту проходить під інтерпретатором. |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — використовує явні локальні прив'язки розіменування для допоміжних функцій форматування `&Primitive` (див. нижче). |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — компіляція регулярних виразів чистою Verum, пошук, захоплення, розбиття та заміна проходять під інтерпретатором. |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — структурні валідатори для тегованих літералів JSON, SQL і URI проходять під інтерпретатором. |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — арифметичне заперечення та залежні операції залишаються частковими. |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — цілочисельна арифметика довільної точності проходить під інтерпретатором. |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — конструктори й перевірки знака проходять; додавання та множення залишаються частковими. |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — точна скорочена раціональна арифметика проходить під інтерпретатором. |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — НСД, модульне піднесення до степеня/обернення/квадратний корінь, простота та КТО проходять під інтерпретатором. |

### Ключові обмеження компілятора та середовища виконання {#highest-leverage-open-defects}

На користувачів `core.text` впливають два обмеження рівня компілятора:

| Область | Поточне обмеження |
|---|---|
| Розв'язання імен з урахуванням `mount` у AOT | У нативних AOT-збірках некваліфіковане ім'я `ParseError` у коді користувача може конфліктувати між `core.text.ParseError` і `core.cli.error.ParseError`; явно кваліфікуйте шлях, коли підключено обидва модулі. |
| Авто-розіменування посилань на примітиви | Прямий виклик методу з отримувачем за значенням на параметрі `&Primitive` (`value.to_hex()`) може передавати біти посилання замість розіменованого скаляра; `core.text.format` уникає цього через явні локальні прив'язки розіменування. |

#### Контракт форматування {#formatting-contract}

Вільні функції стандартної бібліотеки форми `public fn f(value: &Primitive)`,
що викликають метод із `self` за значенням на `value`, матеріалізують
розіменування через локальне зв'язування:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // матеріалізує у свіжий регістр Int
    v.to_hex()
}
```

Прямий виклик `value.to_hex()` передає регістр CBGR-посилання замість
розіменованого значення `Int`, а скорочений запис `(*value).to_hex()` в
інтерпретаторі згортається назад у ту саму форму диспетчеризації. Матеріалізація
`let v: Int = *value;` гарантує чисту передачу скалярного значення (той самий
шаблон використовується у `format_lower_exp` і `format_upper_exp` через
`float_to_exp(*value, 6, false)`).

#### Контракт диспетчеризації методів примітивів {#architectural-rule-pinned-by-the-b-close}

Примітивні типи, які поділяють спільний базовий NaN-упакований вид часу
виконання (`Char → Int`, `Byte → Int`, `Float32 → Float`), потребують явних
обробників диспетчеризації методів для методів з аргументом `&mut`, чиє
пониження `@intrinsic("...")` не спрацьовує у звичайних користувацьких точках
виклику методів (наприклад, `ch.encode_utf8(...)`), оскільки динамічна
диспетчеризація методів індексується за видом отримувача під час виконання.

## Див. також {#see-also}

- [`base`](/uk/docs/stdlib/base) — протоколи `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/uk/docs/stdlib/io) — `Read` / `Write` для потокового текстового введення/виведення.
- [`collections`](/uk/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Мова → типи-уточнення](/uk/docs/language/refinement-types) — напр., `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
