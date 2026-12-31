---
sidebar_position: 11
title: configuration
description: "Podsystem konfiguracji niezależny od formatu — węzeł ConfigValue, FormatRegistry, adaptery TOML 1.0 i JSON, konwersja między formatami sprawdzana pod kątem możliwości oraz taksonomia błędów ConfigError."
status: partial
status_detail: "Testy zgodności interpretera przechodzą dla core-tests/configuration/{error,format,value,merge,convert,toml,json}, obejmując identyfikatory formatów, trasowanie ConfigError, Clone/Debug/Eq dla ConfigValue, scalanie nakładek, konwersję sprawdzaną pod kątem możliwości oraz konwersje zwrotne TOML 1.0 / JSON. Sprzątanie shared-dyn dla FormatRegistry w interpreterze oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/pl/docs/stdlib/configuration"
---

# `core.configuration` — Uniwersalny podsystem konfiguracji {#core-configuration-universal-configuration-subsystem}

`core.configuration` udostępnia jednolitą powierzchnię w **Pierścieniu 2 (data)**
do parsowania, serializacji i konwersji dokumentów konfiguracyjnych pomiędzy
formatami za pośrednictwem wspólnej reprezentacji `ConfigValue`. Wbudowane
adaptery obejmują **TOML 1.0** (`core.configuration.toml`) oraz **JSON**
(`core.configuration.json`), a własne formaty podłącza się do tego samego
rejestru `FormatRegistry` przez protokół `ConfigFormat`.

**Kiedy wybrać `core.configuration`, a kiedy `core.encoding`:**

- Używaj `core.configuration` dla plików konfiguracyjnych pisanych przez człowieka (manifesty, ustawienia usług, dokumenty TOML), automatycznego wykrywania formatu po ścieżce/rozszerzeniu/MIME oraz konwersji między formatami sprawdzanej pod kątem możliwości z jawnymi politykami stratności.
- Używaj [`core.encoding`](/pl/docs/stdlib/encoding) bezpośrednio do maszynowej wymiany formatów sieciowych (JSON, Base64, hex, varint, JSON Pointer) bez abstrakcji węzła konfiguracyjnego.

## Szybki start {#quick-start}

### Czyste parsowanie TOML i funkcje pomocnicze identyfikatorów formatów (uruchamialne bez I/O dyskowego) {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### Automatyczne wykrywanie formatu ze ścieżki pliku {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Automatyczne wykrywanie formatu z rozszerzenia nazwy pliku przez builtin_registry().
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // Serializuj sparsowane ConfigValue jako JSON przez builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Wybór API konfiguracji {#choosing-a-configuration-api}

| Potrzeba | API | Uwagi |
| --- | --- | --- |
| Bezpośrednie parsowanie lub formatowanie TOML 1.0 | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Bezpośrednia powierzchnia `TomlValue` / `TomlError` bez narzutu wyszukiwania w rejestrze |
| Automatyczne wykrywanie formatu konfiguracji z nazwy pliku | `load_text_for_path(text, &filename)` | Kieruje `.toml` i `.json` przez `builtin_registry()` do `ConfigValue` |
| Parsowanie lub serializacja z jawnym identyfikatorem formatu | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Deterministyczny wybór formatu bez polegania na rozszerzeniach plików |
| Konwersja dokumentów między formatami ze sprawdzaniem wierności | `convert(text, &src_id, &dst_id, policy)` | Egzekwuje `LossPolicy` i zgłasza `ConversionWarning`, gdy format docelowy nie obsługuje typów źródłowych |
| Warstwowe łączenie wartości domyślnych z nadpisaniami środowiskowymi | `merge_values` / `merge_tables` (`core.configuration.value`) | Rekurencyjne, głębokie scalanie nakładek na tablicach `ConfigValue` |
| Maszynowa wymiana formatów sieciowych (JSON, Base64, hex, varint) | [`core.encoding`](/pl/docs/stdlib/encoding) | Kodeki niższego poziomu bez abstrakcji węzła konfiguracyjnego ani nakładek |

## Układ modułu {#module-layout}

