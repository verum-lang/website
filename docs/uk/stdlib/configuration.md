---
sidebar_position: 11
title: configuration
description: "Універсальна підсистема конфігурації — розбір / серіалізація / валідація / перетворення / злиття / інтерполяція між форматами (TOML / YAML / JSON / INI / env)."
status: regression-only
locale: "uk"
canonicalId: "stdlib/configuration"
canonicalSha256: "e4996773e2ccfa4c"
slug: "/uk/docs/stdlib/configuration"
---

# `core.configuration` — Універсальна підсистема конфігурації {#core-configuration-universal-configuration-subsystem}

Уніфікований інтерфейс для розбору, серіалізації, валідації, перетворення, злиття та інтерполяції конфігурації в будь-якому підтримуваному форматі.

## Підсумок архітектури {#architecture-summary}

```
┌──────────────────────────────────────────────────────────┐
│ Рівень 4 — цей модуль: Configuration<T>::load*           │
├──────────────────────────────────────────────────────────┤
│ Рівень 3 — schema, path, merge, env, convert             │
├──────────────────────────────────────────────────────────┤
│ Рівень 2 — протокол формату + реєстр, помилки            │
├──────────────────────────────────────────────────────────┤
│ Рівень 1 — адаптери форматів (TOML та JSON)              │
├──────────────────────────────────────────────────────────┤
│ Рівень 0 — значення (ADT ConfigValue — категорійний хаб) │
└──────────────────────────────────────────────────────────┘
```

**Категорійна позиція**: цей модуль є **категорією зрізу (slice category)** над `ConfigValue`, об'єктами якої є типізовані записи `T`, а морфізмами — адаптери завантаження/збереження, що зберігають уточнення. Тип `Configuration<T>` є універсальним замиканням: будь-який `T`, що допускає `@derive(ConfigSchema)`, автоматично підтримує завантаження та збереження в кожному зареєстрованому форматі з однаковою формою місця виклику.

## Структура {#layout}

| Файл | Вміст |
|---|---|
| `mod.vr` | повторні експорти + користувацький API `Configuration<T>::load*` |
| `value.vr` | ADT `ConfigValue` — категорійний хаб для всіх форматів |
| `format.vr` | `ConfigFormat`, параметри, можливості та реєстр форматів |
| `convert.vr` | перетворення `ConfigValue ↔ типи Verum` |
| `error.vr` | таксономія `ConfigError` |
| `toml.vr` | парсер, записувач і адаптер конфігурації TOML |
| `json.vr` | адаптер JSON на основі `core.encoding.json` |

## ConfigValue — категорійний хаб {#configvalue-the-categorical-hub}

