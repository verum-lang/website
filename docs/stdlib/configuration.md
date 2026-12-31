---
sidebar_position: 11
title: configuration
description: Format-agnostic configuration subsystem — ConfigValue hub, FormatRegistry, TOML 1.0 and JSON adapters, capability-checked cross-format conversion, and ConfigError taxonomy.
status: partial
status_detail: "Interpreter conformance tests pass across core-tests/configuration/{error,format,value,merge,convert,toml,json} covering format IDs, ConfigError routing, ConfigValue Clone/Debug/Eq, overlay merging, capability-checked conversion, and TOML 1.0 / JSON round-trips. FormatRegistry shared-dyn cleanup under the interpreter and native AOT parity are tracked separately."
---

# `core.configuration` — Universal configuration subsystem

`core.configuration` provides a unified surface at **Ring 2 (data)** for parsing, serializing, and converting configuration documents across formats through a shared `ConfigValue` representation. Built-in adapters cover **TOML 1.0** (`core.configuration.toml`) and **JSON** (`core.configuration.json`), and custom formats plug into the same `FormatRegistry` via the `ConfigFormat` protocol.

**When to choose `core.configuration` vs `core.encoding`:**

- Use `core.configuration` for human-authored configuration files (manifests, service settings, TOML documents), format auto-detection by path/extension/MIME, and capability-checked cross-format conversion with explicit loss policies.
- Use [`core.encoding`](/docs/stdlib/encoding) directly for wire-format machine interchange (JSON, Base64, hex, varint, JSON Pointer) without configuration-hub abstractions.

## Quick start {#quick-start}

### Pure TOML parse and format-identifier helpers (runnable without disk I/O) {#pure-toml-helpers}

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

### Auto-detecting format from file path {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Auto-detect format from filename extension via builtin_registry().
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

    // Serialize the parsed ConfigValue as JSON via builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Choosing a configuration API {#choosing-a-configuration-api}

| Need | API | Notes |
| --- | --- | --- |
| Parse or format TOML 1.0 directly | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Direct `TomlValue` / `TomlError` surface with zero registry lookup overhead |
| Auto-detect configuration format from filename | `load_text_for_path(text, &filename)` | Routes `.toml` and `.json` through `builtin_registry()` into `ConfigValue` |
| Parse or dump with an explicit format identifier | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Deterministic format selection without relying on file extensions |
| Convert documents between formats with fidelity checks | `convert(text, &src_id, &dst_id, policy)` | Enforces `LossPolicy` and reports `ConversionWarning` when target format lacks source types |
| Layer base defaults with environment overrides | `merge_values` / `merge_tables` (`core.configuration.value`) | Recursive deep overlay merge over `ConfigValue` tables |
| Wire-format machine interchange (JSON, Base64, hex, varint) | [`core.encoding`](/docs/stdlib/encoding) | Lower-level codecs without configuration-hub or overlay abstractions |

## Module layout

