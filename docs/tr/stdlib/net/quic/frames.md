---
sidebar_position: 2
title: "QUIC çerçeveleri (RFC 9000 §19)"
description: "core.net.quic.frame içindeki her QUIC çerçeve türünün bayt düzeyinde tel düzeni ve sınıflandırması."
status: partial
status_detail: "core.net.quic.frame, core.net.quic.ack_ranges ve core.net.quic.connection_sm.stream_assembler, şemsiye core-tests/net/quic paketinin yanı sıra kısmi yorumlayıcı uyumluluk kapsamına sahiptir; tam yük kodeği ve yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "0572cceb6dfc0607"
slug: "/tr/docs/stdlib/net/quic/frames"
---

# QUIC çerçeveleri — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Her QUIC paketi bir çerçeve dizisi taşır. Çerçeve kodeği `core.net.quic.frame`
içinde yer alır ve 24 varyantlı tek bir `QuicFrame` toplam türü sunar. Varyant
sayısı, RFC tür kodlarının sayısından farklıdır çünkü birkaç tel kodu aynı
varyantı paylaşırken (`AckFrame` `0x02`/`0x03` kodlarını, `StreamFrame`
`0x08`–`0x0F` aralığını, `Datagram` `0x30`/`0x31` kodlarını kapsar) yönlü
kavramlar ayrı varyantlara ayrılmıştır (`MaxStreamsBidi`/`MaxStreamsUni`,
`StreamsBlockedBidi`/`StreamsBlockedUni`, `ConnectionCloseTransport`/`ConnectionCloseApplication`).

Her çerçeve şu şekilde serileştirilir:

```text
Type (QUIC varint) || [çerçeveye özgü alanlar]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` ve
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>`
serileştirme ve ayrıştırmayı yürütür. Çözme hataları `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` veya `VarintFailure`)
döndürür.

## Hızlı başlangıç {#quick-start}

Saf Verum içinde bir RFC 9000 `MAX_DATA` çerçevesini gidiş-dönüş olarak kodlayın ve çözün:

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

## Çerçeve kataloğu {#frame-catalogue}

| Tür | Ad | ACK tetikleyici | Yoklama (Probing) | Belirtim |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `PADDING` | — | Evet | RFC 9000 §19.1 |
| `0x01` | `PING` | Evet | — | RFC 9000 §19.2 |
| `0x02`/`0x03` | `ACK` / `ACK_ECN` | — | — | RFC 9000 §19.3 |
| `0x04` | `RESET_STREAM` | Evet | — | RFC 9000 §19.4 |
| `0x05` | `STOP_SENDING` | Evet | — | RFC 9000 §19.5 |
| `0x06` | `CRYPTO` | Evet | — | RFC 9000 §19.6 |
| `0x07` | `NEW_TOKEN` | Evet | — | RFC 9000 §19.7 |
| `0x08`–`0x0F` | `STREAM` (8 bayrak birleşimi) | Evet | — | RFC 9000 §19.8 |
| `0x10` | `MAX_DATA` | Evet | — | RFC 9000 §19.9 |
| `0x11` | `MAX_STREAM_DATA` | Evet | — | RFC 9000 §19.10 |
| `0x12`/`0x13` | `MAX_STREAMS` (bidi/uni) | Evet | — | RFC 9000 §19.11 |
| `0x14` | `DATA_BLOCKED` | Evet | — | RFC 9000 §19.12 |
| `0x15` | `STREAM_DATA_BLOCKED` | Evet | — | RFC 9000 §19.13 |
| `0x16`/`0x17` | `STREAMS_BLOCKED` (bidi/uni) | Evet | — | RFC 9000 §19.14 |
| `0x18` | `NEW_CONNECTION_ID` | Evet | Evet | RFC 9000 §19.15 |
| `0x19` | `RETIRE_CONNECTION_ID` | Evet | — | RFC 9000 §19.16 |
| `0x1A` | `PATH_CHALLENGE` | Evet | Evet | RFC 9000 §19.17 |
| `0x1B` | `PATH_RESPONSE` | Evet | Evet | RFC 9000 §19.18 |
| `0x1C` | `CONNECTION_CLOSE` (taşıma) | — | — | RFC 9000 §19.19 |
| `0x1D` | `CONNECTION_CLOSE` (uygulama) | — | — | RFC 9000 §19.19 |
| `0x1E` | `HANDSHAKE_DONE` | Evet | — | RFC 9000 §19.20 |
| `0x30`/`0x31` | `DATAGRAM` (uzunluksuz / uzunluklu) | Evet | — | RFC 9221 |

`QuicFrame` üç yüklem sunar: `is_ack_eliciting()` (`max_ack_delay` içinde eş
ACK yükümlülüğünü tetikler), `is_probing()` (RFC 9000 §9.1 uyarınca
doğrulanmamış yollarda iletime izin verir) ve `is_flow_controlled()` (yalnızca
`StreamFrame` için `true`).

## Değişken uzunluklu tamsayı kodlaması {#variable-length-integer-encoding}

RFC 9000'de `(i)` ile işaretlenen her çerçeve alanı bir QUIC değişken
uzunluklu tamsayısıdır (§16). İlk baytın en üst iki biti kodlanmış bayt
genişliğini seçer:

| Ön ek | Uzunluk | Değer aralığı |
| :---: | :---: | --- |
| `00` | 1 bayt | `0 ..= 63` |
| `01` | 2 bayt | `0 ..= 16,383` |
| `10` | 4 bayt | `0 ..= 2³⁰ − 1` |
| `11` | 8 bayt | `0 ..= 2⁶² − 1` |

Kodek `core.encoding.varint` (`quic_encode`, `quic_encode_into`, `quic_decode`)
içinde yer alır:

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

## `STREAM` çerçeve türü baytı {#stream-frame-type-byte}

`STREAM` (§19.8) tür baytının alt bitlerine üç bayrak biti paketler:

```text
Type = 0b00001OLF burada
  O = OFF biti (offset alanı mevcut)
  L = LEN biti (length alanı mevcut)
  F = FIN biti (bu akıştaki son çerçeve)
