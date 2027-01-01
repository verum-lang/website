---
sidebar_position: 3
title: "QUIC paketleri (RFC 9000 §17)"
description: "Uzun başlıklı ve kısa başlıklı paket düzenleri, Sürüm Müzakeresi, Retry, paket numarası kodlama ve korumalı oluşturma/alma ardışık düzeni."
status: partial
status_detail: "Paket başlığı kodekleri, birleştirme ve TX/RX/Retry ardışık düzenleri core-tests/net/quic/packet ve core-tests/net/quic/connection_sm/{tx, rx, coalesce, retry} genelinde kısmi yorumlayıcı uyumluluk kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "40f566b52b8d963b"
slug: "/tr/docs/stdlib/net/quic/packets"
---

# QUIC paketleri — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Düz metin paket kodeği `core.net.quic.packet` içinde yer alır ve `parse_long`,
`parse_short`, `encode_packet_number_len` ile `decode_packet_number` yanında
`Packet` toplam türünü (`Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { .. }`) sunar (`LongHeader`, `LongBody`, `LongPacket`,
`ShortHeader` ve `Packet.VersionNegotiation` üzerindeki tüm alanlar
`core.net.quic.packet` modülüne özeldir). AEAD mühürleme ve başlık
korumasını birleştiren korumalı TX, RX, birleştirme ve Retry ardışık
düzenleri `core.net.quic.connection_sm.{tx, rx, coalesce, retry}` içinde
yer alır.

## Hızlı başlangıç {#quick-start}

```verum
mount core.net.quic.version.{is_supported, is_greased};
mount core.net.quic.packet.{
    Packet, parse_long, encode_packet_number_len, decode_packet_number,
};

fn main() {
    // QUIC v1 desteğini ve RFC 8701 greased sürüm algılamasını denetle.
    assert(is_supported(0x00000001_u32));
    assert(is_greased(0x0A1A2A3A_u32));

    // largest_acked = 0x0001_0000 verildiğinde 0x0001_0005 paket numarasını kısalt.
    let (truncated, pn_bytes) = encode_packet_number_len(65541_u64, Maybe.Some(65536_u64));
    let recovered = decode_packet_number(65536_u64, truncated, (pn_bytes as UInt32) * 8_u32);
    assert_eq(recovered, 65541_u64);

    // Düz metin bir Initial paketinin kodunu çöz (1 baytlık PN, 4 baytlık DCID, boş SCID/belirteç).
    let raw: [Byte; 17] = [
        0xC0_u8,
        0x00_u8, 0x00_u8, 0x00_u8, 0x01_u8,
        0x04_u8, 0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8,
        0x00_u8, 0x00_u8, 0x04_u8, 0x02_u8,
        0x01_u8, 0x02_u8, 0x03_u8,
    ];
    let packet = parse_long(&raw[..]).unwrap();
    assert(packet is Packet.Long(_));
    print(f"quic packet decode ok: pn={recovered}\n");
}
```

## Uzun başlıklı paketler (§17.2) {#long-header-packets-17-2}

```text
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    // form(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+--------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+--------------------+
| [Initial only]     |
|   Token Length (i) |
|   Token (..)       |
+--------------------+
| Length (i)         |  // PN bytes + payload + 16-byte AEAD tag
| Packet Number (1..4) |
| Payload (..)       |
+--------------------+
```

Uzun tür bitleri `TT`, `LongPacketType` seçimini yapar:

| Tür bitleri | Alt tür | İlk bayt (HP sonrası) |
| :---: | --- | --- |
| `00` | `Initial` | `0xC0 \| (pn_len - 1)` |
| `01` | `ZeroRtt` | `0xD0 \| (pn_len - 1)` |
| `10` | `Handshake` | `0xE0 \| (pn_len - 1)` |
| `11` | `Retry` | `0xF0` (paket numarası yok) |

