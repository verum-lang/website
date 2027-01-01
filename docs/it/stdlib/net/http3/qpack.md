---
sidebar_position: 3
title: "Compressione degli header QPACK (RFC 9204)"
description: "Tabelle statica e dinamica, codifica di interi con prefisso, codec Huffman, istruzioni degli stream encoder e decoder e API delle sezioni di campi."
status: partial
status_detail: "Gli adattatori di sessione core.net.http3.qpack sono stabili in core-tests/net/http3/qpack, e le suite granulari core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} dispongono di copertura parziale nell'interprete; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/it/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK adatta HPACK per gli stream QUIC fuori ordine di HTTP/3. Anziché mutare la tabella dinamica inline all'interno dei blocchi di intestazione delle richieste, QPACK isola gli aggiornamenti della tabella su stream unidirezionali dedicati di *encoder* e *decoder* per evitare il blocco head-of-line tra richieste indipendenti.

## Avvio rapido {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Cerca una voce statica canonica dell'Appendice A di RFC 9204 (:method: GET = indice 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Codifica e decodifica una sezione di campi QPACK senza stato (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Struttura dei sottomoduli (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Modulo | Ruolo |
| --- | --- |
| `core.net.h3.qpack.static_table` | RFC 9204 Appendice A — 99 voci statiche (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Tabella dinamica limitata in byte con espulsione oldest-first tracciata per riferimenti |
| `core.net.h3.qpack.integer` | Codec per interi con prefisso (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Encoder e decoder Huffman canonico RFC 7541 Appendice B |
| `core.net.h3.qpack.encoder` | Encoder di sezioni di campi senza stato (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Decoder di sezioni di campi e `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Codec delle istruzioni per stream encoder e stream decoder |
| `core.net.h3.qpack.session` | `QpackSession` con stato che coordina la codifica dinamica (`encode_stream`) ed entrambi gli stream di controllo |

## Interi con prefisso (§4.1.1) {#prefixed-integers-4-1-1}

Gli interi vengono impacchettati nei bit bassi `N` di un byte opcode, traboccando in byte di continuazione a 7 bit (con bit alto impostato) quando `value >= 2^N - 1`:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Esempi con prefisso a 5 bit:

| Valore | Byte su filo |
| ---: | --- |
| `10` | `0x0A` (opcode `0x00`) |
| `31` | `0x1F 0x00` (massimo inline + continuazione zero) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (opcode `0xC0`) |

## Tabelle statica e dinamica (§3.2) {#static-and-dynamic-tables-3-2}

### Tabella statica (`static_table`) {#static-table-statictable}

99 voci immutabili (`0..=98`), tra cui `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`) e `user-agent` (`95`).

Usare `core.net.h3.qpack.static_table.get(index)` per leggere una voce. Un campo indicizzato statico con indice `>= 99` restituisce `QpackDecodeError.InvalidIndex(index)`. Passare un campo indicizzato dinamico al `decode_field_section` senza stato restituisce `DynamicTableNotSupported`; usare `QpackSession` o `core.net.http3.qpack.QpackDecoder` per i riferimenti dinamici.

### Tabella dinamica (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` stabilisce il tetto in byte e parte da capacità attiva `0`. `set_capacity` rifiuta valori superiori a `max_capacity` con `DynamicTableError.CapacityExceedsSettings`. Ogni voce costa `name.len() + value.len() + 32` byte. L'espulsione rimuove per prima la voce non referenziata più vecchia e rifiuta di espellere voci con riferimenti di stream ancora pendenti. `insert` e `duplicate` restituiscono `Result<UInt64, DynamicTableError>` contenente l'indice assoluto assegnato, ricercabile tramite `get_by_absolute`.

## Istruzioni degli stream encoder e decoder (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Stream encoder (§4.3.1) {#encoder-stream-4-3-1}

| Bit alti | Istruzione | Ampiezza prefisso |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 bit |
| `1T` | Insert with Name Reference (`T=1` statico, `T=0` dinamico) | 6 bit |
| `01H` | Insert with Literal Name (`H=1` Huffman) | 5 bit |
| `000` | Duplicate di una voce dinamica esistente | 5 bit |

### Stream decoder (§4.3.2) {#decoder-stream-4-3-2}

| Bit alti | Istruzione | Ampiezza prefisso |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 bit |
| `01` | Stream Cancellation (`stream_id`) | 6 bit |
| `00` | Insert Count Increment (`delta`) | 6 bit |

## Sezioni di campi (§4.5) {#field-sections-4-5}

Ogni payload `HEADERS` o `PUSH_PROMISE` inizia con un prefisso a 2 campi:

```text
[Encoded Required Insert Count (8-bit prefix)]
[Sign-bit + Delta Base (7-bit prefix)]
[field lines...]
```

Un blocco esclusivamente statico inizia con `0x00 0x00`. Opcode delle righe di campo (`T` = statico, `N` = never-indexed, `H` = Huffman):

| Bit alti | Rappresentazione della riga di campo | Prefisso |
| :---: | --- | :---: |
| `1T` | Riga di campo indicizzata | 6 bit |
| `01NT` | Riga di campo letterale con riferimento al nome | 4 bit |
| `001NH` | Riga di campo letterale con nome letterale | 3 bit |
| `0001` | Riga di campo indicizzata, post-base | 4 bit |
| `0000N` | Riga di campo letterale con riferimento al nome post-base | 3 bit |

Per esempio, gli pseudo-header statici di `GET https://example.com/` si codificano come `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Codec Huffman (RFC 7541 Appendice B) {#huffman-codec-rfc-7541-appendix-b}

I valori dei letterali stringa portano un flag iniziale `H` e una lunghezza in byte con prefisso a 7 bit (i nomi letterali usano un prefisso di lunghezza a 3 bit nelle righe di campo `001NHxxx` e un prefisso a 5 bit nelle istruzioni dell'encoder `01Hxxxxx` `InsertWithLiteralName`). L'encoder seleziona la codifica Huffman solo quando è strettamente più corta dei byte grezzi. Il decoder accetta 0–7 bit `1` finali di padding EOS e rifiuta codici EOS completi, padding più lungo di 7 bit o parole di codice troncate.

:::note{title="Nota sulla compilazione nativa macOS"}
L'interprete esegue il round-trip dell'intero alfabeto Huffman a 256 byte. La compilazione nativa AOT su macOS si arresta attualmente durante il lowering dell'array di lavoro a dimensione fissa del decoder.
:::

## API di sessione con stato (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Usare `core.net.h3.qpack.{encode_field_section, decode_field_section}` per sezioni senza stato su `QpackHeaderField`. Per la compressione dinamica con stato su valori HTTP/2 `HeaderField`, costruire `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` con la capacità della tabella negoziata e il limite di stream bloccati:

1. Chiamare `encode` su un `QpackEncoder` mutabile, accodando la sezione di campi e le eventuali istruzioni dello stream encoder in buffer di uscita separati.
2. Alimentare i byte ordinati dello stream encoder in `QpackDecoder.feed_encoder_stream` (le istruzioni parziali vengono bufferizzate tra le chiamate), poi chiamare `decode` con `stream_id` e la sezione di campi completa.
3. Su `DecodeOutput.Blocked`, trattenere la sezione codificata e riprovare dopo l'arrivo di ulteriori aggiornamenti dell'encoder, oppure chiamare `cancel_stream` quando si abbandona lo stream. Il superamento del limite negoziato di stream bloccati restituisce `BlockedStreamLimitExceeded`.
4. Svuotare il feedback del decoder con `take_decoder_stream` e fornirlo a `feed_decoder_stream` del peer in modo da poter rilasciare i riferimenti pendenti alla tabella dinamica.

## Vedere anche {#see-also}

- [Panoramica di `core.net.h3`](/it/docs/stdlib/net/http3/) — mappa dei moduli e tabella di conformità.
- [Frame HTTP/3](/it/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` e prefissi degli stream QPACK.
- [`core.net.http2`](/it/docs/stdlib/http2) — HPACK che condivide la tabella Huffman RFC 7541.
