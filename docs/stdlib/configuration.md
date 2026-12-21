---
sidebar_position: 11
title: configuration
description: Format-agnostic configuration subsystem — ConfigValue model, FormatRegistry, TOML and JSON adapters, capability-checked cross-format conversion, and ConfigError taxonomy.
status: regression-only
---

# `core.configuration` — Universal configuration subsystem

A unified surface for parsing, serialising, and converting configuration documents across registered formats through a shared `ConfigValue` representation.

## Architecture summary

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

Every configuration format implements `ConfigFormat`, parsing text into `ConfigValue` and serialising `ConfigValue` back to text. Conversions between any two formats compose through `ConfigValue` and validate against the destination format's declared `FormatCapabilities`.

## Layout

| File | What's in it |
|---|---|
| `mod.vr` | Re-exports, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | `ConfigValue` ADT, predicates (`is_*`), accessors (`as_*`), `type_name`, constructor helpers |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | TOML 1.0 parser (`parse`, `parse_table`), writer (`stringify`, `stringify_pretty`), and `TomlFormat` adapter |
| `json.vr` | JSON adapter (`JsonFormat`) built on `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## ConfigValue — the categorical hub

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

`core.configuration.value` also provides type predicates (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), `Maybe`-returning accessors (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name`, and constructor shortcuts (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

A `FormatRegistry` retains each registered adapter behind `Shared<dyn ConfigFormat>`. `get_format` looks up its registered identifier and returns a handle to the same adapter. Path, extension, and MIME detection (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) compare case-insensitively and invoke adapters after releasing the registry read lock. A missing identifier, extension, or MIME type yields `Maybe.None`. Registering the same identifier twice returns `Result.Err`.

The interpreter currently reports an error when the last shared owner of a registered `dyn ConfigFormat` is destroyed, after a successful lookup and adapter call.

Adapters parse source text into `ConfigValue` and serialize supported values back to text. A caller can pass the value produced by one adapter to another.

## Format protocol and options

`ConfigFormat` extends `Send + Sync` and identifies an adapter through `format_id()`, `display_name()`, `extensions()`, and `mime_types()`. Its `parse` and `stringify` methods convert between text and `ConfigValue`. The corresponding `parse_with_options` and `stringify_with_options` methods receive a `&ConfigFormatOptions` argument.

`ConfigFormatOptions.payload` is a public `ConfigValue`. `empty_options()` constructs an empty table. Adapters that accept only this default call `options.require_empty(format_id)`. A nonempty table or any other value returns `ConfigErrorKind.UnsupportedFeature` with that format identifier, zero source coordinates, and `Maybe.None` as the path.

`capabilities()` returns `FormatCapabilities` with public fields that callers can inspect before conversion. `default_capabilities()` sets `has_null`, `has_heterogeneous_arrays`, and `single_root` to `true`. Comment preservation, bytes, offset and local datetimes, durations, references, and key-order preservation default to `false`. Each adapter supplies the capabilities its codec supports.

The TOML adapter (`toml_format()`) reports `has_heterogeneous_arrays` as `true`. For example, `parse_table` reads `items = [1, true, "two"]` as an integer, a boolean, and a string in that order. TOML tables use `Map`, so `preserves_key_order` is `false`. The TOML writer emits table names and keys in sorted order and preserves the order of array entries, including arrays of tables.

The JSON adapter (`json_format()`) preserves integers, floating-point values, strings, booleans, null, arrays, and objects. Its writer returns `ConfigErrorKind.InvalidNumber` for non-finite floats and `ConfigErrorKind.UnsupportedFeature` for values such as bytes, dates, and durations. A malformed document carries the JSON parser's line, column, and byte offset.

For cross-format conversion, `convert_value_to_text` and `convert_text` apply the destination's declared capabilities (and `validate_conversion(value, dst_caps)` reports features that would be lost without writing output). With `LossPolicy.AcceptWithWarnings`, a byte value destined for JSON becomes a string in the standard padded Base64 alphabet. The returned `ConvertedDocument` exposes `text` and `warnings`. Each `ConversionWarning` identifies the original `feature`, its `coerced_to` representation, and the `path` in the source document. Use `LossPolicy.Reject` to return a `ConfigErrorKind.LossyConversion` error when the destination cannot represent the value directly, or `LossPolicy.Accept` to coerce silently.

## Top-level entry points

`core.configuration` exports a lazily initialized built-in registry (`builtin_registry()`) pre-populated with the TOML and JSON adapters, along with four convenience functions:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Custom adapters implementing `ConfigFormat` can be added to a private registry created with `registry_new()` or to `builtin_registry()` via `register_format`.

## Error taxonomy

A `ConfigError` carries the format that reported it, a structured kind, and a message. Callers can read each field directly. For an error located in source, `line` and `column` start at one. The column counts UTF-8 bytes from the beginning of the line. `byte_offset` counts bytes from the beginning of the document, starting at zero.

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

`config_err` constructs an error with `path` set to `Maybe.None`. `with_path(error, path)` returns an error with that document path and preserves the format, kind, source position, and message. `config_error_kind_name(&kind)` returns the canonical variant name, and `category(&kind)` maps each `ConfigErrorKind` into the five-level `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` provides canonical `FormatId` helpers (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Only TOML and JSON ship built-in adapters; the remaining identifiers are available for custom or external adapters. `core.configuration.json.from_json_error` translates a `JsonError` into `ConfigError` while preserving its reported coordinates and message.

`FormatId` accepts 1–32 ASCII bytes: the first must be a lowercase `a`–`z`, and the rest may be lowercase letters, digits, `_`, or `-`. It is a refined `Text` with explicit `PartialEq`, `Eq`, `Clone`, `Hash`, and `Debug` implementations. Comparison and hashing observe the underlying text through read-only borrows; equal identifiers have the same hash as their text carrier. Debug formatting wraps the validated identifier in double quotes directly because the permitted ASCII alphabet contains no characters that require escaping.

`kind` identifies the particular failure:

| Group | Kinds |
|---|---|
| Syntactic | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Structural | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Resource limits | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Semantic / schema | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Conversion | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Composition example

This function converts a TOML document containing JSON-compatible values. For example, `answer = 42` produces `{"answer":42}`. The caller receives the parsing or serialization error if either operation fails.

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

Use `core.base.env.vars()` to read a snapshot of the process environment. Each iteration yields a `(Text, Text)` pair containing a name and its value.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

There is no built-in typed schema loader, recursive overlay merger, or environment interpolator in `core.configuration`. Application code assembles defaults, parsed documents, and environment overlays directly from `ConfigValue`, `ConfigFormat`, and `core.base.env.vars()`.