RFC 9000 §17.2 uyarınca, ayrılmış bitler `RR` başlık koruması kaldırıldıktan
sonra `0` olmalıdır (sıfır olmayan bitlerde `TransportErrorCode.PROTOCOL_VIOLATION`;
HP sonrası ayrılmış bit ve sabit bit doğrulaması henüz `packet.vr` / `rx.vr`
içinde otomatik olarak zorlanmamaktadır).

### Initial, Handshake ve 0-RTT (§17.2.2–§17.2.4) {#initial-handshake-and-0-rtt-17-2-2-17-2-4}

Initial paketleri erken `CRYPTO` ve `ACK` çerçeveleriyle birlikte isteğe
bağlı bir Retry veya `NEW_TOKEN` belirteci taşır. 4 baytlık DCID ile boş
belirteçli bir Initial paketi için örnek düz metin yerleşimi:

```text
0xC0                                       // first byte, pn_len = 1
0x00 0x00 0x00 0x01                        // VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   // 4-byte DCID
0x00                                       // empty SCID
0x00                                       // empty token length
0x04                                       // Length = 4 (1 PN + 3 payload)
0x02                                       // packet_number = 2
0x01 0x02 0x03                             // payload
```

Handshake ve 0-RTT paketleri Token alanları olmadan aynı başlık yerleşimini
kullanır; yalnızca tür bitlerinde ve şifreleme anahtarlarında farklılık
gösterir.

### Retry (§17.2.5) {#retry-17-2-5}

Bir QUIC v1 Retry paketi sunucunun seçtiği kaynak CID'yi, opak bir Retry
belirtecini ve RFC 9001 §5.8 sabit anahtarı ile tek kullanımlık sayısı
(`core.net.quic.crypto.retry`) üzerinden hesaplanan 16 baytlık bir
`AEAD_AES_128_GCM` bütünlük etiketini taşır:

```text
0xF0..0xFF                                 // first byte, type = 11 (Retry)
0x00 0x00 0x00 0x01                        // VERSION_1
[DCID length + DCID]
[SCID length + SCID]
[Retry Token (variable)]
[Integrity Tag (16 bytes)]
```

Sunucuda `core.net.quic.connection_sm.retry.build_server_retry` ve istemcide
`accept_retry` kullanın; `accept_retry` etiketi doğrular ve sunucunun Retry
SCID'sinden taze Initial anahtarları türetir
([RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)).

### Sürüm Müzakeresi (§17.2.1) {#version-negotiation-17-2-1}

`Version == 0x00000000` (`VERSION_NEGOTIATION`) olduğunda `parse_long`,
4 baytlık desteklenen sürümlerin bir listesini içeren bir Sürüm Müzakeresi
paketinin kodunu çözer. `core.net.quic.version`; `VERSION_1` (`0x00000001`),
`VERSION_2` (`0x6B3343CF`, RFC 9369) ve `VERSION_NEGOTIATION` (`0x00000000`)
sabitlerini tanımlar. `is_supported(v)`, `VERSION_1` sürümünü kabul eder;
`is_greased(v)`, `0x?A?A?A?A` biçimindeki RFC 8701 greased değerleriyle
eşleşir.

## Kısa başlıklı paketler (§17.3) {#short-header-packets-17-3}

1-RTT paketleri iletim üzerinden DCID uzunluğunu çıkarır (yerel CID
uzunluğundan bilinir):

```text
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    // form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bytes)      |
| Packet Number (1..4 bytes)            |
| Payload (..)                          |
```

- Bit 7 (`form`) = `0`; Bit 6 (`fixed`) = `1` (GREASE biti müzakere edilmedikçe gereklidir).
- Bit 5 (`spin`) = RFC 9000 §17.4 gecikme döndürme (spin) biti.
- Bitler 4–3 (`reserved`) = HP sonrasında `0` olmalıdır.
- Bit 2 (`key_phase`) = her RFC 9001 §6 anahtar döndürmesinde değişir.
- Bitler 1–0 (`pn_len - 1`) = 1, 2, 3 veya 4 PN baytı.

