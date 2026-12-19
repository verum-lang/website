---
sidebar_position: 3
title: text
description: "Text, Char, рядки форматування, регулярні вирази, теговані літерали, згортання регістру, TextBuilder, текстові представлення чисел."
status: partial
status_detail: "API для тексту та символів мають часткове покриття в інтерпретаторі та нативному бекенді. Охоплені перевірки модулів включають базовий текст, символи, згортання регістру, TextBuilder, форматування, регулярні вирази, теговані літерали, байти, копіювання при записі (copy-on-write) та сховище. Числове форматування та регресійні випадки в спільному процесі зберігають обмеження. Виклики зрізу поза межами діапазону тихо обмежуються замість дотримання задекларованого контракту меж; див. розділ «Зрізування»."
status_defects:
  - area: "Текст (text)"
    summary: "Залишаються дві зафіксовані проблеми, і обидві проявляються лише тоді, коли кілька тестів ділять один процес: сортування через порівняння, що повертає Less, і згортання, яке будує форматований рядок. Жодна не відтворюється в окремій програмі."
  - area: "Символи (char)"
    summary: "Збережено дві перевірки для регістронезалежного порівняння ASCII та для однієї класифікації загальної категорії."
  - area: "Числа (numeric)"
    summary: "Модуль `decimal` є найслабшим у дереві — заперечення на цілочисельному отримувачі не диспетчеризується, і наступні збої випливають саме з цього. `bigint` завершено."
locale: "uk"
canonicalId: "stdlib/text"
canonicalSha256: "1403ba6c408636d6"
slug: "/uk/docs/stdlib/text"
---

# `core.text` — Текст UTF-8, Char, форматування, регулярні вирази {#core-text-utf-8-text-char-formatting-regex}

