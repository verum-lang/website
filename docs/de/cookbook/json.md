---
title: JSON parsen und validieren
description: Laufzeit-Text in JsonValue parsen, Anwendungsfelder validieren und JSON-Ausgabe erstellen.
locale: "de"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/de/docs/cookbook/json"
---

# JSON parsen und validieren {#parse-and-validate-json}

`core.encoding.json` parst Laufzeit-Text in `JsonValue`, einen expliziten Baum
aus Null-Werten, Booleans, Zahlen, Strings, Arrays und Objekten. Dekodieren
Sie diesen Baum in Ihre Anwendungs-Records, indem Sie die benötigten Felder
prüfen.

`parse` und `parse_strict` sind keine generischen Deserialisierer. Keiner von
beiden akzeptiert einen Typparameter oder gibt aufgrund einer Typannotation
Ihren Record zurück. Die Protokolle `Serialize` und `Deserialize` beschreiben
eine separate Serialisierungsschnittstelle; deren Ableitung macht aus
`json.parse(&text)` keine Record-Konvertierung.

## Schnellstart {#quick-start}

Parsen Sie JSON strikt mit einer Byte-Größenbegrenzung, bestätigen Sie die
Round-Trip-Serialisierung mit `stringify` und verifizieren Sie, dass doppelte
Objektschlüssel zurückgewiesen werden:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Doppelte Schlüssel werden von parse_strict zurückgewiesen
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Ein Dokument parsen {#parse-a-document}

Verwenden Sie `parse_strict`, wenn der Eingabevertrag eine
Dokumentgrößenbegrenzung und das Ablehnen wiederholter Objektschlüssel
vorschreibt:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

Die Grenze zählt den vollständigen UTF-8-Quelltext in Bytes, einschließlich
Leerraum (Whitespace) und Escape-Sequenzen. Der Parser weist ein zu großes
Dokument zurück, bevor er JSON-Strings und -Container konstruiert. Dadurch
werden jedoch keine Allokationen begrenzt, die die Eingabeschicht vor der
Übergabe des `Text` vorgenommen hat.

Die Duplikaterkennung vergleicht dekodierte Schlüssel innerhalb jedes
Objekts. Beispielsweise wird `{"name": 1, "\u006eame": 2}` abgewiesen;
derselbe Schlüssel in zwei Geschwisterobjekten ist erlaubt. Verschachtelte
Objekte werden ebenfalls geprüft. Beide Einstiegspunkte für vollständige
Dokumente weisen nachgestellten Inhalt, Kommentare und abschließende Kommas
ab.

Der Kompatibilitäts-Einstiegspunkt `parse(source: &Text)` hat keine vom
Aufrufer vorgegebene Dokument-Bytegrenze und behält bei einem wiederholten
Schlüssel den letzten Wert. `decode` verhält sich genauso. Alle diese
Einstiegspunkte behalten die Verschachtelungs-, String- und Sammlungsgrenzen
der Implementierung bei.

Für begrenzte Byte-Eingaben vom Typ `&[Byte]` verwenden Sie
`decode_bytes_strict(bytes, max_bytes)` — es weist ungültiges UTF-8 an
seiner ursprünglichen Byte-Position ab, erzwingt `max_bytes` und lehnt
doppelte dekodierte Objektschlüssel ab. Sie können UTF-8 auch vorab mit
`Text.from_utf8(bytes)` validieren, bevor Sie `parse_strict` aufrufen. Im
Gegensatz dazu verwendet `decode_bytes` eine verlustbehaftete
UTF-8-Konvertierung und den Kompatibilitäts-Parser.

## Einen typisierten Record explizit dekodieren {#decode-a-typed-record-explicitly}

Der folgende Dekodierer verlangt, dass `host` ein String und `port` eine
Ganzzahl von 1 bis 65535 ist. Er trennt Syntaxfehler von Schemafehlern.
Zusätzliche Objektfelder werden in diesem Beispiel ignoriert; fügen Sie eine
Prüfung auf erlaubte Schlüssel hinzu, falls Ihr Eingabevertrag sie verbietet.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Beispielsweise hat `{"host":"localhost","port":8080}` die erwartete Form.
`{"host":"localhost","port":"8080"}` scheitert an der Ganzzahlprüfung, und
ein fehlender `port` erzeugt einen anderen Schemafehler. Die Bereichsprüfung
gehört zu `parse_config`; der JSON-Parser kennt die Port-Regeln der
Anwendung nicht.

Legen Sie Standardwerte, umbenannte Schlüssel, verschachtelte Records und das
Verhalten bei unbekannten Feldern in Ihrem Dekodierer fest. Ein
erfolgreiches JSON-Parsen allein legt keine dieser Regeln fest.

## Dynamische Werte lesen {#read-dynamic-values}

Belassen Sie den Wert als `JsonValue`, wenn seine Form erst zur Laufzeit
feststeht. Zugriffsmethoden geben `Maybe` zurück (und `is_null()` gibt
`Bool` zurück), sodass fehlende oder falsch typisierte Werte explizit
behandelt werden können:

| Zugriffsmethode | Ergebnis |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; nur die Ganzzahl-Variante |
| `as_float()` | `Maybe<Float>`; konvertiert auch die Ganzzahl-Variante |
| `as_string()` | `Maybe<Text>`; klont die String-Nutzlast |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Veränderliche Zugriffsmethoden `as_array_mut()` und `as_object_mut()`
sowie der Alias `JsonMap` für `Map<Text, JsonValue>` werden ebenfalls
exportiert.

`core.base.data.parse_json(input: Text)` ist ein separater Parser, der
`Result<Data, DataError>` zurückgibt. `Data` und `JsonValue` haben
unterschiedliche Varianten und Zugriffsmethoden. Der JSON-Parser bietet
keine `Data.try_into<User>()`-Record-Konvertierung; nutzen Sie den obigen
expliziten Dekodierungsansatz oder einen separat implementierten
Deserialisierer.

## JSON-Ausgabe erstellen {#build-json-output}

Konstruieren Sie ein `JsonValue` und übergeben Sie es an `stringify`,
`encode` (Alias für `stringify`) oder `stringify_pretty`. Fortsetzung mit
`ServerConfig` von oben:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Die Builder `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array` und `json_object` umschließen die entsprechenden Wert-Varianten.
`json_number` ist ein weiterer Name für den Gleitkomma-Builder.

Beide Serialisierer geben einen vollständigen `Text` zurück. Pretty-Printing
verwendet eine feste Einrückung von zwei Leerzeichen; es gibt keinen
Writer-Sink- oder Formatierungsoptions-Parameter. Schreiben Sie den
zurückgegebenen Text über Ihre gewählte I/O-API.

## Parser-Fehler behandeln {#handle-parser-errors}

`JsonError` ist ein Record. Lesen Sie seine Felder `line`, `column`,
`byte_offset` und `message` für eine Diagnosemeldung aus, oder matchen Sie
auf `kind` für eine bestimmte Fehlerstrategie. Zeilen- und Spaltenpositionen
sind einsbasiert (wobei Spalten Quelltext-Bytes zählen), und `byte_offset`
ist nullbasiert ab dem Beginn der Eingabe.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

Der strikte Parser fügt den gemeinsamen Syntax- und Limitfehlern folgende
Fehlerarten hinzu:

| Art | Bedeutung |
|---|---|
| `DuplicateKey` | Ein dekodierter Objektschlüssel wiederholt sich innerhalb desselben Objekts |
| `DocumentTooLarge` | Die Byte-Länge des Quelltexts überschreitet `max_bytes` |
| `InvalidLimit` | `max_bytes` ist negativ |

Ein leeres Dokument schlägt beim Parsen weiterhin fehl. Eine Bytegrenze von
null lässt kein nicht-leeres JSON-Dokument zu. Schemafehler wie ein
fehlendes Anwendungsfeld werden vom Dekodierer behandelt, wie oben
`ConfigError.Schema`; sie sind keine `JsonErrorKind`-Varianten.

## JSON Lines verarbeiten {#process-json-lines}

Das Parsen konstruiert einen vollständigen Wertbaum. Es gibt in diesem Modul
weder einen JSON-Event-Parser noch einen Streaming-Serialisierer. Für JSON
Lines zerlegen und begrenzen Sie jede vollständige Zeile in Ihrer
Eingabeschicht und parsen dann Zeile für Zeile:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Behandeln Sie Leerzeilen entsprechend Ihrem Dateiformat. Jede akzeptierte
Zeile liefert ein `JsonValue`; wenden Sie anschließend Ihren Record-Dekodierer
an. Das Parsen einer Zeile nach der anderen begrenzt das an den Parser
übergebene Dokument, aber ein Eingabe-Reader benötigt zusätzlich seine eigene
Zeilenlängenbegrenzung.

`parse_value` akzeptiert einen führenden Wert gefolgt von weiterer Eingabe.
Sein Ergebnis enthält keinen Zähler für verbrauchte Bytes und keinen Cursor,
sodass es kein inkrementelles Stream-Framing bereitstellt.

## Darstellungsdetails {#representation-details}

- **Speicher:** geparste Strings besitzen `Text`-Speicher; Arrays und Objekte
  besitzen `List`- und `Map`-Speicher. Gehen Sie nicht von einem Parsen
  ohne Allokationen aus.
- **Zahlen:** `JsonInt` speichert `Int`; Dezimal- und Exponentenformen
  verwenden `JsonFloat`. Ein Ganzzahl-Token außerhalb des `Int`-Bereichs
  fällt auf Gleitkommazahlen zurück, was zu Präzisionsverlust führen kann.
  Validieren Sie exakte numerische Anforderungen explizit.
- **Gleitkomma-Ausgabe:** JSON kennt weder `NaN` noch Unendlich-Werte.
  Validieren Sie Endlichkeit vor der Serialisierung; `stringify` gibt für
  solche Werte einen `Text` ohne Fehlerergebnis zurück.
- **Objektreihenfolge:** Die Serialisierung folgt der Iterationsreihenfolge
  der Map und sortiert keine Schlüssel. Verwenden Sie die normale
  `stringify`-Ausgabe nicht als kanonisches JSON für Signaturen.

Diese Laufzeit-APIs sind in
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)
definiert. [Tagged Literals](/de/docs/language/tagged-literals) nutzen einen
separaten Compilerpfad; deren Validierung läuft nicht, wenn ein
Laufzeit-`Text` geparst wird.

## Siehe auch {#see-also}

- [Encoding-Referenz](/de/docs/stdlib/encoding) — JSON-Werte,
  Einstiegspunkte und weitere Datenformate.
- [Basisbibliothek](/de/docs/stdlib/base) — die separaten Schnittstellen
  `Data`, `Serialize` und `Deserialize`.
- [Text-Helfer](/de/docs/stdlib/text) — Text- und UTF-8-Konvertierung.
