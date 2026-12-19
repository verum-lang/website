---
sidebar_position: 11
title: configuration
description: "Universelles Konfigurations-Subsystem — Parsen / Serialisieren / Validieren / Konvertieren / Zusammenführen / Interpolieren über Formate hinweg (TOML / YAML / JSON / INI / env)."
status: regression-only
locale: "de"
canonicalId: "stdlib/configuration"
canonicalSha256: "e4996773e2ccfa4c"
slug: "/de/docs/stdlib/configuration"
---

# `core.configuration` — Universelles Konfigurations-Subsystem {#core-configuration-universal-configuration-subsystem}

Eine einheitliche Oberfläche zum Parsen, Serialisieren, Validieren, Konvertieren,
Zusammenführen und Interpolieren von Konfigurationen in jedem unterstützten Format.

## Architekturübersicht {#architecture-summary}

```
┌──────────────────────────────────────────────────────────┐
│ Schicht 4 — dieses Modul: Configuration<T>::load*        │
├──────────────────────────────────────────────────────────┤
│ Schicht 3 — Schema, Pfad, Merge, Env, Konvertierung      │
├──────────────────────────────────────────────────────────┤
│ Schicht 2 — Formatprotokoll + Registry, Fehler           │
├──────────────────────────────────────────────────────────┤
│ Schicht 1 — Formatadapter (TOML und JSON)                │
├──────────────────────────────────────────────────────────┤
│ Schicht 0 — Wert (ConfigValue-ADT — kategorialer Kern)   │
└──────────────────────────────────────────────────────────┘
```

**Kategoriale Einordnung**: Dieses Modul ist die **Scheibenkategorie (Slice-Kategorie)**
über `ConfigValue`, deren Objekte typisierte Records `T` und deren
Morphismen Verfeinerungs-erhaltende Lade-/Speicheradapter sind. Der Typ
`Configuration<T>` ist der universelle Abschluss: Jedes `T`, das
`@derive(ConfigSchema)` zulässt, ist automatisch über jedes registrierte
Format hinweg mit derselben Aufrufstellenform ladbar und speicherbar.

## Aufbau {#layout}

| Datei | Inhalt |
|---|---|
| `mod.vr` | Re-Exporte + Benutzer-API `Configuration<T>::load*` |
| `value.vr` | `ConfigValue`-ADT — kategorialer Knotenpunkt für alle Formate |
| `format.vr` | `ConfigFormat`, Optionen, Fähigkeiten und Format-Registry |
| `convert.vr` | Konvertierung `ConfigValue ↔ Verum-Typen` |
| `error.vr` | Taxonomie von `ConfigError` |
| `toml.vr` | TOML-Parser, -Schreiber und Konfigurationsadapter |
| `json.vr` | JSON-Adapter auf Basis von `core.encoding.json` |

## `ConfigValue` — der kategoriale Knotenpunkt {#configvalue-the-categorical-hub}