```verum
// Кожен варіант має префікс `Config`, і їх чотирнадцять: чотири
// форми дати/часу TOML є окремими гілками, а байти, тривалості та
// тегована обгортка входять до моделі.
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

Реєстр форматів утримує кожен зареєстрований адаптер. `get_format` шукає його зареєстрований ідентифікатор і повертає дескриптор того самого адаптера. Визначення за шляхом і MIME-типом порівнюють без урахування регістру та викликають адаптери після звільнення блокування читання реєстру. Відсутній ідентифікатор, розширення або MIME-тип повертає `Maybe.None`. Повторна реєстрація того самого ідентифікатора повертає помилку.

Наразі інтерпретатор повідомляє про помилку під час знищення останнього спільного власника зареєстрованого `dyn ConfigFormat` після успішного пошуку та виклику адаптера.

Адаптери розбирають вихідний текст у `ConfigValue` та серіалізують підтримувані значення назад у текст. Викликач може передавати значення, створене одним адаптером, до іншого.

## Протокол формату та параметри {#format-protocol-and-options}

`ConfigFormat` ідентифікує адаптер через `format_id()`, `display_name()`, `extensions()` та `mime_types()`. Його методи `parse` і `stringify` перетворюють між текстом і `ConfigValue`. Відповідні методи `parse_with_options` і `stringify_with_options` приймають аргумент `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` є публічним `ConfigValue`. `empty_options()` конструює порожню таблицю. Адаптери, що приймають лише це значення за замовчуванням, викликають `options.require_empty(format_id)`. Непорожня таблиця або будь-яке інше значення повертає `ConfigErrorKind.UnsupportedFeature` із цим ідентифікатором формату, нульовими координатами в джерелі та `Maybe.None` як шляхом.

`capabilities()` повертає `FormatCapabilities` із публічними полями, які викликачі можуть перевірити перед перетворенням. `default_capabilities()` встановлює `has_null`, `has_heterogeneous_arrays` і `single_root` у `true`. Збереження коментарів, байти, дати-часи зі зміщенням і локальні, тривалості, посилання та збереження порядку ключів за замовчуванням мають значення `false`. Кожен адаптер надає можливості, які підтримує його кодек.

Адаптер TOML повідомляє `has_heterogeneous_arrays` як `true`. Наприклад, `parse_table` зчитує `items = [1, true, "two"]` як ціле число, булеве значення та рядок у такому порядку. Таблиці TOML використовують `Map`, тому `preserves_key_order` має значення `false`.

Записувач TOML виводить імена таблиць і ключі у відсортованому порядку та зберігає порядок елементів масиву, зокрема масивів таблиць.

Адаптер JSON зберігає цілі числа, числа з рухомою комою, рядки, булеві значення, `null`, масиви та об'єкти. Його записувач повертає `InvalidNumber` для нескінченних значень з рухомою комою та `UnsupportedFeature` для таких значень, як байти, дати й тривалості. Некоректно сформований документ містить рядок, стовпець і байтове зміщення парсера JSON.

Для міжформатного перетворення `convert_value_to_text` застосовує оголошені можливості призначення. За `LossPolicy.AcceptWithWarnings` байтове значення, призначене для JSON, перетворюється на рядок у стандартному алфавіті Base64 із вирівнюванням. Повернутий `ConvertedDocument` відкриває поля `text` і `warnings`. Кожне попередження ідентифікує початковий `feature`, його представлення `coerced_to` та `path` у вихідному документі. Використовуйте `LossPolicy.Reject`, щоб повернути помилку перетворення, коли призначення не може представити значення напряму.

## Типізована `Configuration<T>` {#typed-configuration}

```verum
public type Configuration<T> is { value: T };

public fn load_str<T: ConfigSchema>(
    source: &Text,
    format: &Text,
) -> Result<Configuration<T>, ConfigError>;

public fn load_file<T: ConfigSchema>(
    path: &Text,
) -> Result<Configuration<T>, ConfigError>;  // формат визначається за розширенням

public fn save_str<T: ConfigSchema>(
    config: &Configuration<T>,
    format: &Text,
) -> Result<Text, ConfigError>;

public fn save_file<T: ConfigSchema>(
    config: &Configuration<T>,
    path: &Text,
) -> Result<(), ConfigError>;
```

`@derive(ConfigSchema)` на будь-якому типі-записі генерує перетворення `ConfigValue ↔ T`. Типи-уточнення зберігаються під час повного циклу: `port: Int { > 0 && < 65536 }` відхиляє значення поза діапазоном під час завантаження структурованою помилкою `ConfigError`, чий `kind` є `ConfigErrorKind.RefinementViolation`, що містить шлях до поля у `path` і зрозумілу людині причину у `message`.

## Таксономія помилок {#error-taxonomy}

`ConfigError` містить формат, що повідомив про помилку, структурований вид і повідомлення. Викликачі можуть читати кожне поле безпосередньо. Для помилки, локалізованої в джерелі, `line` і `column` починаються з одиниці. Стовпець рахує байти UTF-8 від початку рядка. `byte_offset` рахує байти від початку документа, починаючи з нуля.

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err` конструює помилку зі значенням `path`, установленим у `Maybe.None`. `with_path(error, path)` повертає помилку з цим шляхом у документі та зберігає формат, вид, позицію в джерелі та повідомлення. Використовуйте `format_id_json()` для діагностики з JSON. `core.configuration.json.from_json_error` перекладає діагностику парсера в таксономію конфігурації та зберігає повідомлені нею координати й повідомлення.

