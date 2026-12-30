---
sidebar_position: 2
title: Frame QUIC (RFC 9000 §19)
description: "Layout wire esatto al byte e classificazione di ogni tipo di frame QUIC in core.net.quic.frame."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges e core.net.quic.connection_sm.stream_assembler dispongono di copertura parziale di conformità nell'interprete accanto alla suite ombrello core-tests/net/quic; il codec completo del payload e la parità AOT nativa restano tracciati separatamente."
locale: "it"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/it/docs/stdlib/net/quic/frames"
---

# Frame QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Ogni pacchetto QUIC trasporta una sequenza di frame. Il codec dei frame risiede
in `core.net.quic.frame` ed espone un unico tipo somma `QuicFrame` con 24
varianti. Il numero di varianti differisce dal numero di codici di tipo RFC
perché diversi codici wire condividono una variante (`AckFrame` copre
`0x02`/`0x03`, `StreamFrame` copre `0x08`–`0x0F`, `Datagram` copre
`0x30`/`0x31`), mentre i concetti direzionali si suddividono in varianti
distinte (`MaxStreamsBidi`/`MaxStreamsUni`,
`StreamsBlockedBidi`/`StreamsBlockedUni`,
`ConnectionCloseTransport`/`ConnectionCloseApplication`).

Ogni frame è serializzato come:

```text
Type (varint QUIC) || [campi specifici del frame]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` e
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` gestiscono
serializzazione e parsing. I fallimenti di decodifica restituiscono `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` o `VarintFailure`).

## Avvio rapido {#quick-start}

Codifica e decodifica un frame `MAX_DATA` RFC 9000 in un round-trip in puro Verum:

```verum
mount core.net.quic.frame.{QuicFrame, encode_frame, decode_frame};

fn main() {
    let f = QuicFrame.MaxData(1_048_576_u64);
    let mut wire: List<Byte> = [];
    encode_frame(&f, &mut wire);
    let (decoded, next_pos) = decode_frame(wire.as_slice(), 0).unwrap();
    assert_eq(next_pos, wire.len());
    match decoded {
        QuicFrame.MaxData(limit) => assert_eq(limit, 1_048_576_u64),
        _ => panic("expected MaxData frame"),
    }
    print(f"quic frame ok: {wire.len()} bytes\n");
}
```

## Catalogo dei frame {#frame-catalogue}

| Tipo | Nome | Ack-eliciting | Probing | Specifica |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Sì | RFC 9000 §19.1 |
| `0x01` | `PING` | Sì | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Sì | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Sì | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Sì | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Sì | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 combinazioni di flag) | Sì | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Sì | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Sì | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Sì | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Sì | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Sì | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Sì | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Sì | Sì | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Sì | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Sì | Sì | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Sì | Sì | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (trasporto) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (applicazione) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Sì | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (senza len / con len) | Sì | — | RFC 9221 |

`QuicFrame` espone tre predicati: `is_ack_eliciting()` (impone al peer
l'obbligo di ACK entro `max_ack_delay`), `is_probing()` (consente la
trasmissione su percorsi non convalidati secondo la RFC 9000 §9.1) e
`is_flow_controlled()` (`true` solo per `StreamFrame`).

## Codifica degli interi a lunghezza variabile {#variable-length-integer-encoding}

Ogni campo di frame contrassegnato con `(i)` nella RFC 9000 è un intero a
lunghezza variabile QUIC (§16). I due bit più significativi del primo byte
selezionano l'ampiezza codificata in byte:

| Prefisso | Lunghezza | Intervallo di valori |
| :---: | :---: | --- |
| `00` | 1 byte | `0 ..= 63` |
| `01` | 2 byte | `0 ..= 16,383` |
| `10` | 4 byte | `0 ..= 2³⁰ − 1` |
| `11` | 8 byte | `0 ..= 2⁶² − 1` |

Il codec risiede in `core.encoding.varint` (`quic_encode`, `quic_encode_into`,
`quic_decode`):

```verum
mount core.collections.List;
mount core.encoding.varint.{quic_decode};

