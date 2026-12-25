---
title: encoding
description: "Codifica e serializzazione dei dati (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: regression-only
locale: "it"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/it/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Livello 4.7 — Codifica e serializzazione dei dati**

Encoder e decoder in puro Verum per ogni formato di trasporto a cui
il codice di produzione ricorre abitualmente. Il modulo copre le codifiche testuali
(JSON, Base64/32/58, hex, PEM), i formati binari di trasporto (CBOR,
MessagePack, DER, varint) e i sotto-formati «canonici» / «a puntatore»
critici per l'interoperabilità costruiti sopra di essi.

## Sottomoduli {#submodules}

| Sottomodulo | Scopo | Riferimento |
|-------------|-------|-------------|
| `encoding.json` | Parsing JSON in `JsonValue` e serializzazione | RFC 8259 |
| `encoding.jsonb` | Busta JSON binaria con prefisso di versione | `core.encoding.jsonb` |
| `encoding.value` | Conversione tra JSON e il tipo condiviso `Value` | `core.encoding.value` |
| `encoding.jcs` | JSON Canonicalization Scheme (deterministico per la firma) | RFC 8785 |
| `encoding.json_pointer` | Sintassi a percorso per la ricerca di sotto-valori JSON | RFC 6901 |
| `encoding.json_patch` | Trasformazioni di documenti JSON Patch | RFC 6902 |
| `encoding.bson` | Codec binario per documenti JSON | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Encoder/decoder binario MessagePack | spec.md |
| `encoding.base64` | Base64 (+ variante URL-safe) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (insensibile alle maiuscole/minuscole, validazione dei bit finali) | RFC 4648 §6 |
| `encoding.base58` | Base58 stile Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Encoder esadecimale minuscolo + decoder | RFC 4648 §8 |
| `encoding.pem` | Busta testuale PEM per blob DER | RFC 7468 |
| `encoding.varint` | Varint SQLite da 1–9 byte e varint QUIC da 1/2/4/8 byte | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 Distinguished Encoding Rules | X.690 |

**LEB128** (stile Protocol Buffers, little-endian) risiede accanto al proprio
formato di trasporto in `core.protobuf.wire` anziché essere duplicato qui.

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` implementa `PartialEq`. Gli array vengono confrontati elemento per elemento in ordine.
Gli oggetti confrontano le proprie chiavi e i valori corrispondenti, indipendentemente dall'ordine
di inserimento. Le stringhe si confrontano in base al loro contenuto Unicode. L'operazione `test` di JSON Patch
usa lo stesso confronto. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` e `JsonFloat` risultano uguali al confronto quando rappresentano lo stesso numero.
Ad esempio, l'intero `9007199254740993` differisce dal valore binary64
`9007199254740992.0`. Un `JsonFloat(Float.nan())` costruito direttamente
risulta diverso da sé stesso, anche all'interno di un array o di un oggetto. Il codice generico
che confronta valori JSON può richiedere `PartialEq`.

`parse` legge un documento completo e rifiuta contenuto finale aggiuntivo, commenti,
virgole finali e stringhe tra apici singoli. Le chiavi ripetute negli oggetti mantengono
l'ultimo valore. `decode` è un alias per `parse`; `encode` è un alias per
`stringify`.

`parse_strict` aggiunge un limite di byte fornito dal chiamante e rifiuta le chiavi decodificate
ripetute con `DuplicateKey`, comprese forme come `"name"` e
`"\u006eame"` nello stesso oggetto. Applica tale regola anche agli oggetti annidati;
la stessa chiave in oggetti distinti è consentita. Il limite conteggia l'intero
sorgente UTF-8, inclusi spazi bianchi e sequenze di escape, prima di costruire stringhe JSON
o contenitori. Un documento fuori misura restituisce `DocumentTooLarge`;
un limite negativo restituisce `InvalidLimit`. Un limite pari a zero non ammette alcun
documento non vuoto.

Entrambi i parser per documenti completi conservano i limiti di annidamento, stringa e collezione
del parser. `parse_value` legge un valore e consente contenuto successivo, ma non restituisce
né l'input rimanente né un offset. Non è un parser
a eventi incrementale.

Il parsing costruisce un albero di valori di proprietà. Le stringhe usano lo storage `Text`; array e
oggetti usano lo storage `List` e `Map`. Il parser non offre alcuna garanzia di
zero allocazioni. Il suo risultato è sempre `JsonValue`: un'annotazione su un record o
`@derive(Deserialize)` non cambia il tipo di ritorno del parser. Consulta il
[ricettario JSON](/it/docs/cookbook/json) per la validazione esplicita dei campi.