> **Легенда статусів.** Див. [систему значків статусу стандартної бібліотеки](/uk/docs/stdlib/overview#stdlib-status-badge-system).
>
> Отримувач `Text` — найуживаніший тип у стандартній бібліотеці після `Int`,
> тому будь-який дефект у `Text` поширюється дуже широко. Набір тестів відповідності у
> `core-tests/text/` фіксує кожну поведінку публічного API за допомогою `@test`, кожен
> алгебраїчний закон за допомогою `@property`/вичерпних переборів, кожну крос-модульну
> інтеграцію в стандартній бібліотеці за допомогою `@test`, а кожен активний дефект — за допомогою
> регресійного тесту з `@ignore`. Коли дефект закривається, видалення `@ignore` має
> одразу зробити тест зеленим.

`Text` — це рядковий тип Verum: UTF-8, змінний на місці через `&mut`, зі
зберіганням коротких рядків (SSO) для невеликих значень. Його вихідні поля —
`{ptr: &unsafe Byte, len: Int, cap: Int}`. Середовище виконання також відстежує володіння
сховищем; сама лише місткість не ідентифікує алокатор і не дозволяє звільняти
буфер. Ці поля не визначають переносимого зовнішнього ABI.

| Файл | Що в ньому | Статус |
|---|---|---|
| [`text.vr`](#text) | `Text` + понад 100 методів API | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` + класифікація, перетворення, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `Alignment`, `Sign`, `DebugStruct`/`Tuple`/`List`/`Map`, `Write`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — 7 операцій на рушії чистого Verum (`regex_engine.vr`), незалежному від рівня виконання | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | Валідатори часу виконання `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite NOCASE) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — інкрементальна побудова рядків | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `Modular` | **unverified** — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Словник статусів — той самий, який використовує `core-tests/`. Зверніть увагу, що рядки вище не містять посилання на теку відповідності, тому, на відміну від інших сторінок стандартної бібліотеки, тут нічого не можна звірити безпосередньо із самим реєстром набору тестів:

| Статус | Значення |
|---|---|
| **complete** | Усе, чого вимагає **stable**, плюс поріг покриття, заданий реєстром відповідності для найвищої оцінки: алгебраїчні закони зафіксовані тестами властивостей, перевірена крос-модульна інтеграція в межах стандартної бібліотеки, а висновки аудиту модуля впроваджені або маршрутизовані. Модуль зі статусом **stable** переходить у **complete**, коли ці вимоги виконано — це не синоніми. |
| **stable** | Кожен публічний метод перевірено тестами відповідності. Алгебраїчні закони зафіксовано вичерпними або широкодоменними тестами властивостей. Крос-модульну інтеграцію у стандартній бібліотеці перевірено. Інтерпретатор і AOT погоджуються на кожному тесті. Безпечно використовувати в продакшені. |
| **partial** | Підмножина публічного API перевірена тестами відповідності і стабільна. Решта перевіряється в `regression_test.vr` через тести з `@ignore`, які фіксують конкретні дефекти, що блокують покриття. Неігнорована частина API є безпечною; усе інше задокументовано по кожному модулю в розділі «Відкриті дефекти». |
| **regression-only** | Модуль заблокований висхідними дефектами стандартної бібліотеки або рівня мови. Тести публічного API ще не проходять — існують лише регресійні тести з `@ignore`, які фіксують форму помилок. Уникайте використання в продакшені до підвищення статусу. |
| **undocumented** | Документація в цьому довіднику є авторитетною, але модуль ще не проведено через набір тестів відповідності `core-tests/`. Поточна сторінка є максимально точним знімком вихідного коду і може відхилятися від поведінки під час виконання. |
| **unverified** | Набір тестів відповідності не запускався для цього модуля, тому жоден запис у його рядку не є вимірюванням. На відміну від **undocumented**, модуль ВЖЕ включено до `core-tests/`, але жодного результату не зафіксовано з часу перевірки життєздатності, яка почала його вимагати. |

`Text` реалізує: `Clone`, `Drop`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&str>`, `From<Char>`,
`FromStr` (і `FromStr` для кожного примітивного типу через `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Конструювання {#construction}

```verum
let s: Text = "hello";                 // статичний літерал (cap = 0)
let s2 = Text.new();                   // порожній
let s3 = Text.with_capacity(64);       // попередньо виділити пам'ять; len() == 0
let s4 = Text.try_with_capacity(1024); // аналог із поверненням помилки
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // псевдонім для from_utf8 (для сумісності)
let s6 = Text.from_utf8_lossy(bytes);  // замінює пошкоджений UTF-8 на U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD на непарних сурогатах
let s9 = Text.from_char('A');          // Text з одного символу
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // літерал форматування
```

### Довжина та місткість {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` підраховує ініціалізовані байти UTF-8, включно з вбудованими нульовими байтами (NUL).
`char_count()` підраховує скалярні значення Unicode. `as_bytes()` запозичує ініціалізовані
байти. Запасна місткість і кінцевий NUL-термінатор не входять до цього представлення.

#### Відстеження місткості {#capacity-tracking}

`capacity()` — це кількість байтів, яку може вмістити поточне сховище. Фіксоване текстове
значення повідомляє свою байтову довжину. `Text.with_capacity(n)` створює порожній текст
із місцем щонайменше для `n` байтів, коли `n` додатне. Недодатні запити
створюють порожній текст із нульовою місткістю.

Додавання понад зарезервовану місткість розширює те саме текстове значення. Наприклад,
додавання байтів для `a` і `b` у `Text.with_capacity(1)` залишає
значення рівним `"ab"` із байтовою довжиною два.

`Text.try_with_capacity(n)` повідомляє про збої виділення пам’яті через `AllocError`.
Коли додавання термінатора призвело б до переповнення, метод повертає
`AllocError.CapacityOverflow { requested: n }` ще до виділення пам’яті.
`Text.with_capacity(n)` панікує при збої виділення пам’яті.

Власна копія зберігає ініціалізовані байти. Запасна місткість належить
конкретному буферу. Використовуйте `reserve` на копії, коли їй знадобиться місце для додаткових байтів.

Нативне копіювання передбачає живий, валідний запис `Text` та опорний буфер; воно
не валідує довільні небезпечні (`unsafe`) вказівники. Локальні змінні та параметри у володінні
використовують типізоване очищення з володінням сховищем, наданим операцією виділення пам’яті.
Присвоєння локальним змінним у володінні та полям записів звільняють їхнє попереднє сховище; байти пулу літералів
залишаються спільними. Повне повернення пам’яті в усіх контейнерах і при виняткових виходах
досі не верифіковане. Див.
[копіювання значень у володінні](../language/references.md#copying-owned-values).

### Індексування (за байтами та символами) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // сирий байт
s.char_at(byte_idx)  -> Maybe<Char>            // символ, що починається з byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-й скаляр Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // байтове зміщення n-го символу
s.is_char_boundary(idx) -> Bool                // безпечна межа розбиття за байтами
```

`Text` **не** індексується за символами — запис `s[i]` був би неоднозначним для UTF-8
і навмисно не надається.

### Ітерація {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (розбиття за '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — див. нижче
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — див. нижче
s.to_chars()     -> List<Char>     // скорочення для збирання у список, МАТЕРІАЛІЗОВАНИЙ
```

Список містить по одному елементу на кожне скалярне значення Unicode в початковому порядку. Наприклад, `"Aλ🙂".to_chars()` дає `['A', 'λ', '🙂']`. Порожній текст дає порожній список.

:::danger{title="`matches` і `match_indices` повертають ПОРОЖНЬО на Рівні 0"}
Перевірено, і це хибна відповідь, а не аварійне завершення:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // виконується нуль разів
```

Ручне просування ітератора показує, що вже перший виклик `next()` відповідає
`Maybe.None`, тоді як обидва кроки, які виконує його тіло — `slice`, а потім
`find`, — спрацьовують успішно, якщо записати їх безпосередньо в місці виклику в тій самій
програмі. Отже, код, що підраховує входження, отримує нуль і працює далі.

Використовуйте `find` у циклі, просуваючись за кожен збіг, доки цю помилку не буде виправлено.
:::

`lines`, `matches` та `match_indices` повертають ВЛАСНИЙ (`owned`) `Text`, а не `&Text` —
`Lines.next` повертає `Maybe<Text>`. Кожен рядок є новим виділенням пам’яті, тому
розбиття великого файлу на рядки коштує ще одного повного копіювання файлу. Отримувач
є `&self` і залишається запозиченим на час життя ітератора; саме ЕЛЕМЕНТИ
перебувають у володінні.

Усі чотири типи ітераторів реалізують `Iterator`, `IntoIterator` і
`FusedIterator`.

### Зрізування {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // байтовий діапазон
s.substring(start_char, end_char) -> Text      // символьний діапазон
s.split_at(mid: Int) -> (Text, Text)           // розбиття за байтом
```

:::warning

**Відоме обмеження:** `slice` не забезпечує дотримання власного
контракту меж під час інтерпретації. Задеклароване тіло містить перевірку —
`assert(end >= start && end <= len, "slice end out of bounds")` — однак
інтерпретатор замість цього тихо обмежує індекси:

```verum
fn main() {
    let s: Text = "hello";
    print(f"1..3  -> {s.slice(1, 3)}");
    print(f"1..99 -> {s.slice(1, 99)}");
    print(f"9..99 -> {s.slice(9, 99)}");
    print(f"3..1  -> {s.slice(3, 1)}");
}
```

```text
1..3  -> el
1..99 -> ello
9..99 ->
3..1  ->
```

Останні три виклики всі виходять за межі, і жоден про це не повідомляє. Перевіряйте
індекси відносно `s.len()` самостійно, замість того щоб покладатися на `assert` для
виявлення помилки — режим збою, якого слід очікувати, це зріз, що тихо повертає менше,
ніж ви запитали, а не паніка.

:::

### Предикати {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // кожен символ is_numeric
s.is_alphabetic() -> Bool              // кожен символ is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // кожен символ is_whitespace; "" → false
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
s.count_matches(pattern: &Text) -> Int         // псевдонім для count
```

### Розбиття {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // частини СПРАВА НАЛІВО
s.rsplitn(n: Int, sep: &Text) -> List<Text> // справа наліво; нерозділений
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
> `"a,b,c".rsplit(",")` → `["c", "b", "a"]` і
> `"a,b,c,d".rsplitn(2, ",")` → `["d", "a,b,c"]` — галузевий стандарт
> порядку справа наліво. Зафіксовано тестом
> `core-tests/text/text/regression_test.vr::regression_z_rsplit*`.

### Обрізання та видалення префіксів/суфіксів {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(залишок) при збігу, інакше None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // залишок при збігу, інакше self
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
s.swapcase() -> Text                           // верхній↔нижній
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // на місці, &mut self
s.make_ascii_lowercase()
```

> **Перетворення регістру на місці.** `make_ascii_*` реалізовано як
> перебудову з присвоєнням (`*self = self.to_ascii_*()`), що коректно
> для кожної форми `Text` (вбудоване значення SSO, статичний літерал, запис у купі).
> Покриття розрізняє кожне представлення через
> `regression_z_make_ascii_*` (по одному запобіжнику на кожен клас представлення).

### Заміна {#replacement}

`Text.replace` шукає зліва направо й перестрибує кожен знайдений збіг.
Наприклад, `"ababa".replace(&"aba", &"X")` повертає `"Xba"`. Порожній
шаблон зберігає вхідний текст без змін. Якщо алокатор відхиляє розмір
тексту заміни, виклик спричиняє паніку виділення пам’яті.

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
| `s.push_byte(b: Byte)` | передбачає валідний контекст UTF-8 |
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

### Доповнення та центрування {#padding-centering}

`pad_left`, `pad_right` і `pad_center` вимірюють ширину у скалярних
значеннях Unicode. Кожна позиція доповнення містить один повний `Char`. Доповнення `é7`
ліворуч до ширини чотири символом `界` дає `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // вирівнювання праворуч, заповнення ліворуч
s.pad_right(width: Int, fill: Char) -> Text    // вирівнювання ліворуч, заповнення праворуч
s.pad_start(width: Int, fill: Char) -> Text    // псевдонім для pad_left
s.pad_end(width: Int, fill: Char) -> Text      // псевдонім для pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // числове доповнення нулями
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size пробілів
```

### Конкатенація / об’єднання / повторення / реверс {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // за скалярами Unicode
```

### Розбір та перетворення {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // панікує при невалідному вводі
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // поглинає значення
s.encode_utf16() -> List<Int>
```

`parse_float()` приймає повне десяткове число зі знаком із необов’язковою крапкою та
експонентою. Воно округлюється до найближчого значення binary64, обираючи парну
мантису в точній середині інтервалу. Наприклад, `"0.75"` представляється
точно, а `"5e-324"` округлюється до найменшого додатного субнормального числа. Значення,
що перевищують поріг переповнення, округлюються до нескінченності відповідного знака.

`to_float()` зчитує десятковий префікс після початкових пробільних символів. Наприклад,
`"  +.75tail".to_float()` повертає `0.75`. Той самий ввід повертає
`ParseError` у `parse_float()`.

`FromStr` реалізовано для кожного примітиву: `Int`, `Int8`, `Int16`,
`Int32`, `Int64`, `Int128`, `UInt8`, `UInt16`, `UInt32`, `UInt64`,
`UInt128`, `ISize`, `USize`, `Float`, `Float32`, `Float64`, `Bool`,
та самого `Text`.

### Побудова (інкрементальна) {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // через AddAssign

// Інтенсивна конкатенація: надавайте перевагу TextBuilder (див. нижче)
```

### Підводні камені {#pitfalls}

- **індекс байта ≠ індекс символу** — `s.find("…") -> Maybe<Int>` повертає
  байтове зміщення. Зрізування за символьним зміщенням потребує `byte_index_of_char`
  або `char_indices()`.
- **Сховище літералів є спільним** — `truncate` створює власне сховище перед
  укороченням значення, що спирається на літерал. Метод зберігає межі символів UTF-8
  і відхиляє від’ємні довжини. `clear` використовує ту саму операцію укорочення.
- **Вставка / видалення з кінця у змінному `Text` викликає розіменування `&mut Char`** —
  див. `core-tests/text/char/audit.md §A` щодо активного класу дефектів.

### Типи помилок {#error-types}

```verum
public type Utf8Error  is { valid_up_to: Int };       // реалізує Display, Debug, Eq
public type Utf16Error is { index: Int };             // реалізує Display, Debug, Eq
public type ParseError is { message: Text };          // реалізує Display, Debug, Eq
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
Наприклад, `'ǅ'` — це заголовна літера (`GeneralCategory.Lt`), а `'Ⅻ'` —
літерне число (`GeneralCategory.Nl`). Категорія `Cs` описує сурогатні кодові
позиції, які лежать поза діапазоном валідних значень `Char`.
[Дані Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Літера
    | Mn | Mc | Me                                // Діакритичний знак
    | Nd | Nl | No                                // Число
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Пунктуація
    | Sm | Sc | Sk | So                           // Символ
    | Zs | Zl | Zp                                // Розділювач
    | Cc | Cf | Cs | Co | Cn;                     // Інше
```

Групові предикати: `is_letter()`, `is_mark()`, `is_number()`,
`is_punctuation()`, `is_symbol()`, `is_separator()`, `is_other()`.
Реалізує `Debug`.

### `CharPattern` — протокол предикатів {#charpattern-predicate-trait}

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

// Використовується в Text.trim_matches, Text.split тощо
s.trim_matches(char_any_of(&[' ', '\t', '\n']))
```

---

## Рядки форматування — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // формат Debug
let hex = f"{byte:02X}";                 // 2-символьний hex у верхньому регістрі
let pct = f"{ratio:.2%}";                // відсотки з 2 десятковими знаками
let pad = f"{name:>20}";                 // вирівнювання праворуч, ширина 20
let lz  = f"{n:05}";                     // доповнення нулями до ширини 5
```

### Граматика специфікатора формату {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Поле | Значення |
|---|---|
| `fill` | будь-який символ (типово: пробіл) |
| `align` | `<` ліворуч, `>` праворуч, `^` по центру |
| `sign` | `+` завжди, `-` лише від’ємні (типово), пробіл для початкового пробілу |
| `#` | альтернативна форма (`0x` для hex, `0b` для двійкової системи, ...) |
| `0` | доповнення чисел нулями |
| `width` | ціле число або `*` для зчитування з наступного аргументу |
| `precision` | ціле число; керує кількістю знаків дробової частини / обрізанням рядків |
| `type` | `?` Debug, `x`/`X` шістнадцятковий, `o` вісімковий, `b` двійковий, `e`/`E` науковий, `%` відсотки |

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

## Форматування та `Write` {#formatting-write}

### Протокол `Write` {#write-protocol}

Куди записується форматований вивід.

```verum
public type Write is protocol {
    fn write(&mut self, bytes: &[Byte]) -> IoResult<Int>;
    fn write_str(&mut self, s: &Text)   -> IoResult<()>;       // типова реалізація
    fn write_char(&mut self, c: Char)   -> IoResult<()>;       // типова реалізація
    fn flush(&mut self)                 -> IoResult<()>;
};
```

### `WriteError` і `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

WriteError.io()           -> WriteError
WriteError.buffer_full()  -> WriteError
```

`WriteErrorKind` реалізує `Eq`, `Display`, `Debug`. `WriteError`
реалізує `Eq`, `Display`, `Debug`.

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // типово Left
public type Sign is Minus | Plus | Space;                 // типово Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    fill: Char,
    align: TextAlignment,
    sign: Sign,
    width: Maybe<Int>,
    precision: Maybe<Int>,
    alternate: Bool,
    format_type: Maybe<Char>,
};
```

| Операція | Результат |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Вирівнювання ліворуч, заповнення пробілами, знак мінус для від’ємних чисел і десятковий вивід цілих чисел. |
| `spec.with_width(w)` | Встановлює мінімальну ширину поля. |
| `spec.with_precision(p)` | Встановлює точність. |
| `spec.with_align(a)` | Обирає вирівнювання ліворуч, праворуч або по центру. |
| `spec.with_fill(c)` | Обирає символ заповнення. |
| `spec.zero_padded()` | Обирає вирівнювання праворуч і заповнення нулями. |
| `spec.with_type(t)` | Обирає основу системи числення цілих чисел за допомогою `'b'`, `'o'`, `'x'` або `'X'`. |
| `spec.alternate_form()` | Додає префікс основи системи числення, навіть для нуля. |

Кожен метод-будівельник повертає оновлену специфікацію. Наприклад, форматер, що використовує
`FormatSpec.new().with_type('x').alternate_form()`, записує `0x0` для нуля і
`-0x8000000000000000` для `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Отримувач у кожній реалізації `Display` / `Debug`. Реалізує `Write`.

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"({self.x}, {self.y})")
    }
}

```

### Допоміжні засоби Debug {#debug-helpers}

Будівельник запозичує свій призначений буфер до завершення форматування. Використовуйте `field` для
запису або кортежу, `entry` для списку або відображення, та `finish()` для запису
представлення. Порядок елементів відповідає порядку, у якому ви додали значення.

| Будівельник | Елементи | Приклад виводу |
|---|---|---|
| `DebugStruct` | Іменовані поля | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Позиційні поля | `Pair(12, 7)` |
| `DebugList` | Значення | `[start, a, bc]` |
| `DebugMap` | Пари ключ/значення | `{left: 1, right: 2}` |

Наприклад, функція може приймати змінний будівельник кортежу й форматувати обидві
координати через їхні реалізації `Debug`.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Створіть будівельник через `let mut fields = out.debug_tuple("Pair")`, а потім передайте
`&mut fields` і дві координати до `pair_fields`.

`DebugList.entries` приймає `Iterator`, елементи якого реалізують `Debug`.
Будівельники відображень форматують кожен ключ перед його значенням. Коли елемент повертає
`FormatError`, будівельник зберігає цю помилку, пропускає наступні елементи
та повертає її з `finish()`. Призначення зберігає свій попередній текст.
У разі успіху цільовий форматер застосовує свою активну специфікацію форматування
до кожного компонента, який записує.

### Функції виведення (вимагають `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // чиста
format_display<T: Display>(value: &T) -> Text         // чиста
dbg<T: Debug>(value: T) -> T                          // виводить у stderr, повертає значення без змін
```

`FormatResult` — це `Result<(), FormatError>`, канонічний тип повернення для
`Display.fmt` і `Debug.fmt_debug`.

---

## Регулярні вирази (Regex) {#regex}

`Regex.new(pattern)` компілює шаблон один раз. Вона повертає `Result<Regex, RegexError>`. Помилка розбору повідомляє байтове зміщення, на якому розбір зупинився. Зберігайте значення `Regex`, щоб шукати в кількох текстах або застосовувати кілька операцій до одного тексту.

| Метод | Результат | Значення |
|--------|--------|---------|
| `is_match(text)` | `Bool` | Чи існує збіг |
| `find(text)` | `Maybe<Text>` | Перший збіг |
| `find_all(text)` | `List<Text>` | Усі неперекривні збіги |
| `replace(text, replacement)` | `Text` | Замінити перший збіг |
| `replace_all(text, replacement)` | `Text` | Замінити кожен збіг |
| `split(text)` | `List<Text>` | Сегменти тексту між збігами |
| `captures(text)` | `Maybe<List<Text>>` | Повний збіг, за яким ідуть нумеровані групи захоплення |
| `as_str()` | `Text` | Початковий шаблон |

### Рушій {#engine}

Усі сім операцій зіставлення запозичують одну й ту саму скомпільовану програму. [Механізм зіставлення написано на Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Механізм зіставлення підтримує такі конструкції.

| Можливість | Примітки |
|---------|-------|
| літерали, `\.` `\$` `\\` `\n` `\t` `\r` | екрановані літерали |
| `[a-z]`, `[^…]` | діапазони + екранування всередині класу |
| `\d \w \s` / `\D \W \S` | семантика ASCII (v1) |
| `.` | будь-який байт, окрім `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | жадібні, над БУДЬ-ЯКИМ атомом, включно з групами |
| `(…)` | позиційні захоплення; квантифікатори груп використовують захоплення останнього повторення |
| `a\|b` (верхній рівень і в групах) | альтернація «найлівіший-перший» |
| `^` `$` | якорі |

Механізм зіставлення використовує пошук із поверненням (backtracking). Неоднозначні повторення можуть займати експоненційний час від довжини вхідних даних.

### Синтаксис заміни {#replacement-syntax}

Обидва методи заміни зчитують `$0` як увесь збіг, `$1`, `$2` і наступні числа як групи захоплення, а `$$` — як один літеральний знак долара. Вони поглинають усі послідовні десяткові цифри в номері групи. Відсутня група або група, що не брала участі у збігу, підставляє порожній рядок. Знак долара, за яким іде звичайний текст, наприклад `$x`, залишається літеральним.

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

Група, яка не брала участі у збігу, підставляє порожній рядок.

---

## Теговані літерали {#tagged-literals}

Валідатори часу компіляції та часу виконання для тегованих рядкових літералів.
Розпізнані теги (кожен компілюється у перевірку часу виконання `validate_<tag>(literal_text)`;
паніка при `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (екранування типово)
url#"https://example.com/search?q=${q}"        // → Url (URL-кодування)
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
вони відхиляють явно некоректний ввід, але не гарантують
синтаксичної валідності. Для повної валідації передайте значення через
спеціалізований парсер (`json.parse(&t)`, `sql.parse(&t)`, ...).

Невідомі теги стають користувацькими через `@meta_macro` — див.
[метапрограмування](/uk/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Інкрементальна побудова тексту без багаторазового виділення пам’яті. Спирається на
єдиний зростаючий буфер `Text`; амортизована складність O(1) на байт.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // додає '\n'

let s = b.build();                       // клонує буфер (будівельник можна використовувати повторно)
let s2 = b.into_text();                  // поглинає будівельник
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_line(text: &Text)                   // додає text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // клонування
b.into_text() -> Text                      // поглинання
b.clone()     -> TextBuilder
```

Реалізує `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Порівняння зі згортанням регістру {#case-folded-comparison}

Згортання регістру для підмножини ASCII — відповідає задокументованій семантиці
сортування `NOCASE` у SQLite. Не-ASCII байти проходять без змін; для повного
згортання регістру Unicode (`CaseFolding.txt`, статус = C+S+T) підключіть
пакет `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Згортання
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello".into());     // "hello"

// Порівняння — не виділяє пам'ять; побайтове без урахування регістру
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Функція | Поведінка |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; інакше тотожність |
| `fold_byte_ascii(b)` | Байтовий варіант — викликач попередньо перевірив ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Перетворення всього рядка ASCII у нижній регістр; не-ASCII не змінюються |
| `compare_ascii_nocase(a, b)` | `Ordering` — лексикографічне порівняння за згорнутими байтами |
| `equal_ascii_nocase(a, b)` | Булева рівність із раннім виходом |

Використовується в `core.database.sqlite.native.l2_record.collation.NOCASE`,
що є правилом порівняння (collation), яке нативний порт SQLite надає з коробки.

---

## Текстові представлення чисел {#numeric-text-representations}

П’ять підмодулів у складі `core.text.numeric`:

| Модуль | Тип | Призначення |
|---|---|---|
| `decimal` | `Decimal { coefficient: Int, scale: Int }` | Фіксована точність (масштаб 0..=18, коефіцієнт i64). Кодек PG `NUMERIC`. Фінансові навантаження. |
| `bigint` | `BigInt { sign: Bool, digits: List<Int> }` | Ціле число зі знаком довільної точності (фрагменти за основою `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal { coefficient: BigInt, scale: Int }` | Споріднений із `Decimal` тип із коефіцієнтом `BigInt`. Масштаб до 1024. |
| `rational` | `Rational { num: BigInt, den: BigInt }` | Точна раціональна арифметика в канонічній скороченій формі (НСД Евкліда). |
| `modular` | (вільні функції) | `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `is_probable_prime`, `crt`, `crt2` |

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

`DecimalError` є одним із таких варіантів:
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
Множення виконується класичним шкільним методом O(N×M); ділення використовує алгоритм D Кнута.

### `BigDecimal` {#bigdecimal}

Такий самий інтерфейс, як у `Decimal`, але з коефіцієнтом `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Точна раціональна арифметика. Завжди в канонічній формі (скорочена на НСД). API включає
`add` / `sub` / `mul` / `div` / `inv`, а також `parse_rational`.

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
  має окреме представлення; жодне з цих компонувань не є переносимим ABI на рівні вихідного коду.
- **Декодування UTF-8.** У разі помилки `from_utf8` повертає `Utf8Error`, чий
  метод `valid_up_to()` дає довжину валідного префікса в байтах.
  `from_utf8_lossy` видає один `U+FFFD` для кожної максимальної підчастини некоректної
  послідовності. Наприклад, `E2 82 41` декодується в `�A`, а `FF FF` декодується в
  `��`. Публічний метод `push_byte` очікує, що викликач зберігатиме валідний
  UTF-8. Для довільного вводу використовуйте байтову колекцію.
  [Стандарт Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` проти `Text`**: `&Text` — це запозичена форма (дешева для передавання);
  `Text` — власна форма. Протоколи на кшталт `AsRef<Text>` дають змогу більшості API приймати обидві форми.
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

## Відповідність та дефекти {#conformance-defects}

Набір тестів `core-tests/text/` фіксує контракт; кожен підмодуль має власний
`audit.md`, що каталогізує відкриті дефекти + поверхні розходження.

| Підмодуль | Статус | Що його стримує | Аудит |
|---|---|---|---|
| `text/text` | **partial** | §Y залишається відкритим на Рівні 1. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md) |
| `text/char` | **partial** | Два незначні фіксатори з `@ignore` — залишок §B та перевірка §D. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/char/audit.md) |
| `text/case_fold` | **stable** | Зелений поза висхідним каскадом `Text.eq`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold/audit.md) |
| `text/builder` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder/audit.md) |
| `text/format` | **stable** | Аудит описує обхідний шлях §H; відповідна регресія кодогенерації залишається з `@ignore`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) |
| `text/regex` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex/audit.md) |
| `text/tagged_literals` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals/audit.md) |
| `text/numeric/decimal` | **partial** | Диспетчеризація §A `Int.neg`, далі каскад §B / §C. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal/audit.md) |
| `text/numeric/bigint` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint/audit.md) |
| `text/numeric/bigdecimal` | **stable** | Конструктори та запобіжники знака тримаються; add / mul каскадно залежать від закриття bigint. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal/audit.md) |
| `text/numeric/rational` | **stable** | Каскадно залежить від закриття bigint. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational/audit.md) |
| `text/numeric/modular` | **stable** | Поза транзитивним блоком §A. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular/audit.md) |

### Відкриті дефекти з найбільшим впливом {#highest-leverage-open-defects}

Закриття дефекту області видимості `mount` на шляху AOT каскадно усунуло б решту
прогалин тестування на шляху AOT:

| ID | Поверхня | Оцінка зусиль | Розблоковані тести |
|---|---|---|---|
| §Y | Перевірка типів AOT поважає імена в області видимості `mount`, щоб `core.text.ParseError` перемагав `core.cli.error.ParseError` у коді користувача | середня (`crates/verum_types/src/infer/modules.rs`) | 1 + невідома кількість інших (шлях AOT) |
| §H | Фундаментальне авторозіменування `(&Primitive).value_self_method()` у `compile_method_call` (обхідний шлях додано в stdlib; виправлення кодогенерації позначено `@ignore` як `regression_h_ref_int_to_hex_auto_deref_pinned`) | багатосесійна кодогенерація VBC (байткоду Verum) | 1 (і знімає обов’язок дисципліни let-зв’язування з розіменуванням по всій stdlib) |

Перевірки інтерпретатора та решта обмежень бекенду зафіксовані у
[`core-tests/text/text/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md).
Див. §Y щодо гіпотези про область видимості `mount` в AOT та
[`core-tests/text/format/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md)
§H щодо дефекту авторозіменування посилань. Бібліотека використовує обхідний шлях
із локальним `let`-зв’язуванням для останнього; це не закриває проблему компілятора.

#### Контракт форматування {#formatting-contract}

Кожна вільна функція стандартної бібліотеки форми `public fn f(value: &Primitive)`,
яка викликає метод зі значенням `self` (value-self) на `value`, ПОВИННА матеріалізувати розіменування
через локальне зв’язування:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // матеріалізує у свіжий регістр Int
    v.to_hex()
}
```

Гола форма `value.to_hex()` тихо передає біти вказівника CBGR (посилання з поколіннями та повноваженнями)
як аргумент `self: Int` (диспетчер трактує регістр посилання
як регістр значення) і видає сміття — `format_hex(&255)`
повернув `"-6c00000002"` замість `"ff"`. Скорочений запис `(*value).to_hex()`
згортається назад у диспетчеризацію голого отримувача поточною
кодогенерацією Рівня 0 і НЕ виживає. Споріднений патерн уже
встановлено у `format_lower_exp` / `format_upper_exp` (які використовують
`float_to_exp(*value, 6, false)`).

#### Архітектурне правило, зафіксоване закриттям §B {#architectural-rule-pinned-by-the-b-close}

Кожен примітивний тип, який NaN-пакується у сторонній вид `Value` (`Char →
Int`, `Byte → Int`, `Float32 → Float`, …), ПОВИНЕН мати перехоплювач шляху `CallM`,
зареєстрований для кожного методу з `&mut`-аргументом, чиє зниження в опкод інтринсика
НЕ спрацьовує зі звичайних місць виклику методів користувача. Шляхи інтринсиків
`CharSubOpcode` / `ByteSubOpcode` / … покривають форму інлайново зниженого виклику
(оголошення `@intrinsic("…")`), але звичайний користувацький виклик `ch.encode_utf8(...)`
знижується до `CallM`, який індексується за видом отримувача під час виконання — а вид `Char`
під час виконання це `Int`. Без перехоплювача кожен такий виклик панікує з повідомленням
«method '…' not found on receiver of runtime kind 'Int'». Фіксація: знайдіть через grep кожну
гілку `<Foreign>SubOpcode::<Method>` у `crates/verum_vbc/src/interpreter/dispatch_table/handlers/`
і переконайтеся, що її відповідник міститься в ланцюжку перехоплення
`method_dispatch::handle_call_method`.

## Див. також {#see-also}

- [`base`](/uk/docs/stdlib/base) — протоколи `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/uk/docs/stdlib/io) — `Read` / `Write` для потокового текстового вводу/виводу.
- [`collections`](/uk/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Мова → типи-уточнення](/uk/docs/language/refinement-types) — наприклад, `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
