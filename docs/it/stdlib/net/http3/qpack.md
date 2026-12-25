---
sidebar_position: 3
title: Compressione degli header QPACK (RFC 9204)
description: Tabella statica e dinamica, codifica di interi con prefisso, codec Huffman, istruzioni degli stream encoder/decoder e sezioni di campi.
locale: "it"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/it/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK è la variante di HPACK adattata per la consegna fuori ordine degli
stream di HTTP/3. A differenza degli aggiornamenti della tabella dinamica
in-stream di HPACK, QPACK isola le mutazioni della tabella su stream
*encoder* e *decoder* separati, in modo che le sezioni di campi sugli
stream di richiesta possano fare riferimento alla tabella senza creare
head-of-line blocking.

Modularità di `core.net.h3.qpack`:

| Modulo | Ruolo |
|--------|-------|
| `qpack.static_table` | RFC 9204 Appendice A — le 99 voci statiche |
| `qpack.dynamic_table` | Tabella limitata in byte con espulsione oldest-first |
| `qpack.integer` | Codec per interi con prefisso (§4.1.1) |
| `qpack.huffman` | Encoder / decoder Huffman (RFC 7541 Appendice B) |
| `qpack.encoder` | Emettitore di sezioni di campi |
| `qpack.decoder` | Parser di sezioni di campi + `QpackHeaderField` |
| `qpack.instructions` | Opcode degli stream encoder + decoder |
| `qpack.session` | Wrapper che collega encoder/decoder ai rispettivi stream |

## Interi con prefisso (§4.1.1) {#prefixed-integers-4-1-1}

Gli interi vengono codificati con un prefisso a lunghezza variabile nei bit
bassi del primo byte più eventuali byte di continuazione con il bit più
significativo impostato:

```
if value < 2^N - 1:
    emit [opcode | value]           ← prefisso a N bit + opcode
else:
    emit [opcode | (2^N - 1)]       ← overflow della maschera
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← bit di continuazione impostato
        remaining /= 128
    emit [remaining]                ← byte finale, bit più significativo a zero
```

Esempi (prefisso a 5 bit con opcode 0x00):

| Valore | Wire |
|-------:|------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (limite inline seguito da continuazione 0) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (con opcode 0xC0, prefisso a 5 bit) |