Başlık koruması, ilk baytın alt 5 bitini ve PN baytlarını maskeleyerek
`form`, `fixed` ve `spin` bitlerini gözlemlenebilir bırakır.

## Paket numarası kodlama (§17.1) {#packet-number-encoding-17-1}

Paket numaraları iletimde 1–4 bayta kesilmiş 62 bitlik tamsayılardır.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`
en kısa belirsiz olmayan kodlamayı seçer:

```text
range_of_interest = 2 * (pn - largest_acked)
pn_nbits = floor(log2(range_of_interest)) + 1   // RFC 9000 §A.2
pn_len   = (pn_nbits + 7) / 8
```

`decode_packet_number(largest_pn, truncated_pn, pn_nbits)`, RFC 9000 §A.3
uyarınca tam paket numarasını kurtarır.

## Korumalı TX, birleştirme ve RX ardışık düzenleri {#protected-tx-coalescing-and-rx-pipelines}

```text
frames: List<QuicFrame>
  -> encode_frame for each
  -> build plaintext header (first byte, version, CIDs, [token], length, PN)
  -> AEAD seal(key, nonce = iv XOR pn, aad = header, payload)
  -> apply header-protection mask from sample = wire[pn_offset + 4 .. pn_offset + 20]
  -> wire datagram
```

- **TX (`core.net.quic.connection_sm.tx`)**: `LongPacketInput.new` ve `ShortPacketInput.new`, CID'leri, çerçeveleri ve yönlü `QuicSpaceKeys` değerlerini ödünç alır, ardından `build_long_packet` veya `build_short_packet` işlevine geçirir. Kısa yükler (1 baytlık PN artı 1 baytlık `PING` gibi), elle `PADDING` eklemeye gerek kalmadan 16 baytlık başlık koruma örneğinin mevcut olması için `encode_frames` tarafından otomatik olarak en az `4 - pn_len` bayta doldurulur. `>= 2⁶²` paket numaraları `TxError.InvalidPacketNumber` ile başarısız olur; `LongPacketType.Retry` geçirmek `TxError.InvalidLongPacketType` döndürür.
- **Birleştirme (`core.net.quic.connection_sm.coalesce`)**: `CoalescedPacket.{initial, zero_rtt, handshake, one_rtt}` girdilerini `CoalescePlan.new(version, dcid, scid, packets, pad_to)` içine geçirin ve `assemble(&plan)` çağırın. En fazla bir kısa başlıklı paket görünebilir ve yalnızca en sonda olmalıdır (`CoalesceError.MultipleShortHeaders` / `CoalesceError.ShortHeaderNotLast`). `pad_to`, son paketin kimliği doğrulanmış yükünün içine `PADDING` ekleyerek `MAX_PLPMTU` değerine kadar en az datagram uzunluğunu ayarlar (sıfır olmayan `pad_to` ile boş bir plan `CoalesceError.InvalidDatagramSize` döndürür).
- **RX (`core.net.quic.connection_sm.rx`)**: `parse_long_packet` ve `parse_short_packet`, `Result<InboundPacket, RxError>` döndürür. `InboundPacket.consumed()` tüm varyantlar genelinde tüketilen iletim baytlarını bildirir; `InboundLongPacket` ve `InboundShortPacket` `packet_number()` ve `payload()` yöntemlerini açığa çıkarır. Etiket doğrulama hataları `RxError.AeadFailure` döndürür.

## Ayrıca bkz. {#see-also}

- [`core.net.quic` genel bakışı](/tr/docs/stdlib/net/quic/) — modül haritası ve uyumluluk durumu.
- [QUIC çerçeveleri](/tr/docs/stdlib/net/quic/frames) — yük çerçevesi kodlaması.
- [QUIC kriptografisi](/tr/docs/stdlib/net/quic/crypto) — AEAD anahtarları, başlık koruması ve Retry etiketi.
