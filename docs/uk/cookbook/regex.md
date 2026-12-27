---
title: "Зіставлення за регулярними виразами"
description: "Регулярні вирази з core.text.regex — зіставлення, пошук, групи захоплення, заміна, розбиття та підтримуваний синтаксис."
locale: "uk"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/uk/docs/cookbook/regex"
---

# Регулярні вирази {#regex}

Регулярні вирази у Verum розташовані в `core.text.regex`. Створіть скомпільований
патерн за допомогою `Regex.new(pattern)`, який перевіряє синтаксис і один раз
компілює придатну до повторного використання програму зіставлення `RxProg`,
повертаючи `Result<Regex, RegexError>`.

:::caution{title="Використовуйте Regex.new замість літералів rx# у виконуваному коді"}

Тегований літерал `rx#"..."` проходить перевірку типів як `Regex`, але під час
виконання знижується до звичайної константи `Text` замість виклику `Regex.new`.
Тому виклик `.find` на літералі `rx#"..."` диспетчеризується до `Text.find`
(шукаючи суб’єкт усередині патерну), а `.is_match` зазнає збою під час виконання.

У виконуваному коді завжди створюйте патерни через `Regex.new`:

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

Лексичну граматику тегованих літералів дивіться в розділі
[language/tagged-literals](/uk/docs/language/tagged-literals#pattern-matching).
:::

## Швидкий старт {#quick-start}

Скомпілюйте регулярні вирази за допомогою `Regex.new` і перевірте збіги з
вхідними рядками:

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## Базове зіставлення {#basic-match}

`is_match` перевіряє, чи збігається патерн будь-де у вхідному `Text`.
Використовуйте прив’язки `^` і `$`, щоб вимагати збігу всього рядка.

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // true, якщо рядок містить "error"
    let _b = at_start.is_match(line.clone());  // true, якщо рядок починається з "error"
    let _c = at_end.is_match(line.clone());    // true, якщо рядок закінчується на "error"
    Result.Ok(exact.is_match(line))            // true лише якщо рядок дорівнює "error"
}
```

## Пошук — перший збіг {#find-first-match}

`find` повертає `Maybe<Text>` із першим знайденим підрядком або `Maybe.None`,
якщо збігу немає:

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## Групи захоплення {#captures}

`captures` виконує зіставлення патерну з `text` і повертає `Maybe<List<Text>>`
для першого збігу:

- `caps[0]` — увесь збіг.
- `caps[i]` (для `i >= 1`) — *i*-та позиційна група захоплення (нумерація з 1).
- Необов’язкові групи, що не спрацювали, представлені порожніми значеннями `Text` (`""`).

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // наприклад, "2026"
        let month = caps[2];  // наприклад, "04"
        let day = caps[3];    // наприклад, "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## Іменовані групи захоплення {#named-captures}

Іменовані групи захоплення (`(?<name>...)` і `(?P<name>...)`) відхиляються
парсером патернів. Рушій підтримує лише позиційні групи захоплення, де група
`0` — це весь збіг, а `1..N` — групи в дужках, які зчитуються за індексом зі
списку `List<Text>`, поверненого `captures`.

## Ітерація по всіх збігах {#iterate-all-matches}

`find_all` енергійно сканує весь вхідний рядок і повертає всі неперекривні
збіги як `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` надає дев’ять методів: `new`, `is_match`, `find`, `find_all`,
`captures`, `replace`, `replace_all`, `split` і `as_str`. Як `find_all`, так і
`split` енергійно виділяють `List<Text>`, а `captures` повертає групи лише для
першого збігу. Щоб видобути групи захоплення для кожного збігу, виконайте
`find_all` і викличте `captures` для кожного знайденого підрядка.

## Заміна {#replace}

`replace` замінює перший збіг, а `replace_all` — кожен неперекривний збіг.
Обидва методи приймають рядок заміни `Text`, який підтримує позиційні зворотні
посилання на групи захоплення з нумерацією від 1 (`$1`, `$2`, ...):

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### Користувацька логіка заміни {#custom-replacement-logic}

`Regex` підтримує лише рядкову заміну (`replace` та `replace_all`); зворотного
виклику заміни на основі замикання немає. Для обчислюваних перетворень на
кожному збігу обходьте збіги, повернені `find_all` (або `captures`), і формуйте
результуючий рядок у коді Verum.

## Розбиття {#split}

`split` розділяє вхідний рядок на кожному збігу та повертає `List<Text>`:

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## Валідація вхідних рядків {#validating-input-strings}

`Text.matches` ітерує літеральні входження `Text`, а не обчислює предикат
регулярного виразу, а перевірка уточнень під час компіляції не закриває
довільних викликів функцій часу виконання в предикатах. Валідуйте структуровані
рядки на межах програми, створюючи `Regex` через `Regex.new` і перевіряючи
`is_match`:

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## Підтримуваний синтаксис патернів і прапорці {#supported-pattern-syntax-and-flags}

Парсер патернів у `core.text.regex_engine` приймає:

- Літерали та екрановані літерали (`\.`, `\$`, `\\`, `\n`, `\t`, `\r`).
- Символьні класи `[a-z]` та класи із запереченням `[^...]` із діапазонами й
  екрануванням усередині класів.
- Скорочені ASCII-класи `\d`, `\w`, `\s` та їхні заперечення `\D`, `\W`, `\S`.
- `.`, що зіставляється з будь-яким байтом, окрім `\n`.
- Жадібні квантифікатори `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` над будь-яким
  атомом, включно з групами захоплення (із семантикою захоплення останнього
  повторення та захистом від повторень нульової ширини).
- Альтернацію `|` на верхньому рівні та всередині груп (лівостороння пріоритетність).
- Прив’язки початку й кінця рядка `^` і `$`.
- Позиційні групи захоплення `(...)`.

Некоректні або непідтримувані конструкції повертають `Result.Err(RegexError)` із
байтовим зміщенням, на якому зупинився розбір.

:::caution{title="Вбудовані прапорці не підтримуються"}

Вбудовані директиви прапорців (`(?i)`, `(?m)`, `(?s)`, `(?x)`, `(?-u)`)
відхиляються функцією `Regex.new`:

| Патерн | Результат |
|---|---|
| `(?i)hello` | `Result.Err` (відхилено) |
| `(?m)^start` | `Result.Err` (відхилено) |
| `(?s).` | `Result.Err` (відхилено) |
| `(?x)a b` | `Result.Err` (відхилено) |
| `(?-u)\d+` | `Result.Err` (відхилено) |
| `hello` | `Result.Ok` (збігається) |

Для нечутливого до регістру зіставлення нормалізуйте регістр вхідного рядка
перед зіставленням або перелічіть варіанти в символьному класі, наприклад
`[Hh]ello`.
:::

## Підтримка Unicode {#unicode-support}

Рушій регулярних виразів на чистому Verum є **байтово-орієнтованим**, а його
скорочені класи (`\d`, `\w`, `\s`, `\D`, `\W`, `\S`) підтримують **лише ASCII**.
Класи властивостей Unicode (`\p{...}`, `\P{...}`) відхиляються функцією
`Regex.new`, а `.` зіставляється з будь-яким окремим байтом, окрім `\n`.

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

Для зіставлення не-ASCII тексту використовуйте явні літерали або
нормалізуйте/класифікуйте символи перед викликом рушія регулярних виразів.

## Групи без захоплення {#non-capturing-groups}

Групи без захоплення `(?:...)` відхиляються парсером патернів. Використовуйте
звичайні групи в дужках `(...)` для групування альтернації чи квантифікаторів,
коли захоплене значення вам не потрібне:

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## Lookaround {#lookaround}

Перевірки перегляду вперед і назад (`(?=...)`, `(?!...)`, `(?<=...)`,
`(?<!...)`) відхиляються функцією `Regex.new`. Виражайте навколишній контекст
як частину збігу й видобувайте внутрішню групу захоплення або розділіть
перевірку на два зіставлення.

## Примітки щодо продуктивності {#performance-notes}

- **Одноразова компіляція в `Regex.new`.** `Regex.new` один раз розбирає патерн
  у внутрішню програму `RxProg`; кожен метод запозичує `&self.program` без
  повторного розбору. Створюйте значення `Regex` один раз і використовуйте їх
  повторно для багаторазових пошуків.
- **Складність пошуку з поверненням (backtracking).** Рушій є зіставлячем із
  поверненням, який має найгірший експоненційний час на патернах із вкладеними
  або неоднозначними квантифікаторами. Уникайте запуску недовірених патернів чи
  вкладених квантифікаторів на недовірених вхідних даних.
- **Байтово-орієнтоване ASCII-зіставлення.** Скорочені класи зіставляються з
  байтовими діапазонами ASCII.
- **Віддавайте перевагу літеральним операціям `Text`.** Якщо потрібно перевірити
  фіксований підрядок або префікс, використовуйте `Text.contains`,
  `Text.starts_with` чи `Text.ends_with` замість створення регулярного виразу.

## Підводні камені {#pitfalls}

### Екранування метасимволів {#metacharacter-escaping}

Усередині звичайних рядкових літералів (`"..."`) зворотні скісні риски
підпорядковуються правилам екранування рядків, тому escape-послідовності
регулярних виразів потребують подвоєння (`"\\d+"`, `"\\s+"`, `"\\."`).

### Прив’язка {#anchoring}

- `Regex.new("\\d+")` зіставляється з цифрами **будь-де** у рядку.
- `Regex.new("^\\d+$")` зіставляється **лише** тоді, коли весь рядок складається з цифр.
- `Regex.new("^\\d+")` зіставляється лише тоді, коли цифри стоять на початку.

### Структуровані формати {#structured-formats}

Не розбирайте вкладений HTML, JSON або SQL за допомогою регулярних виразів.
Для рекурсивних граматик використовуйте спеціалізовані парсери або
структуровані декодери стандартної бібліотеки.

### Жадібні квантифікатори {#greedy-quantifiers}

Квантифікатори (`*`, `+`, `?`, `{m,n}`) є жадібними — `"<.+>"` захоплює від
першого `<` до останнього `>` у рядку `"<a><b>"`. Натомість обмежуйте
символьний клас, наприклад `"<[^>]+>"`.

## Дивіться також {#see-also}

- **[language/tagged-literals](/uk/docs/language/tagged-literals)** — лексичний
  синтаксис тегованих літералів, включно з `rx#`.
- **[`stdlib/text`](/uk/docs/stdlib/text)** — операції `Text` і `Regex`.
- **[Валідація](/uk/docs/cookbook/validation)** — патерни валідації на межах.
- **[Патерни уточнень](/uk/docs/cookbook/refinements)** — типи-уточнення для
  валідованих доменних значень.
