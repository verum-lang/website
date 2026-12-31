---
sidebar_position: 11
title: configuration
description: "Formatunabhängiges Konfigurations-Subsystem — ConfigValue-Drehscheibe, FormatRegistry, TOML-1.0- und JSON-Adapter, fähigkeitsgeprüfte formatübergreifende Konvertierung und ConfigError-Taxonomie."
status: partial
status_detail: "Interpreter-Konformitätstests bestehen für core-tests/configuration/{error,format,value,merge,convert,toml,json} und decken Format-IDs, ConfigError-Routing, Clone/Debug/Eq für ConfigValue, Overlay-Merging, fähigkeitsgeprüfte Konvertierung sowie TOML-1.0-/JSON-Roundtrips ab. Die Bereinigung von Shared<dyn ConfigFormat> im Interpreter und native AOT-Parität werden gesondert verfolgt."
locale: "de"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/de/docs/stdlib/configuration"
---

# `core.configuration` — Universelles Konfigurations-Subsystem {#core-configuration-universal-configuration-subsystem}

`core.configuration` stellt auf **Ring 2 (data)** eine einheitliche
Oberfläche zum Parsen, Serialisieren und Konvertieren von
Konfigurationsdokumenten über Formate hinweg über eine gemeinsame
`ConfigValue`-Darstellung bereit. Eingebaute Adapter decken **TOML 1.0**
(`core.configuration.toml`) und **JSON** (`core.configuration.json`) ab, und
benutzerdefinierte Formate klinken sich über das `ConfigFormat`-Protokoll in
dieselbe `FormatRegistry` ein.

**Wann `core.configuration` statt `core.encoding` wählen:**

- Verwenden Sie `core.configuration` für von Menschen verfasste
  Konfigurationsdateien (Manifeste, Diensteinstellungen, TOML-Dokumente),
  automatische Formaterkennung anhand von Pfad/Erweiterung/MIME sowie
  fähigkeitsgeprüfte formatübergreifende Konvertierung mit expliziten
  Verlustrichtlinien.
- Verwenden Sie [`core.encoding`](/de/docs/stdlib/encoding) direkt für den
  maschinellen Wire-Format-Austausch (JSON, Base64, Hex, Varint, JSON Pointer)
  ohne Konfigurations-Drehscheiben-Abstraktionen.

## Schnellstart {#quick-start}

### Reine TOML-Parsing- und Format-ID-Hilfsfunktionen (ohne Festplatten-I/O ausführbar) {#pure-toml-helpers}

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

