---
sidebar_position: 2
title: Frame HTTP/3 (RFC 9114 §7)
description: Layout su filo di ogni tipo di frame HTTP/3, regole di legalità dei flussi, identificatori SETTINGS, prefissi dei flussi unidirezionali e semantica di GOAWAY.
status: partial
status_detail: "I codec dei frame HTTP/3 e gli helper dei tipi di flusso sono implementati in core.net.h3.{frame, settings} e dispongono di copertura parziale di conformità nell'interprete in core-tests/net/h3/frame, core-tests/net/h3/settings e core-tests/net/h3; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/it/docs/stdlib/net/http3/frames"
---

# Frame HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Ogni frame HTTP/3 condivide il formato su filo di RFC 9114 §7.1:

```text
HTTP/3 Frame Format {
    Type (i),              // intero a lunghezza variabile QUIC
    Length (i),            // intero a lunghezza variabile QUIC: lunghezza in byte del payload
    Frame Payload (..),
}
```

I frame viaggiano su tre categorie di flussi QUIC:

- **Flusso di controllo** — flusso unidirezionale con prefisso del tipo di flusso `0x00`, aperto una volta per peer; trasporta `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` e `MAX_PUSH_ID`.
- **Flussi di richiesta / risposta** — flussi bidirezionali avviati dal client (ID `4 * N`); trasportano `DATA`, `HEADERS` e (dal server al client) `PUSH_PROMISE`.
- **Flussi di push** — flussi unidirezionali avviati dal server con prefisso del tipo di flusso `0x01` seguito da `push_id`; trasportano `HEADERS` e `DATA`.

I tipi di frame sconosciuti sui flussi di richiesta o di controllo vengono
preservati come `H3Frame.ReservedFrame` e ignorati secondo RFC 9114 §7.2.8
(inclusi i tipi GREASE `0x1F * N + 0x21`).

## Avvio rapido {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Anteponi 0x00 a un flusso di controllo seguito da un frame SETTINGS.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Decodifica il prefisso del flusso unidirezionale e poi il frame SETTINGS.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Catalogo dei frame {#frame-catalogue}

| Tipo | Nome | Controllo | Richiesta | Semantica |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Sì | Flusso di byte del corpo |
| `0x01` | `HEADERS` | — | Sì | Sezione di campi codificata QPACK |
| `0x03` | `CANCEL_PUSH` | Sì | — | Rifiuta un server push (`push_id` varint) |
| `0x04` | `SETTINGS` | Sì | — | Lista di parametri di coppie varint `(id, value)` |
| `0x05` | `PUSH_PROMISE` | — | Sì | Annuncio di server push (`push_id` + header) |
| `0x07` | `GOAWAY` | Sì | — | Arresto graduale (`stream_id` o `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Sì | — | Innalza il tetto degli ID di server push |
| altro | `ReservedFrame` | Sì | Sì | Estensione ignorata o frame GREASE (RFC 9114 §7.2.8) |

`core.net.h3.frame` fornisce `encode_frame(&H3Frame, &mut List<Byte>)` e
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` su `H3Frame`
(`DataFrame`, `HeadersFrame`, `CancelPushFrame`, `SettingsFrame`,
`PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`, `ReservedFrame`). Gli
errori di decodifica segnalano `H3FrameError` (`Truncated`, `VarintFailure` o
`InvalidValue(Text)`).

## Frame `SETTINGS` (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identificatori registrati in `core.net.h3.frame` (i primi tre sono riesportati da `core.net.h3`):

| ID | Costante | Predefinito | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Non specificato | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (disattivato) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (disattivato) | RFC 9297 |

`H3Settings.defaults()` omette `0x06`. Chiama `with_field_section_limit(n)` per
annunciare un limite finito alla dimensione degli header non compressi (incluso
`0`); valori superiori a `2⁶² − 1` restituiscono `H3Error.SettingOutOfRange`.
`field_section_limit()` restituisce `Maybe.None` se omesso e `Maybe.Some(n)` se
fornito. Gli identificatori sconosciuti vengono preservati all'interno di
`H3Settings` (il suo campo `extras` è privato) e possono essere ispezionati
tramite `H3Settings.to_entries(&self)`.

Esempio di frame `SETTINGS` con `qpack_max_table_capacity = 4` e
`max_field_section_size = 8`:

```text
[0x04]        // tipo SETTINGS
[0x04]        // lunghezza = 4 byte
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Legalità dei flussi (§7.2) {#stream-legality-7-2}

| Frame | Flusso di controllo | Flusso di richiesta | Flusso di push |
| --- | :---: | :---: | :---: |
| `DATA` | No | Sì | Sì |
| `HEADERS` | No | Sì | Sì |
| `CANCEL_PUSH` | Sì | No | No |
| `SETTINGS` | Solo primo frame | No | No |
| `PUSH_PROMISE` | No | Sì (dal server al client) | No |
| `GOAWAY` | Sì | No | No |
| `MAX_PUSH_ID` | Sì | No | No |
| `ReservedFrame` | Sì | Sì | Sì |

`H3Frame` espone `is_control_stream_legal(&self) -> Bool` e
`is_request_stream_legal(&self) -> Bool`. I frame fuori posto producono
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }`, e i frame `SETTINGS`
duplicati producono `H3Error.SettingsRepeat`; entrambi mappano al codice wire
`H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Prefissi dei flussi unidirezionali (§6.2) {#unidirectional-stream-prefixes-6-2}

Ciascun peer apre il proprio flusso di controllo con il prefisso varint `0x00`
seguito immediatamente da `SETTINGS`:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // frame SETTINGS
[frame di controllo successivi...]
```

`UniStreamType` (`encode_stream_type` / `decode_stream_type` in
`core.net.h3.frame`) copre:

- `0x00` — Flusso di controllo (`STREAM_TYPE_CONTROL`)
- `0x01` — Flusso di push (`STREAM_TYPE_PUSH`, seguito dal varint `push_id`)
- `0x02` — Flusso codificatore QPACK
- `0x03` — Flusso decodificatore QPACK

## `GOAWAY` (`0x07`) {#goaway-0x07}

Segnale di arresto graduale sul flusso di controllo che trasporta un varint:

- **Dal server al client**: l'ultimo `stream_id` di richiesta avviata dal client che il server elaborerà.
- **Dal client al server**: l'ultimo `push_id` che il client accetterà.

I flussi oltre tale soglia vengono rifiutati con `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Vedi anche {#see-also}

- [Panoramica di `core.net.h3`](/it/docs/stdlib/net/http3/) — mappa dei moduli e stato di conformità.
- [QPACK](/it/docs/stdlib/net/http3/qpack) — codifica della sezione dei campi dentro `HEADERS` e `PUSH_PROMISE`.
- [Server push](/it/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` e `CANCEL_PUSH`.
