---
sidebar_position: 11
title: configuration
description: "Podsystem konfiguracji niezależny od formatu — model ConfigValue, FormatRegistry, adaptery TOML i JSON, konwersja między formatami sprawdzana pod kątem możliwości oraz taksonomia ConfigError."
status: regression-only
locale: "pl"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/pl/docs/stdlib/configuration"
---

# `core.configuration` — Uniwersalny podsystem konfiguracji {#core-configuration-universal-configuration-subsystem}

Jednolity interfejs do parsowania, serializacji i konwersji dokumentów konfiguracyjnych pomiędzy zarejestrowanymi formatami za pośrednictwem wspólnej reprezentacji `ConfigValue`.

## Podsumowanie architektury {#architecture-summary}

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Warstwa 3 — punkty wejścia: load_text, dump_text, convert, registry  │
├──────────────────────────────────────────────────────────────────────┤
│ Warstwa 2 — protokół formatu + rejestr, konwersja, taksonomia błędów │
├──────────────────────────────────────────────────────────────────────┤
│ Warstwa 1 — wbudowane adaptery formatów (TOML i JSON)                │
├──────────────────────────────────────────────────────────────────────┤
│ Warstwa 0 — wartość (ADT ConfigValue — uniwersalny węzeł)            │
└──────────────────────────────────────────────────────────────────────┘
```

Każdy format konfiguracji implementuje `ConfigFormat`, parsując tekst do `ConfigValue` i serializując `ConfigValue` z powrotem do tekstu. Konwersje pomiędzy dowolnymi dwoma formatami składają się przez `ConfigValue` i są walidowane względem zadeklarowanych możliwości `FormatCapabilities` formatu docelowego.

## Struktura {#layout}

| Plik | Zawartość |
|---|---|
| `mod.vr` | Reeksporty, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | ADT `ConfigValue`, predykaty (`is_*`), akcesory (`as_*`), `type_name`, funkcje pomocnicze konstruktorów |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Parser TOML 1.0 (`parse`, `parse_table`), pisarz (`stringify`, `stringify_pretty`) oraz adapter `TomlFormat` |
| `json.vr` | Adapter JSON (`JsonFormat`) zbudowany na `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## ConfigValue — węzeł kategoryjny {#configvalue-the-categorical-hub}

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