### Automatische Formaterkennung anhand des Dateipfads {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Format automatisch aus der Dateierweiterung über builtin_registry() erkennen.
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

    // Den geparsten ConfigValue über builtin_registry() als JSON serialisieren.
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Wahl einer Konfigurations-API {#choosing-a-configuration-api}

| Bedarf | API | Hinweise |
| --- | --- | --- |
| TOML 1.0 direkt parsen oder formatieren | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Direkte `TomlValue`- / `TomlError`-Oberfläche ohne Registry-Lookup-Overhead |
| Konfigurationsformat automatisch anhand des Dateinamens erkennen | `load_text_for_path(text, &filename)` | Leitet `.toml` und `.json` über `builtin_registry()` in `ConfigValue` weiter |
| Mit explizitem Formatbezeichner parsen oder ausgeben | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Deterministische Formatauswahl ohne Abhängigkeit von Dateierweiterungen |
| Dokumente mit Treueprüfungen zwischen Formaten konvertieren | `convert(text, &src_id, &dst_id, policy)` | Setzt `LossPolicy` durch und meldet `ConversionWarning`, wenn dem Zielformat Quelltypen fehlen |
| Basisvorgaben mit Umgebungs-Überschreibungen schichten | `merge_values` / `merge_tables` (`core.configuration.value`) | Rekursives tiefes Overlay-Merging über `ConfigValue`-Tabellen |
| Maschineller Wire-Format-Austausch (JSON, Base64, Hex, Varint) | [`core.encoding`](/de/docs/stdlib/encoding) | Niedrigere Codecs ohne Konfigurations-Drehscheiben- oder Overlay-Abstraktionen |

## Modulaufbau {#module-layout}

| Datei | Inhalt |
| --- | --- |
| `mod.vr` | Wurzel-Re-Exporte, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | 14-Varianten-ADT `ConfigValue`, Prädikate (`is_*`), Zugriffs-Hilfsfunktionen (`as_*`), `type_name`, Konstruktoren und rekursives Overlay-Merging (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, Such- und Erkennungs-Hilfsfunktionen. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` und kanonische `format_id_*`-Hilfsfunktionen. |
| `toml.vr` | TOML-1.0-Parser (`parse`, `parse_table`), Serialisierer (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | JSON-Adapter (`JsonFormat`, `json_format`) über `core.encoding.json` mit `json_to_config_value`, `json_from_config_value`, `from_json_error` und `register_json_format`. |

## Einstiegspunkte auf oberster Ebene (`core.configuration`) {#top-level-entry-points-core-configuration}

Die Modulwurzel verwaltet eine verzögert initialisierte Singleton-Registry
(`builtin_registry()`), die beim ersten Zugriff die TOML- und JSON-Adapter
veröffentlicht.

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Gibt die gemeinsame, mit TOML und JSON vorbelegte Registry zurück. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Parst `text` mithilfe des für `format_id` registrierten Adapters. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Erkennt das Format automatisch anhand der Erweiterung von `filename` und parst `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Serialisiert `value` mithilfe des für `format_id` registrierten Adapters. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Parst mit `src_id`, wendet Fähigkeitsprüfungen unter `policy` an und serialisiert mit `dst_id`. |

## `ConfigValue` — Universelle Wert-Drehscheibe {#configvalue-universal-value-hub}

`ConfigValue` implementiert `Clone` (rekursive tiefe Kopie), `Debug`,
strukturelles `PartialEq` und `Eq`. Jeder Formatadapter parst in `ConfigValue`
und serialisiert unterstützte Varianten zurück in Text.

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

### Prädikate, Zugriffe und Konstruktoren {#predicates-accessors-and-constructors}

Alle unten stehenden Funktionen sind in `core.configuration.value` definiert und
an `core.configuration` re-exportiert:

| Gruppe | Funktionen | Hinweise |
| --- | --- | --- |
| Prädikate (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` trifft auf `ConfigInt` oder `ConfigFloat` zu; `is_datetime` trifft auf alle vier temporalen Varianten zu. |
| Wertzugriffe | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` erweitert außerdem `ConfigInt` auf `Float`. |
| Ausleihende Zugriffe | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Leihen die Nutzlast ohne Klonen aus. |
| Diagnose | `type_name(&ConfigValue) -> Text` | Gibt `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` oder `"tagged:<tag>"` zurück. |
| Konstruktoren | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Kompakte Wert-Builder für die programmatische Konstruktion. |
| Overlay-Merging | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Unveränderliches rekursives Zusammenführen: verschachtelte `ConfigTable`-Einträge werden Schlüssel für Schlüssel zusammengeführt, während Skalare und Arrays aus `overlay` `base` ersetzen. |

## `ConfigFormat`, `FormatCapabilities` und `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### `ConfigFormat`-Protokoll und `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` erweitert `Send + Sync`, sodass Adapter sicher über Threads
hinweg innerhalb von `FormatRegistry` geteilt werden können:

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

`ConfigFormatOptions` trägt ein öffentliches Feld `payload: ConfigValue`.
`empty_options()` erzeugt eine leere Tabelle; Adapter ohne konfigurierbare
Optionen rufen `options.require_empty(format_id)` auf, was bei jeder
nicht-leeren Nutzlast `ConfigErrorKind.UnsupportedFeature` zurückgibt.

### `FormatCapabilities` {#formatcapabilities}

Jedes Feld von `FormatCapabilities` ist ein öffentliches `Bool`.
`default_capabilities()` aktiviert `has_null`, `has_heterogeneous_arrays` und
`single_root` und setzt alle übrigen Felder auf `false`:

| Feld | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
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

`FormatRegistry` speichert `Shared<dyn ConfigFormat>`-Einträge unter einem
`RwLock`. Suchvorgänge klonen das `Shared`-Handle und geben die Lesesperre frei,
bevor Adaptercode ausgeführt wird. Erweiterungs-, Pfad- und MIME-Abfragen
arbeiten ASCII-groß-/kleinschreibungsunabhängig.

| Funktion | Signatur | Beschreibung |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Erstellt eine leere private Registry. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Registriert einen Adapter; lehnt doppelte `format_id`s ab. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Suche nach exakter `FormatId`. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Abgleich der Erweiterung (ohne führenden Punkt), groß-/kleinschreibungsunabhängig. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Extrahiert die Erweiterung des letzten Pfadsegments und gleicht ab. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Abgleich des registrierten MIME-Typs, groß-/kleinschreibungsunabhängig. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Schnappschuss aller registrierten `FormatId`-Werte. |

:::note{title="Hinweis zum Destruktor im Interpreter"}
Im Interpreter meldet das Zerstören des letzten `Shared<dyn ConfigFormat>`-Eigentümers
nach einer erfolgreichen Registry-Suche und einem Adapteraufruf derzeit einen
Bereinigungsfehler.
:::

## Formatübergreifende Konvertierung und `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` komponiert Parsen, Fähigkeitsprüfung, Umwandlung
(Coercion) und Serialisierung:

| Element | Signatur / Felder | Beschreibung |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Wählt, ob nicht unterstützte Zielmerkmale fehlschlagen (`ConfigErrorKind.LossyConversion`), still umgewandelt werden oder mit strukturierten Warnungen umgewandelt werden. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Beschreibt einen umgewandelten Wert und seinen Punkt-/Index-Pfad (`""` an der Wurzel). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Zieltext plus gesammelte Warnungen (leer unter `Reject` und `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Trockenlauf, der `"<path>: <feature>"`-Einträge (`"<root>: <feature>"` an der Wurzel; `"local-date-or-time"` für `ConfigLocalDate`/`ConfigLocalTime`; steigt nicht rekursiv in `ConfigTagged`-Nutzlasten ab) für jeden Wert zurückgibt, der verloren ginge; eine leere Liste bedeutet verlustfrei. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Wandelt `value` gemäß `dst.capabilities()` unter `policy` um und serialisiert in Text. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Parst `source` mit `src` und führt dann `convert_value_to_text` in `dst` aus. |

Ist `policy` gleich `Accept` oder `AcceptWithWarnings`, werden in den
`FormatCapabilities` des Ziels fehlende Merkmale wie folgt umgewandelt:

| Quellvariante | Geprüfte Zielfähigkeit | Umgewandelte Darstellung |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Leere Zeichenkette `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Standardmäßig gepaddete Base64-Zeichenkette (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | RFC-3339-Zeichenkette (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | RFC-3339-Zeichenkette (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Kompakte Dauer-Textform (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, mit führendem `"-"` für negative Dauern; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(immer verlustbehaftet)* | Entfernt den Tag und wandelt `payload` rekursiv um (`coerced_to: "untagged-payload"`). |
| Heterogenes `ConfigArray` | `has_heterogeneous_arrays` | Array aus zu Zeichenketten umgewandelten Elementwerten (`""` für Null, `"true"`/`"false"` für Booleans, Dezimaltext für Ints/Floats, Rohtext für Strings, Base64 für Bytes, RFC 3339 für temporale Werte, Kompakttext für Dauern, ungetaggte Nutzlasten für getaggte Werte, `[a, b]` für verschachtelte Arrays und `{k=v}` für verschachtelte Tabellen; `coerced_to: "string-array"`). |

## Eingebaute Formatadapter {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` implementiert einen strikten
[TOML-1.0.0](https://toml.io/en/v1.0.0)-Parser und -Serialisierer mit
eingebauten Ressourcengrenzen (Tiefe 128, Zeichenkette 32 MiB, Array
1.000.000 Elemente, Tabelle 1.000.000 Schlüssel).

- **`TomlValue` (10 Varianten):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` & `TomlErrorKind`:** `TomlError` stellt `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (1-basierte Zeile und UTF-8-Byte-Spalte) sowie `message(&self) -> &Text` bereit und implementiert `Display`, `Debug`, `PartialEq` und `Eq`. `TomlErrorKind` besitzt 16 Varianten (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Funktion | Signatur | Beschreibung |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Parst ein TOML-Dokument als `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Parst direkt in die Wurzel-Tabellen-Map. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Kompakte Inline-Darstellung. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Mehrzeiliges Tabellen-Layout mit sortierten Schlüsseln/Untertabellen unter Beibehaltung der Reihenfolge in Array-of-Tables. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Verlustfreie Einbettung in `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Partielle Umkehrung; lehnt `ConfigNull`, `ConfigBytes`, `ConfigDuration` und `ConfigTagged` mit `UnsupportedFeature` ab. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | `ConfigFormat`-Adapter (`format_id = "toml"`, Erweiterung `"toml"`, MIME `"application/toml"` und `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Registriert `TomlFormat` in `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` verpackt `core.encoding.json` als
`ConfigFormat`-Adapter (`format_id = "json"`, Erweiterung `"json"`, MIME
`"application/json"`). Anders als bei `core.configuration.toml` tragen seine
Konvertierungs-Hilfsfunktionen das Präfix `json_`:

| Funktion | Signatur | Beschreibung |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Konstruiert den JSON-`ConfigFormat`-Adapter. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Verlustfreie Einbettung unter Erhalt von `JsonInt`, `JsonFloat`, `JsonNull`, Arrays und Objekten. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Lehnt nicht-finite Gleitkommazahlen (`InvalidNumber`) und Nicht-JSON-Varianten wie Bytes, Zeitstempel, Dauern und getaggte Werte (`UnsupportedFeature`) ab. |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Übersetzt `JsonError` unter Erhalt von Zeile, Spalte, Byte-Offset und Nachricht. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Registriert `JsonFormat` in `registry`. |

## Fehlertaxonomie {#error-taxonomy}

Ein `ConfigError` trägt die ursprüngliche `format_id`, strukturiertes `kind`,
Quellkoordinaten (`line` und `column` sind 1-basiert mit UTF-8-Byte-Spalten;
`byte_offset` ist 0-basiert), eine menschenlesbare `message` und optional
einen Dokument-`path`:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` setzt `path` auf `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` heftet `Maybe.Some(path)` an und bewahrt alle übrigen Felder.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` bildet jede Fehlerart auf das fünfstufige `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`) ab. `ConfigError`, `ConfigErrorKind` und `ConfigErrorCategory` implementieren alle `Display`, `Debug`, `PartialEq`, `Eq` und `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` gibt den kanonischen Variantennamen zurück. Beachten Sie, dass `config_error_kind_name` in **`core.configuration.error`** liegt und **nicht** an der Wurzel `core.configuration` re-exportiert wird.

### `FormatId` und kanonische Hilfsfunktionen {#formatid-and-canonical-helpers}

`FormatId` ist ein verfeinertes `Text`, das 1–32 ASCII-Bytes akzeptiert: Das
erste Byte muss kleingeschrieben `a`–`z` sein, die übrigen Bytes dürfen `a`–`z`,
`0`–`9`, `_` oder `-` sein. Es implementiert `PartialEq`, `Eq`, `Clone`, `Hash`
und `Debug` direkt auf seinem zugrundeliegenden `Text`-Träger.

`core.configuration.error` (an der Wurzel re-exportiert) definiert 13
kanonische `FormatId`-Fabriken: `format_id_toml`, `format_id_json`,
`format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`,
`format_id_properties`, `format_id_hcl`, `format_id_hocon`,
`format_id_nestedtext`, `format_id_kdl`, `format_id_cue` und `format_id_dhall`.
Nur TOML und JSON liefern eingebaute Adapter; die übrigen Bezeichner sind für
benutzerdefinierte, in `FormatRegistry` registrierte Adapter reserviert.

### `ConfigErrorKind`-Varianten {#configerrorkind-variants}

| Gruppe | `ConfigErrorCategory` | Varianten |
| --- | --- | --- |
| Syntaktisch | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Strukturell | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Semantisch / Schema | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Ressourcenlimits | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Konvertierung | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| E/A | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Ausgearbeitete TOML ↔ JSON-Beispiele {#worked-toml-json-examples}

### Direkte Adapterkomposition (verlustfreie Teilmenge) {#direct-adapter-composition-lossless-subset}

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

### Fähigkeitsgeprüfte Konvertierung mit Warnungen {#capability-checked-conversion-with-warnings}

Enthält ein TOML-Dokument ein natives Datum/Zeit-Feld (das JSON nicht besitzt),
wandelt `LossPolicy.AcceptWithWarnings` es in eine RFC-3339-Zeichenkette um und
meldet den exakten Dokumentpfad:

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

### Überlagerung von Konfiguration und Umgebungsvariablen {#layering-configuration-and-environment-variables}

Verwenden Sie `merge_values` / `merge_tables`, um Standardwerte,
Dateieinstellungen und Umgebungsüberschreibungen ohne Mutation der Eingaben zu
überlagern (`core.configuration` enthält keinen eingebauten typisierten
Schema-Binder oder Template-Interpolator):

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

| Datei | Status | Hinweise |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` und `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) und [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — `ConfigValue`-Prädikate, Zugriffe, rekursives `Clone`/`Debug`/`Eq` sowie `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) und [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — Protokolloptionen und Fähigkeiten unter dem Interpreter abgedeckt; die Bereinigung von `Shared<dyn ConfigFormat>` wird gesondert verfolgt. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — `LossPolicy`-Validierung, -Umwandlung und Diagnose verschachtelter Pfade. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — TOML-1.0-Parser, Pretty-Writer, Tabellenpfade und Manifest-Fixtures. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — JSON-Adapter-Roundtrip und Fehlerübersetzung. |

## Siehe auch {#see-also}

- [`core.encoding`](/de/docs/stdlib/encoding) — zugrundeliegende JSON- und Base64-Codecs.
- [`core.time`](/de/docs/stdlib/time) — `Rfc3339Time`- und `Duration`-Träger, eingebettet in `ConfigValue`.
- [`core.cog`](/de/docs/stdlib/cog) — Paketmanifeste, geparst mit `core.configuration.toml`.
- [`core.base`](/de/docs/stdlib/base) — `core.base.env.vars()` für Prozessumgebungs-Overlays.
