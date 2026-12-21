---
sidebar_position: 11
title: configuration
description: "Підсистема конфігурації, незалежна від формату — модель ConfigValue, FormatRegistry, адаптери TOML та JSON, міжформатне перетворення з перевіркою можливостей і таксономія ConfigError."
status: regression-only
locale: "uk"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/uk/docs/stdlib/configuration"
---

# `core.configuration` — Універсальна підсистема конфігурації {#core-configuration-universal-configuration-subsystem}

Єдина поверхня для розбору, серіалізації та перетворення конфігураційних документів між зареєстрованими форматами через спільне подання `ConfigValue`.

## Огляд архітектури {#architecture-summary}

```text
┌───────────────────────────────────────────────────────────────────┐
│ Layer 3 — entry points: load_text, dump_text, convert, registry   │
├───────────────────────────────────────────────────────────────────┤
│ Layer 2 — format protocol + registry, conversion, error taxonomy  │
├───────────────────────────────────────────────────────────────────┤
│ Layer 1 — built-in format adapters (TOML and JSON)                │
├───────────────────────────────────────────────────────────────────┤
│ Layer 0 — value (ConfigValue ADT — universal hub)                 │
└───────────────────────────────────────────────────────────────────┘
```

Кожен формат конфігурації реалізує `ConfigFormat`, розбираючи текст у `ConfigValue` та серіалізуючи `ConfigValue` назад у текст. Перетворення між будь-якими двома форматами складаються через `ConfigValue` і перевіряються відносно оголошених можливостей `FormatCapabilities` цільового формату.

## Структура {#layout}

| Файл | Вміст |
|---|---|
| `mod.vr` | Реекспорти, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | АТД `ConfigValue`, предикати (`is_*`), функції доступу (`as_*`), `type_name`, допоміжні конструктори |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Парсер TOML 1.0 (`parse`, `parse_table`), записувач (`stringify`, `stringify_pretty`) та адаптер `TomlFormat` |
| `json.vr` | Адаптер JSON (`JsonFormat`) на базі `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## `ConfigValue` — категоріальний вузол {#configvalue-the-categorical-hub}

```verum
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

