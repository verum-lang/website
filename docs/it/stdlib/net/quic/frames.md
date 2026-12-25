---
sidebar_position: 2
title: Frame QUIC (RFC 9000 §19)
description: Layout wire esatto al byte e classificazione di ogni tipo di frame QUIC in core.net.quic.frame.
locale: "it"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/it/docs/stdlib/net/quic/frames"
---

# Frame QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Ogni pacchetto QUIC trasporta una sequenza di frame. Il livello dei frame
risiede in `core.net.quic.frame` (`core/net/quic/frame.vr`) ed espone un
singolo tipo somma `QuicFrame` con 24 varianti. Il numero di varianti
differisce dal numero di codici di tipo RFC perché alcuni codici wire
condividono una variante (`AckFrame` copre `0x02`/`0x03`, `StreamFrame`
copre `0x08`–`0x0F`, `Datagram` copre `0x30`/`0x31`), mentre alcuni concetti
si dividono su più varianti (`MaxStreamsBidi` / `MaxStreamsUni`,
`StreamsBlockedBidi` / `StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). L'ultima variante è `Datagram`, dalla RFC
9221. Ogni frame è serializzato come:

```
Type (varint QUIC) || [campi specifici del frame]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` e
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` gestiscono
la serializzazione e il parsing su wire; gli errori di decodifica segnalano
`FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` o
`VarintFailure`).

## Catalogo dei frame {#frame-catalogue}

