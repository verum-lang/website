---
sidebar_position: 3
title: "Текст (text)"
description: "Text, Char, форматные строки, регулярные выражения, тегированные литералы, регистронезависимое свёртывание, TextBuilder, числовые текстовые представления."
status: partial
status_detail: "API для текста и символов имеют частичное покрытие в интерпретаторе и нативном режиме. Проверенные модули включают базовый текст, символы, свёртывание регистра, построитель, форматирование, регулярные выражения, тегированные литералы, байты, copy-on-write и хранение. В числовом форматировании и регрессионных случаях с общим процессом сохраняются ограничения. Вызовы срезов вне допустимых границ молча обрезаются вместо соблюдения объявленного контракта границ; см. раздел «Срезы»."
status_defects:
  - area: "Текст (text)"
    summary: "Остаются две закреплённые проблемы, и обе проявляются только тогда, когда несколько тестов выполняются в одном процессе: сортировка через сравнение, возвращающее Less, и свёртка, формирующая отформатированную строку. Ни одна из них не воспроизводится в отдельной программе."
  - area: "Символы (char)"
    summary: "Сохраняются два проверочных теста для регистронезависимого сравнения ASCII и для одной классификации общей категории Unicode."
  - area: "Числовые типы (numeric)"
    summary: "`decimal` — наиболее слабый модуль в дереве: отрицание на целочисленном получателе не диспетчеризуется, из чего следуют остальные сбои. `bigint` реализован полностью."
locale: "ru"
canonicalId: "stdlib/text"
canonicalSha256: "1403ba6c408636d6"
slug: "/ru/docs/stdlib/text"
---

# `core.text` — текст UTF-8, `Char`, форматирование и регулярные выражения {#core-text-utf-8-text-char-formatting-regex}