`decode_bytes` costruisce il testo con `Text.from_utf8_lossy` prima di chiamare
`parse`. Quando un UTF-8 non valido deve essere rifiutato, valida i byte con
`Text.from_utf8` e gestisci quell'errore prima di chiamare `parse_strict`.

`stringify` produce un output compatto in un `Text`; `stringify_pretty` utilizza
un'indentazione fissa a due spazi. Nessuna delle due accetta un sink writer o opzioni di
formattazione. I membri degli oggetti seguono l'ordine di iterazione della mappa, senza ordinamento
canonico delle chiavi. Verifica la finitezza dei valori in virgola mobile prima della serializzazione;
il serializzatore restituisce `Text`, senza un risultato di errore di validazione.

`JsonError` espone `kind`, `message`, `line`, `column` e `byte_offset`.
Le righe e le colonne del parser partono da uno. Una colonna conta i byte UTF-8 dall'inizio
della relativa riga. L'offset in byte parte da zero e conta dall'inizio
dell'intero input. Una diagnostica per chiave duplicata punta alle virgolette di apertura della
chiave ripetuta. Un errore alla fine dell'input può avere un offset pari
alla lunghezza dell'input.

I chiamanti possono costruire e aggiornare questi record diagnostici. La validazione applicativa
dei campi può usare diagnostiche separate per le proprie regole.
Le firme pubbliche e il comportamento del parser sono definiti in
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` converte gli oggetti JSON in voci di `VMap` nell'ordine di iterazione
della mappa sorgente. Oggetti e array annidati conservano il loro contenuto.
`to_json(&value)` restituisce un `Result` e segnala un errore di conversione per
byte, UUID, valori decimal128, timestamp e valori di estensione.

Se una `VMap` ripete un nome di oggetto, `to_json` restituisce `CeDuplicateMapKey(name)`.
La funzione JSONB `encode_value` trasporta questo errore in `JbeBadValue`.
`to_json_lossy` mantiene l'ultimo valore per ciascun nome ripetuto.
`to_json_lossy(&value)` rappresenta i timestamp come millisecondi interi.
Scrive i dati binari in esadecimale minuscolo con prefisso `bytes:`,
`uuid:`, `decimal:` o `ext(tag):`. Ad esempio, i byte
`[0_u8, 15_u8, 160_u8, 255_u8]` producono la stringa JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // alfabeto URL-safe §5
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

L'encoder predefinito emette il padding `=`. La variante URL-safe usa `-_`
al posto di `+/` e omette il padding (adatta al web).

### Canonicità {#canonicality}

Entrambi i decoder applicano la regola dei bit finali della RFC 4648 §3.5:
i bit bassi inutilizzati del carattere finale devono essere zero. Entrambi
rifiutano inoltre le forme di padding non canoniche — più input distinti
che decodificano agli stessi byte costituiscono una superficie di malleabilità per
le verifiche di uguaglianza dei token JWT / capability, per cui i decoder trattano
il padding non canonico come `Base64Error.InvalidPadding`:

| `n % 4` | `decode` standard | `decode_url` URL-safe |
|---------|-------------------|------------------------|
| 0 | accettato (blocco completo) | accettato |
| 1 | `InvalidLength` | `InvalidLength` (coda pendente) |
| 2 | richiede `==` (`AABB==`); rifiuta `AA` | accetta `AA` (nessun pad) **oppure** `AA==`; rifiuta `AA=` (forma intermedia) |
| 3 | richiede `=` (`AAA=`); rifiuta `AAA` | accetta `AAA` (nessun pad) **oppure** `AAA=`; rifiuta `AAA==` |

Un input URL-safe con forme di padding malformate (come `AA=` o `AAA==`)
viene rifiutato con `InvalidPadding`.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // minuscolo
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Decoder insensibile alle maiuscole/minuscole, encoder minuscolo (conforme a RFC 4648 §8).

## `varint` — stile SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Forma big-endian da 1–9 byte utilizzata in tutto il formato di file SQLite (vedi
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
sotto "Varint"). I byte 1–8 trasportano 7 bit di dati + il bit di continuazione nel
MSB; il byte 9 (se presente) contiene i restanti 8 bit senza
continuazione. L'intero intervallo con segno i64 è coperto — i valori negativi
usano la forma a 9 byte perché il loro bit più significativo è sempre impostato, a differenza
di LEB128 che esegue prima lo zig-zag.

Errori (`VarintErrorKind`):

| Kind | Quando |
|------|--------|
| `Truncated` | Il buffer di input termina a metà varint o prima del byte 9 |
| `Overflow` | Riservato a estensioni future; nessun input i64 lo attiva |

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` richiede nomi di membri JSON univoci. Una chiave ripetuta viene
rifiutata anche quando una grafia usa un escape Unicode. Gli oggetti canonici
ordinano i nomi dei propri membri per unità di codice UTF-16, inclusi gli oggetti annidati.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