`core.configuration.value` також надає предикати типів (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), функції доступу, що повертають `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` та скорочені конструктори (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

`FormatRegistry` зберігає кожен зареєстрований адаптер за `Shared<dyn ConfigFormat>`. `get_format` шукає зареєстрований ідентифікатор і повертає дескриптор того самого адаптера. Визначення за шляхом, розширенням і MIME-типом (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) порівнює без урахування регістру та викликає адаптери після звільнення блокування читання реєстру. Відсутній ідентифікатор, розширення чи MIME-тип повертає `Maybe.None`. Повторна реєстрація того самого ідентифікатора повертає `Result.Err`.

Наразі інтерпретатор повідомляє про помилку під час знищення останнього спільного власника зареєстрованого `dyn ConfigFormat` після успішного пошуку та виклику адаптера.

Адаптери розбирають вихідний текст у `ConfigValue` та серіалізують підтримувані значення назад у текст. Викликач може передати значення, створене одним адаптером, іншому.

## Протокол формату та опції {#format-protocol-and-options}

`ConfigFormat` розширює `Send + Sync` та ідентифікує адаптер через `format_id()`, `display_name()`, `extensions()` і `mime_types()`. Методи `parse` та `stringify` перетворюють між текстом і `ConfigValue`. Відповідні методи `parse_with_options` і `stringify_with_options` приймають аргумент `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` — публічне поле типу `ConfigValue`. `empty_options()` створює порожню таблицю. Адаптери, що приймають лише це значення за замовчуванням, викликають `options.require_empty(format_id)`. Непорожня таблиця або будь-яке інше значення повертає `ConfigErrorKind.UnsupportedFeature` із цим ідентифікатором формату, нульовими координатами в джерелі та `Maybe.None` як шляхом.

`capabilities()` повертає `FormatCapabilities` із публічними полями, які викликач може перевірити перед перетворенням. `default_capabilities()` встановлює `has_null`, `has_heterogeneous_arrays` і `single_root` у `true`. Збереження коментарів, байти, дати/час зі зміщенням і локальні, тривалості, посилання та збереження порядку ключів за замовчуванням мають значення `false`. Кожен адаптер повертає можливості, підтримувані його кодеком.

Адаптер TOML (`toml_format()`) повідомляє `has_heterogeneous_arrays` як `true`. Наприклад, `parse_table` зчитує `items = [1, true, "two"]` як ціле число, булеве значення та рядок у такому порядку. Таблиці TOML використовують `Map`, тому `preserves_key_order` має значення `false`. Записувач TOML виводить назви таблиць і ключі у відсортованому порядку та зберігає порядок елементів масивів, включно з масивами таблиць.

Адаптер JSON (`json_format()`) зберігає цілі числа, числа з рухомою комою, рядки, булеві значення, `null`, масиви та об’єкти. Його записувач повертає `ConfigErrorKind.InvalidNumber` для нескінченних чисел із рухомою комою та `ConfigErrorKind.UnsupportedFeature` для значень на кшталт байтів, дат і тривалостей. Некоректний документ зберігає рядок, стовпець і байтове зміщення парсера JSON.

Для міжформатного перетворення `convert_value_to_text` і `convert_text` застосовують оголошені можливості призначення (а `validate_conversion(value, dst_caps)` повідомляє про можливості, що будуть утрачені, без запису виводу). Із `LossPolicy.AcceptWithWarnings` байтове значення для JSON стає рядком у стандартному алфавіті Base64 з доповненням. Повернутий `ConvertedDocument` відкриває поля `text` та `warnings`. Кожне `ConversionWarning` зазначає початкову `feature`, її подання `coerced_to` та `path` у вихідному документі. Використовуйте `LossPolicy.Reject`, щоб повернути помилку `ConfigErrorKind.LossyConversion`, коли призначення не може безпосередньо представити значення, або `LossPolicy.Accept` для мовчазного приведення.

## Точки входу верхнього рівня {#top-level-entry-points}

`core.configuration` експортує ліниво ініціалізований вбудований реєстр (`builtin_registry()`), попередньо заповнений адаптерами TOML і JSON, а також чотири допоміжні функції:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Користувацькі адаптери, що реалізують `ConfigFormat`, можна додати до приватного реєстру, створеного через `registry_new()`, або до `builtin_registry()` за допомогою `register_format`.

## Таксономія помилок {#error-taxonomy}

`ConfigError` містить формат, що повідомив про помилку, структурований різновид і повідомлення. Викликач може читати кожне поле безпосередньо. Для помилки з позицією в джерелі `line` і `column` починаються з одиниці. Стовпець рахує байти UTF-8 від початку рядка. `byte_offset` рахує байти від початку документа, починаючи з нуля.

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

`config_err` створює помилку з `path`, встановленим у `Maybe.None`. `with_path(error, path)` повертає помилку з цим шляхом документа, зберігаючи формат, різновид, позицію в джерелі та повідомлення. `config_error_kind_name(&kind)` повертає канонічну назву варіанта, а `category(&kind)` відображає кожен `ConfigErrorKind` у п’ятирівневу `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` надає канонічні допоміжні функції `FormatId` (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Вбудовані адаптери постачаються лише для TOML і JSON; решта ідентифікаторів доступні для користувацьких або зовнішніх адаптерів. `core.configuration.json.from_json_error` перетворює `JsonError` на `ConfigError`, зберігаючи початкові координати та повідомлення.

`FormatId` приймає 1–32 байти ASCII: перший має бути малою літерою `a`–`z`, а решта можуть бути малими літерами, цифрами, `_` або `-`. Це уточнений `Text` із явними реалізаціями `PartialEq`, `Eq`, `Clone`, `Hash` і `Debug`. Порівняння та хешування звертаються до базового тексту через позичання лише для читання; рівні ідентифікатори мають такий самий хеш, як і їхній текстовий носій. Форматування `Debug` напряму обгортає перевірений ідентифікатор у подвійні лапки, оскільки дозволений алфавіт ASCII не містить символів, які потребують екранування.

Поле `kind` ідентифікує конкретну помилку:

| Група | Різновиди |
|---|---|
| Синтаксичні | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Структурні | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Обмеження ресурсів | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Семантика / схема | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Перетворення | `LossyConversion` `UnsupportedFeature` |
| Введення/виведення | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Приклад композиції {#composition-example}

Ця функція перетворює документ TOML, що містить сумісні з JSON значення. Наприклад, `answer = 42` дає `{"answer":42}`. Якщо розбір або серіалізація зазнають невдачі, викликач отримує відповідну помилку.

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

Використовуйте `core.base.env.vars()`, щоб прочитати знімок оточення процесу. Кожна ітерація видає пару `(Text, Text)` із назвою та її значенням.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

У `core.configuration` немає вбудованого типізованого завантажувача за схемою, рекурсивного об’єднання шарів чи інтерполятора змінних оточення. Код застосунку складає значення за замовчуванням, розібрані документи та накладання оточення безпосередньо з `ConfigValue`, `ConfigFormat` і `core.base.env.vars()`.
