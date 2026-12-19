---
sidebar_position: 3
title: "Текст (text)"
description: "Text, Char, форматные строки, регулярные выражения, тегированные литералы, свёртывание регистра, TextBuilder, числовые текстовые представления."
status: partial
status_detail: "API для работы с текстом и символами имеют частичное покрытие в интерпретаторе и нативном бэкенде. Покрытые модули включают базовый текст, символы, свёртывание регистра, построитель строк, форматирование, регулярные выражения, тегированные литералы, байты, copy-on-write и хранилище. Числовое форматирование и регрессионные сценарии в общем процессе сохраняют ограничения. Вызовы срезов за пределами границ выполняют молчаливое усечение вместо проверки объявленного контракта границ; см. раздел «Срезы»."
status_defects:
  - area: "текст"
    summary: "Остаются две зафиксированные проблемы, и обе проявляются только при совместном запуске нескольких тестов в одном процессе: сортировка с помощью компаратора, возвращающего Less, и свёртка, формирующая форматированную строку. Ни одна из них не воспроизводится в отдельной программе."
  - area: "символы"
    summary: "Сохраняются две проверки: для регистронезависимого сравнения ASCII и для одной из общих категорий классификации символов."
  - area: "числовые представления"
    summary: "`decimal` — наиболее слабый модуль в дереве: отрицание на целочисленном получателе не диспетчеризуется, из чего следуют остальные сбои ниже по цепочке. Модуль `bigint` завершён."
locale: "ru"
canonicalId: "stdlib/text"
canonicalSha256: "d2290a6f07619bb0"
slug: "/ru/docs/stdlib/text"
---

# `core.text` — текст UTF-8, Char, форматирование, регулярные выражения {#core-text-utf-8-text-char-formatting-regex}