La serializzazione JSON deterministica richiesta dai flussi di firma —
output identico al byte indipendentemente dall'ordine di inserimento delle chiavi nella mappa così che
firmatario e verificatore producano lo stesso input.

| Regola | § | Effetto |
| ------ | --- | ------ |
| Chiavi ordinate per unità di codice UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Nessuno spazio bianco | 3.2.4 | forma compatta |
| I float a valore intero collassano | 3.2.2.1 | `1.0` → `1` |
| Escape minimi per le stringhe | 3.2.1 | solo `"`, `\`, U+0000..U+001F |

Utilizzato da JWS-on-JSON, W3C Verifiable Credentials, DID, eventi delle stanze
Matrix, manifesti di build firmati.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

I caratteri del piano astrale (U+10000+) vengono decodificati in coppie surrogate
UTF-16 prima del confronto in modo che l'ordinamento corrisponda alla forma
`JSON.stringify(sorted)` utilizzata da altre implementazioni JCS.
I valori `NaN` / ±Inf restituiscono `UnsupportedValue` — JSON non può
rappresentarli.


## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Sintassi a percorso per riferirsi a uno specifico sotto-valore all'interno di un documento
JSON. È il tassello fondamentale alla base di JSON Patch (RFC 6902),
`$ref` di OpenAPI, attraversamento di JSON Schema e trasformazioni operazionali
CRDT.

| Token | Esempio | Significato |
| ----- | ------- | ----------- |
| `""` | radice | intero documento |
| `"/foo"` | `document["foo"]` | proprietà per nome |
| `"/foo/0"` | `document["foo"][0]` | indice di array |
| `"/a~1b"` | `document["a/b"]` | `/` con escape |
| `"/m~0n"` | `document["m~n"]` | `~` con escape |

API builder per la costruzione programmatica:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` restituisce `Maybe.Some(Int)` per entrambi i tipi principali
di interi CBOR quando il valore decodificato rientra in `Int`. Altri tipi di valore e
interi fuori intervallo restituiscono `Maybe.None`. Un payload intero negativo pari a
zero rappresenta −1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Formato binario compatto e autodescrittivo utilizzato da COSE (RFC 9052),
CWT (RFC 8392), attestazione WebAuthn, payload IoT / CoAP e
l'header della cache su disco della libreria standard di Verum.

Copertura dei tipi: interi con segno negativo/senza segno, stringhe di byte, stringhe
di testo, array, mappe, valori con tag, bool/null/undefined,
float a mezza/singola/doppia precisione. Il decoder accetta forme a lunghezza definita
e indefinita; l'encoder emette solo forme a lunghezza definita (secondo la
raccomandazione §4.1). I payload f16/f32 vengono ampliati a f64 tramite conversione
manuale esatta al bit — nessuna dipendenza da intrinseche di cast dei float.

Una stringa di testo malformata restituisce `CborError.InvalidUtf8`. Ogni chunk di una stringa
di testo a lunghezza indefinita deve contenere scalari Unicode completi. Anche dividere
i byte di un singolo scalare tra chunk diversi restituisce questo errore.

