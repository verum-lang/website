---
title: Analizzare e validare JSON
description: Analizzare testo a runtime in JsonValue, validare i campi dell'applicazione e costruire output JSON.
locale: "it"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/it/docs/cookbook/json"
---

# Analizzare e validare JSON {#parse-and-validate-json}

`core.encoding.json` analizza testo a runtime in `JsonValue`, un albero
esplicito di null, booleani, numeri, stringhe, array e oggetti. Decodifica
tale albero nei record della tua applicazione controllando i campi necessari.

`parse` e `parse_strict` non sono deserializzatori generici. Nessuno dei due
accetta un parametro di tipo né restituisce il tuo record in base a un'annotazione
di tipo. I protocolli `Serialize` e `Deserialize` descrivono un'interfaccia di
serializzazione separata; derivarli non trasforma `json.parse(&text)` in una
conversione di record.

## Avvio rapido {#quick-start}

Analizza JSON in modo rigoroso con un limite alla dimensione in byte, conferma la
serializzazione round-trip con `stringify` e verifica che le chiavi duplicate
negli oggetti vengano rifiutate:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Duplicate keys are rejected by parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Analizzare un documento {#parse-a-document}

Usa `parse_strict` quando il contratto di input richiede un limite alla
dimensione del documento e il rifiuto di chiavi ripetute negli oggetti:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

Il limite conta l'intera sorgente UTF-8 in byte, inclusi spazi bianchi e
sequenze di escape. Il parser rifiuta un documento troppo grande prima di
costruire stringhe e contenitori JSON. Questo non limita le allocazioni
effettuate dal livello di input prima di fornire il valore `Text`.

Il rilevamento dei duplicati confronta le chiavi decodificate all'interno di
ciascun oggetto. Ad esempio, `{"name": 1, "\u006eame": 2}` viene rifiutato;
la stessa chiave in due oggetti fratelli è consentita. Anche gli oggetti
annidati vengono controllati. Entrambi i punti di ingresso per documenti completi
rifiutano contenuto finale residuo, commenti e virgole finali.

Il punto di ingresso di compatibilità `parse(source: &Text)` non ha alcun
limite di byte fornito dal chiamante e mantiene l'ultimo valore per una chiave
ripetuta. `decode` segue lo stesso comportamento. Tutti questi punti di ingresso
mantengono i limiti dell'implementazione su annidamento, stringhe e collezioni.

Per input di rete limitati in arrivo come `&[Byte]`, usa
`decode_bytes_strict(bytes, max_bytes)` — rifiuta UTF-8 non valido nella sua
posizione byte originale, applica `max_bytes` e rifiuta chiavi oggetto
decodificate duplicate. Puoi anche validare UTF-8 in anticipo con
`Text.from_utf8(bytes)` prima di chiamare `parse_strict`. Al contrario,
`decode_bytes` usa una conversione UTF-8 con perdita e il parser di compatibilità.

## Decodificare esplicitamente un record tipizzato {#decode-a-typed-record-explicitly}

Il seguente decodificatore richiede che `host` sia una stringa e `port` un
intero compreso tra 1 e 65535. Mantiene separati gli errori di sintassi dagli
errori di schema. Eventuali campi oggetto aggiuntivi vengono ignorati da questo
esempio; aggiungi un controllo sulle chiavi consentite se il tuo contratto di
input li vieta.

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

Ad esempio, `{"host":"localhost","port":8080}` ha la forma attesa.
`{"host":"localhost","port":"8080"}` fallisce il controllo sull'intero, e un
campo `port` mancante produce un diverso errore di schema. Il controllo
dell'intervallo appartiene a `parse_config`; il parser JSON non conosce le
regole sulle porte dell'applicazione.

Scegli valori predefiniti, chiavi rinominate, record annidati e gestione dei
campi sconosciuti nel tuo decodificatore. Un'analisi JSON riuscita da sola non
stabilisce alcuna di queste politiche.

## Leggere valori dinamici {#read-dynamic-values}

Mantieni il valore come `JsonValue` quando la sua struttura è determinata a
runtime. Gli accessor restituiscono `Maybe` (e `is_null()` restituisce `Bool`),
permettendo di gestire esplicitamente valori mancanti o di tipo errato:

| Accessor | Risultato |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; solo la variante intera |
| `as_float()` | `Maybe<Float>`; converte anche la variante intera |
| `as_string()` | `Maybe<Text>`; clona il payload stringa |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Sono esportati anche gli accessor mutabili `as_array_mut()` e
`as_object_mut()`, insieme all'alias `JsonMap` per `Map<Text, JsonValue>`.

`core.base.data.parse_json(input: Text)` è un parser separato che restituisce
`Result<Data, DataError>`. `Data` e `JsonValue` hanno varianti e accessor
diversi. Il parser JSON non fornisce una conversione di record
`Data.try_into<User>()`; usa l'approccio di decodifica esplicita sopra oppure
un deserializzatore implementato separatamente.

## Costruire l'output JSON {#build-json-output}

Costruisci un `JsonValue` e passalo a `stringify`, `encode` (alias di
`stringify`) o `stringify_pretty`. Continuando con `ServerConfig` sopra:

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

I costruttori `json_null`, `json_bool`, `json_int`, `json_float`, `json_string`,
`json_array` e `json_object` incapsulano le corrispondenti varianti di valore.
`json_number` è un altro nome per il costruttore in virgola mobile.

Entrambi i serializzatori restituiscono un `Text` completo. La formattazione
pretty usa un'indentazione fissa di due spazi; non esistono parametri per un
writer sink o opzioni di formattazione. Scrivi il testo restituito tramite l'API
di I/O che preferisci.

## Gestire gli errori del parser {#handle-parser-errors}

`JsonError` è un record. Leggi i suoi campi `line`, `column`, `byte_offset` e
`message` per una diagnostica, oppure fai pattern matching su `kind` per una
politica specifica. Le posizioni di riga e colonna partono da uno (con le
colonne che contano i byte sorgente), mentre `byte_offset` parte da zero
dall'inizio dell'input.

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

Il parser strict aggiunge questi tipi di errore agli errori condivisi di
sintassi e limiti:

| Tipo | Significato |
|---|---|
| `DuplicateKey` | Una chiave decodificata si ripete all'interno dello stesso oggetto |
| `DocumentTooLarge` | La lunghezza in byte della sorgente supera `max_bytes` |
| `InvalidLimit` | `max_bytes` è negativo |

Un documento vuoto fallisce comunque l'analisi. Un limite di zero byte non
consente alcun documento JSON non vuoto. Errori di schema come un campo
applicativo mancante sono gestiti dal decodificatore, come `ConfigError.Schema`
nell'esempio sopra; non sono varianti di `JsonErrorKind`.

## Elaborare JSON Lines {#process-json-lines}

L'analisi costruisce un intero albero di valori. Non è presente alcun parser a
eventi JSON né un serializzatore in streaming in questo modulo. Per JSON Lines,
suddividi e limita ogni riga completa nel tuo livello di input, poi analizza una
riga alla volta:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Gestisci le righe vuote secondo il formato del tuo file. Ogni riga accettata
produce un `JsonValue`; applica poi il tuo decodificatore di record. Analizzare
una riga alla volta limita il documento passato al parser, ma anche il lettore di
input necessita del proprio limite di lunghezza di riga.

`parse_value` accetta un valore iniziale seguito da altro input. Il suo
risultato non include un conteggio dei byte consumati o un cursore, quindi non
fornisce framing incrementale su stream.

## Dettagli di rappresentazione {#representation-details}

- **Memoria:** le stringhe analizzate possiedono memoria `Text`; array e
  oggetti possiedono memoria `List` e `Map`. Non assumere un'analisi a zero
  allocazioni.
- **Numeri:** `JsonInt` memorizza `Int`; le forme decimali o con esponente
  usano `JsonFloat`. Un token intero fuori dall'intervallo di `Int` ricade su
  virgola mobile, il che può causare perdita di precisione. Valida
  esplicitamente i requisiti numerici esatti.
- **Output in virgola mobile:** JSON non ammette valori `NaN` o infinito.
  Verifica la finitezza prima della serializzazione; `stringify` restituisce
  `Text` senza un risultato di errore per tali valori.
- **Ordine negli oggetti:** la serializzazione segue l'ordine di iterazione
  della mappa e non ordina le chiavi. Non usare l'output ordinario di
  `stringify` come JSON canonico per le firme.

Queste API a runtime sono definite in
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
I [letterali etichettati](/it/docs/language/tagged-literals) usano un percorso
separato del compilatore; la loro validazione non viene eseguita quando si
analizza un `Text` a runtime.

## Vedi anche {#see-also}

- [Riferimento Encoding](/it/docs/stdlib/encoding) — valori JSON, punti di
  ingresso e altri formati di dati.
- [Libreria base](/it/docs/stdlib/base) — le interfacce separate `Data`,
  `Serialize` e `Deserialize`.
- [Helper per il testo](/it/docs/stdlib/text) — testo e conversione UTF-8.
