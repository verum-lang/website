---
sidebar_position: 11
title: configuration
description: Universal configuration subsystem — parse / serialise / validate / convert / merge / interpolate across formats (TOML / YAML / JSON / INI / env).
status: regression-only
---

# `core.configuration` — Universal configuration subsystem

A unified surface for parsing, serialising, validating, converting,
merging, and interpolating configuration in any supported format.

## Architecture summary

```
┌──────────────────────────────────────────────────────────┐
│ Layer 4 — this module: Configuration<T>::load*           │
├──────────────────────────────────────────────────────────┤
│ Layer 3 — schema, path, merge, env, convert              │
├──────────────────────────────────────────────────────────┤
│ Layer 2 — format protocol + registry, error              │
├──────────────────────────────────────────────────────────┤
│ Layer 1 — format adapters (toml, yaml, ini, ...)         │
├──────────────────────────────────────────────────────────┤
│ Layer 0 — value (ConfigValue ADT — categorical hub)      │
└──────────────────────────────────────────────────────────┘
```

**Categorical position**: this module is the **slice category**
over `ConfigValue` whose objects are typed records `T` and whose
morphisms are refinement-preserving load/save adapters. The
`Configuration<T>` type is the universal closure: any `T` admitting
`@derive(ConfigSchema)` is automatically loadable + saveable across
every registered format with the same call-site shape.

## Layout

| File | What's in it |
|---|---|
| `mod.vr` | re-exports + `Configuration<T>::load*` user API |
| `value.vr` | `ConfigValue` ADT — categorical hub for all formats |
| `format.vr` | `ConfigFormat`, options, capabilities and format registry |
| `convert.vr` | `ConfigValue ↔ Verum types` conversion |
| `error.vr` | `ConfigError` taxonomy |
| `toml.vr` | TOML adapter (Cargo / pyproject / etc. ergonomics) |

## ConfigValue — the categorical hub

```verum
// Every variant is `Config`-prefixed, and there are fourteen: the four
// TOML date/time shapes are distinct arms, and bytes, durations and a
// tagged wrapper are part of the model.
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

Every supported format (TOML, YAML, JSON, INI, env, …) parses
into `ConfigValue` and serialises from `ConfigValue`. Cross-format
conversion is then free composition: parse one format to
`ConfigValue`, serialise back to another.

## Format protocol and options

`ConfigFormat` identifies an adapter through `format_id()`,
`display_name()`, `extensions()` and `mime_types()`. Its `parse` and
`stringify` methods convert between text and `ConfigValue`. The corresponding
`parse_with_options` and `stringify_with_options` methods receive a
`&ConfigFormatOptions` argument.

`ConfigFormatOptions.payload` is a public `ConfigValue`. `empty_options()`
constructs an empty table. Adapters that accept only this default call
`options.require_empty(format_id)`. A nonempty table or any other value
returns `ConfigErrorKind.UnsupportedFeature` with that format identifier,
zero source coordinates and `Maybe.None` as the path.

`capabilities()` returns `FormatCapabilities` with public fields that callers
can inspect before conversion. `default_capabilities()` sets `has_null`,
`has_heterogeneous_arrays` and `single_root` to `true`. Comment preservation,
bytes, offset and local datetimes, durations, references and key-order
preservation default to `false`. Each adapter supplies the capabilities its
codec supports.

The TOML adapter reports `has_heterogeneous_arrays` as `true`. For example,
`parse_table` reads `items = [1, true, "two"]` as an integer, a boolean and
a string in that order. TOML tables use `Map`, so `preserves_key_order` is
`false`.

## Typed `Configuration<T>`

```verum
public type Configuration<T> is { value: T };

public fn load_str<T: ConfigSchema>(
    source: &Text,
    format: &Text,
) -> Result<Configuration<T>, ConfigError>;

public fn load_file<T: ConfigSchema>(
    path: &Text,
) -> Result<Configuration<T>, ConfigError>;  // format inferred from extension

public fn save_str<T: ConfigSchema>(
    config: &Configuration<T>,
    format: &Text,
) -> Result<Text, ConfigError>;