| File | Contents |
| --- | --- |
| `mod.vr` | Root re-exports, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | `ConfigValue` 14-variant ADT, predicates (`is_*`), accessors (`as_*`), `type_name`, constructors, and recursive overlay merging (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, lookup & detection helpers. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name`, and canonical `format_id_*` helpers. |
| `toml.vr` | TOML 1.0 parser (`parse`, `parse_table`), serializer (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | JSON adapter (`JsonFormat`, `json_format`) over `core.encoding.json` with `json_to_config_value`, `json_from_config_value`, `from_json_error`, and `register_json_format`. |

## Top-level entry points (`core.configuration`)

The module root maintains a lazily initialized singleton registry (`builtin_registry()`) that publishes the TOML and JSON adapters on first access.

| Function | Signature | Behavior |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Return the shared registry pre-populated with TOML and JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Parse `text` using the registered adapter for `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Auto-detect the format from `filename`'s extension and parse `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Serialize `value` using the registered adapter for `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Parse with `src_id`, apply capability checks under `policy`, and serialize with `dst_id`. |

## `ConfigValue` — Universal value hub

`ConfigValue` implements `Clone` (recursive deep copy), `Debug`, structural `PartialEq`, and `Eq`. Every format adapter parses into `ConfigValue` and serializes supported variants back to text.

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

### Predicates, accessors, and constructors

All functions below are defined in `core.configuration.value` and re-exported at `core.configuration`:

| Group | Functions | Notes |
| --- | --- | --- |
| Predicates (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` matches `ConfigInt` or `ConfigFloat`; `is_datetime` matches all four temporal variants. |
| Value accessors | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` also widens `ConfigInt` to `Float`. |
| Borrowed accessors | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Borrow payload without cloning. |
| Diagnostics | `type_name(&ConfigValue) -> Text` | Returns `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"`, or `"tagged:<tag>"`. |
| Constructors | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Concise value builders for programmatic construction. |
| Overlay merging | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Immutable recursive merge: nested `ConfigTable` entries merge key-by-key while scalars and arrays from `overlay` replace `base`. |

## `ConfigFormat`, `FormatCapabilities`, and `FormatRegistry`

### `ConfigFormat` protocol and `ConfigFormatOptions`

`ConfigFormat` extends `Send + Sync` so adapters can be shared safely across threads inside `FormatRegistry`:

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

`ConfigFormatOptions` carries a public `payload: ConfigValue`. `empty_options()` builds an empty table; adapters without configurable options call `options.require_empty(format_id)`, which returns `ConfigErrorKind.UnsupportedFeature` on any non-empty payload.

### `FormatCapabilities`

Every field of `FormatCapabilities` is a public `Bool`. `default_capabilities()` enables `has_null`, `has_heterogeneous_arrays`, and `single_root` and sets all other fields to `false`:

| Field | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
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

### `FormatRegistry`

`FormatRegistry` stores `Shared<dyn ConfigFormat>` entries under an `RwLock`. Lookups clone the `Shared` handle and release the read lock before running adapter code. Extension, path, and MIME lookups are ASCII case-insensitive.

| Function | Signature | Description |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Create an empty private registry. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Register an adapter; rejects duplicate `format_id`s. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Lookup by exact `FormatId`. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Match extension (without leading dot), case-insensitive. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Extract the final path segment's extension and match. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Match registered MIME type, case-insensitive. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Snapshot all registered `FormatId` values. |

:::note{title="Interpreter destructor caveat"}
Under the interpreter, destroying the last `Shared<dyn ConfigFormat>` owner after a successful registry lookup and adapter call currently reports a cleanup error.
:::

## Cross-format conversion and `LossPolicy`

`core.configuration.convert` composes parsing, capability checking, coercion, and serialization:

| Item | Signature / Fields | Description |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Choose whether unsupported destination features fail (`ConfigErrorKind.LossyConversion`), coerce silently, or coerce with structured warnings. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Describes one coerced value and its dot/index path (`""` at root). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Destination text plus collected warnings (empty under `Reject` and `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Dry-run walk returning `"<path>: <feature>"` entries (`"<root>: <feature>"` at root; `"local-date-or-time"` for `ConfigLocalDate`/`ConfigLocalTime`; does not recurse into `ConfigTagged` payloads) for every value that would be lost; empty list means lossless. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Coerce `value` to `dst.capabilities()` under `policy` and stringify. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Parse `source` with `src`, then run `convert_value_to_text` into `dst`. |

When `policy` is `Accept` or `AcceptWithWarnings`, features absent from the destination's `FormatCapabilities` are coerced as follows:

| Source variant | Destination capability checked | Coerced representation |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Empty string `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Standard padded Base64 string (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | RFC 3339 string (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | RFC 3339 string (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Compact duration text (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, with a leading `"-"` for negative durations; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(always lossy)* | Strips tag and recursively coerces `payload` (`coerced_to: "untagged-payload"`). |
| Heterogeneous `ConfigArray` | `has_heterogeneous_arrays` | Array of stringified element values (`""` for null, `"true"`/`"false"` for booleans, decimal text for ints/floats, raw text for strings, Base64 for bytes, RFC 3339 for temporals, compact text for durations, untagged payloads for tagged values, `[a, b]` for nested arrays, and `{k=v}` for nested tables; `coerced_to: "string-array"`). |

## Built-in format adapters

### `core.configuration.toml` — TOML 1.0

`core.configuration.toml` implements a strict [TOML 1.0.0](https://toml.io/en/v1.0.0) parser and serializer with built-in resource caps (depth 128, string 32 MiB, array 1,000,000 elements, table 1,000,000 keys).

- **`TomlValue` (10 variants):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` & `TomlErrorKind`:** `TomlError` exposes `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (1-indexed line and UTF-8 byte column), and `message(&self) -> &Text`, and implements `Display`, `Debug`, `PartialEq`, and `Eq`. `TomlErrorKind` has 16 variants (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Function | Signature | Description |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Parse a TOML document as `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Parse directly into the root table map. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Compact inline representation. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Multi-line table layout with sorted keys/subtables while preserving array-of-tables element order. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Lossless embedding into `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Partial inverse; rejects `ConfigNull`, `ConfigBytes`, `ConfigDuration`, and `ConfigTagged` with `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | `ConfigFormat` adapter (`format_id = "toml"`, extension `"toml"`, MIME `"application/toml"` and `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Register `TomlFormat` in `reg`. |

### `core.configuration.json` — JSON

`core.configuration.json` wraps `core.encoding.json` as a `ConfigFormat` adapter (`format_id = "json"`, extension `"json"`, MIME `"application/json"`). Unlike `core.configuration.toml`, its conversion helpers carry a `json_` prefix:

| Function | Signature | Description |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Construct the JSON `ConfigFormat` adapter. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Lossless embedding preserving `JsonInt`, `JsonFloat`, `JsonNull`, arrays, and objects. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Rejects non-finite floats (`InvalidNumber`) and non-JSON variants such as bytes, datetimes, durations, and tagged values (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Translate `JsonError` while preserving line, column, byte offset, and message. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Register `JsonFormat` in `registry`. |

## Error taxonomy

A `ConfigError` carries the originating `format_id`, structured `kind`, source coordinates (`line` and `column` are 1-indexed with UTF-8 byte columns; `byte_offset` is 0-indexed), human-readable `message`, and optional document `path`:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` sets `path` to `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` attaches `Maybe.Some(path)` while preserving all other fields.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` maps every kind to the five-level `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind`, and `ConfigErrorCategory` all implement `Display`, `Debug`, `PartialEq`, `Eq`, and `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` returns the canonical variant name. Note that `config_error_kind_name` lives in **`core.configuration.error`** and is **not** re-exported at the `core.configuration` root.

### `FormatId` and canonical helpers

`FormatId` is a refined `Text` accepting 1–32 ASCII bytes: the first byte must be lowercase `a`–`z`, and remaining bytes may be `a`–`z`, `0`–`9`, `_`, or `-`. It implements `PartialEq`, `Eq`, `Clone`, `Hash`, and `Debug` directly over its underlying `Text` carrier.

`core.configuration.error` (re-exported at root) defines 13 canonical `FormatId` factories: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, and `format_id_dhall`. Only TOML and JSON ship built-in adapters; the remaining identifiers are reserved for custom adapters registered with `FormatRegistry`.

### `ConfigErrorKind` variants

| Group | `ConfigErrorCategory` | Variants |
| --- | --- | --- |
| Syntactic | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Structural | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Semantic / schema | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Resource limits | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Conversion | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| I/O | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Worked TOML ↔ JSON examples

### Direct adapter composition (lossless subset)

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

### Capability-checked conversion with warnings

When a TOML document contains a native datetime (which JSON lacks), `LossPolicy.AcceptWithWarnings` coerces it to an RFC 3339 string and reports the exact document path:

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

### Layering configuration and environment variables

Use `merge_values` / `merge_tables` to layer defaults, file settings, and environment overrides without mutating inputs (`core.configuration` does not include a built-in typed schema binder or template interpolator):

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

## Status

| File | Status | Notes |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err`, and `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) and [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — `ConfigValue` predicates, accessors, recursive `Clone`/`Debug`/`Eq`, and `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) and [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — protocol options and capabilities covered under the interpreter; `Shared<dyn ConfigFormat>` cleanup tracked separately. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — `LossPolicy` validation, coercion, and nested path diagnostics. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — TOML 1.0 parser, pretty writer, table paths, and manifest fixtures. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — JSON adapter round-trip and error translation. |

## See also

- [`core.encoding`](/docs/stdlib/encoding) — underlying JSON and Base64 codecs.
- [`core.time`](/docs/stdlib/time) — `Rfc3339Time` and `Duration` carriers embedded in `ConfigValue`.
- [`core.cog`](/docs/stdlib/cog) — package manifests parsed with `core.configuration.toml`.
- [`core.base`](/docs/stdlib/base) — `core.base.env.vars()` for process environment overlays.