Vedi [`qpack_integer_kat`](#references).

## Tabella statica (§3.2.2) {#static-table-3-2-2}

99 voci fissate dalla specifica. Righe principali:

| Indice | Nome | Valore |
|-------:|------|--------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Usa `core.net.h3.qpack.static_table.get(index)` per leggere una voce. Il
decoder dei campi restituisce il nome e il valore indicizzati in ordine. Un
campo statico indicizzato con indice 99 restituisce
`QpackDecodeError.InvalidIndex(99)`. Un campo dinamico indicizzato nel
decoder delle sezioni di campi restituisce `DynamicTableNotSupported`. Usa
una sessione per decodificare sezioni che fanno riferimento a voci dinamiche.

## Tabella dinamica (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` imposta il limite superiore in byte. La
tabella parte con capacità zero. `set_capacity` rifiuta valori superiori al
limite con `DynamicTableError.CapacityExceedsSettings`. Ogni voce occupa la
somma delle lunghezze in byte UTF-8 del proprio nome e valore più 32 byte.
L'espulsione inizia dalla voce più vecchia e si ferma in corrispondenza di
una voce che possiede ancora riferimenti.

`insert` e `duplicate` restituiscono indici assoluti `UInt64`.
`get_by_absolute` restituisce un `Maybe<DynEntry>`. Le sezioni di campi
usano indici relativi alla base della sezione, inclusi gli indici post-base
per le voci più recenti.

Vedi [`qpack_dynamic_table`](#references).

## Istruzioni dell'encoder stream (§4.3.1) {#encoder-stream-instructions-4-3-1}

Tassonomia degli opcode (bit alti del primo byte):

| Opcode | Istruzione | Ampiezza del prefisso |
|:------:|------------|:---------------------:|
| `001` | Set Dynamic Table Capacity | 5 bit |
| `1T`  | Insert with Name Reference (T = flag statico) | 6 bit |
| `01H` | Insert with Literal Name (H = flag Huffman) | 5 bit |
| `000` | Duplicate (riferimento a voce esistente) | 5 bit |

Layout del byte di opcode:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → statico, T=0 → dinamico)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Vedi [`qpack_instructions_kat`](#references).

## Istruzioni del decoder stream (§4.3.2) {#decoder-stream-instructions-4-3-2}

| Opcode | Istruzione | Ampiezza del prefisso |
|:------:|------------|:---------------------:|
| `1`    | Section Acknowledgement | 7 bit |
| `01`   | Stream Cancellation | 6 bit |
| `00`   | Insert Count Increment | 6 bit |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Sezioni di campi (§4.5) {#field-sections-4-5}

Una sezione di campi è il payload di un frame `HEADERS` o `PUSH_PROMISE`.
Prefisso:

```
[Encoded Required Insert Count (prefisso a 8 bit, varint)]
[Sign-bit + Delta Base (prefisso a 7 bit, varint)]
[righe di campo...]
```

Una sezione esclusivamente statica inizia con `0x00 0x00`. I bit alti del
byte successivo identificano la rappresentazione. `T` seleziona la tabella
statica quando è impostato, `N` contrassegna un campo che non deve mai essere
indicizzato e `H` indica un nome codificato in Huffman.

| Opcode | Riga di campo | Prefisso |
|:------:|---------------|:--------:|
| `1T` | Indicizzata | 6 bit |
| `01NT` | Letterale con riferimento al nome | 4 bit |
| `001NH` | Letterale con nome letterale | 3 bit |
| `0001` | Indicizzata, post-base | 4 bit |
| `0000N` | Letterale con riferimento al nome post-base | 3 bit |

Esempio — `:method: GET` (indice statico 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — riga di campo indicizzata, statica
```

Esempio — riga di richiesta a tre campi per `GET https://example.com/`:

```
[0x00 0x00]
[0xD1]             ← :method GET (statico 17)
[0xD7]             ← :scheme https (statico 23)
[0xC1]             ← :path / (statico 1)
```

Vedi [`qpack_field_section_kat`](#references).

## Codec Huffman (RFC 7541 Appendice B) {#huffman-codec-rfc-7541-appendix-b}

QPACK riutilizza la tabella Huffman di HPACK. Le stringhe all'interno delle
righe di campo portano un bit iniziale che indica la codifica Huffman
rispetto a quella letterale:

```
[H x x x x x x x]   ← H = flag Huffman, prefisso a 7 bit per la lunghezza
[byte codificati...]
```

L'encoder sceglie Huffman se e solo se la lunghezza codificata è
strettamente inferiore alla lunghezza dei byte grezzi. Vedi
[`qpack_huffman_roundtrip`](#references) e
[`rfc9204_qpack_huffman`](#references).

Il decoder pubblico accetta da zero a sette bit finali a uno provenienti dal
prefisso EOS. Rifiuta un codice EOS completo nell'input, un padding più
lungo e codeword incomplete. Con il codebook della RFC, `www.example.com`
usa 89 bit di contenuto e occupa 12 byte. L'interprete esegue anche il
round-trip completo dell'alfabeto a 256 byte. La compilazione nativa su
macOS si arresta attualmente durante il lowering dell'array di lavoro a
dimensione fissa del decoder.

## Superficie API {#api-surface}

Usa `core.net.h3.qpack.encode_field_section` e `decode_field_section` per
sezioni stateless con `QpackHeaderField`. Per i valori `HeaderField` di
HTTP/2, `core.net.http3.qpack` espone `QpackEncoder` e `QpackDecoder`.
Ogni istanza possiede uno stato di sessione mutabile. Costruisci entrambi
con la capacità della tabella e il limite di stream bloccati concordati.

1. Chiama `encode` su un encoder mutabile. Accoda una sezione di campi e
   gli eventuali aggiornamenti dell'encoder stream in buffer di output
   separati.
2. Invia gli aggiornamenti ordinati a `feed_encoder_stream`. Una chiamata può
   fornire parte di un'istruzione. Chiama `decode` su un decoder mutabile
   con l'ID dello stream e la sezione di campi completa.
3. Su `DecodeOutput.Blocked`, conserva l'input e riprova sullo stesso
   stream dopo l'arrivo di ulteriori aggiornamenti. Se abbandoni lo stream,
   chiama `cancel_stream`. Il superamento del limite negoziato restituisce
   `BlockedStreamLimitExceeded`.
4. Invia i byte ottenuti da `take_decoder_stream` al metodo
   `feed_decoder_stream` del peer. Il feedback include conferme di lettura,
   incrementi del conteggio degli inserimenti e cancellazioni che rilasciano
   i riferimenti pendenti.

## Riferimenti {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