| Tipo | Nome | Ack-eliciting | Probing | Modulo | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 combinazioni di flag) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
| 0x10 | `MAX_DATA` | ✓ | — | §19.9 | [`flow_control_frames_kat`](#references) |
| 0x11 | `MAX_STREAM_DATA` | ✓ | — | §19.10 | [`flow_control_frames_kat`](#references) |
| 0x12/13 | `MAX_STREAMS` (bidi/uni) | ✓ | — | §19.11 | [`flow_control_frames_kat`](#references) |
| 0x14 | `DATA_BLOCKED` | ✓ | — | §19.12 | [`flow_control_frames_kat`](#references) |
| 0x15 | `STREAM_DATA_BLOCKED` | ✓ | — | §19.13 | [`flow_control_frames_kat`](#references) |
| 0x16/17 | `STREAMS_BLOCKED` (bidi/uni) | ✓ | — | §19.14 | [`flow_control_frames_kat`](#references) |
| 0x18 | `NEW_CONNECTION_ID` | ✓ | ✓ | §19.15 | [`new_retire_cid_frame_kat`](#references) |
| 0x19 | `RETIRE_CONNECTION_ID` | ✓ | — | §19.16 | [`new_retire_cid_frame_kat`](#references) |
| 0x1A | `PATH_CHALLENGE` | ✓ | ✓ | §19.17 | [`misc_frames_kat`](#references) |
| 0x1B | `PATH_RESPONSE` | ✓ | ✓ | §19.18 | [`misc_frames_kat`](#references) |
| 0x1C | `CONNECTION_CLOSE` (trasporto) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (app) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (no-len / with-len) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

La colonna «Ack-eliciting» stabilisce se il peer debba inviare un ACK entro
`max_ack_delay`. «Probing» contrassegna i frame che POSSONO viaggiare su un
percorso non ancora validato (RFC 9000 §9.1). `QuicFrame` espone tre
predicati pubblici in `core/net/quic/frame.vr`: `is_ack_eliciting()`,
`is_probing()` e `is_flow_controlled()` (`true` solo per `StreamFrame`).

## Codifica di interi a lunghezza variabile {#variable-length-integer-encoding}

Ogni campo del frame contrassegnato con `(i)` nella RFC 9000 è un varint
QUIC (§16). I 2 bit più significativi del primo byte codificano la
lunghezza totale:

| Prefisso | Lunghezza | Intervallo di valori |
|:--------:|:---------:|----------------------|
| `00` | 1 byte | 0 ..= 63 |
| `01` | 2 byte | 0 ..= 16,383 |
| `10` | 4 byte | 0 ..= 2³⁰ − 1 |
| `11` | 8 byte | 0 ..= 2⁶² − 1 |

La primitiva risiede in `core.encoding.varint` come `quic_encode`,
`quic_encode_into` e `quic_decode`. Tutti gli esempi svolti della RFC 9000
§A.1 sono coperti in [`varint_examples_errors_kat`](#references):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

// RFC 9000 §A.1: 0x25 → 37
let b1: List<Byte> = [0x25_u8];
let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
assert(v1 == 37_u64);

// 0x7b 0xbd → 15_293
let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
assert(v2 == 15_293_u64);

// 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c → 151_288_809_941_952_652
let b8: List<Byte> = [
    0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
    0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
];
let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
assert(v8 == 151_288_809_941_952_652_u64);
```

## Byte di tipo del frame STREAM {#stream-frame-type-byte}

`STREAM` (§19.8) codifica tre bit di flag direttamente nel byte di tipo:

```
Type = 0b00001OLF   dove
  O = bit OFF (campo offset presente)
  L = bit LEN (campo length presente)
  F = bit FIN (frame finale su questo stream)
```

`core.net.quic.frame.encode_frame` imposta sempre `L`, imposta `O` se e solo
se `offset > 0` e imposta `F` in base al campo `fin` del frame. I valori
risultanti del byte di tipo sono:

| Tipo | Condizione |
|:----:|------------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

I valori `0x08`, `0x09`, `0x0C` e `0x0D` sono validi su wire (bit `LEN`
azzerato — lunghezza derivata dal pacchetto contenitore) e sono accettati da
`decode_frame`. `encode_frame` emette solo le forme con `L` impostato in
modo che più frame possano essere coalesciti in un unico pacchetto.

In `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(abbinato a `AssemblyBudget.from_caps`) contabilizza il frame codificato
completo rispetto allo spazio del pacchetto e alla finestra di congestione.
Solo i nuovi byte applicativi emessi consumano credito di controllo di flusso
della connessione. Uno stream chiuso può emettere un `FIN` vuoto quando il
suo header rientra nello spazio disponibile, anche con credito dati nullo. I
nuovi frame iniziano dal successivo offset non ancora inviato e il cursore
restituito seleziona lo stream successivo all'ultimo che ha emesso un frame.

## Layout del frame ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← lunghezza del primo intervallo
    ACK Range (..) ... ,       ← coppie (gap, range_length)
    [ECN Counts (..)],         ← tre varint quando type = 0x03
}
```

Gli intervalli sono memorizzati in ordine decrescente di PN. Il divario tra
l'intervallo `i` e l'intervallo `i + 1` soddisfa
`prev.smallest = curr.largest + gap + 2` (§19.3.1). Il trailer `ECN Counts`
è presente se e solo se Type = `0x03` e trasporta tre varint per i contatori
ECT(0), ECT(1) e CE.

`AckRanges` (`core.net.quic.ack_ranges`) incapsula `List<AckRange>` in modo
che ogni chiamata `insert_pn` preservi intervalli disgiunti e strettamente
decrescenti con gap ≥ 2 (verificati a runtime tramite `is_valid()`, con i
passaggi di ordinamento a coppie, singleton e coalescenza degli adiacenti
verificati formalmente da `verum verify` in `v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Due byte di tipo distinti codificano gli errori a livello di trasporto
rispetto a quelli a livello applicativo (§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Il campo `frame_type` nelle varianti di trasporto identifica il frame
sorgente che ha causato l'errore (`0` = generico). Nessuna delle due
varianti è ack-eliciting (§13.2.1) — il peer NON DEVE inviare un ACK per un
`CONNECTION_CLOSE`. `core.net.quic.error.TransportErrorCode` cataloga i 17
errori di trasporto registrati (da `0x00` a `0x10`) più
`CRYPTO_ERROR_BASE = 0x0100` usato per l'inoltro degli Alert TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Due byte di tipo distinguono i datagrammi privi di lunghezza da quelli con
prefisso di lunghezza:

```
0x30: type | data (consuma il resto del pacchetto)
0x31: type | length(i) | data
```

Usa la forma con lunghezza (`with_length: true`) quando il datagramma non è
l'ultimo frame del pacchetto; la forma senza lunghezza è più leggera ma
deve essere terminale. `max_datagram_frame_size` (parametro di trasporto
`0x20`) annuncia il supporto del peer.

## Riferimenti {#references}

File KAT e specifiche di riferimento:

- `vcs/specs/L2-standard/net/quic/ack_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/ack_frame_large_values_kat.vr`
- `vcs/specs/L2-standard/net/quic/crypto_stream_frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/quic/stream_frame_large_varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/flow_control_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/misc_frames_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_retire_cid_frame_kat.vr`
- `vcs/specs/L2-standard/net/quic/connection_close_datagram_kat.vr`
- `vcs/specs/L2-standard/net/quic/new_token_datagram_surface.vr`
- `vcs/specs/L2-standard/net/quic/varint_kat.vr`
- `vcs/specs/L2-standard/net/quic/varint_examples_errors_kat.vr`
- `vcs/specs/L2-standard/net/quic/frame_type_codepoints.vr`
