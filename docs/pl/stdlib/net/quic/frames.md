---
sidebar_position: 2
title: Ramki QUIC (RFC 9000 §19)
description: Dokładny co do bajtu układ przewodowy i klasyfikacja każdego typu ramki QUIC w core.net.quic.frame.
locale: "pl"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/pl/docs/stdlib/net/quic/frames"
---

# Ramki QUIC — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Każdy pakiet QUIC przenosi sekwencję ramek. Warstwa ramek znajduje się w
`core.net.quic.frame` (`core/net/quic/frame.vr`) i udostępnia pojedynczy
typ sumaryczny `QuicFrame` z 24 wariantami. Liczba wariantów różni się od
liczby kodów typów RFC, ponieważ niektóre kody przewodowe współdzielą wariant
(`AckFrame` obejmuje `0x02`/`0x03`, `StreamFrame` obejmuje `0x08`–`0x0F`,
`Datagram` obejmuje `0x30`/`0x31`), podczas gdy niektóre pojęcia dzielą się
na osobne warianty (`MaxStreamsBidi` / `MaxStreamsUni`, `StreamsBlockedBidi` /
`StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). Ostatnim wariantem jest `Datagram`, pochodzący
z RFC 9221. Każda ramka jest serializowana jako:

```
Type (QUIC varint) || [pola specyficzne dla ramki]
```

Funkcje `encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` oraz
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` obsługują
serializację i parsowanie na poziomie przewodowym; błędy dekodowania zgłaszają
`FrameError` (`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` lub
`VarintFailure`).

## Katalog ramek {#frame-catalogue}

| Typ | Nazwa | Wymaga ACK | Sondujący | Moduł | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 kombinacji flag) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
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
| 0x1C | `CONNECTION_CLOSE` (transport) | — | — | §19.19 | [`connection_close_datagram_kat`](#references) |
| 0x1D | `CONNECTION_CLOSE` (aplikacja) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (bez długości / z długością) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

Kolumna „Wymaga ACK” określa, czy partner musi wysłać potwierdzenie ACK w
czasie `max_ack_delay`. Kolumna „Sondujący” oznacza ramki, które MOGĄ być
przesyłane ścieżką, która nie została jeszcze zweryfikowana (RFC 9000 §9.1).
`QuicFrame` udostępnia w `core/net/quic/frame.vr` trzy publiczne predykaty:
`is_ack_eliciting()`, `is_probing()` oraz `is_flow_controlled()` (`true`
wyłącznie dla `StreamFrame`).

## Kodowanie liczb całkowitych o zmiennej długości {#variable-length-integer-encoding}

Każde pole ramki oznaczone `(i)` w RFC 9000 to liczba varint QUIC (§16).
Dwa najstarsze bity pierwszego bajtu kodują łączną długość:

| Prefiks | Długość | Zakres wartości |
|:------:|:------:|-------------|
| `00` | 1 bajt | 0 ..= 63 |
| `01` | 2 bajty | 0 ..= 16,383 |
| `10` | 4 bajty | 0 ..= 2³⁰ − 1 |
| `11` | 8 bajtów | 0 ..= 2⁶² − 1 |

Prymityw ten znajduje się w `core.encoding.varint` jako `quic_encode`,
`quic_encode_into` i `quic_decode`. Wszystkie przykłady krok po kroku z RFC
9000 §A.1 są objęte testem [`varint_examples_errors_kat`](#references):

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

## Bajt typu ramki STREAM {#stream-frame-type-byte}

Ramka `STREAM` (§19.8) koduje trzy bity flag w samym bajcie typu:

```
Type = 0b00001OLF   gdzie
  O = bit OFF (obecne pole przesunięcia)
  L = bit LEN (obecne pole długości)
  F = bit FIN (ostatnia ramka w tym strumieniu)
```

`core.net.quic.frame.encode_frame` zawsze ustawia `L`, ustawia `O` wtedy i
tylko wtedy, gdy `offset > 0`, oraz ustawia `F` zgodnie z polem `fin` ramki.
Wynikowe wartości bajtu typu to:

| Typ | Warunek |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

Wartości `0x08`, `0x09`, `0x0C` i `0x0D` są poprawne na poziomie przewodowym
(wyzerowany bit `LEN` — długość wyliczana z otaczającego pakietu) i są
akceptowane przez `decode_frame`. `encode_frame` emituje wyłącznie formy z
ustawionym bitem `L`, dzięki czemu wiele ramek można łączyć (coalesce)
wewnątrz jednego pakietu.

W `core.net.quic.connection_sm.stream_assembler` funkcja
`assemble_stream_frames` (w parze z `AssemblyBudget.from_caps`) rozlicza
kompletną zakodowaną ramkę względem przestrzeni pakietu i okna przeciążenia.
Tylko nowo emitowane bajty aplikacji zużywają kredyt kontroli przepływu
połączenia. Zamknięty strumień może wyemitować pustą ramkę `FIN`, gdy jej
nagłówek się mieści, nawet przy zerowym kredycie danych. Nowe ramki
rozpoczynają się od kolejnego niewysłanego przesunięcia, a zwracany kursor
wybiera strumień następujący po ostatnim, który wyemitował ramkę.

## Układ ramki ACK {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← długość pierwszego zakresu
    ACK Range (..) ... ,       ← pary (gap, range_length)
    [ECN Counts (..)],         ← trzy liczby varint, gdy typ = 0x03
}
```

Zakresy są przechowywane w porządku malejącym według PN. Odstęp między
zakresem `i` a zakresem `i + 1` spełnia warunek
`prev.smallest = curr.largest + gap + 2` (§19.3.1). Końcówka `ECN Counts`
jest obecna wtedy i tylko wtedy, gdy Type = `0x03`, i przenosi trzy liczby
varint dla liczników ECT(0), ECT(1) oraz CE.

`AckRanges` (`core.net.quic.ack_ranges`) opakowuje `List<AckRange>` tak, aby
każde wywołanie `insert_pn` zachowywało rozłączne, ściśle malejące przedziały
z odstępem ≥ 2 (sprawdzane w czasie wykonania przez `is_valid()`, przy czym
kroki porządkowania parami, singletonów i łączenia sąsiednich przedziałów są
zweryfikowane formalnie przez `verum verify` w `v3_ackranges_theorem.vr`).

## CONNECTION_CLOSE {#connectionclose}

Dwa odrębne bajty typu kodują błędy warstwy transportowej względem błędów
warstwy aplikacji (§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Pole `frame_type` w wariantach transportowych identyfikuje ramkę źródłową,
która wywołała błąd (`0` = ogólny). Żaden z wariantów nie wymaga
potwierdzenia ACK (§13.2.1) — partner NIE MOŻE wysyłać ACK dla ramki
`CONNECTION_CLOSE`. `core.net.quic.error.TransportErrorCode` kataloguje
17 zarejestrowanych błędów transportowych (`0x00` do `0x10`) oraz
`CRYPTO_ERROR_BASE = 0x0100` używany do przekazywania alertów TLS.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

Dwa bajty typu rozróżniają datagramy bez pola długości i z prefiksem długości:

```
0x30: type | data (pochłania resztę pakietu)
0x31: type | length(i) | data
```

Formy z długością (`with_length: true`) należy użyć, gdy datagram nie jest
ostatnią ramką w pakiecie; forma bez długości jest lżejsza, ale musi być
ostatnia. Parametr transportowy `max_datagram_frame_size` (`0x20`) ogłasza
obsługę po stronie partnera.

## Odnośniki {#references}

Referencyjne pliki KAT oraz specyfikacji:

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
