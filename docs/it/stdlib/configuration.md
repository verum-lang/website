---
sidebar_position: 11
title: configuration
description: "Sottosistema di configurazione indipendente dal formato — hub ConfigValue, FormatRegistry, adattatori TOML 1.0 e JSON, conversione tra formati con verifica delle capability e tassonomia ConfigError."
status: partial
status_detail: "I test di conformità dell'interprete superano core-tests/configuration/{error,format,value,merge,convert,toml,json}, coprendo ID di formato, instradamento di ConfigError, Clone/Debug/Eq di ConfigValue, fusione di overlay, conversione con verifica delle capability e round-trip TOML 1.0 / JSON. La pulizia shared-dyn di FormatRegistry sotto l'interprete e la parità AOT nativa sono tracciate separatamente."
locale: "it"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/it/docs/stdlib/configuration"
---

# `core.configuration` — Sottosistema di configurazione universale {#core-configuration-universal-configuration-subsystem}

`core.configuration` fornisce una superficie unificata al **Ring 2 (data)** per analizzare, serializzare e convertire documenti di configurazione tra formati attraverso una rappresentazione `ConfigValue` condivisa. Gli adattatori integrati coprono **TOML 1.0** (`core.configuration.toml`) e **JSON** (`core.configuration.json`), e i formati personalizzati si collegano allo stesso `FormatRegistry` tramite il protocollo `ConfigFormat`.

**Quando scegliere `core.configuration` rispetto a `core.encoding`:**

- Usare `core.configuration` per file di configurazione scritti dall'utente (manifest, impostazioni di servizio, documenti TOML), rilevamento automatico del formato da percorso/estensione/MIME e conversione tra formati con verifica delle capability e politiche esplicite di perdita.
- Usare direttamente [`core.encoding`](/it/docs/stdlib/encoding) per lo scambio automatico in formato wire (JSON, Base64, hex, varint, JSON Pointer) senza astrazioni da hub di configurazione.

## Avvio rapido {#quick-start}

### Helper puri per il parsing TOML e gli identificatori di formato (eseguibili senza I/O su disco) {#pure-toml-helpers}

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

### Rilevamento automatico del formato dal percorso del file {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Rileva automaticamente il formato dall'estensione del nome file tramite builtin_registry().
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

    // Serializza il ConfigValue analizzato come JSON tramite builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Scelta di un'API di configurazione {#choosing-a-configuration-api}

| Esigenza | API | Note |
| --- | --- | --- |
| Analizzare o formattare direttamente TOML 1.0 | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Superficie diretta `TomlValue` / `TomlError` senza alcun overhead di ricerca nel registro |
| Rilevare automaticamente il formato di configurazione dal nome file | `load_text_for_path(text, &filename)` | Instrada `.toml` e `.json` attraverso `builtin_registry()` in `ConfigValue` |
| Analizzare o serializzare con un identificatore di formato esplicito | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Selezione deterministica del formato senza dipendere dalle estensioni dei file |
| Convertire documenti tra formati con verifiche di fedeltà | `convert(text, &src_id, &dst_id, policy)` | Impone `LossPolicy` e segnala `ConversionWarning` quando il formato di destinazione non supporta i tipi di origine |
| Stratificare i valori predefiniti di base con override di ambiente | `merge_values` / `merge_tables` (`core.configuration.value`) | Fusione ricorsiva profonda di overlay sulle tabelle `ConfigValue` |
| Scambio automatico in formato wire (JSON, Base64, hex, varint) | [`core.encoding`](/it/docs/stdlib/encoding) | Codec di livello inferiore senza astrazioni da hub di configurazione o overlay |

## Struttura dei moduli {#module-layout}

