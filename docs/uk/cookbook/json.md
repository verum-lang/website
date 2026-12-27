---
title: Розбір і валідація JSON
description: Розбір тексту під час виконання у JsonValue, валідація прикладних полів і побудова JSON-виводу.
locale: "uk"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/uk/docs/cookbook/json"
---

# Розбір і валідація JSON {#parse-and-validate-json}

`core.encoding.json` розбирає текст під час виконання у `JsonValue` — явне дерево
з `null`, булевих значень, чисел, рядків, масивів і об'єктів. Декодуйте це дерево
у свої прикладні записи, перевіряючи потрібні вам поля.

`parse` і `parse_strict` не є узагальненими десеріалізаторами. Жоден із них не приймає
параметра типу й не повертає ваш запис завдяки анотації типу. Протоколи
`Serialize` і `Deserialize` описують окремий інтерфейс
серіалізації; їхнє виведення через `@derive` не перетворює `json.parse(&text)` на
конвертацію запису.

## Швидкий старт {#quick-start}

Виконайте строгий розбір JSON з обмеженням розміру в байтах, перевірте
зворотну серіалізацію за допомогою `stringify` та переконайтеся, що повторювані
ключі об'єкта відхиляються:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Дублікати ключів відхиляються parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Розбір документа {#parse-a-document}

Використовуйте `parse_strict`, коли контракт вхідних даних вимагає обмеження розміру документа
та відхилення повторюваних ключів об'єкта:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

Обмеження підраховує повний вихідний текст UTF-8 у байтах, включно з пробільними символами
та escape-послідовностями. Парсер відхиляє надто великий документ ще до
конструювання JSON-рядків і контейнерів. Це не обмежує виділення пам'яті,
зроблені шаром введення до передачі `Text`.

Виявлення дублікатів порівнює декодовані ключі в межах кожного об'єкта. Наприклад,
`{"name": 1, "\u006eame": 2}` відхиляється; однаковий ключ у двох сусідніх об'єктах
дозволений. Вкладені об'єкти також перевіряються. Обидві точки входу для повних документів
відхиляють зайвий вміст наприкінці, коментарі та висячі коми.

Точка входу сумісності `parse(source: &Text)` не має обмеження розміру документа,
заданого викликачем, і залишає останнє значення для повторюваного ключа. `decode`
має таку саму поведінку. Усі ці точки входу зберігають внутрішні обмеження реалізації
на глибину вкладеності, довжину рядків і розмір колекцій.

Для обмежених мережевих вхідних даних, що надходять як `&[Byte]`, використовуйте
`decode_bytes_strict(bytes, max_bytes)` — ця функція відхиляє недійсний UTF-8 у його
вихідній байтовій позиції, забезпечує обмеження `max_bytes` і відхиляє дублікати
декодованих ключів об'єкта. Ви також можете заздалегідь перевірити UTF-8 за допомогою
`Text.from_utf8(bytes)` перед викликом `parse_strict`. Натомість `decode_bytes`
використовує перетворення UTF-8 із втратами та парсер сумісності.

## Явне декодування типізованого запису {#decode-a-typed-record-explicitly}

Наведений нижче декодер вимагає, щоб `host` був рядком, а `port` —
цілим числом від 1 до 65535. Він розділяє синтаксичні помилки й помилки
схеми. Додаткові поля об'єкта в цьому прикладі ігноруються; додайте
перевірку дозволених ключів, якщо ваш вхідний контракт їх забороняє.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Наприклад, `{"host":"localhost","port":8080}` має очікувану структуру.
`{"host":"localhost","port":"8080"}` не проходить перевірку цілого числа, а відсутній
`port` породжує іншу помилку схеми. Перевірка діапазону належить
`parse_config`; JSON-парсер не знає правил порту вашого застосунку.

Задавайте значення за замовчуванням, перейменовані ключі, вкладені записи та поведінку для невідомих полів у
своєму декодері. Сам лише успішний розбір JSON не встановлює жодної з цих політик.

## Читання динамічних значень {#read-dynamic-values}

Залишайте значення у вигляді `JsonValue`, коли його структура визначається під час виконання.
Аксесори повертають `Maybe` (а `is_null()` повертає `Bool`), що дає змогу явно обробляти
відсутні або невідповідні за типом значення:

| Аксесор | Результат |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; лише цілочисельний варіант |
| `as_float()` | `Maybe<Float>`; також перетворює цілочисельний варіант |
| `as_string()` | `Maybe<Text>`; клонує вміст рядка |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Також експортуються змінювальні аксесори `as_array_mut()` і `as_object_mut()`, а також
псевдонім `JsonMap` для `Map<Text, JsonValue>`.

