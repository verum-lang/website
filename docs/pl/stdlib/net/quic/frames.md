---
sidebar_position: 2
title: "Ramki QUIC (RFC 9000 §19)"
description: "Dokładny co do bajtu układ przewodowy i klasyfikacja każdego typu ramki QUIC w core.net.quic.frame."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges oraz core.net.quic.connection_sm.stream_assembler mają częściowe pokrycie testami zgodności w interpreterze obok zbiorczego zestawu core-tests/net/quic; pokrycie pełnego kodeka ładunku oraz parytet natywnego AOT pozostają śledzone osobno."
locale: "pl"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/pl/docs/stdlib/net/quic/frames"
---

# Ramki QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Każdy pakiet QUIC przenosi sekwencję ramek. Kodek ramek znajduje się w `core.net.quic.frame` i udostępnia pojedynczy typ sumaryczny `QuicFrame` z 24 wariantami. Liczba wariantów różni się od liczby kodów typów RFC, ponieważ kilka kodów przewodowych współdzieli jeden wariant (`AckFrame` obejmuje `0x02`/`0x03`, `StreamFrame` obejmuje `0x08`–`0x0F`, `Datagram` obejmuje `0x30`/`0x31`), podczas gdy pojęcia kierunkowe rozdzielają się na osobne warianty (`MaxStreamsBidi`/`MaxStreamsUni`, `StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

Każda ramka jest serializowana jako:

```text
Type (QUIC varint) || [frame-specific fields]
```

Serializacją i parsowaniem zajmują się funkcje `encode_frame(&QuicFrame, &mut List<Byte>) -> Int`, `decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` oraz `decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>`. Błędy dekodowania zwracają `FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` lub `VarintFailure`).

## Szybki start {#quick-start}

Zakoduj i zdekoduj w obie strony ramkę `MAX_DATA` z RFC 9000 w czystym Verum:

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

## Katalog ramek {#frame-catalogue}

| Typ | Nazwa | Wymaga ACK | Sondująca | Specyfikacja |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Tak | RFC 9000 §19.1 |
| `0x01` | `PING` | Tak | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Tak | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Tak | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Tak | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Tak | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 kombinacji flag) | Tak | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Tak | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Tak | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Tak | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Tak | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Tak | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Tak | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Tak | Tak | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Tak | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Tak | Tak | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Tak | Tak | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (transport) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (aplikacja) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Tak | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (bez długości / z długością) | Tak | — | RFC 9221 |

`QuicFrame` udostępnia trzy predykaty: `is_ack_eliciting()` (wymusza obowiązek wysłania ACK przez partnera w ramach `max_ack_delay`), `is_probing()` (zezwala na transmisję po niezweryfikowanych ścieżkach zgodnie z RFC 9000 §9.1) oraz `is_flow_controlled()` (`true` wyłącznie dla `StreamFrame`).

## Kodowanie liczb całkowitych o zmiennej długości {#variable-length-integer-encoding}

Każde pole ramki oznaczone `(i)` w RFC 9000 jest liczbą całkowitą o zmiennej długości QUIC (§16). Dwa najstarsze bity pierwszego bajtu wybierają zakodowaną szerokość w bajtach:

| Prefiks | Długość | Zakres wartości |
| :---: | :---: | --- |
| `00` | 1 bajt | `0 ..= 63` |
| `01` | 2 bajty | `0 ..= 16,383` |
| `10` | 4 bajty | `0 ..= 2³⁰ − 1` |
| `11` | 8 bajtów | `0 ..= 2⁶² − 1` |

Kodek znajduje się w `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`):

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

## Bajt typu ramki `STREAM` {#stream-frame-type-byte}

`STREAM` (§19.8) pakuje trzy bity flag w młodsze bity bajtu typu:

```text
Type = 0b00001OLF where
  O = OFF bit (offset field present)
  L = LEN bit (length field present)
  F = FIN bit (final frame on this stream)
```

`encode_frame` zawsze ustawia `L` (aby ramki można było bezpiecznie łączyć w jednym pakiecie), ustawia `O` wtedy i tylko wtedy, gdy `offset > 0`, oraz ustawia `F` zgodnie z `fin`:

| Typ | Warunek |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

Postaci przewodowe `0x08`, `0x09`, `0x0C` oraz `0x0D` (`LEN` wyzerowany — ramka sięga końca pakietu) są akceptowane przez `decode_frame`.

W `core.net.quic.connection_sm.stream_assembler` funkcja `assemble_stream_frames` (w parze z `AssemblyBudget.from_caps`) obciąża pełnym zakodowanym rozmiarem ramki pojemność pakietu i okno przeciążenia, natomiast kredyt sterowania przepływem połączenia obciąża wyłącznie nowo wyemitowanymi bajtami aplikacji. Zamknięty strumień może wyemitować pustą ramkę `FIN`, gdy zmieści się jej nagłówek, nawet przy zerowym kredycie danych.

## Układ ramki `ACK` {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // długość pierwszego zakresu
    ACK Range (..) ... ,       // pary (gap, range_length)
    [ECN Counts (..)],         // trzy varinty, gdy Type == 0x03
}
```

Zakresy są uporządkowane malejąco według numeru pakietu przy zależności `prev.smallest = curr.largest + gap + 2` (§19.3.1). `AckRanges` (`core.net.quic.ack_ranges`) utrzymuje rozłączne, ściśle malejące przedziały z przerwą ≥ 2 w każdym wywołaniu `insert_pn` (sprawdzane przez `is_valid()`).

## `CONNECTION_CLOSE` {#connectionclose}

Dwa osobne bajty typu odróżniają zamknięcia na poziomie transportu i aplikacji (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Żaden z wariantów nie wymaga ACK (§13.2.1). `core.net.quic.error.TransportErrorCode` definiuje 17 zarejestrowanych transportowych kodów błędów (`0x00` do `0x10`) oraz `CRYPTO_ERROR_BASE = 0x0100` do przekazywania alertów TLS.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (konsumuje resztę pakietu)
0x31: type || length(i) || data    (jawna długość, bezpieczne do łączenia)
```

Obsługa po stronie partnera jest ogłaszana poprzez parametr transportowy `max_datagram_frame_size` (`0x20`).

## Zobacz też {#see-also}

- [Przegląd `core.net.quic`](/pl/docs/stdlib/net/quic/) — mapa modułów i status zgodności.
- [Pakiety QUIC](/pl/docs/stdlib/net/quic/packets) — jak zakodowane ramki są opakowywane i chronione.
- [Odzyskiwanie QUIC](/pl/docs/stdlib/net/quic/recovery) — `AckRanges` i obsługa detekcji utraty pakietów dla ramek wymagających ACK.