| File | Contenuto |
| --- | --- |
| `mod.vr` | Riesportazioni alla radice, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | ADT a 14 varianti `ConfigValue`, predicati (`is_*`), funzioni di accesso (`as_*`), `type_name`, costruttori e fusione ricorsiva di overlay (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, helper di ricerca e rilevamento. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` e helper canonici `format_id_*`. |
| `toml.vr` | Parser TOML 1.0 (`parse`, `parse_table`), serializzatore (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Adattatore JSON (`JsonFormat`, `json_format`) su `core.encoding.json` con `json_to_config_value`, `json_from_config_value`, `from_json_error` e `register_json_format`. |

## Punti di ingresso di primo livello (`core.configuration`) {#top-level-entry-points-core-configuration}

La radice del modulo mantiene un registro singleton inizializzato in modo lazy (`builtin_registry()`) che pubblica gli adattatori TOML e JSON al primo accesso.

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Restituisce il registro condiviso pre-popolato con TOML e JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Analizza `text` utilizzando l'adattatore registrato per `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Rileva automaticamente il formato dall'estensione di `filename` e analizza `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Serializza `value` utilizzando l'adattatore registrato per `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Analizza con `src_id`, applica i controlli delle capability secondo `policy` e serializza con `dst_id`. |

## `ConfigValue` — Hub universale dei valori {#configvalue-universal-value-hub}

`ConfigValue` implementa `Clone` (copia profonda ricorsiva), `Debug`, `PartialEq` strutturale ed `Eq`. Ogni adattatore di formato analizza in `ConfigValue` e serializza le varianti supportate nuovamente in testo.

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

### Predicati, accessori e costruttori {#predicates-accessors-and-constructors}

Tutte le funzioni seguenti sono definite in `core.configuration.value` e riesportate in `core.configuration`:

| Gruppo | Funzioni | Note |
| --- | --- | --- |
| Predicati (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` corrisponde a `ConfigInt` o `ConfigFloat`; `is_datetime` corrisponde a tutte e quattro le varianti temporali. |
| Accessori per valore | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` amplia inoltre `ConfigInt` a `Float`. |
| Accessori in prestito | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Prendono in prestito il payload senza clonare. |
| Diagnostica | `type_name(&ConfigValue) -> Text` | Restituisce `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` o `"tagged:<tag>"`. |
| Costruttori | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Costruttori concisi di valori per la costruzione programmatica. |
| Fusione di overlay | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Fusione ricorsiva immutabile: le voci `ConfigTable` annidate vengono fuse chiave per chiave, mentre gli scalari e gli array provenienti da `overlay` sostituiscono `base`. |

## `ConfigFormat`, `FormatCapabilities` e `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Protocollo `ConfigFormat` e `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` estende `Send + Sync` in modo che gli adattatori possano essere condivisi in sicurezza tra thread all'interno di `FormatRegistry`:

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

`ConfigFormatOptions` trasporta un `payload: ConfigValue` pubblico. `empty_options()` costruisce una tabella vuota; gli adattatori privi di opzioni configurabili chiamano `options.require_empty(format_id)`, che restituisce `ConfigErrorKind.UnsupportedFeature` su qualsiasi payload non vuoto.

### `FormatCapabilities` {#formatcapabilities}

Ogni campo di `FormatCapabilities` è un `Bool` pubblico. `default_capabilities()` abilita `has_null`, `has_heterogeneous_arrays` e `single_root` e imposta tutti gli altri campi a `false`:

| Campo | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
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

`FormatRegistry` memorizza voci `Shared<dyn ConfigFormat>` protette da un `RwLock`. Le ricerche clonano l'handle `Shared` e rilasciano il lock di lettura prima di eseguire il codice dell'adattatore. Le ricerche per estensione, percorso e MIME sono insensibili alle maiuscole/minuscole ASCII.

| Funzione | Firma | Descrizione |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Crea un registro privato vuoto. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Registra un adattatore; rifiuta i `format_id` duplicati. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Ricerca per `FormatId` esatto. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Corrispondenza per estensione (senza punto iniziale), case-insensitive. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Estrae l'estensione del segmento finale del percorso ed esegue la ricerca. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Corrispondenza per tipo MIME registrato, case-insensitive. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Istantanea di tutti i valori `FormatId` registrati. |

:::note{title="Avvertenza sul distruttore nell'interprete"}
Sotto l'interprete, la distruzione dell'ultimo proprietario `Shared<dyn ConfigFormat>` dopo una ricerca nel registro e una chiamata all'adattatore riuscite segnala attualmente un errore di pulizia.
:::

## Conversione tra formati e `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` compone parsing, verifica delle capability, coercizione e serializzazione:

| Elemento | Firma / Campi | Descrizione |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Sceglie se le funzionalità non supportate dalla destinazione devono fallire (`ConfigErrorKind.LossyConversion`), applicare la coercizione silenziosamente oppure applicarla con avvisi strutturati. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Descrive un valore sottoposto a coercizione e il suo percorso con punti/indici (`""` alla radice). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Testo di destinazione più gli avvisi raccolti (vuoti con `Reject` e `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Scansione di prova che restituisce voci `"<path>: <feature>"` (`"<root>: <feature>"` alla radice; `"local-date-or-time"` per `ConfigLocalDate`/`ConfigLocalTime`; non scende ricorsivamente nei payload di `ConfigTagged`) per ogni valore che verrebbe perso; lista vuota indica assenza di perdite. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Applica la coercizione di `value` a `dst.capabilities()` secondo `policy` e serializza in stringa. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Analizza `source` con `src`, poi esegue `convert_value_to_text` verso `dst`. |

Quando `policy` è `Accept` o `AcceptWithWarnings`, le funzionalità assenti dalle `FormatCapabilities` di destinazione vengono convertite come segue:

| Variante sorgente | Capability di destinazione verificata | Rappresentazione risultante |
| --- | --- | --- |
| `ConfigNull` | `has_null` | Stringa vuota `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | Stringa Base64 standard con padding (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | Stringa RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | Stringa RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Testo compatto di durata (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, con un `"-"` iniziale per le durate negative; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(sempre con perdita)* | Rimuove il tag e applica ricorsivamente la coercizione a `payload` (`coerced_to: "untagged-payload"`). |
| `ConfigArray` eterogeneo | `has_heterogeneous_arrays` | Array di valori degli elementi convertiti in stringa (`""` per null, `"true"`/`"false"` per i booleani, testo decimale per interi/float, testo grezzo per le stringhe, Base64 per i byte, RFC 3339 per i tipi temporali, testo compatto per le durate, payload senza tag per i valori con tag, `[a, b]` per gli array annidati e `{k=v}` per le tabelle annidate; `coerced_to: "string-array"`). |

## Adattatori di formato integrati {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` implementa un parser e serializzatore rigoroso [TOML 1.0.0](https://toml.io/en/v1.0.0) con limiti di risorse integrati (profondità 128, stringa 32 MiB, array 1.000.000 di elementi, tabella 1.000.000 di chiavi).

- **`TomlValue` (10 varianti):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` & `TomlErrorKind`:** `TomlError` espone `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (riga a base 1 e colonna in byte UTF-8) e `message(&self) -> &Text`, e implementa `Display`, `Debug`, `PartialEq` ed `Eq`. `TomlErrorKind` possiede 16 varianti (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Funzione | Firma | Descrizione |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Analizza un documento TOML come `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Analizza direttamente nella mappa della tabella radice. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Rappresentazione compatta inline. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Layout a tabelle multiriga con chiavi/sottotabelle ordinate preservando l'ordine degli elementi negli array di tabelle. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Immersione senza perdita in `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Inversa parziale; rifiuta `ConfigNull`, `ConfigBytes`, `ConfigDuration` e `ConfigTagged` con `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Adattatore `ConfigFormat` (`format_id = "toml"`, estensione `"toml"`, MIME `"application/toml"` e `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Registra `TomlFormat` in `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` avvolge `core.encoding.json` come adattatore `ConfigFormat` (`format_id = "json"`, estensione `"json"`, MIME `"application/json"`). A differenza di `core.configuration.toml`, i suoi helper di conversione portano il prefisso `json_`:

| Funzione | Firma | Descrizione |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Costruisce l'adattatore `ConfigFormat` per JSON. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Immersione senza perdita che preserva `JsonInt`, `JsonFloat`, `JsonNull`, array e oggetti. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Rifiuta float non finiti (`InvalidNumber`) e varianti non JSON come byte, datetime, durate e valori con tag (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Traduce `JsonError` preservando riga, colonna, offset in byte e messaggio. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Registra `JsonFormat` in `registry`. |

## Tassonomia degli errori {#error-taxonomy}

Un `ConfigError` trasporta il `format_id` di origine, `kind` strutturato, le coordinate sorgente (`line` e `column` a base 1 con colonne in byte UTF-8; `byte_offset` a base 0), `message` leggibile e un `path` opzionale nel documento:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` imposta `path` a `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` collega `Maybe.Some(path)` preservando tutti gli altri campi.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` mappa ogni tipo al `ConfigErrorCategory` a cinque livelli (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind` e `ConfigErrorCategory` implementano tutti `Display`, `Debug`, `PartialEq`, `Eq` e `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` restituisce il nome canonico della variante. Si noti che `config_error_kind_name` risiede in **`core.configuration.error`** e **non** è riesportato alla radice `core.configuration`.

### `FormatId` e helper canonici {#formatid-and-canonical-helpers}

`FormatId` è un `Text` raffinato che accetta da 1 a 32 byte ASCII: il primo byte deve essere una lettera minuscola `a`–`z`, e i byte rimanenti possono essere `a`–`z`, `0`–`9`, `_` o `-`. Implementa `PartialEq`, `Eq`, `Clone`, `Hash` e `Debug` direttamente sul proprio portatore `Text` sottostante.

`core.configuration.error` (riesportato alla radice) definisce 13 factory canoniche per `FormatId`: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` e `format_id_dhall`. Solo TOML e JSON includono adattatori integrati; gli identificatori rimanenti sono riservati ad adattatori personalizzati registrati in `FormatRegistry`.

### Varianti di `ConfigErrorKind` {#configerrorkind-variants}

| Gruppo | `ConfigErrorCategory` | Varianti |
| --- | --- | --- |
| Sintattico | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Strutturale | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Semantico / schema | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Limiti di risorse | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Conversione | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| I/O | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Esempi pratici TOML ↔ JSON {#worked-toml-json-examples}

### Composizione diretta degli adattatori (sottoinsieme senza perdite) {#direct-adapter-composition-lossless-subset}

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

### Conversione con verifica delle capability e avvisi {#capability-checked-conversion-with-warnings}

Quando un documento TOML contiene un datetime nativo (di cui JSON è privo), `LossPolicy.AcceptWithWarnings` ne esegue la coercizione a una stringa RFC 3339 e segnala l'esatto percorso nel documento:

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

### Sovrapposizione di configurazione e variabili d'ambiente {#layering-configuration-and-environment-variables}

Usare `merge_values` / `merge_tables` per sovrapporre valori predefiniti, impostazioni da file e override d'ambiente senza mutare gli input (`core.configuration` non include un binder tipizzato di schemi integrato né un interpolatore di template):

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

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` e `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) e [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — predicati e funzioni di accesso di `ConfigValue`, `Clone`/`Debug`/`Eq` ricorsivi e `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) e [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — opzioni del protocollo e capability coperte sotto l'interprete; pulizia di `Shared<dyn ConfigFormat>` tracciata separatamente. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — validazione, coercizione di `LossPolicy` e diagnostica dei percorsi annidati. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — parser TOML 1.0, writer formattato, percorsi di tabella e fixture dei manifest. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — round-trip dell'adattatore JSON e traduzione degli errori. |

## Vedere anche {#see-also}

- [`core.encoding`](/it/docs/stdlib/encoding) — codec JSON e Base64 sottostanti.
- [`core.time`](/it/docs/stdlib/time) — portatori `Rfc3339Time` e `Duration` incorporati in `ConfigValue`.
- [`core.cog`](/it/docs/stdlib/cog) — manifest di pacchetto analizzati con `core.configuration.toml`.
- [`core.base`](/it/docs/stdlib/base) — `core.base.env.vars()` per overlay delle variabili d'ambiente di processo.
