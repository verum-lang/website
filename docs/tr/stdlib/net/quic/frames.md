---
sidebar_position: 2
title: "QUIC çerçeveleri (RFC 9000 §19)"
description: "core.net.quic.frame içindeki her QUIC çerçeve türünün bayt düzeyinde tel düzeni ve sınıflandırması."
locale: "tr"
canonicalId: "stdlib/net/quic/frames"
canonicalSha256: "52b2e5475d33ba7b"
slug: "/tr/docs/stdlib/net/quic/frames"
---

# QUIC çerçeveleri — RFC 9000 §19 {#quic-frames-rfc-9000-19}

Her QUIC paketi bir çerçeve dizisi taşır. Çerçeve katmanı
`core.net.quic.frame` (`core/net/quic/frame.vr`) içinde yer alır ve 24
varyantlı tek bir `QuicFrame` toplam türü sunar. Varyant sayısı, RFC tür
kodlarının sayısından farklıdır çünkü bazı tel kodları aynı varyantı
paylaşırken (`AckFrame` `0x02`/`0x03` kodlarını, `StreamFrame` `0x08`–`0x0F`
aralığını, `Datagram` `0x30`/`0x31` kodlarını kapsar) bazı kavramlar
varyantlara ayrılmıştır (`MaxStreamsBidi` / `MaxStreamsUni`,
`StreamsBlockedBidi` / `StreamsBlockedUni`, `ConnectionCloseTransport` /
`ConnectionCloseApplication`). Son varyant RFC 9221'den gelen `Datagram`'dır.
Her çerçeve şu şekilde serileştirilir:

```
Type (QUIC varint) || [çerçeveye özgü alanlar]
```

`encode_frame(&QuicFrame, &mut List<Byte>) -> Int`,
`decode_frame(&[Byte], Int) -> Result<(QuicFrame, Int), FrameError>` ve
`decode_all_frames(&[Byte]) -> Result<List<QuicFrame>, FrameError>` tel
serileştirmesini ve ayrıştırmasını yönetir; kod çözme hataları `FrameError`
(`Truncated`, `InvalidType(UInt64)`, `InvalidValue(Text)` veya
`VarintFailure`) bildirir.

## Çerçeve kataloğu {#frame-catalogue}