public fn save_file<T: ConfigSchema>(
    config: &Configuration<T>,
    path: &Text,
) -> Result<(), ConfigError>;
```

`@derive(ConfigSchema)` on any record type generates the
`ConfigValue ↔ T` conversion. Refinement types are preserved
across the round-trip: `port: Int { > 0 && < 65536 }` rejects
out-of-range values at load time with a structured `ConfigError`
whose `kind` is `ConfigErrorKind.RefinementViolation`, carrying the
field path in `path` and the human-readable reason in `message`.

## Error taxonomy

A `ConfigError` carries the format that reported it, a structured kind and a
message. Callers can read each field directly. For an error located in source,
`line` and `column` start at one. The column counts UTF-8 bytes from the
beginning of the line. `byte_offset` counts bytes from the beginning of the
document, starting at zero.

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

`config_err` constructs an error with `path` set to `Maybe.None`.
`with_path(error, path)` returns an error with that document path and
preserves the format, kind, source position and message. Use
`format_id_json()` for diagnostics from JSON. `core.configuration.json.from_json_error`
translates a parser diagnostic to the configuration taxonomy and preserves
its reported coordinates and message.

`FormatId` accepts 1–32 ASCII bytes: the first must be a lowercase `a`–`z`,
and the rest may be lowercase letters, digits, `_` or `-`.
It is a refined `Text` with explicit `PartialEq`, `Eq`, `Hash` and
`Debug` implementations. Comparison and hashing observe the underlying text
through read-only borrows. Equal identifiers have the same hash as their text
carrier. Debug formatting uses the text formatter to quote and escape the
identifier.

`kind` identifies the particular failure.

| Group | Kinds |
|---|---|
| Syntactic | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Structural | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Limits | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Typed loader | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` |
| References | `InvalidReference` `CircularReference` |
| Conversion | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Merge + interpolation

```verum
public fn merge(base: ConfigValue, overlay: ConfigValue) -> ConfigValue;
public fn interpolate(value: &mut ConfigValue, env: &Map<Text, Text>)
    -> Result<(), ConfigError>;
```

Merge is deep-recursive: `Table` keys union recursively, `Array`
overlays replace, scalars overlay-wins. Interpolation expands
`${ENV_VAR}` / `${ENV_VAR:-default}` syntax against the supplied
env map.

## Status

| File | Status |
|---|---|
| `mod.vr` | **undocumented** — full load/save surface — no conformance suite yet |
| `value.vr` | **unverified** — 8-variant ADT — [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) |
| `format.vr` | Options and capability fields have executable coverage. Registry lifetime and initialization remain under validation. [Format tests](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) |
| `convert.vr` | **unverified** — ConfigValue ↔ T (incl. refinement preservation) — [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) |
| `error.vr` | **regression-only** — full taxonomy — [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) |
| `toml.vr` | **undocumented** — parse/serialise round-trip — no conformance suite yet |

YAML / JSON / INI / env-var adapters are tracked as future work.
The `ConfigFormat` protocol's open-registry design means landing a new
adapter is purely additive — zero upstream code change.

## Composition example

The top-level `load_text` / `dump_text` functions in `mod.vr` take text
and a `FormatId`, such as `format_id_toml()` or `format_id_yaml()` from
`core/configuration/error.vr`. Read file contents separately:

```verum
mount core.configuration.{load_text, dump_text};
mount core.configuration.error.{format_id_toml, format_id_yaml};
mount core.io.fs;

// Load TOML, save the same data as YAML.
let toml_text = fs.read_to_string(&path)?;
let cfg  = load_text(&toml_text, &format_id_toml())?;
let yaml = dump_text(&cfg, &format_id_yaml())?;
```

For bulk environment enumeration: unlike the JSON case on
[cookbook → shell scripting](../cookbook/shell-scripting.md), this one
**does** exist — `core.base.env.vars()` returns an iterator of every
`(Text, Text)` pair in the process environment:

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

There is no ready-made `configuration.from_env::<T>()` bridge from
that iterator into a typed overlay, and no `Configuration<T>::load*`
convenience wrapping path, parsing and merging into one call. Application
code assembles the defaults, file and environment overlays from these primitives.

The categorical foundation (slice over `ConfigValue`) ensures
these compositions are associative + identity-preserving — the
result of merging defaults+user+env is independent of grouping.