`core.configuration.value` dostarcza również predykaty typów (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), akcesory zwracające `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` oraz skróty konstruktorów (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

`FormatRegistry` przechowuje każdy zarejestrowany adapter za pośrednictwem `Shared<dyn ConfigFormat>`. `get_format` wyszukuje zarejestrowany identyfikator i zwraca uchwyt do tego samego adaptera. Wykrywanie po ścieżce, rozszerzeniu i typie MIME (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) porównuje wielkość liter niezależnie i wywołuje adaptery po zwolnieniu blokady odczytu rejestru. Brakujący identyfikator, rozszerzenie lub typ MIME zwraca `Maybe.None`. Dwukrotna rejestracja tego samego identyfikatora zwraca `Result.Err`.

Interpreter zgłasza obecnie błąd, gdy ostatni współdzielony właściciel zarejestrowanego `dyn ConfigFormat` zostaje zniszczony po udanym wyszukaniu i wywołaniu adaptera.

Adaptery parsują tekst źródłowy do `ConfigValue` i serializują obsługiwane wartości z powrotem do tekstu. Wywołujący może przekazać wartość wyprodukowaną przez jeden adapter do innego.

## Protokół formatu i opcje {#format-protocol-and-options}

`ConfigFormat` rozszerza `Send + Sync` i identyfikuje adapter poprzez `format_id()`, `display_name()`, `extensions()` oraz `mime_types()`. Jego metody `parse` i `stringify` konwertują pomiędzy tekstem a `ConfigValue`. Odpowiadające im metody `parse_with_options` i `stringify_with_options` przyjmują argument `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` jest publiczną wartością `ConfigValue`. `empty_options()` konstruuje pustą tabelę. Adaptery akceptujące wyłącznie tę wartość domyślną wywołują `options.require_empty(format_id)`. Niepusta tabela lub dowolna inna wartość zwraca `ConfigErrorKind.UnsupportedFeature` z tym identyfikatorem formatu, zerowymi współrzędnymi źródłowymi oraz `Maybe.None` jako ścieżką.

`capabilities()` zwraca `FormatCapabilities` z publicznymi polami, które wywołujący mogą sprawdzić przed konwersją. `default_capabilities()` ustawia `has_null`, `has_heterogeneous_arrays` i `single_root` na `true`. Zachowywanie komentarzy, bajty, daty i czasy ze strefą oraz lokalne, czasy trwania, referencje i zachowywanie kolejności kluczy przyjmują domyślnie `false`. Każdy adapter dostarcza możliwości obsługiwane przez jego kodek.

Adapter TOML (`toml_format()`) zgłasza `has_heterogeneous_arrays` jako `true`. Na przykład `parse_table` odczytuje `items = [1, true, "two"]` jako liczbę całkowitą, wartość logiczną i napis w tej właśnie kolejności. Tabele TOML używają `Map`, więc `preserves_key_order` wynosi `false`. Pisarz TOML wypisuje nazwy tabel i klucze w porządku posortowanym oraz zachowuje kolejność elementów tablic, w tym tablic tabel.

Adapter JSON (`json_format()`) zachowuje liczby całkowite, wartości zmiennoprzecinkowe, napisy, wartości logiczne, wartość null, tablice i obiekty. Jego pisarz zwraca `ConfigErrorKind.InvalidNumber` dla nieskończonych lub niebędących liczbami wartości zmiennoprzecinkowych oraz `ConfigErrorKind.UnsupportedFeature` dla wartości takich jak bajty, daty i czasy trwania. Uszkodzony dokument zawiera numer wiersza, kolumny oraz przesunięcie bajtowe z parsera JSON.

W przypadku konwersji między formatami `convert_value_to_text` i `convert_text` stosują zadeklarowane możliwości formatu docelowego (a `validate_conversion(value, dst_caps)` zgłasza cechy, które zostałyby utracone, bez zapisywania wyniku). Przy `LossPolicy.AcceptWithWarnings` wartość bajtowa przeznaczona dla JSON staje się napisem w standardowym alfabecie Base64 z dopełnieniem. Zwrócony `ConvertedDocument` udostępnia pola `text` i `warnings`. Każdy obiekt `ConversionWarning` identyfikuje oryginalne pole `feature`, jego docelową reprezentację `coerced_to` oraz ścieżkę `path` w dokumencie źródłowym. Użyj `LossPolicy.Reject`, aby zwrócić błąd `ConfigErrorKind.LossyConversion`, gdy format docelowy nie potrafi reprezentować wartości bezpośrednio, lub `LossPolicy.Accept`, aby dokonać konwersji po cichu.

## Punkty wejścia najwyższego poziomu {#top-level-entry-points}

`core.configuration` eksportuje leniwie inicjalizowany wbudowany rejestr (`builtin_registry()`) wstępnie wypełniony adapterami TOML i JSON oraz cztery funkcje pomocnicze:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Własne adaptery implementujące `ConfigFormat` można dodawać do prywatnego rejestru utworzonego przez `registry_new()` lub do `builtin_registry()` za pomocą `register_format`.

## Taksonomia błędów {#error-taxonomy}

`ConfigError` przechowuje format, który zgłosił błąd, ustrukturyzowany rodzaj błędu oraz komunikat. Wywołujący mogą odczytywać każde pole bezpośrednio. Dla błędu zlokalizowanego w źródle pola `line` i `column` zaczynają się od jedynki. Kolumna liczy bajty UTF-8 od początku wiersza. Pole `byte_offset` liczy bajty od początku dokumentu, zaczynając od zera.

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

`config_err` konstruuje błąd z polem `path` ustawionym na `Maybe.None`. `with_path(error, path)` zwraca błąd z podaną ścieżką w dokumencie oraz zachowuje format, rodzaj błędu, pozycję w źródle i komunikat. `config_error_kind_name(&kind)` zwraca kanoniczną nazwę wariantu, a `category(&kind)` odwzorowuje każdy `ConfigErrorKind` na pięciopoziomową kategorię `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` udostępnia kanoniczne funkcje pomocnicze `FormatId` (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Wbudowane adaptery dostarczane są wyłącznie dla formatów TOML i JSON; pozostałe identyfikatory są dostępne dla adapterów własnych lub zewnętrznych. `core.configuration.json.from_json_error` tłumaczy `JsonError` na `ConfigError`, zachowując zgłoszone współrzędne i komunikat.

`FormatId` akceptuje 1–32 bajtów ASCII: pierwszy musi być małą literą `a`–`z`, a pozostałe mogą być małymi literami, cyframi, znakiem `_` lub `-`. Jest to uściślony typ `Text` z jawnymi implementacjami `PartialEq`, `Eq`, `Clone`, `Hash` i `Debug`. Porównywanie i haszowanie odwołują się do bazowego tekstu poprzez pożyczenia tylko do odczytu; równe identyfikatory mają taki sam skrót jak ich nośnik tekstowy. Formatowanie `Debug` otacza zwalidowany identyfikator bezpośrednio cudzysłowami, ponieważ dozwolony alfabet ASCII nie zawiera znaków wymagających eskejpowania.

Pole `kind` identyfikuje konkretny rodzaj błędu:

| Grupa | Rodzaje |
|---|---|
| Składniowe | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Strukturalne | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Limity zasobów | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Semantyczne / schematu | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Konwersji | `LossyConversion` `UnsupportedFeature` |
| Wejścia/wyjścia (I/O) | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Przykład kompozycji {#composition-example}

Ta funkcja konwertuje dokument TOML zawierający wartości zgodne z JSON. Na przykład `answer = 42` daje `{"answer":42}`. Wywołujący otrzymuje błąd parsowania lub serializacji, jeśli którakolwiek z operacji zawiedzie.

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

Użyj `core.base.env.vars()`, aby odczytać migawkę zmiennych środowiskowych procesu. Każda iteracja zwraca parę `(Text, Text)` zawierającą nazwę oraz jej wartość.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // włącz do własnej nakładki zgodnie z wybraną strategią łączenia
}
```

W `core.configuration` nie ma wbudowanego mechanizmu ładowania typowanych schematów, rekurencyjnego łączenia nakładek ani interpolacji zmiennych środowiskowych. Kod aplikacji składa wartości domyślne, sparsowane dokumenty oraz nakładki środowiskowe bezpośrednio z `ConfigValue`, `ConfigFormat` i `core.base.env.vars()`.