| Tür | Ad | ACK tetikleyici | Yoklama | Modül | KAT |
|-----:|------|:---:|:---:|--------|-----|
| 0x00 | `PADDING` | — | ✓ | §19.1 | [`misc_frames_kat`](#references) |
| 0x01 | `PING` | ✓ | — | §19.2 | [`misc_frames_kat`](#references) |
| 0x02/03 | `ACK` / `ACK_ECN` | — | — | §19.3 | [`ack_frame_encode_kat`](#references), [`ack_frame_large_values_kat`](#references) |
| 0x04 | `RESET_STREAM` | ✓ | — | §19.4 | [`misc_frames_kat`](#references) |
| 0x05 | `STOP_SENDING` | ✓ | — | §19.5 | [`misc_frames_kat`](#references) |
| 0x06 | `CRYPTO` | ✓ | — | §19.6 | [`crypto_stream_frame_encode_kat`](#references) |
| 0x07 | `NEW_TOKEN` | ✓ | — | §19.7 | [`misc_frames_kat`](#references), [`new_token_datagram_surface`](#references) |
| 0x08–0x0F | `STREAM` (8 bayrak birleşimi) | ✓ | — | §19.8 | [`crypto_stream_frame_encode_kat`](#references), [`stream_frame_large_varint_kat`](#references) |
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
| 0x1D | `CONNECTION_CLOSE` (app) | — | — | §19.20 | [`connection_close_datagram_kat`](#references) |
| 0x1E | `HANDSHAKE_DONE` | ✓ | — | §19.21 | [`misc_frames_kat`](#references) |
| 0x30/31 | `DATAGRAM` (uzunluksuz / uzunluklu) | ✓ | — | RFC 9221 | [`connection_close_datagram_kat`](#references) |

"ACK tetikleyici" sütunu, karşı tarafın `max_ack_delay` içinde bir ACK
göndermesi gerekip gerekmediğini belirler. "Yoklama", henüz doğrulanmamış
bir yolda seyahat EDEBİLECEK çerçeveleri işaretler (RFC 9000 §9.1).
`QuicFrame`, `core/net/quic/frame.vr` içinde üç genel yüklem sunar:
`is_ack_eliciting()`, `is_probing()` ve `is_flow_controlled()` (yalnızca
`StreamFrame` için `true`).

## Değişken uzunluklu tamsayı kodlaması {#variable-length-integer-encoding}

RFC 9000 içinde `(i)` ile etiketlenen her çerçeve alanı bir QUIC varint'idir
(§16). İlk baytın en yüksek 2 biti toplam uzunluğu kodlar:

| Ön ek | Uzunluk | Değer aralığı |
|:------:|:------:|-------------|
| `00` | 1 bayt | 0 ..= 63 |
| `01` | 2 bayt | 0 ..= 16,383 |
| `10` | 4 bayt | 0 ..= 2³⁰ − 1 |
| `11` | 8 bayt | 0 ..= 2⁶² − 1 |

Bu ilkel, `core.encoding.varint` içinde `quic_encode`, `quic_encode_into`
ve `quic_decode` olarak bulunur. RFC 9000 §A.1'deki tüm işlenmiş örnekler
[`varint_examples_errors_kat`](#references) içinde kapsanır:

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

## STREAM çerçevesi tür baytı {#stream-frame-type-byte}

`STREAM` (§19.8), tür baytının kendi içinde üç bayrak biti kodlar:

```
Type = 0b00001OLF   burada
  O = OFF biti (offset alanı mevcut)
  L = LEN biti (length alanı mevcut)
  F = FIN biti (bu akıştaki son çerçeve)
```

`core.net.quic.frame.encode_frame` her zaman `L` bitini ayarlar, yalnızca
`offset > 0` ise `O` bitini ayarlar ve çerçevenin `fin` alanına göre `F`
bitini ayarlar. Ortaya çıkan tür baytı değerleri şunlardır:

| Tür | Koşul |
|:----:|-----------|
| 0x0A | offset = 0, fin = false |
| 0x0B | offset = 0, fin = true |
| 0x0E | offset > 0, fin = false |
| 0x0F | offset > 0, fin = true |

`0x08`, `0x09`, `0x0C` ve `0x0D` değerleri tel üzerinde geçerlidir (`LEN` biti
sıfırdır — uzunluk kapsayan paketten türetilir) ve `decode_frame` tarafından
kabul edilir. `encode_frame`, tek bir paket içinde birden çok çerçevenin
birleştirilebilmesi için yalnızca `L` ayarlı biçimleri üretir.

`core.net.quic.connection_sm.stream_assembler` içinde
`assemble_stream_frames` (`AssemblyBudget.from_caps` ile eşleştirilmiş olarak),
eksiksiz kodlanmış çerçeveyi paket alanına ve tıkanıklık penceresine karşı
hesaplar. Yalnızca yeni üretilen uygulama baytları bağlantı akış denetimi
kredisini tüketir. Kapatılmış bir akış, başlığı sığdığında sıfır veri
kredisiyle bile boş bir `FIN` üretebilir. Yeni çerçeveler bir sonraki
gönderilmemiş konumdan başlar ve döndürülen imleç, çerçeve üreten son
akıştan sonraki akışı seçer.

## ACK çerçevesi düzeni {#ack-frame-layout}

```
ACK Frame {
    Type (i) = 0x02..0x03,
    Largest Acknowledged (i),
    ACK Delay (i),
    ACK Range Count (i),
    First ACK Range (i),       ← ilk aralığın uzunluğu
    ACK Range (..) ... ,       ← (gap, range_length) çiftleri
    [ECN Counts (..)],         ← tür = 0x03 olduğunda üç varint
}
```

Aralıklar azalan PN sırasıyla saklanır. `i` aralığı ile `i + 1` aralığı
arasındaki boşluk `prev.smallest = curr.largest + gap + 2` koşulunu sağlar
(§19.3.1). `ECN Counts` son eki yalnızca Type = `0x03` olduğunda bulunur ve
ECT(0), ECT(1) ve CE sayaçları için üç varint taşır.

`AckRanges` (`core.net.quic.ack_ranges`), `List<AckRange>` yapısını sarmalar;
böylece her `insert_pn` çağrısı örtüşmeyen, kesin olarak azalan ve boşluğu ≥ 2
olan aralıkları korur (çalışma zamanında `is_valid()` ile denetlenir; ikili
sıralama, tekil aralık ve bitişik birleştirme adımları
`v3_ackranges_theorem.vr` içinde `verum verify` ile biçimsel olarak
doğrulanmıştır).

## CONNECTION_CLOSE {#connectionclose}

İki ayrı tür baytı, aktarım düzeyindeki ve uygulama düzeyindeki hataları
kodlar (§19.19 / §19.20):

```
Transport (0x1C):   type(i) | error_code(i) | frame_type(i) | reason_len(i) | reason_bytes
Application (0x1D): type(i) | error_code(i) | reason_len(i) | reason_bytes
```

Aktarım varyantlarındaki `frame_type` alanı, hatayı tetikleyen kaynak
çerçeveyi tanımlar (`0` = genel). İki varyantın da hiçbiri ACK tetikleyici
değildir (§13.2.1) — karşı taraf bir `CONNECTION_CLOSE` çerçevesini ACK ile
onaylamamalıdır (MUST NOT). `core.net.quic.error.TransportErrorCode`, kayıtlı
17 aktarım hatasını (`0x00` ila `0x10`) ve TLS Uyarı (Alert) aktarımı için
kullanılan `CRYPTO_ERROR_BASE = 0x0100` sabitini listeler.

## DATAGRAM (RFC 9221) {#datagram-rfc-9221}

İki tür baytı, uzunluksuz ve uzunluk ön ekli datagramları ayırt eder:

```
0x30: type | data (paketin geri kalanını tüketir)
0x31: type | length(i) | data
```

Datagram paketteki son çerçeve değilse uzunluklu biçimi (`with_length: true`)
kullanın; uzunluksuz biçim daha hafiftir ancak son çerçeve olmalıdır.
`max_datagram_frame_size` (aktarım parametresi `0x20`) karşı taraf desteğini
ilan eder.

## Kaynaklar {#references}

Kaynak KAT ve belirtim dosyaları:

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
