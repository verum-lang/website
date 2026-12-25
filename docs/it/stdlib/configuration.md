---
sidebar_position: 11
title: configuration
description: "Sottosistema di configurazione indipendente dal formato — modello ConfigValue, FormatRegistry, adattatori TOML e JSON, conversione tra formati con verifica delle capability e tassonomia ConfigError."
status: regression-only
locale: "it"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/it/docs/stdlib/configuration"
---

# `core.configuration` — Sottosistema di configurazione universale {#core-configuration-universal-configuration-subsystem}

Una superficie unificata per analizzare, serializzare e convertire documenti di configurazione tra formati registrati mediante una rappresentazione `ConfigValue` condivisa.

## Riepilogo dell'architettura {#architecture-summary}

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Livello 3 — punti di ingresso: load_text, dump_text, convert, registry│
├──────────────────────────────────────────────────────────────────────┤
│ Livello 2 — protocollo di formato + registro, conversione, errori    │
├──────────────────────────────────────────────────────────────────────┤
│ Livello 1 — adattatori di formato integrati (TOML e JSON)            │
├──────────────────────────────────────────────────────────────────────┤
│ Livello 0 — valore (ADT ConfigValue — nodo centrale universale)      │
└──────────────────────────────────────────────────────────────────────┘
```

Ogni formato di configurazione implementa `ConfigFormat`, analizzando il testo in `ConfigValue` e serializzando `ConfigValue` nuovamente in testo. Le conversioni tra due formati qualsiasi si compongono tramite `ConfigValue` e vengono validate rispetto alle `FormatCapabilities` dichiarate dal formato di destinazione.

## Struttura {#layout}

| File | Contenuto |
|---|---|
| `mod.vr` | Riesportazioni, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | ADT `ConfigValue`, predicati (`is_*`), funzioni di accesso (`as_*`), `type_name`, helper costruttori |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Parser TOML 1.0 (`parse`, `parse_table`), writer (`stringify`, `stringify_pretty`) e adattatore `TomlFormat` |
| `json.vr` | Adattatore JSON (`JsonFormat`) costruito su `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## ConfigValue — il fulcro categoriale {#configvalue-the-categorical-hub}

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