> **Условные обозначения статуса.** См. [систему значков статуса стандартной библиотеки](/ru/docs/stdlib/overview#stdlib-status-badge-system).
>
> Получатель `Text` — наиболее часто используемый тип в стандартной библиотеке после `Int`,
> поэтому любой дефект в `Text` распространяется широко. Набор тестов соответствия в
> `core-tests/text/` фиксирует каждое поведение публичного API с помощью `@test`, каждый
> алгебраический закон с помощью `@property` и исчерпывающих переборов, каждую
> межмодульную интеграцию стандартной библиотеки с помощью `@test` и каждый активный дефект — с помощью
> регрессионного теста с `@ignore`. Когда дефект исправляется, снятие `@ignore` должно
> сразу делать тест зелёным.

`Text` — это строковый тип Verum: кодировка UTF-8, изменяемый на месте через `&mut`, с
встроенным хранением коротких строк (SSO) для малых значений. Его исходные поля имеют вид
`{ptr: &unsafe Byte, len: Int, cap: Int}`. Среда выполнения также отслеживает владение
хранилищем; одна лишь ёмкость не определяет аллокатор и не даёт права освобождать
буфер. Эти поля не задают переносимый внешний ABI.

| Файл | Содержимое | Статус |
|---|---|---|
| [`text.vr`](#text) | `Text` + более 100 методов публичного API | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` + классификация, преобразование, `CharPattern`, `GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`, `FormatSpec`, `Alignment`, `Sign`, `DebugStruct`/`Tuple`/`List`/`Map`, `Write`, `print`/`println`/`eprint`/`eprintln`, `dbg`, `format_display`, `format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`, `RegexError` — 7 операций на движке, написанном целиком на Verum (`regex_engine.vr`), независимом от уровня исполнения | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | Валидаторы времени выполнения `validate_json` / `validate_sql` / `validate_uri` | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase` (SQLite `NOCASE`) | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — инкрементальное построение строк | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`, `BigInt`, `BigDecimal`, `Rational`, `Modular` | **unverified** — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

Словарь статусов — тот же, что используется в `core-tests/`. Обратите внимание, что строки выше не содержат ссылки на каталог соответствия, поэтому, в отличие от других страниц стандартной библиотеки, здесь ничего нельзя сверить с собственным отчётом набора тестов:

| Статус | Значение |
|---|---|
| **complete** | Всё, что требуется для **stable**, плюс планка покрытия, заданная в реестре соответствия для высшей оценки: алгебраические законы зафиксированы property-тестами, межмодульная интеграция стандартной библиотеки подтверждена, а замечания аудита модуля устранены или распределены. Модуль со статусом **stable** переходит в **complete**, когда эти условия выполнены — эти два статуса не синонимы. |
| **stable** | Каждый публичный метод покрыт тестами соответствия. Алгебраические законы зафиксированы исчерпывающими или крупнодоменными property-тестами. Межмодульная интеграция стандартной библиотеки подтверждена. Интерпретатор и AOT сходятся на каждом тесте. Безопасно для использования в продакшене. |
| **partial** | Подмножество публичного API протестировано на соответствие и стабильно. Остальное проверяется в `regression_test.vr` через тесты с `@ignore`, фиксирующие конкретные дефекты, которые блокируют покрытие. Неигнорируемая часть API безопасна; всё остальное задокументировано по каждому модулю в разделе «Открытые дефекты». |
| **regression-only** | Модуль заблокирован вышестоящими дефектами стандартной библиотеки или языка. Тесты публичного API ещё не проходят — существуют только регрессионные тесты с `@ignore`, фиксирующие формы ошибок. Избегайте использования в продакшене до повышения статуса. |
| **undocumented** | Документация в этом справочнике является авторитетной, но модуль ещё не прошёл через набор тестов соответствия `core-tests/`. Текущая страница представляет собой снимок исходного кода по принципу best-effort; она может расходиться с поведением времени выполнения. |
| **unverified** | Набор тестов соответствия не запускался для этого модуля, поэтому ни одно утверждение в его строке не является измерением. В отличие от **undocumented**, модуль подключён к `core-tests/`, но с момента введения обязательной проверки активности ни одного результата не зафиксировано. |

`Text` реализует протоколы: `Clone`, `Drop`, `Eq`, `Ord`, `Hash`, `Default`,
`Length`, `Debug`, `Display`, `AsRef<[Byte]>`, `Add`, `Add<&Text>`,
`AddAssign<Text>`, `AddAssign<&Text>`, `From<&str>`, `From<Char>`,
`FromStr` (а также `FromStr` для каждого примитивного типа через `Text`), `FromIterator<Char>`,
`Extend<Char>`, `Extend<Text>`.

---

## `Text` {#text}

### Создание {#construction}

```verum
let s: Text = "hello";                 // статический литерал (cap = 0)
let s2 = Text.new();                   // пустой текст
let s3 = Text.with_capacity(64);       // предварительное выделение; len() == 0
let s4 = Text.try_with_capacity(1024); // вариант с обработкой ошибки
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // псевдоним для from_utf8 (для совместимости)
let s6 = Text.from_utf8_lossy(bytes);  // заменяет некорректный UTF-8 на U+FFFD
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // U+FFFD на непарных суррогатах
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
`char_count()` подсчитывает скалярные значения Unicode. `as_bytes()` заимствует инициализированные
байты. Свободная ёмкость и завершающий NUL-терминатор в это представление не входят.

#### Отслеживание ёмкости {#capacity-tracking}

`capacity()` — это число байтов, которое может вместить текущее хранилище. Фиксированное
текстовое значение сообщает свою длину в байтах. `Text.with_capacity(n)` создаёт пустой текст
с местом как минимум для `n` байтов при положительном `n`. Неположительные запросы
создают пустой текст с нулевой ёмкостью.

Добавление данных сверх зарезервированной ёмкости расширяет то же значение `Text`. Например,
запись байтов для `a` и `b` в `Text.with_capacity(1)` оставляет значение
равным `"ab"` с байтовой длиной 2.

`Text.try_with_capacity(n)` сообщает об ошибках выделения памяти через `AllocError`.
Если добавление терминатора приводит к переполнению, возвращается
`AllocError.CapacityOverflow { requested: n }` ещё до выделения памяти.
`Text.with_capacity(n)` вызывает панику при сбое выделения памяти.

Владеющая копия сохраняет инициализированные байты. Свободная ёмкость принадлежит
конкретному буферу. Используйте `reserve` на копии, если ей нужно место для дополнительных байтов.

Нативное копирование предполагает живую, корректную запись `Text` и поддерживающий её буфер; оно
не проверяет произвольные небезопасные указатели. Владеющие локальные переменные и параметры
используют типизированную очистку, при которой владение хранилищем предоставляется операцией выделения.
Присваивания владеющим локальным переменным и полям записей освобождают их предыдущее хранилище;
байты пулированных литералов остаются общими. Полное освобождение памяти во всех контейнерах и при
исключительных выходах ещё не верифицировано. См.
[копирование владеющих значений](../language/references.md#copying-owned-values).

### Индексация (по байтам и символам) {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // сырой байт
s.char_at(byte_idx)  -> Maybe<Char>            // символ, начинающийся на byte_idx
s.nth_char(n)        -> Maybe<Char>            // n-й скаляр Unicode
s.byte_index_of_char(n) -> Maybe<Int>          // байтовое смещение n-го символа
s.is_char_boundary(idx) -> Bool                // безопасная граница разбиения по байтам
```

`Text` **не** индексируется по символам — запись `s[i]` была бы неоднозначной для UTF-8
и намеренно не предоставляется.

### Итерация {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> (разбиение по '\n')
s.matches(pat)    -> TextMatches       // Iterator<Text>       — см. ниже
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — см. ниже
s.to_chars()     -> List<Char>     // быстрый сбор в список, МАТЕРИАЛИЗУЕТСЯ
```

Список содержит по одному элементу на каждое скалярное значение Unicode в исходном порядке. Например, `"Aλ🙂".to_chars()` даёт `['A', 'λ', '🙂']`. Пустой текст даёт пустой список.

:::danger{title="`matches` и `match_indices` возвращают пустой результат на Уровне 0"}
Проверено: это именно неверный ответ, а не аварийное завершение:

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // выполняется ноль раз
```

При ручном вызове итератора уже первый `next()` отвечает
`Maybe.None`, хотя оба шага, которые выполняет его тело — `slice` и затем
`find` — успешно срабатывают, если записать их на месте вызова в той же
программе. В результате вызывающий код, подсчитывающий вхождения, получает ноль и продолжает работу.

Используйте `find` в цикле, сдвигаясь за каждое совпадение, пока проблема не будет исправлена.
:::

`lines`, `matches` и `match_indices` возвращают ВЛАДЕЮЩИЙ `Text`, а не `&Text` —
`Lines.next` возвращает `Maybe<Text>`. Каждая строка выделяется заново, поэтому
разбиение большого файла на строки заново переаллоцирует его целиком. Получатель
имеет тип `&self` и остаётся заимствованным на время жизни итератора; владеющими
являются именно ЭЛЕМЕНТЫ.

Все четыре типа итераторов реализуют `Iterator`, `IntoIterator` и
`FusedIterator`.

### Срезы {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // байтовый диапазон
s.substring(start_char, end_char) -> Text      // символьный диапазон
s.split_at(mid: Int) -> (Text, Text)           // разбиение по байтам
```

:::warning

**Известное ограничение:** `slice` не обеспечивает соблюдение собственного
контракта границ при интерпретации. В объявленном теле содержится проверка —
`assert(end >= start && end <= len, "slice end out of bounds")`, — но
интерпретатор вместо этого молча обрезает границы:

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

Три последних вызова выходят за пределы границ, и ни один из них не сообщает об этом. Проверяйте
индексы относительно `s.len()` самостоятельно, а не полагайтесь на `assert` для
выявления ошибки: срез, который молча возвращает меньше запрошенного, — это
ожидаемый режим отказа, а не паника.

:::

### Предикаты {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // каждый символ is_numeric
s.is_alphabetic() -> Bool              // каждый символ is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // каждый символ is_whitespace; "" → false
s.is_blank() -> Bool                   // пустая или состоит только из пробельных символов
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
s.count(needle: &Text) -> Int                  // число непересекающихся вхождений
s.count_matches(pattern: &Text) -> Int         // псевдоним для count
```

### Разбиение {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // части СПРАВА НАЛЕВО
s.rsplitn(n: Int, sep: &Text) -> List<Text> // справа налево; неразбитый
                                            //   остаток — ПОСЛЕДНИЙ элемент
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // сохранять разделитель
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // псевдоним split_whitespace
s.lines() -> Lines
```

> **Контракт порядка для `rsplit`.**
> `"a,b,c".rsplit(",")` → `["c", "b", "a"]`, а
> `"a,b,c,d".rsplitn(2, ",")` → `["d", "a,b,c"]` — стандартный для индустрии
> порядок справа налево. Зафиксировано в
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
s.remove_prefix(prefix: &Text) -> Text         // остаток при совпадении, иначе self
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
s.swapcase() -> Text                           // верхний↔нижний
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // на месте, &mut self
s.make_ascii_lowercase()
```

> **Преобразование регистра на месте.** `make_ascii_*` реализован через
> перестроение и присваивание (`*self = self.to_ascii_*()`), что корректно
> для любого представления `Text` (встроенного SSO-значения, статического литерала, записи в куче).
> Покрытие различает каждое представление через
> `regression_z_make_ascii_*` (по одной проверке на каждый класс представления).

### Замена {#replacement}

`Text.replace` ищет слева направо и перепрыгивает за каждое совпадение.
Например, `"ababa".replace(&"aba", &"X")` возвращает `"Xba"`. Пустой
шаблон сохраняет входные данные. Если аллокатор отклоняет размер
текста замены, вызов порождает панику выделения памяти.

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // все совпадения
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### Изменение (`&mut self`) {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | Добавляет десятичные цифры со знаком в текущий буфер. |
| `s.push_byte(b: Byte)` | предполагает контекст с корректным UTF-8 |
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
Unicode. Каждая позиция заполнения занимает один полный `Char`. Дополнение `é7`
слева до ширины четыре символом `界` даёт `界界é7`.

```verum
s.pad_left(width: Int, fill: Char) -> Text     // выравнивание вправо, заполнение слева
s.pad_right(width: Int, fill: Char) -> Text    // выравнивание влево, заполнение справа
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
s.reverse() -> Text                            // по скалярам Unicode
```

### Разбор и преобразование {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // паникует при ошибке
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // потребляет значение
s.encode_utf16() -> List<Int>
```

`parse_float()` принимает полную десятичную запись со знаком и необязательными точкой и
порядком. Он округляет к ближайшему значению `binary64`, выбирая чётную
мантиссу ровно посередине. Например, `"0.75"` представляется
точно, а `"5e-324"` округляется к наименьшему положительному субнормальному числу. Значения
за порогом переполнения округляются к бесконечности соответствующего знака.

`to_float()` считывает десятичный префикс после начальных пробельных символов. Например,
`"  +.75tail".to_float()` возвращает `0.75`. Тот же ввод даёт
`ParseError` при вызове `parse_float()`.

`FromStr` реализован для каждого примитива: `Int`, `Int8`, `Int16`,
`Int32`, `Int64`, `Int128`, `UInt8`, `UInt16`, `UInt32`, `UInt64`,
`UInt128`, `ISize`, `USize`, `Float`, `Float32`, `Float64`, `Bool`,
и самого `Text`.

### Инкрементальное построение {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // через AddAssign

// Для интенсивной конкатенации предпочтителен TextBuilder (см. ниже)
```

### Подводные камни {#pitfalls}

- **байтовый индекс ≠ символьному индексу** — `s.find("…") -> Maybe<Int>` возвращает
  байтовое смещение. Для среза по символьному смещению требуется `byte_index_of_char`
  или `char_indices()`.
- **Хранилище литералов разделяемое** — `truncate` создаёт владеющее хранилище перед
  укорочением значения, опирающегося на литерал. Оно сохраняет границы символов UTF-8
  и отклоняет отрицательные длины. `clear` использует ту же операцию усечения.
- **Вставка / извлечение на изменяемом `Text` вызывает разыменование `&mut Char`** —
  см. `core-tests/text/char/audit.md §A` по этому активному классу дефектов.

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

`Char.general_category()` возвращает одну из 30 категорий, определённых в Unicode 17.0.
Например, `'ǅ'` — заглавная/титульная буква (`GeneralCategory.Lt`), а `'Ⅻ'` —
буквенное число (`GeneralCategory.Nl`). Категория `Cs` описывает суррогатные кодовые
точки, которые находятся вне диапазона допустимых значений `Char`.
[Данные Unicode General_Category](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // Буква
    | Mn | Mc | Me                                // Диакритический знак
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

`CharPattern` реализуется для `Char` (совпадение с самим собой), `fn(Char) -> Bool`
(произвольный предикат), `AnyChar` (создаётся через `char_any_of(&[c1, c2, ...])`)
и `CharRange` (создаётся через `char_range(start, end)`).

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // псевдоним
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Используется в Text.trim_matches, Text.split и т.д.
s.trim_matches(char_any_of(&[' ', '\t', '\n']))
```

---

## Форматные строки — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // формат Debug
let hex = f"{byte:02X}";                 // 2-символьный шестнадцатеричный верхний регистр
let pct = f"{ratio:.2%}";                // проценты с 2 знаками после запятой
let pad = f"{name:>20}";                 // выравнивание вправо до ширины 20
let lz  = f"{n:05}";                     // дополнение нулями до ширины 5
```

### Грамматика спецификаторов формата {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| Поле | Значения |
|---|---|
| `fill` | любой символ (по умолчанию: пробел) |
| `align` | `<` влево, `>` вправо, `^` по центру |
| `sign` | `+` всегда, `-` только отрицательные (по умолчанию), пробел для ведущего пробела |
| `#` | альтернативная форма (`0x` для hex, `0b` для двоичной, ...) |
| `0` | дополнение нулями для чисел |
| `width` | целое число; или `*` для чтения из следующего аргумента |
| `precision` | целое число; управляет знаками дробной части / усечением строки |
| `type` | `?` Debug, `x`/`X` hex, `o` восьмеричное, `b` двоичное, `e`/`E` экспоненциальное, `%` проценты |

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
f"{name:.5}"       // усечение до 5 символов
```

---

## Форматирование и `Write` {#formatting-write}

### Протокол `Write` {#write-protocol}

Куда направляется вывод форматирования.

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

### `TextAlignment` / `Sign` {#textalignment-sign}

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
| `FormatSpec.new()`, `FormatSpec.default()` | Выравнивание по левому краю, заполнение пробелами, знак «минус» для отрицательных чисел и десятичный вывод целых. |
| `spec.with_width(w)` | Задаёт минимальную ширину поля. |
| `spec.with_precision(p)` | Задаёт точность. |
| `spec.with_align(a)` | Выбирает выравнивание влево, вправо или по центру. |
| `spec.with_fill(c)` | Выбирает символ-заполнитель. |
| `spec.zero_padded()` | Выбирает выравнивание вправо и заполнение нулями. |
| `spec.with_type(t)` | Выбирает систему счисления для целых с помощью `'b'`, `'o'`, `'x'` или `'X'`. |
| `spec.alternate_form()` | Включает префикс системы счисления, даже для нуля. |

Каждый построитель возвращает обновлённую спецификацию. Например, форматтер, использующий
`FormatSpec.new().with_type('x').alternate_form()`, записывает `0x0` для нуля и
`-0x8000000000000000` для `Int.MIN`.

### `Formatter` / `TextFormatter` {#formatter-textformatter}

Получатель в каждой реализации `Display` / `Debug`. Реализует `Write`.

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"({self.x}, {self.y})")
    }
}

```

### Вспомогательные типы для отладки {#debug-helpers}

Построитель заимствует место назначения до завершения форматирования. Используйте `field` для
записи или кортежа, `entry` для списка или словаря и `finish()` для записи
представления. Порядок элементов соответствует порядку их добавления.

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

Создайте построитель вызовом `let mut fields = out.debug_tuple("Pair")`, затем передайте
`&mut fields` и две координаты в `pair_fields`.

`DebugList.entries` принимает `Iterator`, элементы которого реализуют `Debug`.
Построители словарей форматируют каждый ключ перед его значением. Когда элемент возвращает
`FormatError`, построитель сохраняет эту ошибку, пропускает последующие элементы
и возвращает её из `finish()`. Получатель сохраняет свой предыдущий текст.
При успехе целевой форматтер применяет свою активную спецификацию формата
к каждому записываемому компоненту.

### Функции вывода (требуют `[IO]`) {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // чистая
format_display<T: Display>(value: &T) -> Text         // чистая
dbg<T: Debug>(value: T) -> T                          // выводит в stderr, возвращает значение
```

`FormatResult` — это `Result<(), FormatError>`, канонический тип возвращаемого значения для
`Display.fmt` и `Debug.fmt_debug`.

---

## Регулярные выражения {#regex}

`Regex.new(pattern)` компилирует шаблон один раз. Возвращает `Result<Regex, RegexError>`. Ошибка разбора сообщает байтовое смещение, на котором разбор остановился. Сохраните значение `Regex`, чтобы искать в нескольких текстах или применять несколько операций к одному тексту.

| Метод | Результат | Значение |
|--------|--------|---------|
| `is_match(text)` | `Bool` | Существует ли совпадение |
| `find(text)` | `Maybe<Text>` | Первое совпадение |
| `find_all(text)` | `List<Text>` | Все непересекающиеся совпадения |
| `replace(text, replacement)` | `Text` | Заменить первое совпадение |
| `replace_all(text, replacement)` | `Text` | Заменить каждое совпадение |
| `split(text)` | `List<Text>` | Фрагменты текста между совпадениями |
| `captures(text)` | `Maybe<List<Text>>` | Полное совпадение, за которым следуют нумерованные захваты |
| `as_str()` | `Text` | Исходный шаблон |

### Движок {#engine}

Все семь операций сопоставления заимствуют одну и ту же скомпилированную программу. [Сопоставитель написан на Verum](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr).

Сопоставитель поддерживает следующие конструкции.

| Возможность | Примечания |
|---------|-------|
| литералы, `\.` `\$` `\\` `\n` `\t` `\r` | экранированные литералы |
| `[a-z]`, `[^…]` | диапазоны + экранирование внутри класса |
| `\d \w \s` / `\D \W \S` | семантика ASCII (v1) |
| `.` | любой байт, кроме `\n` |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | жадные, для ЛЮБОГО атома, включая группы |
| `(…)` | позиционные захваты; квантификаторы групп используют захват последнего повторения |
| `a\|b` (верхний уровень и в группах) | выбор с приоритетом левой ветви |
| `^` `$` | якоря |

Сопоставитель использует поиск с возвратом (backtracking). Неоднозначные повторения могут требовать экспоненциального времени от длины входа.

### Синтаксис замены {#replacement-syntax}

Оба метода замены трактуют `$0` как полное совпадение, `$1`, `$2` и последующие номера — как группы захвата, а `$$` — как один буквальный символ доллара. Они считывают все подряд идущие десятичные цифры в номере группы. Отсутствующая или не участвовавшая группа даёт пустую строку. Знак доллара, за которым следует обычный текст, например `$x`, остаётся буквальным.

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
url#"https://example.com/search?q=${q}"        // → Url (URL-кодированный)
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### Валидаторы времени выполнения {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // должен начинаться с { } / [ ] / " "
public fn validate_sql(s: Text)  -> Bool   // должен начинаться с SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH (без учёта регистра);
public fn validate_uri(s: Text)  -> Bool   // должен содержать ://;
```

Эти валидаторы выполняют проверку **структурной формы**, а не полноценный разбор —
они отклоняют заведомо некорректный ввод, но не гарантируют
синтаксическую корректность. Для полной валидации пропустите значение через
специализированный парсер (`json.parse(&t)`, `sql.parse(&t)`, ...).

Неизвестные теги становятся пользовательскими через `@meta_macro` — см.
[метапрограммирование](/ru/docs/language/meta/overview).

---

## `TextBuilder` {#textbuilder}

Инкрементальное построение текста без многократных аллокаций. Опирается на
единый растущий буфер `Text`; амортизированная сложность O(1) на байт.

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // добавляет '\n'

let s = b.build();                       // клонирует буфер (построитель можно использовать повторно)
let s2 = b.into_text();                  // потребляет построитель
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
b.into_text() -> Text                      // потребление
b.clone()     -> TextBuilder
```

Реализует `Debug`, `Display`, `Clone`, `Default`, `Length`.

---

## Сравнение со свёртыванием регистра {#case-folded-comparison}

Свёртывание регистра для подмножества ASCII — соответствует документированной семантике
сопоставления `NOCASE` в SQLite. Не-ASCII байты проходят без изменений; для полного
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
| `fold_byte_ascii(b)` | Байтовый вариант — вызывающий код предварительно проверяет ASCII (`b < 0x80`) |
| `fold_text_ascii(s)` | Приведение всей строки к нижнему регистру ASCII; не-ASCII не затрагивается |
| `compare_ascii_nocase(a, b)` | `Ordering` — лексикографическое сравнение по свёрнутым байтам |
| `equal_ascii_nocase(a, b)` | Булево равенство с ранним выходом |

Используется в `core.database.sqlite.native.l2_record.collation.NOCASE`,
который является правилом сопоставления, предоставляемым нативным портом SQLite из коробки.

---

## Числовые текстовые представления {#numeric-text-representations}

Пять подмодулей в `core.text.numeric`:

| Модуль | Тип | Назначение |
|---|---|---|
| `decimal` | `Decimal { coefficient: Int, scale: Int }` | Фиксированная точность (масштаб `0..=18`, коэффициент `i64`). Кодек PG `NUMERIC`. Финансовые задачи. |
| `bigint` | `BigInt { sign: Bool, digits: List<Int> }` | Целое со знаком произвольной точности (фрагменты по основанию `10^9`, little-endian). |
| `bigdecimal` | `BigDecimal { coefficient: BigInt, scale: Int }` | Аналог `Decimal` с коэффициентом `BigInt`. Масштаб до 1024. |
| `rational` | `Rational { num: BigInt, den: BigInt }` | Точная рациональная арифметика в канонической сокращённой форме (НОД по алгоритму Евклида). |
| `modular` | (свободные функции) | `gcd`, `lcm`, `ext_gcd`, `mod_pow`, `mod_inverse`, `mod_sqrt`, `is_probable_prime`, `crt`, `crt2` |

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

Точная рациональная арифметика. Всегда в канонической форме (сокращённой на НОД). API включает
`add` / `sub` / `mul` / `div` / `inv`, а также `parse_rational`.

### `modular` {#modular}

Теоретико-числовые свободные функции над `BigInt`:

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) при a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## Примечания по реализации {#implementation-notes}

- **Хранение**: интерпретатор может кодировать до шести байтов UTF-8 непосредственно
  в значении. Более длинные значения используют дескриптор и байтовое хранилище. Нативное
  хранилище имеет отдельное представление; ни одна из этих схем размещения не является переносимым ABI на уровне исходного кода.
- **Декодирование UTF-8.** При ошибке `from_utf8` возвращает `Utf8Error`, чей метод
  `valid_up_to()` даёт длину корректного префикса в байтах.
  `from_utf8_lossy` выдаёт по одному символу `U+FFFD` для каждой максимальной подчасти некорректной
  последовательности. Например, `E2 82 41` декодируется в `�A`, а `FF FF` — в
  `��`. Публичный метод `push_byte` ожидает, что вызывающий код сохраняет корректность
  UTF-8. Для произвольного ввода используйте байтовую коллекцию.
  [Стандарт Unicode, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` и `Text`**: `&Text` — заимствованная форма (дёшево передавать);
  `Text` — владеющая. Протоколы вроде `AsRef<Text>` позволяют большинству API принимать любую из форм.
- **Стоимость конкатенации**: `s + &t` выделяет новый `Text`. Для интенсивного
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

## Соответствие стандарту и дефекты {#conformance-defects}

Набор тестов `core-tests/text/` фиксирует контракт; у каждого подмодуля есть
собственный `audit.md`, каталогизирующий открытые дефекты и области расхождений.

| Подмодуль | Статус | Что блокирует | Аудит |
|---|---|---|---|
| `text/text` | **partial** | §Y остаётся открытым на Уровне 1. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md) |
| `text/char` | **partial** | Две незначительные пометки `@ignore` — остаточный дефект §B и проба §D. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/char/audit.md) |
| `text/case_fold` | **stable** | Зелёный вне вышестоящего каскада `Text.eq`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold/audit.md) |
| `text/builder` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder/audit.md) |
| `text/format` | **stable** | Аудит описывает обходной путь §H; соответствующий регрессионный тест кодогенерации остаётся с `@ignore`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) |
| `text/regex` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex/audit.md) |
| `text/tagged_literals` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals/audit.md) |
| `text/numeric/decimal` | **partial** | Диспетчеризация §A `Int.neg`, затем каскад §B / §C. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal/audit.md) |
| `text/numeric/bigint` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint/audit.md) |
| `text/numeric/bigdecimal` | **stable** | Конструкторы и проверки знака работают; `add` / `mul` каскадно зависят от закрытия по `bigint`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal/audit.md) |
| `text/numeric/rational` | **stable** | Каскадно зависит от закрытия по `bigint`. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational/audit.md) |
| `text/numeric/modular` | **stable** | Вне транзитивной блокировки §A. | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular/audit.md) |