```

`encode_frame` her zaman `L` bitini ayarlar (böylece çerçeveler tek bir
pakette güvenle birleştirilebilir), `O` bitini yalnızca `offset > 0`
olduğunda ayarlar ve `F` bitini `fin` değerine göre ayarlar:

| Tür | Koşul |
| :---: | --- |
| `0x0A` | `offset == 0`, `fin == false` |
| `0x0B` | `offset == 0`, `fin == true` |
| `0x0E` | `offset > 0`, `fin == false` |
| `0x0F` | `offset > 0`, `fin == true` |

`0x08`, `0x09`, `0x0C` ve `0x0D` tel biçimleri (`LEN` temiz — çerçeve paket
sonuna kadar uzanır) `decode_frame` tarafından kabul edilir.

`core.net.quic.connection_sm.stream_assembler` içinde `assemble_stream_frames`
(`AssemblyBudget.from_caps` ile eşleştirilmiş), tam kodlanmış çerçeve
boyutunu paket kapasitesine ve tıkanıklık penceresine mahsup ederken
bağlantı akış denetimi kredisine yalnızca yeni yayılan uygulama baytlarını
mahsup eder. Kapalı bir akış, sıfır veri kredisiyle bile başlığı sığdığında
boş bir `FIN` çerçevesi yayabilir.

## `ACK` çerçeve düzeni {#ack-frame-layout}

```text
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       // ilk aralığın uzunluğu
    ACK Range (..) ... ,       // (gap, range_length) çiftleri
    [ECN Counts (..)],         // Type == 0x03 olduğunda üç varint
}
```

Aralıklar `prev.smallest = curr.largest + gap + 2` (§19.3.1) ile azalan
paket numarası sırasına göre dizilir. `AckRanges` (`core.net.quic.ack_ranges`),
her `insert_pn` çağrısı boyunca boşluğu ≥ 2 olan örtüşmeyen, kesinlikle
azalan aralıkları korur (`is_valid()` aracılığıyla denetlenir).

## `CONNECTION_CLOSE` {#connectionclose}

İki ayrı tür baytı taşıma düzeyinde ve uygulama düzeyinde kapatmaları
ayırır (RFC 9000 §19.19):

```text
Transport (0x1C):   type(i) || error_code(i) || frame_type(i) || reason_len(i) || reason_bytes
Application (0x1D): type(i) || error_code(i) || reason_len(i) || reason_bytes
```

Her iki varyant da ACK tetikleyici değildir (§13.2.1).
`core.net.quic.error.TransportErrorCode`, TLS uyarılarını aktarmak için
`CRYPTO_ERROR_BASE = 0x0100` ile birlikte 17 kayıtlı taşıma hata kodunu
(`0x00` ile `0x10` arası) tanımlar.

## `DATAGRAM` (RFC 9221) {#datagram-rfc-9221}

```text
0x30: type || data                 (paketin kalanını tüketir)
0x31: type || length(i) || data    (açık uzunluk, birleştirmesi güvenli)
```

Eş desteği `max_datagram_frame_size` taşıma parametresi (`0x20`) aracılığıyla
duyurulur.

## Ayrıca bkz. {#see-also}

- [`core.net.quic` genel bakışı](/tr/docs/stdlib/net/quic/) — modül haritası ve uyumluluk durumu.
- [QUIC paketleri](/tr/docs/stdlib/net/quic/packets) — kodlanmış çerçevelerin nasıl sarıldığı ve korunduğu.
- [QUIC kurtarma](/tr/docs/stdlib/net/quic/recovery) — `AckRanges` ve ACK tetikleyici çerçevelerin kayıp algılama işlemesi.