`core.configuration.value` fornisce inoltre predicati di tipo (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), funzioni di accesso che restituiscono `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` e scorciatoie costruttore (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

Un `FormatRegistry` conserva ciascun adattatore registrato dietro `Shared<dyn ConfigFormat>`. `get_format` cerca il relativo identificatore registrato e restituisce un handle allo stesso adattatore. Il rilevamento per percorso, estensione e MIME (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) confronta senza distinzione tra maiuscole e minuscole e invoca gli adattatori dopo aver rilasciato il lock di lettura del registro. Un identificatore, un'estensione o un tipo MIME mancante produce `Maybe.None`. La registrazione dello stesso identificatore due volte restituisce `Result.Err`.

L'interprete segnala attualmente un errore quando viene distrutto l'ultimo proprietario condiviso di un `dyn ConfigFormat` registrato, dopo una ricerca e una chiamata all'adattatore riuscite.

Gli adattatori analizzano il testo sorgente in `ConfigValue` e serializzano nuovamente in testo i valori supportati. Un chiamante può passare il valore prodotto da un adattatore a un altro.

## Protocollo di formato e opzioni {#format-protocol-and-options}

`ConfigFormat` estende `Send + Sync` e identifica un adattatore tramite `format_id()`, `display_name()`, `extensions()` e `mime_types()`. I suoi metodi `parse` e `stringify` convertono tra testo e `ConfigValue`. I corrispondenti metodi `parse_with_options` e `stringify_with_options` ricevono un argomento `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` è un campo pubblico `ConfigValue`. `empty_options()` costruisce una tabella vuota. Gli adattatori che accettano solo questo valore predefinito chiamano `options.require_empty(format_id)`. Una tabella non vuota o qualsiasi altro valore restituisce `ConfigErrorKind.UnsupportedFeature` con tale identificatore di formato, coordinate sorgente pari a zero e `Maybe.None` come percorso.

`capabilities()` restituisce `FormatCapabilities` con campi pubblici che i chiamanti possono ispezionare prima della conversione. `default_capabilities()` imposta `has_null`, `has_heterogeneous_arrays` e `single_root` a `true`. La conservazione dei commenti, i byte, i datetime con offset e locali, le durate, i riferimenti e la conservazione dell'ordine delle chiavi assumono come valore predefinito `false`. Ciascun adattatore fornisce le capability supportate dal proprio codec.

L'adattatore TOML (`toml_format()`) segnala `has_heterogeneous_arrays` come `true`. Ad esempio, `parse_table` legge `items = [1, true, "two"]` come un intero, un booleano e una stringa in quest'ordine. Le tabelle TOML usano `Map`, quindi `preserves_key_order` è `false`. Il writer TOML emette nomi di tabella e chiavi in ordine ordinato e preserva l'ordine delle voci degli array, inclusi gli array di tabelle.

L'adattatore JSON (`json_format()`) preserva interi, valori in virgola mobile, stringhe, booleani, null, array e oggetti. Il suo writer restituisce `ConfigErrorKind.InvalidNumber` per float non finiti e `ConfigErrorKind.UnsupportedFeature` per valori quali byte, date e durate. Un documento malformato riporta riga, colonna e offset in byte del parser JSON.

Per la conversione tra formati, `convert_value_to_text` e `convert_text` applicano le capability dichiarate dalla destinazione (e `validate_conversion(value, dst_caps)` segnala le funzionalità che verrebbero perse senza scrivere output). Con `LossPolicy.AcceptWithWarnings`, un valore in byte destinato a JSON diventa una stringa nell'alfabeto Base64 standard con padding. Il `ConvertedDocument` restituito espone `text` e `warnings`. Ciascun `ConversionWarning` identifica la `feature` originale, la sua rappresentazione `coerced_to` e il `path` nel documento sorgente. Usa `LossPolicy.Reject` per restituire un errore `ConfigErrorKind.LossyConversion` quando la destinazione non può rappresentare direttamente il valore, oppure `LossPolicy.Accept` per forzare la conversione silenziosamente.

## Punti di ingresso di alto livello {#top-level-entry-points}

`core.configuration` esporta un registro integrato inizializzato in modo pigro (`builtin_registry()`) precompilato con gli adattatori TOML e JSON, insieme a quattro funzioni di comodità:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Adattatori personalizzati che implementano `ConfigFormat` possono essere aggiunti a un registro privato creato con `registry_new()` oppure a `builtin_registry()` tramite `register_format`.

## Tassonomia degli errori {#error-taxonomy}

Un `ConfigError` trasporta il formato che lo ha segnalato, un tipo strutturato e un messaggio. I chiamanti possono leggere direttamente ciascun campo. Per un errore localizzato nel sorgente, `line` e `column` partono da uno. La colonna conta i byte UTF-8 dall'inizio della riga. `byte_offset` conta i byte dall'inizio del documento, partendo da zero.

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

`config_err` costruisce un errore con `path` impostato a `Maybe.None`. `with_path(error, path)` restituisce un errore con tale percorso del documento e preserva formato, tipo, posizione nel sorgente e messaggio. `config_error_kind_name(&kind)` restituisce il nome canonico della variante e `category(&kind)` mappa ciascun `ConfigErrorKind` nella classificazione a cinque livelli `ConfigErrorCategory` (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` fornisce helper canonici per `FormatId` (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Solo TOML e JSON includono adattatori integrati; gli identificatori rimanenti sono disponibili per adattatori personalizzati o esterni. `core.configuration.json.from_json_error` traduce un `JsonError` in `ConfigError` preservandone le coordinate riportate e il messaggio.

`FormatId` accetta da 1 a 32 byte ASCII: il primo deve essere una lettera minuscola `a`–`z`, mentre i restanti possono essere lettere minuscole, cifre, `_` o `-`. È un `Text` raffinato con implementazioni esplicite di `PartialEq`, `Eq`, `Clone`, `Hash` e `Debug`. Confronto e hashing osservano il testo sottostante tramite prestiti di sola lettura; identificatori uguali hanno lo stesso hash del rispettivo vettore testuale. La formattazione `Debug` racchiude direttamente l'identificatore validato tra virgolette doppie perché l'alfabeto ASCII consentito non contiene caratteri che richiedano escaping.

`kind` identifica il guasto specifico:

| Gruppo | Tipi |
|---|---|
| Sintattici | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Strutturali | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Limiti delle risorse | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Semantici / schema | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Conversione | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Esempio di composizione {#composition-example}

Questa funzione converte un documento TOML contenente valori compatibili con JSON. Ad esempio, `answer = 42` produce `{"answer":42}`. Il chiamante riceve l'errore di parsing o serializzazione se una delle due operazioni fallisce.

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

Usa `core.base.env.vars()` per leggere un'istantanea dell'ambiente del processo. Ciascuna iterazione restituisce una coppia `(Text, Text)` contenente un nome e il rispettivo valore.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // integra nel tuo overlay nel modo richiesto dalla tua strategia di fusione
}
```

In `core.configuration` non sono presenti un caricatore di schemi tipizzati integrato, un fusore ricorsivo di overlay o un interpolatore di variabili d'ambiente. Il codice applicativo assembla valori predefiniti, documenti analizzati e overlay d'ambiente direttamente a partire da `ConfigValue`, `ConfigFormat` e `core.base.env.vars()`.