### Наиболее значимые открытые дефекты {#highest-leverage-open-defects}

Закрытие дефекта области видимости `mount` при AOT-компиляции устранит оставшиеся
пробелы в тестах на пути AOT:

| ID | Область | Оценка трудозатрат | Разблокированные тесты |
|---|---|---|---|
| §Y | Проверка типов AOT учитывает имена в области видимости `mount`, чтобы `core.text.ParseError` выигрывал у `core.cli.error.ParseError` в пользовательском коде | средние (`crates/verum_types/src/infer/modules.rs`) | 1 + неизвестное число других (путь AOT) |
| §H | Фундаментальное авто-разыменование `(&Primitive).value_self_method()` в `compile_method_call` (обходной путь внесён в стандартную библиотеку; исправление кодогенерации помечено `@ignore` как `regression_h_ref_int_to_hex_auto_deref_pinned`) | кодогенерация VBC (байткода Verum), несколько сессий | 1 (и снимает требование ручного разыменования через `let`-привязку по всей стандартной библиотеке) |

Контрольные проверки интерпретатора и оставшиеся ограничения бэкенда зафиксированы в
[`core-tests/text/text/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md).
См. §Y относительно гипотезы об области видимости `mount` при AOT и
[`core-tests/text/format/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md)
§H относительно дефекта авто-разыменования ссылок. Библиотека использует обходной путь через локальную
`let`-привязку для последнего случая; это не закрывает ошибку самого компилятора.

