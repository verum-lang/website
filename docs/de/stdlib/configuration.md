---
sidebar_position: 11
title: configuration
description: "Formatunabhängiges Konfigurations-Subsystem — ConfigValue-Modell, FormatRegistry, TOML- und JSON-Adapter, fähigkeitsgeprüfte Konvertierung zwischen Formaten und ConfigError-Taxonomie."
status: regression-only
locale: "de"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/de/docs/stdlib/configuration"
---

# `core.configuration` — Universelles Konfigurations-Subsystem {#core-configuration-universal-configuration-subsystem}

Eine einheitliche Schnittstelle zum Parsen, Serialisieren und Konvertieren von Konfigurationsdokumenten über registrierte Formate hinweg mittels einer gemeinsamen `ConfigValue`-Darstellung.

## Architekturübersicht {#architecture-summary}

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

Jedes Konfigurationsformat implementiert `ConfigFormat`, parst Text in `ConfigValue` und serialisiert `ConfigValue` zurück in Text. Konvertierungen zwischen beliebigen zwei Formaten setzen sich über `ConfigValue` zusammen und validieren gegen die deklarierten `FormatCapabilities` des Zielformats.

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `mod.vr` | Re-Exports, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | `ConfigValue`-ADT, Prädikate (`is_*`), Zugriffsfunktionen (`as_*`), `type_name`, Konstruktor-Helfer |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | TOML-1.0-Parser (`parse`, `parse_table`), Writer (`stringify`, `stringify_pretty`) und `TomlFormat`-Adapter |
| `json.vr` | JSON-Adapter (`JsonFormat`) auf Basis von `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## `ConfigValue` — der kategoriale Knotenpunkt {#configvalue-the-categorical-hub}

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

`core.configuration.value` bietet außerdem Typprädikate (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), `Maybe`-liefernde Zugriffsfunktionen (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` sowie Konstruktor-Kurzformen (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

Eine `FormatRegistry` speichert jeden registrierten Adapter hinter `Shared<dyn ConfigFormat>`. `get_format` schlägt den registrierten Bezeichner nach und gibt ein Handle auf denselben Adapter zurück. Pfad-, Dateiendungs- und MIME-Erkennung (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) vergleichen ohne Berücksichtigung der Groß-/Kleinschreibung und rufen Adapter erst nach Freigabe der Lesesperre der Registry auf. Ein fehlender Bezeichner, eine unbekannte Endung oder ein unbekannter MIME-Typ liefert `Maybe.None`. Das doppelte Registrieren desselben Bezeichners gibt `Result.Err` zurück.

Der Interpreter meldet derzeit nach erfolgreichem Nachschlagen und Adapteraufruf einen Fehler, wenn der letzte geteilte Besitzer eines registrierten `dyn ConfigFormat` zerstört wird.

Adapter parsen Quelltext in `ConfigValue` und serialisieren unterstützte Werte wieder in Text. Ein Aufrufer kann den von einem Adapter erzeugten Wert direkt an einen anderen übergeben.

## Formatprotokoll und Optionen {#format-protocol-and-options}

`ConfigFormat` erweitert `Send + Sync` und identifiziert einen Adapter über `format_id()`, `display_name()`, `extensions()` und `mime_types()`. Seine Methoden `parse` und `stringify` konvertieren zwischen Text und `ConfigValue`. Die zugehörigen Methoden `parse_with_options` und `stringify_with_options` erhalten ein `&ConfigFormatOptions`-Argument.

`ConfigFormatOptions.payload` ist ein öffentlicher `ConfigValue`. `empty_options()` erstellt eine leere Tabelle. Adapter, die nur diese Voreinstellung akzeptieren, rufen `options.require_empty(format_id)` auf. Eine nichtleere Tabelle oder jeder andere Wert liefert `ConfigErrorKind.UnsupportedFeature` mit diesem Formatbezeichner, Quellkoordinaten gleich null und `Maybe.None` als Pfad.

`capabilities()` liefert `FormatCapabilities` mit öffentlichen Feldern, die Aufrufer vor einer Konvertierung prüfen können. `default_capabilities()` setzt `has_null`, `has_heterogeneous_arrays` und `single_root` auf `true`. Kommentarerhalt, Bytes, Offset- und lokale Datums-/Zeitwerte, Zeitdauern, Referenzen sowie Schlüsselsortiererhalt stehen standardmäßig auf `false`. Jeder Adapter liefert die Fähigkeiten seines Codecs.

Der TOML-Adapter (`toml_format()`) meldet `has_heterogeneous_arrays` als `true`. Beispielsweise liest `parse_table` `items = [1, true, "two"]` als Ganzzahl, Wahrheitswert und Zeichenkette in dieser Reihenfolge. TOML-Tabellen nutzen `Map`, sodass `preserves_key_order` `false` ist. Der TOML-Writer gibt Tabellennamen und Schlüssel sortiert aus und bewahrt die Reihenfolge von Array-Einträgen einschließlich Tabellen-Arrays.

Der JSON-Adapter (`json_format()`) erhält Ganzzahlen, Fließkommazahlen, Zeichenketten, Wahrheitswerte, `null`, Arrays und Objekte. Sein Writer liefert `ConfigErrorKind.InvalidNumber` für nicht-endliche Fließkommazahlen und `ConfigErrorKind.UnsupportedFeature` für Werte wie Bytes, Daten und Zeitdauern. Ein fehlerhaftes Dokument trägt Zeile, Spalte und Byte-Offset des JSON-Parsers.

Für die Konvertierung zwischen Formaten wenden `convert_value_to_text` und `convert_text` die deklarierten Fähigkeiten des Ziels an (und `validate_conversion(value, dst_caps)` meldet Merkmale, die verloren gingen, ohne Ausgabe zu schreiben). Mit `LossPolicy.AcceptWithWarnings` wird ein Byte-Wert für JSON zu einer Zeichenkette im standardmäßigen Base64-Alphabet mit Padding. Das zurückgegebene `ConvertedDocument` stellt `text` und `warnings` bereit. Jedes `ConversionWarning` nennt das ursprüngliche `feature`, seine `coerced_to`-Darstellung und den `path` im Quelldokument. Verwenden Sie `LossPolicy.Reject`, um `ConfigErrorKind.LossyConversion` zurückzugeben, wenn das Ziel den Wert nicht direkt darstellen kann, oder `LossPolicy.Accept` für stilles Konvertieren.

## Einstiegspunkte auf oberster Ebene {#top-level-entry-points}

`core.configuration` exportiert eine verzögert initialisierte Standard-Registry (`builtin_registry()`), die mit dem TOML- und dem JSON-Adapter vorbefüllt ist, sowie vier Komfortfunktionen:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Eigene Adapter, die `ConfigFormat` implementieren, können einer mit `registry_new()` erzeugten privaten Registry oder der `builtin_registry()` über `register_format` hinzugefügt werden.

## Fehlertaxonomie {#error-taxonomy}

Ein `ConfigError` trägt das meldende Format, eine strukturierte Fehlerart und eine Meldung. Aufrufer können jedes Feld direkt lesen. Für Fehler im Quelltext beginnen `line` und `column` bei eins. `column` zählt UTF-8-Bytes ab Zeilenanfang. `byte_offset` zählt Bytes ab Dokumentanfang, beginnend bei null.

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

`config_err` konstruiert einen Fehler mit `path = Maybe.None`. `with_path(error, path)` gibt einen Fehler mit diesem Dokumentpfad zurück und erhält Format, Art, Quellposition und Meldung. `config_error_kind_name(&kind)` liefert den kanonischen Variantennamen, und `category(&kind)` ordnet jedes `ConfigErrorKind` der fünfstufigen `ConfigErrorCategory` zu (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` stellt kanonische `FormatId`-Helfer bereit (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Nur TOML und JSON liefern integrierte Adapter; die übrigen Bezeichner stehen für eigene oder externe Adapter bereit. `core.configuration.json.from_json_error` übersetzt ein `JsonError` in `ConfigError` und bewahrt die gemeldeten Koordinaten und die Meldung.

`FormatId` akzeptiert 1–32 ASCII-Bytes: Das erste muss ein Kleinbuchstabe `a`–`z` sein, die übrigen dürfen Kleinbuchstaben, Ziffern, `_` oder `-` sein. Es handelt sich um ein verfeinertes `Text` mit expliziten Implementierungen für `PartialEq`, `Eq`, `Clone`, `Hash` und `Debug`. Vergleich und Hashing betrachten den zugrunde liegenden Text über schreibgeschützte Ausleihen; gleiche Bezeichner besitzen denselben Hash wie ihr Textträger. Die Debug-Formatierung umschließt den validierten Bezeichner direkt mit doppelten Anführungszeichen, da das zulässige ASCII-Alphabet keine zu maskierenden Zeichen enthält.

`kind` kennzeichnet den jeweiligen Fehler:

| Gruppe | Arten |
|---|---|
| Syntaktisch | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Strukturell | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Ressourcenlimits | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Semantik / Schema | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Konvertierung | `LossyConversion` `UnsupportedFeature` |
| E/A | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Kompositionsbeispiel {#composition-example}

Diese Funktion konvertiert ein TOML-Dokument mit JSON-kompatiblen Werten. Zum Beispiel ergibt `answer = 42` die Ausgabe `{"answer":42}`. Schlägt Parsen oder Serialisieren fehl, erhält der Aufrufer den entsprechenden Fehler.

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

Verwenden Sie `core.base.env.vars()`, um einen Schnappschuss der Prozessumgebung zu lesen. Jeder Schritt liefert ein Paar `(Text, Text)` aus Name und Wert.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // fold into your own overlay however your merge strategy wants it
}
```

In `core.configuration` gibt es keinen eingebauten typisierten Schema-Loader, keinen rekursiven Overlay-Merger und keinen Umgebungs-Interpolator. Anwendungscode setzt Standardwerte, geparste Dokumente und Umgebungs-Overlays direkt aus `ConfigValue`, `ConfigFormat` und `core.base.env.vars()` zusammen.