fn decode_rfc9000_varints() {
    // RFC 9000 §A.1: 0x25 -> 37
    let b1: List<Byte> = [0x25_u8];
    let (v1, _) = quic_decode(b1.as_slice(), 0).unwrap();
    assert_eq(v1, 37_u64);

    // 0x7b 0xbd -> 15_293
    let b2: List<Byte> = [0x7B_u8, 0xBD_u8];
    let (v2, _) = quic_decode(b2.as_slice(), 0).unwrap();
    assert_eq(v2, 15_293_u64);

    // 0xc2 0x19 0x7c 0x5e 0xff 0x14 0xe8 0x8c -> 151_288_809_941_952_652
    let b8: List<Byte> = [
        0xC2_u8, 0x19_u8, 0x7C_u8, 0x5E_u8,
        0xFF_u8, 0x14_u8, 0xE8_u8, 0x8C_u8,
    ];
    let (v8, _) = quic_decode(b8.as_slice(), 0).unwrap();
    assert_eq(v8, 151_288_809_941_952_652_u64);
}
```

## Byte di tipo del frame `STREAM` {#stream-frame-type-byte}

`STREAM` (§19.8) impacchetta tre bit di flag nei bit bassi del byte di tipo:

```text
Type = 0b00001OLF dove
  O = bit OFF (campo offset presente)
  L = bit LEN (campo length presente)
  F = bit FIN (frame finale su questo stream)
```

`encode_frame` imposta sempre `L` (affinché i frame possano essere coalescenti
in sicurezza in un unico pacchetto), imposta `O` se e solo se `offset > 0`, e
imposta `F` in base a `fin`:

| Tipo | Condizione |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Le forme wire `0x08`, `0x09`, `0x0C` e `0x0D` (`LEN` azzerato — il frame si
estende fino alla fine del pacchetto) sono accettate da `decode_frame`.

In `core.net.quic.connection_sm.stream_assembler`, `assemble_stream_frames`
(abbinato a `AssemblyBudget.from_caps`) addebita l'intera dimensione codificata
del frame sulla capacità del pacchetto e sulla finestra di congestione, mentre
addebita soltanto i nuovi byte applicativi emessi sul credito del controllo di
flusso della connessione. Uno stream chiuso può emettere un frame `FIN` vuoto
quando la sua intestazione rientra nella capacità, anche con credito dati pari
a zero.

## Layout del frame `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // lunghezza del primo intervallo
    ACK Range (..) ... ,       // coppie (gap, range_length)
    [ECN Counts (..)],         // tre varint quando Type == 0x03
}
```

Gli intervalli sono ordinati in senso decrescente rispetto al numero di
pacchetto con `prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges`
(`core.net.quic.ack_ranges`) mantiene intervalli disgiunti e strettamente
decrescenti con gap ≥ 2 attraverso ogni chiamata a `insert_pn` (verificato
tramite `is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Due byte di tipo distinti distinguono le chiusure a livello di trasporto da
quelle a livello applicativo (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Nessuna delle due varianti è ack-eliciting (§13.2.1).
`core.net.quic.error.TransportErrorCode` definisce i 17 codici di errore di
trasporto registrati (da `0x00` a `0x10`) più `CRYPTO_ERROR_BASE = 0x0100` per
inoltrare gli alert TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (consuma il resto del pacchetto)
0x31: type || length(i) || data    (lunghezza esplicita, sicuro da coalescere)
```

Il supporto del peer è annunciato tramite il parametro di trasporto
`max_datagram_frame_size` (`0x20`).

## Voci correlate {#see-also}

- [Panoramica `core.net.quic`](/it/docs/stdlib/net/quic/) — mappa dei moduli e stato di conformità.
- [Pacchetti QUIC](/it/docs/stdlib/net/quic/packets) — come i frame codificati vengono incapsulati e protetti.
- [Recupero QUIC](/it/docs/stdlib/net/quic/recovery) — `AckRanges` e gestione del rilevamento delle perdite per i frame ack-eliciting.