#### Контракт форматирования {#formatting-contract}

Каждая свободная функция стандартной библиотеки вида `public fn f(value: &Primitive)`,
вызывающая метод со значением `self` на `value`, ОБЯЗАНА материализовать разыменование
через локальную привязку:

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // материализует значение в свежий регистр Int
    v.to_hex()
}
```

Голая форма `value.to_hex()` молча передаёт биты указателя CBGR (ссылки с поколениями и возможностями)
в качестве аргумента `self: Int` (диспетчер трактует регистр ссылки
как регистр значения) и выдаёт мусор — `format_hex(&255)`
возвращал `"-6c00000002"` вместо `"ff"`. Сокращённая запись `(*value).to_hex()`
сворачивается текущей кодогенерацией Уровня 0 обратно в вызов на голом получателе
и НЕ срабатывает. Аналогичный шаблон уже
закреплён в `format_lower_exp` / `format_upper_exp` (которые используют
`float_to_exp(*value, 6, false)`).

#### Архитектурное правило, закреплённое закрытием §B {#architectural-rule-pinned-by-the-b-close}

Каждый примитивный тип, который упаковывается по схеме NaN-boxing в `Value` чужого вида (`Char →
Int`, `Byte → Int`, `Float32 → Float`, …), ОБЯЗАН иметь зарегистрированный перехватчик
на пути `CallM` для каждого метода с аргументом `&mut`, чьё снижение в интринсик-опкод
НЕ срабатывает из обычных мест вызова метода в пользовательском коде.
Пути интринсиков `CharSubOpcode` / `ByteSubOpcode` / … покрывают
форму встроенного снижения вызова (объявления `@intrinsic("…")`), но
обычный пользовательский вызов `ch.encode_utf8(...)` снижается в `CallM`, который индексируется
по виду получателя времени выполнения — а вид времени выполнения для `Char` это `Int`.
Без перехватчика каждый такой вызов паникует с сообщением «method '…' not
found on receiver of runtime kind 'Int'». Правило фиксации: выполните поиск каждого
варианта `<Foreign>SubOpcode::<Method>` в `crates/verum_vbc/src/interpreter/dispatch_table/handlers/`
и убедитесь, что его аналог присутствует в цепочке перехвата `method_dispatch::handle_call_method`.

## См. также {#see-also}

- [`base`](/ru/docs/stdlib/base) — протоколы `Display`, `Debug`, `FromStr`, `ToString`.
- [`io`](/ru/docs/stdlib/io) — `Read` / `Write` для потокового текстового ввода-вывода.
- [`collections`](/ru/docs/stdlib/collections) — `Map<Text, V>`, `Set<Text>`.
- [Язык → типы-уточнения](/ru/docs/language/refinement-types) — например, `Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`.