`FormatId` приймає 1–32 байти ASCII: перший має бути малою літерою `a`–`z`, а решта можуть бути малими літерами, цифрами, `_` або `-`. Це уточнений тип `Text` з явними реалізаціями `PartialEq`, `Eq`, `Hash` і `Debug`. Порівняння та хешування спостерігають базовий текст через запозичення лише для читання. Рівні ідентифікатори мають той самий хеш, що й їхній текстовий носій. Налагоджувальне форматування використовує текстовий форматувальник для взяття в лапки та екранування ідентифікатора.

`kind` визначає конкретну причину збою.

| Група | Види |
|---|---|
| Синтаксичні | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Структурні | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Обмеження | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Типізований завантажувач | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` |
| Посилання | `InvalidReference` `CircularReference` |
| Перетворення | `LossyConversion` `UnsupportedFeature` |
| Введення/виведення | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Злиття та інтерполяція {#merge-interpolation}

```verum
public fn merge(base: ConfigValue, overlay: ConfigValue) -> ConfigValue;
public fn interpolate(value: &mut ConfigValue, env: &Map<Text, Text>)
    -> Result<(), ConfigError>;
```

Злиття є глибоко рекурсивним: ключі `Table` об'єднуються рекурсивно, накладання `Array` заміщують, для скалярів перемагає накладання. Інтерполяція розгортає синтаксис `${ENV_VAR}` / `${ENV_VAR:-default}` за переданою картою змінних середовища.

## Статус {#status}

| Файл | Статус |
|---|---|
| `mod.vr` | **недокументовано** — повна поверхня завантаження/збереження — набору тестів відповідності ще немає |
| `value.vr` | Чотирнадцять варіантів значень — [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) |
| `format.vr` | Параметри та поля можливостей мають виконуване покриття. Час життя та ініціалізація реєстру залишаються на етапі валідації. [Тести форматів](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) |
| `convert.vr` | **неперевірено** — ConfigValue ↔ T (зокрема збереження уточнень) — [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) |
| `error.vr` | **лише регресійні тести** — повна таксономія — [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) |
| `toml.vr` | Вкладені таблиці, масиви таблиць, упорядкований запис, типізовані помилки та повні цикли перетворення. [Тести TOML](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) |
| `json.vr` | Повні цикли перетворення вкладених об'єктів, ідентифікатор, координати помилок та обробка непідтримуваних параметрів. [Тести JSON](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) |

## Приклад композиції {#composition-example}

Ця функція перетворює документ TOML, що містить JSON-сумісні значення. Наприклад, `answer = 42` утворює `{"answer":42}`. Викликач отримує помилку розбору або серіалізації, якщо будь-яка з операцій зазнає невдачі.

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

Використовуйте `core.base.env.vars()`, щоб прочитати знімок середовища процесу. Кожна ітерація видає пару `(Text, Text)`, що містить ім'я та його значення.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // згорніть у власне накладання відповідно до вашої стратегії злиття
}
```

Готового моста `configuration.from_env::<T>()` від цього ітератора до типізованого накладання немає, як і зручної обгортки `Configuration<T>::load*`, що поєднує шлях, розбір і злиття в один виклик. Код застосунку збирає значення за замовчуванням, файлові накладання та накладання середовища з цих примітивів.

Категорійна основа (зріз над `ConfigValue`) гарантує, що ці композиції є асоціативними та зберігають тотожність — результат злиття значень за замовчуванням + користувацьких + середовища не залежить від групування.