`core.base.data.parse_json(input: Text)` — це окремий парсер, що повертає
`Result<Data, DataError>`. `Data` і `JsonValue` мають різні варіанти та
аксесори. JSON-парсер не надає перетворення запису `Data.try_into<User>()`;
використовуйте підхід явного декодування вище або окремо
реалізований десеріалізатор.

## Побудова JSON-виводу {#build-json-output}

Створіть `JsonValue` і передайте його у `stringify`, `encode` (псевдонім для
`stringify`) або `stringify_pretty`. Продовжуючи з `ServerConfig` вище:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Конструктори `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array` і `json_object` обгортають відповідні варіанти значень.
`json_number` — інша назва для конструктора чисел з рухомою комою.

Обидва серіалізатори повертають повний `Text`. Форматований друк використовує фіксовані
відступи у два пробіли; параметра для потоку запису чи налаштувань форматування немає.
Записуйте отриманий текст через вибраний вами API введення-виведення.

## Обробка помилок парсера {#handle-parser-errors}

`JsonError` — це запис. Зчитуйте його поля `line`, `column`, `byte_offset` і `message` для
діагностики або зіставляйте `kind` для конкретної політики. Позиції рядка і стовпця
рахуються з одиниці (причому стовпці відлічують байти вихідного тексту), а `byte_offset`
рахується з нуля від початку вхідних даних.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

Суворий парсер додає такі різновиди помилок до спільних синтаксичних помилок і помилок обмежень:

| Різновид | Значення |
|---|---|
| `DuplicateKey` | Декодований ключ об'єкта повторюється в межах одного об'єкта |
| `DocumentTooLarge` | Довжина вихідного тексту в байтах перевищує `max_bytes` |
| `InvalidLimit` | `max_bytes` є від'ємним |

Порожній документ усе одно не проходить розбір. Нульове обмеження в байтах не допускає жодного непорожнього
JSON-документа. Помилки схеми, як-от відсутнє прикладне поле, обробляються
декодером, як це зроблено для `ConfigError.Schema` вище; вони не є варіантами
`JsonErrorKind`.

## Обробка JSON Lines {#process-json-lines}

Розбір будує ціле дерево значень. У цьому модулі немає подієвого JSON-парсера чи
потокового серіалізатора. Для JSON Lines виділяйте та обмежуйте кожен
повний рядок на рівні введення, а потім розбирайте по одному рядку за раз:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Обробляйте порожні рядки відповідно до вашого формату файлу. Кожен прийнятий рядок дає
`JsonValue`; застосовуйте декодер запису після цього. Розбір по одному рядку за раз
обмежує документ, переданий парсеру, але зчитувач вхідних даних також потребує
власного обмеження довжини рядка.

`parse_value` приймає початкове значення, за яким іде подальше введення. Його результат не містить
лічильника спожитих байтів або курсора, тож він не забезпечує інкрементального розмежування
потоку.

## Деталі представлення {#representation-details}

- **Пам'ять:** розібрані рядки володіють сховищем `Text`; масиви та об'єкти володіють
  сховищем `List` і `Map`. Не розраховуйте на розбір без виділень пам'яті.
- **Числа:** `JsonInt` зберігає `Int`; десяткові/експоненційні форми використовують `JsonFloat`.
  Цілочисельний токен поза діапазоном `Int` переходить у число з рухомою комою,
  що може втратити точність. Перевіряйте точні числові вимоги явно.
- **Вивід чисел з рухомою комою:** JSON не має значень `NaN` чи нескінченності. Перевіряйте
  скінченність перед серіалізацією; `stringify` повертає `Text` без
  результату помилки для таких значень.
- **Порядок в об'єктах:** серіалізація слідує порядку ітерації мапи і не
  сортує ключі. Не використовуйте звичайний вивід `stringify` як канонічний JSON для
  цифрових підписів.

Ці API часу виконання визначені в
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
[Теговані літерали](/uk/docs/language/tagged-literals) використовують окремий шлях
компілятора; їхня валідація не запускається під час розбору `Text` під час виконання.

## Див. також {#see-also}

- [Довідник із кодування](/uk/docs/stdlib/encoding) — значення JSON, точки входу та
  інші формати даних.
- [Базова бібліотека](/uk/docs/stdlib/base) — окремі інтерфейси `Data`, `Serialize` і
  `Deserialize`.
- [Допоміжні засоби для тексту](/uk/docs/stdlib/text) — текст і перетворення UTF-8.