| Plik | Zawartość |
| --- | --- |
| `mod.vr` | Główne re-eksporty, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | 14-wariantowy ADT `ConfigValue`, predykaty (`is_*`), akcesory (`as_*`), `type_name`, konstruktory oraz rekurencyjne scalanie nakładek (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, funkcje pomocnicze wyszukiwania i wykrywania. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` oraz kanoniczne funkcje pomocnicze `format_id_*`. |
| `toml.vr` | Parser TOML 1.0 (`parse`, `parse_table`), serializator (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Adapter JSON (`JsonFormat`, `json_format`) nad `core.encoding.json` z `json_to_config_value`, `json_from_config_value`, `from_json_error` oraz `register_json_format`. |

## Punkty wejścia najwyższego poziomu (`core.configuration`) {#top-level-entry-points-core-configuration}

Korzeń modułu utrzymuje leniwie inicjalizowany singleton rejestru (`builtin_registry()`), który przy pierwszym dostępie publikuje adaptery TOML i JSON.

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Zwraca współdzielony rejestr wstępnie wypełniony przez TOML i JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Parsuje `text` za pomocą zarejestrowanego adaptera dla `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Automatycznie wykrywa format na podstawie rozszerzenia `filename` i parsuje `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Serializuje `value` za pomocą zarejestrowanego adaptera dla `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Parsuje przez `src_id`, stosuje sprawdzenia możliwości zgodnie z `policy` i serializuje przez `dst_id`. |

## `ConfigValue` — Uniwersalny węzeł wartości {#configvalue-universal-value-hub}

`ConfigValue` implementuje `Clone` (rekurencyjna głęboka kopia), `Debug`, strukturalne `PartialEq` oraz `Eq`. Każdy adapter formatu parsuje do `ConfigValue` i serializuje obsługiwane warianty z powrotem do tekstu.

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

### Predykaty, akcesory i konstruktory {#predicates-accessors-and-constructors}

Wszystkie poniższe funkcje są zdefiniowane w `core.configuration.value` i re-eksportowane w `core.configuration`:

| Grupa | Funkcje | Uwagi |
| --- | --- | --- |
| Predykaty (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` dopasowuje `ConfigInt` lub `ConfigFloat`; `is_datetime` dopasowuje wszystkie cztery warianty czasowe. |
| Akcesory wartości | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` rozszerza również `ConfigInt` do `Float`. |
| Akcesory zapożyczone | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Zapożyczają ładunek bez klonowania. |
| Diagnostyka | `type_name(&ConfigValue) -> Text` | Zwraca `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` lub `"tagged:<tag>"`. |
| Konstruktory | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Zwięzłe konstruktory wartości do programowego budowania. |
| Scalanie nakładek | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Niemutowalne scalanie rekurencyjne: zagnieżdżone wpisy `ConfigTable` scalają się klucz po kluczu, podczas gdy skalary i tablice z `overlay` zastępują `base`. |

## `ConfigFormat`, `FormatCapabilities` oraz `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Protokół `ConfigFormat` oraz `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` rozszerza `Send + Sync`, dzięki czemu adaptery można bezpiecznie współdzielić między wątkami wewnątrz `FormatRegistry`:

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions` przenosi publiczne pole `payload: ConfigValue`. `empty_options()` buduje pustą tabelę; adaptery bez konfigurowalnych opcji wywołują `options.require_empty(format_id)`, co zwraca `ConfigErrorKind.UnsupportedFeature` dla dowolnego niepustego ładunku.

### `FormatCapabilities` {#formatcapabilities}

Każde pole `FormatCapabilities` jest publicznym `Bool`. `default_capabilities()` włącza `has_null`, `has_heterogeneous_arrays` oraz `single_root` i ustawia wszystkie pozostałe pola na `false`:

| Pole | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry` przechowuje wpisy `Shared<dyn ConfigFormat>` pod blokadą `RwLock`. Wyszukiwania klonują uchwyt `Shared` i zwalniają blokadę odczytu przed uruchomieniem kodu adaptera. Wyszukiwania po rozszerzeniu, ścieżce oraz MIME nie rozróżniają wielkości znaków ASCII.

| Funkcja | Sygnatura | Opis |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Tworzy pusty prywatny rejestr. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Rejestruje adapter; odrzuca zduplikowane identyfikatory `format_id`. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Wyszukiwanie po dokładnym `FormatId`. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Dopasowuje rozszerzenie (bez wiodącej kropki), bez rozróżniania wielkości liter. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Wyodrębnia rozszerzenie końcowego segmentu ścieżki i dopasowuje. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Dopasowuje zarejestrowany typ MIME, bez rozróżniania wielkości liter. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Zwraca migawkę wszystkich zarejestrowanych wartości `FormatId`. |

:::note{title="Zastrzeżenie dotyczące destruktora w interpreterze"}
W interpreterze zniszczenie ostatniego właściciela `Shared<dyn ConfigFormat>` po pomyślnym wyszukaniu w rejestrze i wywołaniu adaptera obecnie zgłasza błąd sprzątania.
:::

## Konwersja między formatami i `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` składa parsowanie, sprawdzanie możliwości, koercję oraz serializację:

| Element | Sygnatura / Pola | Opis |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Wybiera, czy nieobsługiwane funkcje formatu docelowego kończą się błędem (`ConfigErrorKind.LossyConversion`), dokonują cichej koercji, czy dokonują koercji ze strukturalnymi ostrzeżeniami. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Opisuje jedną wartość poddaną koercji oraz jej ścieżkę kropkowo-indeksową (`""` w korzeniu). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Tekst docelowy wraz z zebranymi ostrzeżeniami (puste przy `Reject` i `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Przebieg próbny zwracający wpisy `"<path>: <feature>"` (`"<root>: <feature>"` w korzeniu; `"local-date-or-time"` dla `ConfigLocalDate`/`ConfigLocalTime`; nie schodzi rekurencyjnie w ładunki `ConfigTagged`) dla każdej wartości, która zostałaby utracona; pusta lista oznacza brak strat. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Dokonuje koercji `value` do `dst.capabilities()` zgodnie z `policy` i zamienia na ciąg znaków. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Parsuje `source` za pomocą `src`, a następnie uruchamia `convert_value_to_text` do `dst`. |

Gdy `policy` wynosi `Accept` lub `AcceptWithWarnings`, cechy nieobecne w `FormatCapabilities` formatu docelowego są poddawane koercji w następujący sposób:

| Wariant źródłowy | Sprawdzana możliwość docelowa | Reprezentacja po koercji |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Pusty ciąg `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Standardowy dopełniony ciąg Base64 (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | Ciąg RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | Ciąg RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Zwarty tekst czasu trwania (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, z wiodącym `"-"` dla ujemnych czasów trwania; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(zawsze stratne)* | Usuwa znacznik i rekurencyjnie dokonuje koercji `payload` (`coerced_to: "untagged-payload"`). |
| Niejednorodna `ConfigArray` | `has_heterogeneous_arrays` | Tablica wartości elementów zamienionych na napisy (`""` dla null, `"true"`/`"false"` dla wartości logicznych, tekst dziesiętny dla liczb całkowitych/zmiennoprzecinkowych, surowy tekst dla napisów, Base64 dla bajtów, RFC 3339 dla typów czasowych, zwarty tekst dla czasów trwania, ładunki bez znacznika dla wartości otagowanych, `[a, b]` dla tablic zagnieżdżonych oraz `{k=v}` dla tabel zagnieżdżonych; `coerced_to: "string-array"`). |

## Wbudowane adaptery formatów {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` implementuje ścisły parser i serializator [TOML 1.0.0](https://toml.io/en/v1.0.0) z wbudowanymi limitami zasobów (głębokość 128, ciąg znaków 32 MiB, tablica 1 000 000 elementów, tabela 1 000 000 kluczy).

- **`TomlValue` (10 wariantów):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` i `TomlErrorKind`:** `TomlError` udostępnia `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (indeksowany od 1 numer wiersza i kolumny w bajtach UTF-8) oraz `message(&self) -> &Text`, i implementuje `Display`, `Debug`, `PartialEq` oraz `Eq`. `TomlErrorKind` ma 16 wariantów (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Funkcja | Sygnatura | Opis |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Parsuje dokument TOML jako `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Parsuje bezpośrednio do mapy tabeli głównej. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Zwarta reprezentacja śródliniowa. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Wielowierszowy układ tabel z posortowanymi kluczami/podtabelami, zachowujący kolejność elementów tablicy tabel. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Bezstratne osadzenie w `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Częściowa funkcja odwrotna; odrzuca `ConfigNull`, `ConfigBytes`, `ConfigDuration` oraz `ConfigTagged` błędem `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Adapter `ConfigFormat` (`format_id = "toml"`, rozszerzenie `"toml"`, MIME `"application/toml"` oraz `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Rejestruje `TomlFormat` w `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` opakowuje `core.encoding.json` jako adapter `ConfigFormat` (`format_id = "json"`, rozszerzenie `"json"`, MIME `"application/json"`). W przeciwieństwie do `core.configuration.toml` jego funkcje pomocnicze konwersji noszą prefiks `json_`:

| Funkcja | Sygnatura | Opis |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Konstruuje adapter `ConfigFormat` dla JSON. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Bezstratne osadzenie zachowujące `JsonInt`, `JsonFloat`, `JsonNull`, tablice i obiekty. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Odrzuca nieskończone/NaN liczby zmiennoprzecinkowe (`InvalidNumber`) oraz warianty nie-JSON takie jak bajty, daty-czasy, czasy trwania i wartości ze znacznikami (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Tłumaczy `JsonError` z zachowaniem wiersza, kolumny, przesunięcia bajtowego oraz komunikatu. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Rejestruje `JsonFormat` w `registry`. |

## Taksonomia błędów {#error-taxonomy}

`ConfigError` przenosi źródłowy `format_id`, ustrukturyzowany `kind`, współrzędne źródłowe (`line` i `column` są indeksowane od 1 z kolumnami bajtów UTF-8; `byte_offset` jest indeksowane od 0), czytelny dla człowieka `message` oraz opcjonalną ścieżkę dokumentu `path`:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` ustawia `path` na `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` dołącza `Maybe.Some(path)`, zachowując wszystkie pozostałe pola.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` odwzorowuje każdy rodzaj na pięciopoziomowy `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind` oraz `ConfigErrorCategory` implementują `Display`, `Debug`, `PartialEq`, `Eq` i `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` zwraca kanoniczną nazwę wariantu. Zauważ, że `config_error_kind_name` znajduje się w **`core.configuration.error`** i **nie** jest re-eksportowana w korzeniu `core.configuration`.

### `FormatId` i kanoniczne funkcje pomocnicze {#formatid-and-canonical-helpers}

`FormatId` to uściślony typ `Text` przyjmujący 1–32 bajtów ASCII: pierwszy bajt musi być małą literą `a`–`z`, a pozostałe bajty mogą być z zakresu `a`–`z`, `0`–`9`, `_` lub `-`. Implementuje `PartialEq`, `Eq`, `Clone`, `Hash` oraz `Debug` bezpośrednio nad swoim nośnikiem `Text`.

`core.configuration.error` (re-eksportowany w korzeniu) definiuje 13 kanonicznych fabryk `FormatId`: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` oraz `format_id_dhall`. Jedynie TOML i JSON dostarczają wbudowane adaptery; pozostałe identyfikatory są zarezerwowane dla własnych adapterów rejestrowanych w `FormatRegistry`.

### Warianty `ConfigErrorKind` {#configerrorkind-variants}

| Grupa | `ConfigErrorCategory` | Warianty |
| --- | --- | --- |
| Składniowe | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Strukturalne | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Semantyczne / schematu | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Limity zasobów | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Konwersja | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| We/wy | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Praktyczne przykłady TOML ↔ JSON {#worked-toml-json-examples}

### Bezpośrednia kompozycja adapterów (podzbiór bezstratny) {#direct-adapter-composition-lossless-subset}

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

### Konwersja sprawdzana pod kątem możliwości z ostrzeżeniami {#capability-checked-conversion-with-warnings}

Gdy dokument TOML zawiera natywną datę-czas (której JSON nie posiada), `LossPolicy.AcceptWithWarnings` dokonuje jej koercji do ciągu RFC 3339 i raportuje dokładną ścieżkę w dokumencie:

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### Nakładanie konfiguracji i zmiennych środowiskowych {#layering-configuration-and-environment-variables}

Używaj `merge_values` / `merge_tables`, aby nakładać wartości domyślne, ustawienia z plików i nadpisania ze środowiska bez mutowania danych wejściowych (`core.configuration` nie zawiera wbudowanego powiązywania schematów typowanych ani interpolatora szablonów):

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` oraz `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) oraz [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — predykaty i akcesory `ConfigValue`, rekurencyjne `Clone`/`Debug`/`Eq` oraz `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) oraz [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — opcje protokołu i możliwości pokryte w interpreterze; sprzątanie `Shared<dyn ConfigFormat>` jest śledzone osobno. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — walidacja `LossPolicy`, koercja oraz diagnostyka zagnieżdżonych ścieżek. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — parser TOML 1.0, czytelny formater zapisujący, ścieżki tabel i fixtures manifestów. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — przebieg w obie strony adaptera JSON i tłumaczenie błędów. |

## Zobacz także {#see-also}

- [`core.encoding`](/pl/docs/stdlib/encoding) — bazowe kodeki JSON i Base64.
- [`core.time`](/pl/docs/stdlib/time) — nośniki `Rfc3339Time` i `Duration` osadzone w `ConfigValue`.
- [`core.cog`](/pl/docs/stdlib/cog) — manifesty pakietów parsowane za pomocą `core.configuration.toml`.
- [`core.base`](/pl/docs/stdlib/base) — `core.base.env.vars()` dla nakładek środowiska procesu.
