---
sidebar_position: 2
title: "Frame HTTP/3 (RFC 9114 §7)"
description: "Layout wire esatto al byte di ogni tipo di frame HTTP/3 su flussi di richiesta, risposta e controllo."
locale: "it"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/it/docs/stdlib/net/http3/frames"
---

# Frame HTTP/3 — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Ogni frame HTTP/3 ha la struttura comune:

```
HTTP/3 Frame Format {
    Type (i),              ← varint QUIC
    Length (i),            ← varint QUIC: conteggio byte del payload
    Frame Payload (..),
}
```

I frame sono trasportati su:

- **Flusso di controllo** — flusso unidirezionale con prefisso del tipo di flusso `0x00`
  aperto una volta da ciascun peer; trasporta `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` e
  `MAX_PUSH_ID`.
- **Flussi di richiesta / risposta** — flussi QUIC bidirezionali avviati dal client
  (ID di flusso `4 × N`, fino a `2⁶² − 4`); trasportano `DATA`, `HEADERS` e
  (server → client) `PUSH_PROMISE`.
- **Flusso di push** — flusso unidirezionale avviato dal server con prefisso del tipo di flusso
  `0x01` seguito dal varint `push_id`; trasporta `HEADERS` e `DATA`.

Sia Type sia Length sono interi a lunghezza variabile QUIC (RFC 9000 §16). I tipi di frame
sconosciuti su flussi di richiesta o di controllo DEVONO essere ignorati (RFC 9114 §7.2.8).
I tipi di frame GREASE `0x1F × N + 0x21` della RFC 8701 esercitano questa disciplina.

## Catalogo dei frame {#frame-catalogue}

| Tipo | Nome | Controllo | Richiesta | Semantica |
|-----:|------|:---------:|:---------:|-----------|
| 0x00 | `DATA` | — | ✓ | Flusso di byte del corpo |
| 0x01 | `HEADERS` | — | ✓ | Sezione di campi codificata QPACK |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Rifiuta un push del server (`push_id` varint) |
| 0x04 | `SETTINGS` | ✓ | — | Lista di parametri in coppie varint `(id, value)` |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Annuncio di push del server (`push_id` + header) |
| 0x07 | `GOAWAY` | ✓ | — | Arresto controllato (`stream_id` o `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | Aumenta il budget di push (`max_push_id`) |
| qualsiasi | `ReservedFrame` | entrambi | entrambi | Pass-through; ignorato secondo RFC 9114 §7.2.8 |

In `core.net.h3.frame`, `encode_frame(&H3Frame, &mut List<Byte>)` e
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>` serializzano
e analizzano il tipo somma `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`). Gli errori di decodifica emergono come `H3FrameError`
(`Truncated`, `VarintFailure` o `InvalidValue(Text)`).

## Corpo del frame SETTINGS (§7.2.4) {#settings-frame-body-7-2-4}

```
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

Identificatori registrati (`core.net.h3.frame` e `core.net.h3.settings`):

| ID | Nome | Predefinito | RFC |
|---:|------|------------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Non specificato | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (disattivo) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (disattivo) | RFC 9297 |

`H3Settings.defaults()` omette l'identificatore `0x06`. Per annunciare un limite
finito alla dimensione massima della sezione di campi non compressa, chiama `with_field_section_limit(n)`.
Lo zero viene codificato esplicitamente. I valori superiori a `2⁶² − 1` (`QUIC_VARINT_MAX`) restituiscono
`H3Error.SettingOutOfRange` perché non possono rientrare in un intero a lunghezza variabile
QUIC. `field_section_limit()` restituisce `Maybe.None` quando il peer ha omesso
l'impostazione e `Maybe.Some(n)` quando ha fornito un valore. Gli identificatori sconosciuti
sono conservati in `H3Settings.extras`.
Vedi [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

`SETTINGS` esatto al byte con `qpack_max_table_capacity=4`,
`max_field_section_size=8`:

```
[0x04]        ← tipo SETTINGS
[0x04]        ← lunghezza = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Vedi [`frame_encode_kat`](#references) e
[`settings_codepoints`](#references).

## Legittimità dei frame (§7.2) {#frame-legality-7-2}

| Frame | Su controllo | Su richiesta | Su push |
|-------|:------------:|:------------:|:-------:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | solo il primo | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (server → client) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

Il tipo `H3Frame` espone due metodi predicato:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Un frame illegale sul flusso sbagliato produce
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` (e un frame `SETTINGS`
duplicato produce `H3Error.SettingsRepeat`); entrambi mappano al codice applicativo
wire `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`).

## Stabilimento della connessione {#connection-establishment}

Ciascun peer apre il proprio flusso di controllo scrivendo il prefisso del tipo di flusso (varint
`0x00` per il controllo), seguito immediatamente da un frame `SETTINGS`:

```
[0x00]                                ← tipo flusso di controllo (varint)
[0x04] [len] [voci settings...]       ← frame SETTINGS
[ulteriori frame di controllo...]
```

Altri tipi di flusso unidirezionali (`UniStreamType`, codificati/decodificati da
`encode_stream_type` e `decode_stream_type`):

- **Flusso di push** — tipo `0x01` (seguito dal varint `push_id`, avviato dal server)
- **Flusso encoder QPACK** — tipo `0x02`
- **Flusso decoder QPACK** — tipo `0x03`

Ogni endpoint emette i propri flussi unidirezionali di controllo, encoder e decoder.
Vedi [QPACK](./qpack).

## Flusso di server push {#server-push-flow}

Il client consente il push annunciando `MAX_PUSH_ID`; il server invia un
`PUSH_PROMISE` su un flusso di richiesta referenziando un `push_id` della risorsa inviata in push,
quindi apre un flusso unidirezionale di push che trasporta gli header e il corpo della risposta.

Layout wire di `PUSH_PROMISE`:

```
[0x05]                          ← tipo
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← sezione di campi QPACK
```

Controllo di flusso:

- `CANCEL_PUSH(push_id)` — una delle due parti rifiuta un push pendente.
- `MAX_PUSH_ID(id)` — il client aumenta la quota di push concessa al server.

Vedi [server push](./server-push).

## GOAWAY {#goaway}

Segnale di arresto controllato sul flusso di controllo. Il payload è un singolo
varint:

- **Dal server:** l'ultimo `stream_id` di richiesta avviata dal client che il server
  elaborerà.
- **Dal client:** l'ultimo `push_id` che il client accetterà.

Ulteriori flussi oltre quell'identificatore vengono rifiutati con
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`).

## Riferimenti {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