> **Обозначения статусов.** См. [систему значков статуса стандартной библиотеки](/ru/docs/stdlib/overview#stdlib-status-badge-system).
>
> Получатель `Text` — второй по частоте использования тип в стандартной библиотеке после `Int`, поэтому любой дефект в `Text` распространяется широко. Набор тестов соответствия в `core-tests/text/` фиксирует каждое поведение публичного API с помощью `@test`, каждый алгебраический закон — с помощью `@property`/исчерпывающих прогонов, каждую межмодульную интеграцию со стандартной библиотекой — с помощью `@test`, а каждый активный дефект — с помощью регрессионного теста с `@ignore`. Когда дефект закрывается, удаление `@ignore` должно сразу делать тест зелёным.

`Text` — строковый тип Verum: кодировка UTF-8, изменяемый на месте через `&mut`, с хранением коротких строк встроенно (small-string storage). Его поля в исходном представлении: `{ptr: &unsafe Byte, len: Int, cap: Int}`. Среда выполнения также отслеживает владение хранилищем; одной только ёмкости недостаточно для определения аллокатора или освобождения буфера. Эти поля не определяют переносимый внешний ABI.

| Файл | Содержимое | Статус |
|---|---|---|
| [`text.vr`](#text) | `Text` + поверхность API из более чем 100 методов | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` + классификация, преобразования, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `Alignment`, `Sign`, `DebugStruct`/`Tuple`/`List`/`Map`, `Write`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — 7 операций на движке, написанном на чистом Verum (`regex_engine.vr`), не зависит от уровня выполнения | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | Валидаторы времени выполнения `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite NOCASE) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — инкрементальное построение строк | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `Modular` | **unverified** — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Словарь статусов — тот же, что используется в `core-tests/`. Обратите внимание, что строки выше не содержат ссылок на папку соответствия, поэтому, в отличие от других страниц стандартной библиотеки, здесь ничего нельзя сверить с собственным журналом набора тестов:

| Статус | Значение |
|---|---|
| **complete** | Всё, что требует **stable**, плюс порог покрытия, установленный инвентарём соответствия для высшей оценки: алгебраические законы закреплены property-тестами, межмодульная интеграция со стандартной библиотекой верифицирована, а результаты аудита модуля исправлены или распределены по задачам. Модуль **stable** переходит в **complete** после выполнения этих условий — эти два статуса не синонимы. |
| **stable** | Каждый публичный метод проверен тестами соответствия. Алгебраические законы закреплены исчерпывающими или крупнодоменными property-тестами. Межмодульная интеграция со стандартной библиотекой верифицирована. Интерпретатор и AOT согласуются на каждом тесте. Безопасно использовать в продакшене. |
| **partial** | Подмножество публичного API прошло тесты соответствия и стабильно. Остальное проверяется в `regression_test.vr` через тесты с `@ignore`, закрепляющие конкретные дефекты, которые блокируют покрытие. Неигнорируемая поверхность API безопасна; всё остальное задокументировано по каждому модулю в разделе «Открытые дефекты» («Open defects»). |
| **regression-only** | Модуль заблокирован вышестоящими дефектами стандартной библиотеки / уровня языка. Тесты публичного API ещё не проходят — существуют только регрессионные тесты с `@ignore`, фиксирующие форму ошибок. Избегайте использования в продакшене до повышения статуса. |
| **undocumented** | Документация в этом справочнике является авторитетной, но модуль ещё не проведён через набор тестов соответствия `core-tests/`. Текущая страница представляет собой снимок исходного кода по принципу «наилучшего приближения»; она может расходиться с поведением во время выполнения. |
| **unverified** | Набор тестов соответствия не запускался для этого модуля, поэтому ни одна запись в этой строке не является измерением. Отличие от **undocumented**: модуль ВКЛЮЧЁН в `core-tests/`, но с момента проверки живучести, которая начала требовать записи результата, ни один результат зафиксирован не был. |

`Text` реализует: `Clone`, `Drop`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&str>`, `From<Char>`,
`FromStr` (и FromStr для каждого примитивного типа через Text), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Создание {#construction}

```verum
let s: Text = "hello";                 // статический литерал (cap = 0)
let s2 = Text.new();                   // пустая строка
let s3 = Text.with_capacity(64);       // предварительное выделение; len() == 0
let s4 = Text.try_with_capacity(1024); // вариант с возвратом ошибки
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // псевдоним для from_utf8 (для совместимости)
let s6 = Text.from_utf8_lossy(bytes);  // заменяет некорректный UTF-8 на U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD для непарных суррогатов
let s9 = Text.from_char('A');          // Text из одного символа
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // форматный литерал
```

### Длина и ёмкость {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` подсчитывает инициализированные байты UTF-8, включая встроенные байты NUL.
`char_count()` подсчитывает скалярные значения Unicode. `as_bytes()` заимствует
инициализированные байты. Свободная ёмкость и завершающий NUL-терминатор в это представление не входят.

#### Отслеживание ёмкости {#capacity-tracking}

`capacity()` — количество байтов, которое может вместить текущее хранилище. Фиксированное
текстовое значение сообщает свою длину в байтах. `Text.with_capacity(n)` создаёт пустой текст
с местом не менее чем для `n` байтов, если `n` положительно. Неположительные запросы
создают пустой текст с нулевой ёмкостью.

Добавление данных сверх зарезервированной ёмкости расширяет то же текстовое значение. Например,
добавление байтов `a` и `b` в `Text.with_capacity(1)` оставляет значение равным `"ab"`
с длиной в два байта.

`Text.try_with_capacity(n)` сообщает об ошибках выделения памяти через `AllocError`.
Если добавление терминатора приводит к переполнению, метод возвращает
`AllocError.CapacityOverflow { requested: n }` до выделения памяти.
`Text.with_capacity(n)` вызывает панику при сбое выделения памяти.

Владеющая копия сохраняет инициализированные байты. Свободная ёмкость принадлежит
конкретному буферу. Используйте `reserve` на копии, когда ей требуется место для новых байтов.

Нативное копирование предполагает живую, корректную запись `Text` и поддерживающий буфер; оно
не проверяет произвольные небезопасные указатели. Владеющие локальные переменные и параметры
используют типизированную очистку, при которой владение хранилищем передаётся выделяющей операцией.
Присваивания владеющим локальным переменным и полям записей освобождают их предыдущее хранилище; байты пула литералов
остаются общими. Полное освобождение памяти во всех контейнерах и при исключительных выходах
пока не верифицировано. См.
[копирование владеющих значений](../language/references.md#copying-owned-values).

### Индексирование (по байтам и символам) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // сырой байт
s.char_at(byte_idx)  -> Maybe<Char>            // символ, начинающийся в byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-е скалярное значение Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // байтовое смещение n-го символа
s.is_char_boundary(idx) -> Bool                // безопасная точка разбиения по байтам
```

`Text` **не** индексируется по символам — выражение `s[i]` было бы неоднозначным для UTF-8
и намеренно не предоставляется.

### Итерация {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (разбиение по '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — см. ниже
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — см. ниже
s.to_chars()     -> List<Char>     // быстрый сбор в список (МАТЕРИАЛИЗОВАННЫЙ)
```

Список содержит по одному элементу на каждое скалярное значение Unicode в исходном порядке. Например, `"Aλ🙂".to_chars()` даёт `['A', 'λ', '🙂']`. Пустой текст даёт пустой список.

:::danger{title="`matches` и `match_indices` возвращают пустой результат на Уровне 0"}
Проверено, и это неверный ответ, а не аварийное завершение:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // выполняется ноль раз
```

При ручном прогоне итератора уже первый вызов `next()` возвращает
`Maybe.None`, тогда как оба шага, которые выполняет его тело — `slice` и затем
`find`, — успешно срабатывают, если записать их в точке вызова в той же
программе. В результате вызывающий код, подсчитывающий вхождения, получает ноль и продолжает выполнение.

Используйте `find` в цикле, сдвигаясь за каждое найденное совпадение, пока исправление не будет внесено.
:::

`lines`, `matches` и `match_indices` возвращают ВЛАДЕЮЩИЕ значения `Text`, а не `&Text` —
`Lines.next` возвращает `Maybe<Text>`. Каждая строка представляет собой новое выделение памяти, поэтому
разбиение большого файла на строки повторно выделяет память под весь объём файла.
Получатель имеет тип `&self` и остаётся заимствованным на время жизни итератора;
владеющими являются именно ЭЛЕМЕНТЫ.

Все четыре типа итераторов реализуют `Iterator`, `IntoIterator` и
`FusedIterator`.

### Срезы {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // диапазон байтов
s.substring(start_char, end_char) -> Text      // диапазон символов
s.split_at(mid: Int) -> (Text, Text)           // разбиение по байту
```

:::warning

**Известное ограничение:** `slice` не обеспечивает соблюдение
собственного контракта границ при интерпретации. Объявленное тело содержит утверждение —
`assert(end >= start && end <= len, "slice end out of bounds")`, — но
интерпретатор вместо этого молча усекает индексы:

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

Последние три вызова выходят за пределы границ, и ни один из них об этом не сообщает. Проверяйте
индексы относительно `s.len()` самостоятельно, не полагаясь на то, что `assert`
перехватит ошибку: следует ожидать молчаливого возврата меньшего фрагмента, чем запрошено, а не паники.

:::

### Предикаты {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // для каждого символа выполняется is_numeric
s.is_alphabetic() -> Bool              // для каждого символа выполняется is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // для каждого символа выполняется is_whitespace; "" → false
s.is_blank() -> Bool                   // пустая строка или только пробельные символы
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### Поиск {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // первый байтовый индекс (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // последний байтовый индекс
s.find_char(ch: Char) -> Maybe<Int>            // первый байт символа
s.index_of(needle: &Text) -> Maybe<Int>        // псевдоним для find
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // количество непересекающихся вхождений
s.count_matches(pattern: &Text) -> Int         // псевдоним для count
```

### Разбиение {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // части СПРАВА НАЛЕВО
s.rsplitn(n: Int, sep: &Text) -> List<Text> // справа налево; неразбитый
                                            //   остаток является ПОСЛЕДНИМ элементом
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // сохранять разделитель
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // псевдоним для split_whitespace
s.lines() -> Lines
```

> **Контракт порядка `rsplit`.**
> `"a,b,c".rsplit(",")` → `["c", "b", "a"]`, а
> `"a,b,c,d".rsplitn(2, ",")` → `["d", "a,b,c"]` — стандартный для индустрии
> порядок справа налево. Зафиксировано тестами
> `core-tests/text/text/regression_test.vr::regression_z_rsplit*`.

### Обрезка и удаление префиксов/суффиксов {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // Some(rest) при совпадении, иначе None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // rest при совпадении, иначе self
s.remove_suffix(suffix: &Text) -> Text
```

### Преобразование регистра {#case-conversion}

```verum
s.to_uppercase() -> Text                       // полный Unicode
s.to_lowercase() -> Text
s.to_upper() -> Text                           // псевдоним
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // быстрее; только ASCII
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // первый символ в верхнем регистре
s.to_title_case() -> Text                      // каждое слово с заглавной буквы
s.swapcase() -> Text                           // верхний↔нижний регистр
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // на месте, &mut self
s.make_ascii_lowercase()
```

> **Преобразование регистра на месте.** `make_ascii_*` реализован как
> пересборка и присваивание (`*self = self.to_ascii_*()`), что корректно
> для любой формы `Text` (встроенное SSO-значение, статический литерал, запись в куче).
> Покрытие различает каждое представление через
> `regression_z_make_ascii_*` (по одной проверке на каждый класс представления).

### Замена {#replacement}

`Text.replace` ищет слева направо и перескакивает за каждое найденное совпадение.
Например, `"ababa".replace(&"aba", &"X")` возвращает `"Xba"`. Пустой
шаблон сохраняет исходную строку. Если аллокатор отклоняет размер текста
с заменами, вызов порождает панику выделения памяти.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // все совпадения
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Мутация (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Добавляет десятичные цифры со знаком в текущий буфер. |
| `s.push_byte(b: Byte)` | предполагает корректный контекст UTF-8 |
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

### Выравнивание и заполнение {#padding-centering}

`pad_left`, `pad_right` и `pad_center` измеряют ширину в скалярных значениях
Unicode. Каждая позиция заполнения вмещает один полный `Char`. Дополнение `é7` слева
до ширины четыре символом `界` даёт `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // выравнивание по правому краю, заполнение слева
s.pad_right(width: Int, fill: Char) -> Text    // выравнивание по левому краю, заполнение справа
s.pad_start(width: Int, fill: Char) -> Text    // псевдоним для pad_left
s.pad_end(width: Int, fill: Char) -> Text      // псевдоним для pad_right
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // дополнение нулями для чисел
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size пробелов
```

### Конкатенация, объединение, повторение и разворот {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // по скалярным значениям Unicode
```

### Разбор и преобразование {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // паникует при некорректном значении
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // поглощает значение
s.encode_utf16() -> List<Int>
```

`parse_float()` принимает полную десятичную запись со знаком и необязательной точкой
и экспонентой. Она округляет до ближайшего значения binary64, выбирая чётную
мантиссу в точной середине. Например, `"0.75"` представляется точно, а
`"5e-324"` округляется до наименьшего положительного субнормального числа. Значения
за порогом переполнения округляются до знаковой бесконечности.

`to_float()` считывает десятичный префикс после начальных пробельных символов. Например,
`"  +.75tail".to_float()` возвращает `0.75`. Та же входная строка даёт
`ParseError` в `parse_float()`.

`FromStr` реализован для каждого примитива: `Int`, `Int8`, `Int16`,
`Int32`, `Int64`, `Int128`, `UInt8`, `UInt16`, `UInt32`, `UInt64`,
`UInt128`, `ISize`, `USize`, `Float`, `Float32`, `Float64`, `Bool` и
самого `Text`.

### Инкрементальная сборка {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // через AddAssign

// При интенсивной конкатенации предпочитайте TextBuilder (см. ниже)
```

### Подводные камни {#pitfalls}

- **индекс байта ≠ индекс символа** — `s.find("…") -> Maybe<Int>` возвращает
  байтовое смещение. Для среза по символьному смещению требуются `byte_index_of_char`
  или `char_indices()`.
- **Хранилище литералов разделяется** — `truncate` создаёт владеющее хранилище перед
  укорочением значения, опирающегося на литерал. Метод сохраняет границы символов UTF-8
  и отклоняет отрицательные длины. `clear` использует ту же операцию усечения.
- **Вставка / извлечение из конца изменяемого `Text` вызывает разыменование `&mut Char`** —
  см. `core-tests/text/char/audit.md §A` для описания активного класса дефектов.

### Типы ошибок {#error-types}

```verum
public type Utf8Error  is { valid_up_to: Int };       // реализует Display, Debug, Eq
public type Utf16Error is { index: Int };             // реализует Display, Debug, Eq
public type ParseError is { message: Text };          // реализует Display, Debug, Eq
```

---

## `Char` {#char}

`Char` — скалярное значение Unicode (вплоть до `U+10FFFF`, исключая
суррогаты).

### Классификация ASCII {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Классификация Unicode {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### Преобразование {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // полный Unicode
c.make_ascii_uppercase()                                        // &mut self, на месте
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### Кодирование UTF-8 / UTF-16 {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3 или 4
c.len_utf16() -> Int                 // 1 или 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // возвращает число записанных байтов
c.encode_utf16(buf: &mut [Int])  -> Int     // возвращает число записанных кодовых единиц
```

### Категории Unicode {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` возвращает одну из 30 категорий, определённых стандартом Unicode 17.0.
Например, `'ǅ'` — заглавная буква в титульном регистре (`GeneralCategory.Lt`), а `'Ⅻ'` —
буквенное число (`GeneralCategory.Nl`). Категория `Cs` описывает суррогатные кодовые
точки, которые находятся вне диапазона допустимых значений `Char`.
[Данные Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Буква
    | Mn | Mc | Me                                // Знак
    | Nd | Nl | No                                // Число
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // Пунктуация
    | Sm | Sc | Sk | So                           // Символ
    | Zs | Zl | Zp                                // Разделитель
    | Cc | Cf | Cs | Co | Cn;                     // Прочее
```

Групповые предикаты: `is_letter()`, `is_mark()`, `is_number()`,
`is_punctuation()`, `is_symbol()`, `is_separator()`, `is_other()`.
Реализует `Debug`.

### `CharPattern` — протокол-предикат {#charpattern-predicate-trait}

`CharPattern` реализуется для `Char` (совпадает с самим собой), `fn(Char) -> Bool`
(произвольный предикат), `AnyChar` (создаётся через `char_any_of(&[c1, c2, ...])`)
и `CharRange` (создаётся через `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // псевдоним
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Используется в Text.trim_matches, Text.split и др.
s.trim_matches(char_any_of(&[' ', '\t', '\n']))
```

---

## Форматные строки — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Формат Debug
let hex = f"{byte:02X}";                 // 2-символьный шестнадцатеричный в верхнем регистре
let pct = f"{ratio:.2%}";                // проценты с 2 знаками после запятой
let pad = f"{name:>20}";                 // выравнивание по правому краю, ширина 20
let lz  = f"{n:05}";                     // дополнение нулями, ширина 5
```

### Грамматика спецификатора формата {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Поле | Значения |
|---|---|
| `fill` | любой символ (по умолчанию: пробел) |
| `align` | `<` по левому краю, `>` по правому краю, `^` по центру |
| `sign` | `+` всегда, `-` только для отрицательных (по умолчанию), пробел для ведущего пробела |
| `#` | альтернативная форма (`0x` для шестнадцатеричной, `0b` для двоичной, ...) |
| `0` | дополнение нулями для чисел |
| `width` | целое число; или `*` для чтения из следующего аргумента |
| `precision` | целое число; управляет числом знаков дробной части / усечением строки |
| `type` | `?` Debug, `x`/`X` шестнадцатеричный, `o` восьмеричный, `b` двоичный, `e`/`E` экспоненциальный, `%` проценты |

### Примеры {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // усечь до 5 символов
```

---

## Форматирование и `Write` {#formatting-write}

### Протокол `Write` {#write-protocol}

Назначение, куда записывается отформатированный вывод.

```verum
public type Write is protocol {
    fn write(&mut self, bytes: &[Byte]) -> IoResult<Int>;
    fn write_str(&mut self, s: &Text)   -> IoResult<()>;       // реализация по умолчанию
    fn write_char(&mut self, c: Char)   -> IoResult<()>;       // реализация по умолчанию
    fn flush(&mut self)                 -> IoResult<()>;
};
```

### `WriteError` и `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

WriteError.io()           -> WriteError
WriteError.buffer_full()  -> WriteError
```

`WriteErrorKind` реализует `Eq`, `Display`, `Debug`. `WriteError`
реализует `Eq`, `Display`, `Debug`.

### `TextAlignment` и `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // по умолчанию Left
public type Sign is Minus | Plus | Space;                 // по умолчанию Minus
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

| Операция | Результат |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | Выравнивание по левому краю, заполнение пробелами, знак «минус» для отрицательных чисел и десятичный целочисленный вывод. |
| `spec.with_width(w)` | Задаёт минимальную ширину поля. |
| `spec.with_precision(p)` | Задаёт точность. |
| `spec.with_align(a)` | Выбирает выравнивание по левому краю, по правому краю или по центру. |
| `spec.with_fill(c)` | Выбирает символ заполнения. |
| `spec.zero_padded()` | Выбирает выравнивание по правому краю и заполнение нулями. |
| `spec.with_type(t)` | Выбирает систему счисления целого числа с помощью `'b'`, `'o'`, `'x'` или `'X'`. |
| `spec.alternate_form()` | Включает префикс системы счисления, даже для нуля. |

Каждый построитель возвращает обновлённую спецификацию. Например, форматтер с
`FormatSpec.new().with_type('x').alternate_form()` записывает `0x0` для нуля и
`-0x8000000000000000` для `Int.MIN`.

### `Formatter` и `TextFormatter` {#formatter-textformatter}

Получатель в каждой реализации `Display` / `Debug`. Реализует `Write`.

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"({self.x}, {self.y})")
    }
}

```

### Вспомогательные средства для отладочного вывода {#debug-helpers}

Построитель заимствует приёмник до завершения форматирования. Используйте `field` для
структуры или кортежа, `entry` для списка или словаря и `finish()` для записи
представления. Порядок элементов совпадает с порядком их добавления.

| Построитель | Элементы | Пример вывода |
|---|---|---|
| `DebugStruct` | Именованные поля | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | Позиционные поля | `Pair(12, 7)` |
| `DebugList` | Значения | `[start, a, bc]` |
| `DebugMap` | Пары ключ/значение | `{left: 1, right: 2}` |

Например, функция может принимать изменяемый построитель кортежа и форматировать обе
координаты через их реализации `Debug`.

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

Создайте построитель через `let mut fields = out.debug_tuple("Pair")`, затем передайте
`&mut fields` и две координаты в `pair_fields`.

`DebugList.entries` принимает `Iterator`, элементы которого реализуют `Debug`.
Построители словарей форматируют каждый ключ перед его значением. Если элемент возвращает
`FormatError`, построитель сохраняет эту ошибку, пропускает последующие элементы
и возвращает её из `finish()`. Приёмник сохраняет свой прежний текст.
При успехе целевой форматтер применяет свою активную спецификацию форматирования
к каждому записываемому компоненту.

### Функции вывода (требуют `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // чистая функция
format_display<T: Display>(value: &T) -> Text         // чистая функция
dbg<T: Debug>(value: T) -> T                          // выводит в stderr, возвращает значение
```

`FormatResult` — это `Result<(), FormatError>`, канонический тип возвращаемого значения
для `Display.fmt` и `Debug.fmt_debug`.

---

## Регулярные выражения (`Regex`) {#regex}

`Regex.new(pattern)` компилирует шаблон однократно и возвращает `Result<Regex, RegexError>`. Ошибка разбора сообщает байтовое смещение, на котором разбор остановился. Сохраняйте значение `Regex`, чтобы искать по нескольким текстам или применять несколько операций к одному тексту.

| Метод | Результат | Назначение |
|--------|--------|---------|
| `is_match(text)` | `Bool` | Существует ли совпадение |
| `find(text)` | `Maybe<Text>` | Первое совпадение |
| `find_all(text)` | `List<Text>` | Все непересекающиеся совпадения |
| `replace(text, replacement)` | `Text` | Заменить первое совпадение |
| `replace_all(text, replacement)` | `Text` | Заменить каждое совпадение |
| `split(text)` | `List<Text>` | Сегменты текста между совпадениями |
| `captures(text)` | `Maybe<List<Text>>` | Полное совпадение и пронумерованные группы захвата |
| `as_str()` | `Text` | Исходный шаблон |

### Движок {#engine}

Все семь операций сопоставления заимствуют одну и ту же скомпилированную программу. [Сопоставитель написан на Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Сопоставитель поддерживает следующие конструкции.

| Возможность | Примечания |
|---------|-------|
| литералы, `\.` `\$` `\\` `\n` `\t` `\r` | экранированные литералы |
| `[a-z]`, `[^…]` | диапазоны + экранирования внутри класса |
| `\d \w \s` / `\D \W \S` | семантика ASCII (v1) |
| `.` | любой байт, кроме `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | жадные квантификаторы, над ЛЮБЫМ атомом, включая группы |
| `(…)` | позиционные захваты; квантификаторы над группами сохраняют захват последнего повторения |
| `a\|b` (на верхнем уровне и в группах) | альтернатива с приоритетом левой ветви |
| `^` `$` | якоря |

Сопоставитель использует поиск с возвратом (backtracking). Неоднозначные повторения могут занимать экспоненциальное время от длины входных данных.

### Синтаксис подстановки {#replacement-syntax}

Оба метода замены интерпретируют `$0` как полное совпадение, `$1`, `$2` и последующие номера — как группы захвата, а `$$` — как один буквальный символ доллара. Они поглощают все подряд идущие десятичные цифры в номере группы. Отсутствующая или не участвовавшая в сопоставлении группа даёт пустую строку. Знак доллара, за которым следует обычный текст, например `$x`, остаётся буквальным.

### Группы захвата {#capture-groups}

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

Группа, не участвовавшая в сопоставлении, даёт пустую строку.

---

## Тегированные литералы {#tagged-literals}

Валидаторы времени компиляции и времени выполнения для тегированных строковых литералов.
Распознаваемые теги (каждый компилируется в проверку времени выполнения
`validate_<tag>(literal_text)`; паника при `false`):

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html (экранирование по умолчанию)
url#"https://example.com/search?q=${q}"        // → Url (URL-кодирование)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Валидаторы времени выполнения {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // должен начинаться с { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // должен начинаться с SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (без учёта регистра);
public fn validate_uri(s: Text)  -> Bool   // должен содержать ://;
```

Эти валидаторы выполняют проверку **структурной формы**, а не полный синтаксический разбор —
они отклоняют заведомо некорректные входные данные, но не гарантируют
синтаксической корректности. Для полной проверки передавайте значение в
специализированный парсер (`json.parse(&t)`, `sql.parse(&t)`, ...).

Неизвестные теги становятся пользовательскими через `@meta_macro` — см.
[метапрограммирование](/ru/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Инкрементальное построение текста без повторных выделений памяти. Опирается на
единый растущий буфер `Text`; амортизированная сложность O(1) на байт.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // добавляет '\n'

let s = b.build();                       // клонирует буфер (построитель можно использовать повторно)
let s2 = b.into_text();                  // поглощает построитель
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_line(text: &Text)                   // добавляет text + '\n'
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // клонирование
b.into_text() -> Text                      // поглощение
b.clone()     -> TextBuilder
```

Реализует `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Сравнение без учёта регистра {#case-folded-comparison}

Свёртывание регистра для подмножества ASCII — соответствует задокументированной семантике
сортировки `NOCASE` в SQLite. Не-ASCII байты проходят без изменений; для полного
свёртывания регистра Unicode (`CaseFolding.txt`, статус = C+S+T) подключите
пакет `cog.verum.collation-icu`.

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// Свёртывание
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello".into());     // "hello"

// Сравнение — не выделяет память; побайтовое, без учёта регистра
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| Функция | Поведение |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; иначе без изменений |
| `fold_byte_ascii(b)` | Байтовый вариант — вызывающий код заранее гарантирует ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Приведение всей строки к нижнему регистру ASCII; не-ASCII символы не затрагиваются |
| `compare_ascii_nocase(a, b)` | `Ordering` — лексикографическое сравнение по свёрнутым байтам |
| `equal_ascii_nocase(a, b)` | Булево равенство, с ранним выходом |

Используется модулем `core.database.sqlite.native.l2_record.collation.NOCASE`,
который является правилом сопоставления (collation), предоставляемым нативным портом SQLite из коробки.

---

## Числовые текстовые представления {#numeric-text-representations}

Пять подмодулей в `core.text.numeric`:

| Модуль | Тип | Назначение |
|---|---|---|
| `decimal` | `Decimal { coefficient: Int, scale: Int }` | Фиксированная точность (масштаб 0..=18, коэффициент i64). Кодек PG `NUMERIC`. Финансовые вычисления. |
| `bigint` | `BigInt { sign: Bool, digits: List<Int> }` | Целое со знаком произвольной точности (блоки по основанию `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal { coefficient: BigInt, scale: Int }` | Аналог Decimal с коэффициентом BigInt. Масштаб до 1024. |
| `rational` | `Rational { num: BigInt, den: BigInt }` | Точная рациональная арифметика в канонической несократимой форме (НОД Евклида). |
| `modular` | (свободные функции) | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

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

`MAX_SCALE = 18`. `RoundingMode` принимает значения `HalfEven | HalfUp | HalfDown | Truncate`.

`DecimalError` — один из вариантов:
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

Константы: `BIGINT_BASE = 10^9`, `BIGINT_DIGITS_PER_CHUNK = 9`.
Умножение выполняется «школьным» методом за O(N×M); деление использует алгоритм D Кнута.

### `BigDecimal` {#bigdecimal}

Тот же интерфейс, что и у `Decimal`, но с коэффициентом `BigInt`. `MAX_SCALE_BIG = 1024`.

### `Rational` {#rational}

Точная рациональная арифметика. Всегда в каноническом виде (сокращена на НОД). API включает
`add` / `sub` / `mul` / `div` / `inv`, а также `parse_rational`.

### `modular` {#modular}

Свободные функции теории чисел над `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y), где a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Примечания к реализации {#implementation-notes}

- **Хранение**: интерпретатор может кодировать до шести байтов UTF-8 непосредственно в
  значении. Более крупные значения используют дескриптор и байтовое хранилище. Нативное хранилище
  имеет отдельное представление; ни одна из этих структур не является переносимым ABI уровня исходного кода.
- **Декодирование UTF-8.** При ошибке `from_utf8` возвращает `Utf8Error`, чей метод
  `valid_up_to()` даёт длину корректного префикса в байтах.
  `from_utf8_lossy` вставляет один символ U+FFFD для каждой максимальной подчасти некорректной
  последовательности. Например, `E2 82 41` декодируется в `�A`, а `FF FF` — в
  `��`. Публичный метод `push_byte` ожидает, что вызывающий код сохраняет корректность
  UTF-8. Для произвольных байтовых данных используйте байтовую коллекцию.
  [Стандарт Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` и `Text`**: `&Text` — заимствованная форма (дёшево передаётся);
  `Text` — владеющая. Протоколы вроде `AsRef<Text>` позволяют большинству API принимать любую из них.
- **Стоимость конкатенации**: `s + &t` выделяет память под новый `Text`. Для интенсивного
  построения строк используйте `TextBuilder`.

## Пример — счётчик частоты слов {#example-word-frequency-counter}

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

## Соответствие и дефекты {#conformance-defects}

Набор `core-tests/text/` закрепляет контракт; каждый подмодуль имеет
собственный файл `audit.md`, перечисляющий открытые дефекты и области расхождения.

| Подмодуль | Статус | Что блокирует | Аудит |
|---|---|---|---|
| `text/text` | **partial** | §Y остаётся открытым на Уровне 1. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md) |
| `text/char` | **partial** | Два незначительных закрепления `@ignore` — остаток §B и проверка §D. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/char/audit.md) |
| `text/case_fold` | **stable** | Зелёный вне вышестоящего каскада `Text.eq`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold/audit.md) |
| `text/builder` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder/audit.md) |
| `text/format` | **stable** | В аудите описан обходной путь §H; соответствующий регрессионный тест генерации кода остаётся под `@ignore`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) |
| `text/regex` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex/audit.md) |
| `text/tagged_literals` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals/audit.md) |
| `text/numeric/decimal` | **partial** | §A диспетчеризация `Int.neg`, затем каскад §B / §C. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal/audit.md) |
| `text/numeric/bigint` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint/audit.md) |
| `text/numeric/bigdecimal` | **partial** | Конструкторы и проверки знака работают; add / mul каскадно следуют из закрытия bigint. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal/audit.md) |
| `text/numeric/rational` | **stable** | Каскадно следует из закрытия bigint. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational/audit.md) |
| `text/numeric/modular` | **stable** | Вне транзитивной блокировки §A. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular/audit.md) |

### Открытые дефекты с наибольшим влиянием {#highest-leverage-open-defects}

Закрытие дефекта области видимости `mount` в AOT каскадно устранит оставшиеся
пробелы в тестах на пути AOT:

| ID | Область | Оценка трудоёмкости | Разблокированные тесты |
|---|---|---|---:|
| §Y | Средство проверки типов AOT учитывает имена в области видимости `mount`, чтобы `core.text.ParseError` побеждал `core.cli.error.ParseError` в пользовательском коде | средняя (`crates/verum_types/src/infer/modules.rs`) | 1 + неизвестное число других (путь AOT) |
| §H | Фундаментальное авто-разыменование `(&Primitive).value_self_method()` в `compile_method_call` (обходной путь внесён в stdlib; исправление генерации кода помечено `@ignore` как `regression_h_ref_int_to_hex_auto_deref_pinned`) | многосессионная задача в генерации кода VBC (байткода Verum) | 1 (и снимает требование дисциплины let-привязки с разыменованием по всей стандартной библиотеке) |

Проверки интерпретатора и оставшиеся ограничения бэкенда зафиксированы в
[`core-tests/text/text/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md).
См. §Y относительно гипотезы об области видимости `mount` в AOT и
[`core-tests/text/format/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md)
§H относительно дефекта авто-разыменования ссылок. Библиотека использует обходной путь с локальной
let-привязкой для последнего; это не закрывает ошибку компилятора.

#### Контракт форматирования {#formatting-contract}

Каждая свободная функция стандартной библиотеки вида `public fn f(value: &Primitive)`,
вызывающая на `value` метод с получателем по значению (`self`), ОБЯЗАНА материализовать разыменование
через локальную привязку:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // материализует значение в новый регистр Int
    v.to_hex()
}
```

Голая форма `value.to_hex()` молча передаёт биты указателя CBGR (ссылки с поколениями и полномочиями)
в качестве аргумента `self: Int` (диспетчер трактует регистр ссылки
как регистр значения) и порождает мусор — `format_hex(&255)`
возвращал `"-6c00000002"` вместо `"ff"`. Сокращённая запись `(*value).to_hex()`
текущей генерацией кода Уровня 0 сворачивается обратно в диспетчеризацию с голым получателем
и НЕ сохраняется. Аналогичный шаблон уже
используется в `format_lower_exp` / `format_upper_exp` (которые применяют
`float_to_exp(*value, 6, false)`).

#### Архитектурное правило, зафиксированное при закрытии §B {#architectural-rule-pinned-by-the-b-close}

Каждый примитивный тип, который при NaN-боксировании преобразуется в `Value` стороннего вида (`Char →
Int`, `Byte → Int`, `Float32 → Float`, …), ОБЯЗАН иметь перехват на пути `CallM`,
зарегистрированный для каждого метода с аргументом `&mut`, чьё снижение в опкод интринсика
НЕ срабатывает из обычных пользовательских мест вызова метода. Интринсик-пути CharSubOpcode / ByteSubOpcode / …
покрывают форму вызова со встраиваемым снижением (объявления `@intrinsic("…")`), но
обычный пользовательский вызов `ch.encode_utf8(...)` снижается в CallM, который индексируется
по виду получателя во время выполнения — а вид `Char` во время выполнения равен `Int`.
Без перехвата каждый такой вызов паникует с сообщением `"method '…' not
found on receiver of runtime kind 'Int'"`. Закрепление: выполните grep по всем
ветвям `<Foreign>SubOpcode::<Method>` в `crates/verum_vbc/src/interpreter/dispatch_table/handlers/`
и убедитесь, что их аналог присутствует в цепочке перехвата `method_dispatch::handle_call_method`.

## См. также {#see-also}

- [`base`](/ru/docs/stdlib/base) — протоколы `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/ru/docs/stdlib/io) — `Read` / `Write` для потокового текстового ввода-вывода.
- [`collections`](/ru/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Язык → типы-уточнения](/ru/docs/language/refinement-types) — например, `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