`encode_canonical` ordina le chiavi delle mappe in ordine lessicografico sui byte codificati
per la firma deterministica (la forma richiesta da COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Alternativa binaria a JSON utilizzata da Redis RESP3, dall'adattatore MySQL di
Pinterest, da PyPy e dalle librerie msgpack di Erlang / Ruby / Python. Copertura completa
dei tipi: nil / bool / int (intervallo u64 / i64 con codifica nel contenitore
più piccolo) / float32 / float64 / str / bin / array /
map / ext. L'encoder seleziona automaticamente la forma di trasporto più compatta per
ciascun valore; il decoder gestisce ogni variante fissa e con lunghezza a 8/16/32
bit.

L'annidamento è protetto a `MAX_MSGPACK_NESTING = 128`; gli input patologici
restituiscono `NestingTooDeep` anziché provocare un overflow dello
stack. I byte residui dopo un valore completo restituiscono
`TrailingBytes` — nessun parsing parziale silenzioso.

La decodifica di un payload stringa malformato restituisce `MsgPackError.InvalidUtf8`. I payload binari preservano byte arbitrari, incluso 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // alfabeto standard §6
    encode_hex, decode_hex, decode_hex_no_pad,        // alfabeto ExtendedHex §7
};
```

Alfabeto standard `A-Z` + `2-7`, insensibile alle maiuscole/minuscole in decodifica,
con padding `=` fino a un multiplo di 8 caratteri. Alfabeto ExtendedHex
`0-9` + `A-V` (utilizzato dai nomi proprietari con hash NSEC3 — preserva
l'ordinamento rispetto ai byte sottostanti).

### Canonicità {#canonicality-1}

Validazione dei bit finali: i bit bassi inutilizzati dell'ultimo
quintetto DEVONO essere zero (diverso da zero → `TrailingBits`). Oltre a
ciò, i decoder rifiutano i conteggi di padding non canonici. La RFC 4648 §6
fissa `pad ∈ {0, 1, 3, 4, 6}` (che codificano 5 / 4 / 3 / 2 / 1
byte); altri conteggi permetterebbero a un attaccante di forgiare più
codifiche distinte dello stesso segreto TOTP / indirizzo onion
modificando i caratteri reali inutilizzati. I decoder segnalano tali casi come
`Base32Error.InvalidLength(pad)`:

| pad | Valido | Byte codificati |
|-----|--------|-----------------|
| 0 | sì | 5 (blocco completo) |
| 1 | sì | 4 |
| 2 | **no** | non canonico |
| 3 | sì | 3 |
| 4 | sì | 2 |
| 5 | **no** | non canonico |
| 6 | sì | 1 |
| 7, 8 | **no** | non canonico |

`decode_no_pad` / `decode_hex_no_pad` accettano input in stile codice QR
che omettono il padding — utilizzati per la condivisione dei segreti TOTP
(Google Authenticator). Il pad sintetizzato ricade sempre nell'insieme
canonico, quindi si applica lo stesso controllo.

## `base58` — stile Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alfabeto `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(omette `0`, `O`, `I`, `l` per evitare confusione umana durante il
copia-incolla). I byte iniziali pari a zero mappano a `1` iniziali (la classica
regola Bitcoin). `encode_check` / `decode_check` accodano un suffisso
doppio-SHA256 da 4 byte — l'inversione di un singolo carattere ha probabilità
2^-32 di superare la verifica.

Utilizzato dagli indirizzi Bitcoin legacy (P2PKH / P2SH), dalle chiavi pubbliche
Solana, da Stellar StrKey, dai CID v0 di IPFS e dai sub-indirizzi Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` codifica e decodifica blocchi etichettati. Ciascun
`PemBlock` espone la propria etichetta e i byte decodificati. `encode_block` e
`encode_bundle` mandano a capo il Base64 a 64 caratteri.

`decode_all` valida il bundle e restituisce ogni blocco nell'ordine di input.
`decode_one` valida anch'esso il bundle e restituisce il suo primo blocco.
Per letture incrementali, crea un `PemReader` con `PemReader.new(&text)`.
Ogni chiamata a `next_block()` restituisce un blocco, la fine dell'input oppure un
`PemError`. Il lettore salta il testo di preambolo e verifica la corrispondenza delle etichette,
i dati Base64 e i limiti di dimensione mentre legge ogni blocco.

## `der` {#der}

`DerReader.peek_tag()` restituisce il prossimo tag ASN.1 e preserva il cursore.
`read_tag_length()` restituisce il tag e la lunghezza del payload e avanza fino al
primo byte del payload. Un letterale `Tag` ha tre campi pubblici. Il suo `class_`
contiene un `TagClass`, `constructed` è il bit di costruzione e `number`
è il numero del tag `UInt32` decodificato.

`DerReader.new(input)` copia la slice di input in una lista di byte di proprietà.
Usa `position()` per osservare l'offset corrente in byte del lettore.
Un parser in un altro modulo può costruire un record `DerError` con `kind`,
`position` e `message`, e leggere questi campi quando un decoder restituisce un errore.

`read_utc_time()` e `read_generalized_time()` controllano la data gregoriana,
l'ora del giorno e il marcatore UTC finale. Un `DerTime` parsato espone
`unix_seconds()`. Gli anni UTCTime dal 50 al 99 si riferiscono al 1950–1999,
e gli anni dallo 00 al 49 si riferiscono al 2000–2049. Le date anteriori al 1970 producono
timestamp Unix negativi. I chiamanti X.509 possono usare `CertValidity.unix_bounds()`
per leggere entrambi gli estremi inclusivi.

`DerReader.skip_element()` consuma un intero tag, lunghezza e payload.
Un elemento troncato restituisce un `DerError`. Un `BitString` decodificato dispone del
metodo `into_parts()` che restituisce i propri byte e il numero di bit inutilizzati
nell'ultimo byte.

## Esempio — round-trip JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Esempio — codifica di token bearer {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