```verum
// Jede Variante trägt das Präfix `Config`, und es gibt vierzehn davon: Die vier
// TOML-Datums-/Zeitformen sind eigene Zweige, und Bytes, Zeitdauern sowie ein
// getaggter Wrapper gehören zum Modell.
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

Eine Format-Registry hält jeden registrierten Adapter vor. `get_format` schlägt
seinen registrierten Bezeichner nach und gibt ein Handle auf denselben Adapter
zurück. Pfad- und MIME-Erkennung vergleichen ohne Beachtung der Groß-/Kleinschreibung
und rufen Adapter erst nach Freigabe des Lese-Locks der Registry auf. Ein fehlender
Bezeichner, eine fehlende Dateiendung oder ein fehlender MIME-Typ liefert
`Maybe.None`. Das doppelte Registrieren desselben Bezeichners liefert einen Fehler.

Der Interpreter meldet derzeit einen Fehler, wenn der letzte geteilte Eigentümer
eines registrierten `dyn ConfigFormat` nach einem erfolgreichen Nachschlagen und
Adapteraufruf zerstört wird.

Adapter parsen Quelltext in `ConfigValue` und serialisieren unterstützte Werte
zurück zu Text. Ein Aufrufer kann den von einem Adapter erzeugten Wert an einen
anderen übergeben.

## Formatprotokoll und Optionen {#format-protocol-and-options}

`ConfigFormat` identifiziert einen Adapter über `format_id()`,
`display_name()`, `extensions()` und `mime_types()`. Seine Methoden `parse` und
`stringify` konvertieren zwischen Text und `ConfigValue`. Die zugehörigen
Methoden `parse_with_options` und `stringify_with_options` erhalten ein
Argument `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` ist ein öffentlicher `ConfigValue`. `empty_options()`
erzeugt eine leere Tabelle. Adapter, die nur diesen Standard akzeptieren, rufen
`options.require_empty(format_id)` auf. Eine nichtleere Tabelle oder jeder andere
Wert liefert `ConfigErrorKind.UnsupportedFeature` mit diesem Formatbezeichner,
Quellkoordinaten null und `Maybe.None` als Pfad.

`capabilities()` gibt `FormatCapabilities` mit öffentlichen Feldern zurück, die
Aufrufer vor einer Konvertierung prüfen können. `default_capabilities()` setzt
`has_null`, `has_heterogeneous_arrays` und `single_root` auf `true`.
Kommentarerhalt, Bytes, Offset- und lokale Zeitstempel, Zeitdauern, Referenzen
und Erhalt der Schlüsselreihenfolge sind standardmäßig `false`. Jeder Adapter
stellt die Fähigkeiten bereit, die sein Codec unterstützt.

Der TOML-Adapter meldet `has_heterogeneous_arrays` als `true`. Beispielsweise
liest `parse_table` `items = [1, true, "two"]` in dieser Reihenfolge als
Ganzzahl, Wahrheitswert und Zeichenkette. TOML-Tabellen verwenden `Map`, daher
ist `preserves_key_order` gleich `false`.

Der TOML-Schreiber gibt Tabellennamen und Schlüssel in sortierter Reihenfolge aus
und bewahrt die Reihenfolge von Array-Einträgen einschließlich Arrays von Tabellen.

Der JSON-Adapter bewahrt Ganzzahlen, Gleitkommawerte, Zeichenketten, Wahrheitswerte,
Null, Arrays und Objekte. Sein Schreiber gibt `InvalidNumber` für nicht-endliche
Gleitkommazahlen und `UnsupportedFeature` für Werte wie Bytes, Datumsangaben und
Zeitdauern zurück. Ein fehlerhaftes Dokument trägt Zeile, Spalte und Byte-Offset
des JSON-Parsers.

Für formatübergreifende Konvertierungen wendet `convert_value_to_text` die
deklarierten Fähigkeiten des Ziels an. Mit `LossPolicy.AcceptWithWarnings` wird
ein für JSON bestimmter Byte-Wert zu einer Zeichenkette im standardmäßigen
aufgefüllten Base64-Alphabet. Das zurückgegebene `ConvertedDocument` legt `text`
und `warnings` offen. Jede Warnung benennt das ursprüngliche `feature`, seine
`coerced_to`-Darstellung und den `path` im Quelldokument. Verwenden Sie
`LossPolicy.Reject`, um einen Konvertierungsfehler zurückzugeben, wenn das Ziel
den Wert nicht direkt darstellen kann.

## Typisierte `Configuration<T>` {#typed-configuration}

```verum
public type Configuration<T> is { value: T };

public fn load_str<T: ConfigSchema>(
    source: &Text,
    format: &Text,
) -> Result<Configuration<T>, ConfigError>;

public fn load_file<T: ConfigSchema>(
    path: &Text,
) -> Result<Configuration<T>, ConfigError>;  // Format aus Dateiendung abgeleitet

public fn save_str<T: ConfigSchema>(
    config: &Configuration<T>,
    format: &Text,
) -> Result<Text, ConfigError>;

public fn save_file<T: ConfigSchema>(
    config: &Configuration<T>,
    path: &Text,
) -> Result<(), ConfigError>;
```

`@derive(ConfigSchema)` auf einem beliebigen Record-Typ erzeugt die
Konvertierung `ConfigValue ↔ T`. Verfeinerungstypen bleiben über den
Roundtrip hinweg erhalten: `port: Int { > 0 && < 65536 }` lehnt Werte
außerhalb des Bereichs zur Ladezeit mit einem strukturierten `ConfigError`
ab, dessen `kind` gleich `ConfigErrorKind.RefinementViolation` ist und der
den Feldpfad in `path` sowie die menschenlesbare Begründung in `message` trägt.

## Fehlertaxonomie {#error-taxonomy}

Ein `ConfigError` trägt das Format, das ihn gemeldet hat, eine strukturierte Art
(`kind`) und eine Meldung (`message`). Aufrufer können jedes Feld direkt lesen.
Bei einem im Quelltext verorteten Fehler beginnen `line` und `column` bei eins.
Die Spalte zählt UTF-8-Bytes vom Beginn der Zeile. `byte_offset` zählt Bytes
vom Beginn des Dokuments, beginnend bei null.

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

`config_err` konstruiert einen Fehler mit `path` auf `Maybe.None` gesetzt.
`with_path(error, path)` gibt einen Fehler mit diesem Dokumentpfad zurück und
bewahrt Format, Art, Quellposition und Meldung. Verwenden Sie `format_id_json()`
für Diagnosen aus JSON. `core.configuration.json.from_json_error` übersetzt eine
Parser-Diagnose in die Konfigurationstaxonomie und bewahrt deren gemeldete
Koordinaten und Meldung.

`FormatId` akzeptiert 1–32 ASCII-Bytes: das erste muss ein Kleinbuchstabe `a`–`z`
sein, die übrigen dürfen Kleinbuchstaben, Ziffern, `_` oder `-` sein.
Es ist ein verfeinerter `Text` mit expliziten Implementierungen für `PartialEq`,
`Eq`, `Hash` und `Debug`. Vergleich und Hashing betrachten den zugrunde
liegenden Text über Nur-Lese-Ausleihen. Gleiche Bezeichner haben denselben Hash
wie ihr Textträger. Die Debug-Formatierung verwendet den Text-Formatierer, um
den Bezeichner in Anführungszeichen zu setzen und zu maskieren.

`kind` benennt den jeweiligen Fehlerfall.

| Gruppe | Arten |
|---|---|
| Syntaktisch | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Strukturell | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Grenzwerte | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Typisierter Lader | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` |
| Referenzen | `InvalidReference` `CircularReference` |
| Konvertierung | `LossyConversion` `UnsupportedFeature` |
| E/A | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Zusammenführung + Interpolation {#merge-interpolation}

```verum
public fn merge(base: ConfigValue, overlay: ConfigValue) -> ConfigValue;
public fn interpolate(value: &mut ConfigValue, env: &Map<Text, Text>)
    -> Result<(), ConfigError>;
```

Das Zusammenführen arbeitet tiefenrekursiv: `Table`-Schlüssel werden rekursiv
vereinigt, `Array`-Overlays ersetzen, bei Skalaren gewinnt das Overlay.
Die Interpolation expandiert die Syntax `${ENV_VAR}` / `${ENV_VAR:-default}`
gegen die übergebene Umgebungskarte (`env`).

## Status {#status}

| Datei | Status |
|---|---|
| `mod.vr` | **undokumentiert** — vollständige Lade-/Speicheroberfläche — noch keine Konformitätssuite |
| `value.vr` | Vierzehn Wertvarianten — [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) |
| `format.vr` | Optionen und Fähigkeitsfelder haben ausführbare Abdeckung. Lebensdauer und Initialisierung der Registry werden weiter validiert. [Format-Tests](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) |
| `convert.vr` | **unverifiziert** — ConfigValue ↔ T (inkl. Erhalt von Verfeinerungstypen) — [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) |
| `error.vr` | **nur Regressionstests** — vollständige Taxonomie — [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) |
| `toml.vr` | Verschachtelte Tabellen, Arrays von Tabellen, geordnete Ausgaben, typisierte Fehler und Roundtrips. [TOML-Tests](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) |
| `json.vr` | Roundtrips verschachtelter Objekte, Bezeichner, Fehlerkoordinaten und Behandlung nicht unterstützter Optionen. [JSON-Tests](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) |

## Kompositionsbeispiel {#composition-example}

Diese Funktion konvertiert ein TOML-Dokument mit JSON-kompatiblen Werten.
Beispielsweise ergibt `answer = 42` die Ausgabe `{"answer":42}`. Der Aufrufer
erhält den Parsing- oder Serialisierungsfehler, wenn eine der beiden Operationen
fehlschlägt.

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

Verwenden Sie `core.base.env.vars()`, um eine Momentaufnahme der Prozessumgebung
zu lesen. Jede Iteration liefert ein Paar `(Text, Text)` mit Namen und Wert.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // in das eigene Overlay einarbeiten, wie es Ihre Merge-Strategie erfordert
}
```

Es gibt keine vorgefertigte Brücke `configuration.from_env::<T>()` von diesem
Iterator in ein typisiertes Overlay und keine Hilfsfunktion `Configuration<T>::load*`,
die Pfad, Parsen und Zusammenführen in einem einzigen Aufruf bündelt. Anwendungscode
stellt Standardwerte, Datei- und Umgebungs-Overlays aus diesen Primitiven selbst
zusammen.

Die kategoriale Grundlage (Scheibenkategorie über `ConfigValue`) stellt sicher,
dass diese Kompositionen assoziativ und identitätserhaltend sind — das Ergebnis
der Zusammenführung von `defaults + user + env` ist unabhängig von der Gruppierung.
