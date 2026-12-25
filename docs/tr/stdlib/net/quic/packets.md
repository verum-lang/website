---
sidebar_position: 3
title: "QUIC paketleri (RFC 9000 §17)"
description: "Uzun başlıklı ve kısa başlıklı paket düzenleri, Sürüm Müzakeresi, Retry ve ayrıştırma/oluşturma ardışık düzeni."
locale: "tr"
canonicalId: "stdlib/net/quic/packets"
canonicalSha256: "edebf42889a2bdb9"
slug: "/tr/docs/stdlib/net/quic/packets"
---

# QUIC paketleri — RFC 9000 §17 {#quic-packets-rfc-9000-17}

Düz metin paket katmanı `core.net.quic.packet`'tir. Üç varyantlı bir
`Packet` toplam türü (`Long(LongPacket)`, `Short(ShortHeader)`,
`VersionNegotiation { dcid, scid, versions }`) ile birlikte düz metin başlık
ve paket numarası kodeklerini (`parse_long`, `parse_short`,
`encode_packet_number_len`, `decode_packet_number`) sunar. AEAD mühürleme ve
başlık korumasını birleştiren korumalı oluşturma, alma, birleştirme ve Retry
ardışık düzenleri `core.net.quic.connection_sm.{tx, rx, coalesce, retry}`
içinde yer alır.

## Uzun başlıklı paketler (§17.2) {#long-header-packets-17-2}

```
+-+-+-+-+-+-+-+-+
|1|1|T T|R R|P P|    ← ilk bayt: long(1) | fixed(1) | type(2) | reserved(2) | pn_len-1(2)
+-+-+-+-+-+-+-+-+
|     Version (32)   |
+-------------------+
| DCID Length (8)    |
| DCID (0..160)      |
| SCID Length (8)    |
| SCID (0..160)      |
+-------------------+
| [Yalnızca Initial] |
|   Token Length (i) |
|   Token (..)       |
+-------------------+
| Length (i)         |  ← PN baytları + yük + 16 baytlık AEAD etiketini kapsar
| Packet Number (1..4) |
| Payload (..)       |
+-------------------+
```

Uzun tür bitleri `TT`, alt türü seçer (`LongPacketType`):

| Tür bitleri | Alt tür | İlk bayt (HP sonrası) |
|:---------:|---------|----------------------|
| `00` | Initial | `0xC0 \| pn_len−1` |
| `01` | 0-RTT | `0xD0 \| pn_len−1` |
| `10` | Handshake | `0xE0 \| pn_len−1` |
| `11` | Retry | `0xF0` (PN yok) |

Ayrılmış `RR` bitleri, başlık koruması kaldırıldıktan sonra 0 OLMALIDIR
(MUST); ayarlıysa alıcı bağlantıyı `TransportErrorCode.PROTOCOL_VIOLATION` ile
kapatmak ZORUNDADIR (MUST).

### Initial paketi (§17.2.2) {#initial-packet-17-2-2}

Initial paketleri, el sıkışmanın ilk `CRYPTO` çerçevesini (`ClientHello` /
`ServerHello`) ve ACK'ları taşır. Token alanı bir sunucu Retry belirtecini
(Retry sonrası) veya bir `NEW_TOKEN` belirtecini (sürdürülen bağlantılarda)
yansıtır; aksi halde boştur.

Boş belirteçli asgari DCID'li bir Initial için tel düzeni:

```
0xC0                                       ← ilk bayt, pn_len=1
0x00 0x00 0x00 0x01                        ← VERSION_1
0x04 0xAA 0xBB 0xCC 0xDD                   ← 4 baytlık DCID
0x00                                       ← boş SCID
0x00                                       ← boş belirteç uzunluğu
0x04                                       ← Length = 4 (1 pn + 3 yük)
0x02                                       ← packet_number = 2
0x01 0x02 0x03                             ← yük
```

[`initial_handshake_parse_kat`](#references), tam olarak bu düzeni, ayrıca
4 baytlık belirteç (`"tokn"`) varyantını ve kesilmiş belirteç reddini
çalıştırır.

### Handshake ve 0-RTT (§17.2.3 / §17.2.4) {#handshake-and-0-rtt-17-2-3-17-2-4}

Token alanları dışında Initial ile özdeştir; yalnızca tür bitleri değişir.
Handshake paketleri, `handshake_secret` üzerinden türetilen el sıkışma
aşaması AEAD anahtarlarıyla şifrelenir; 0-RTT ise oturum sürdürme sırasında
türetilen erken veri (early-data) anahtarlarını kullanır.

### Retry (§17.2.5) {#retry-17-2-5}

Bir QUIC v1 Retry paketi, sunucunun seçtiği kaynak bağlantı kimliğini, bir
belirteci ve 16 baytlık bir bütünlük etiketini taşır. Hedef kimlik,
istemcinin Initial paketindeki kaynak kimliğini yansıtır.

```
0xF0–0xFF                                  ← ilk bayt, type=11 (Retry)
0x00 0x00 0x00 0x01                        ← VERSION_1
[DCID uzunluğu + DCID]
[SCID uzunluğu + SCID]
[Retry Token (değişken)]
[Integrity Tag (sabit 16 bayt)]
```

Etiket, RFC 9001 §5.8 sabit anahtarı ve nonce değeriyle `AEAD_AES_128_GCM`
kullanır (`core.net.quic.crypto.retry`):

```
RETRY_INTEGRITY_KEY_V1   = 0xbe0c690b9f66575a1d766b54e368c84e
RETRY_INTEGRITY_NONCE_V1 = 0x461599d35d632bf2239825bb
```

AAD, uzunluk ön ekli özgün hedef kimlik ve ardından Retry'ın etiketten önceki
alınan her baytıdır. Bir sunucu Retry'ı oluşturmak için sürümü, özgün hedef
kimliği, istemci kaynak kimliğini, sunucu Retry kaynak kimliğini ve
belirteci `core.net.quic.connection_sm.retry` içindeki `build_server_retry`
işlevine iletin. İstemci tarafında `accept_retry`, bütünlük etiketini
doğrular ve HKDF girdi anahtarlama malzemesi olarak sunucunun Retry kaynak
kimliğini kullanarak bir sonraki Initial paket koruma anahtarlarını türetir.
[RFC 9001 §5.2](https://www.rfc-editor.org/rfc/rfc9001#section-5.2)

### Sürüm Müzakeresi (§17.2.1) {#version-negotiation-17-2-1}

Özel ilk bayt biçimi — Version alanı = `0x00000000` (`VERSION_NEGOTIATION`),
tür bitlerinden bağımsız olarak Sürüm Müzakeresi (VN) dalını seçer. Gövde,
desteklenen 4 baytlık sürümlerden oluşan bir listedir:

```
[ilk bayt: herhangi biri]
0x00 0x00 0x00 0x00                        ← version = 0 → VN işaretçisi
[DCID uzunluğu + DCID]
[SCID uzunluğu + SCID]
[Supported Versions: her biri 4 bayt, N ≥ 1]
```

`parse_long`, `version == 0` gözlemlediğinde VN ayrıştırmasına yönlendirir.
`core.net.quic.version`, `VERSION_1` (`0x00000001`), `VERSION_2`
(`0x6B3343CF`, RFC 9369) ve `VERSION_NEGOTIATION` (`0x00000000`) sabitlerini
tanımlar. `is_supported(v)` şu anda `VERSION_1`'i kabul eder; `VERSION_2`
Sürüm Müzakeresi ayrıştırması için tanımlanmıştır. `is_greased(v)`,
`0x?A?A?A?A` ile eşleşen RFC 8701 grease sürümlerini tanır (her baytın düşük
yarım baytı `0xA`'dır — örn. `0xAABAAAAA`). Bkz.
[`version_greased_predicate`](#references) ve [`retry_vn_parse_kat`](#references).

## Kısa başlıklı paketler (§17.3) {#short-header-packets-17-3}

1-RTT paketleri, DCID uzunluğunun *tel üzerinde bulunmadığı* kompakt bir
başlık kullanır — alıcı bunu CID verme bağlamından bilir.

```
+-+-+-+-+-+-+-+-+
|0|1|S|R R|K|P P|    ← form(0) | fixed(1) | spin | reserved(2) | key_phase | pn_len-1(2)
+-+-+-+-+-+-+-+-+
| Destination CID (dcid_len bayt)       |
| Packet Number (1..4 bayt)             |
| Payload (..)                          |
```

Bit anlamları:

- **Bit 7 (form)** = kısa başlık için 0.
- **Bit 6 (fixed)** = 1; GREASE müzakeresi olmadan 0 olarak alınırsa alıcı
  `TransportErrorCode.PROTOCOL_VIOLATION` ile kapatmak ZORUNDADIR (MUST).
- **Bit 5 (spin)** — RFC 9000 §17.4 gecikme dönüş (latency-spin) biti; isteğe
  bağlı pasif RTT sinyali.
- **Bitler 4-3 (reserved)** — HP sonrasında 0 OLMALIDIR (MUST).
- **Bit 2 (key phase)** — RFC 9001 §6 anahtar güncellemesi sinyali (her
  döndürmede tersine çevrilir).
- **Bitler 1-0 (pn_len-1)** — `00`→1B, `01`→2B, `10`→3B, `11`→4B.

Başlık koruması 0–4 bitlerini (düşük 5 bit) ve PN baytlarını maskeler; 5–7
bitleri (spin / fixed / form) gözlemlenebilir kalır. Bkz.
[`short_header_fields`](#references) ve
[`short_header_parse_roundtrip`](#references).

## Paket numarası kodlaması (§17.1) {#packet-number-encoding-17-1}

Paket numaraları tam 62 bitlik değerlerdir, ancak tel biçimi bayrak bitlerine
göre 1–4 bayta kısaltılır.
`encode_packet_number_len(pn: UInt64, largest_acked: Maybe<UInt64>) -> (UInt32, UInt8)`,
kısaltılmış biçimi belirsizlikten uzak tutan asgari genişliği seçer:

```
range_of_interest = 2 × (pn - largest_acked)
pn_nbits = ceil(log2(range_of_interest))
pn_len = (pn_nbits + 7) / 8
```

Kod çözücü, standart pencere kurtarma algoritmasını (RFC 9000 §A.3)
kullanarak `decode_packet_number(largest_pn, truncated_pn, pn_nbits)`
aracılığıyla bunu tersine çevirir. Bkz. [`pn_encoding_kat`](#references).

## Oluşturma ardışık düzeni {#build-pipeline}

```
frames: List<QuicFrame>
  → her biri için encode_frame (→ yük baytları)
  → başlık oluştur (ilk bayt | sürüm | CID'ler | [token] | uzunluk | pn)
  → AEAD-seal(aead_key, nonce = iv XOR pn, aad = başlık, yük)
  → sample = wire[pn_offset+4..pn_offset+20] üzerinden HP maskesi uygula
  → tel datagramı
```

`core.net.quic.connection_sm.tx` içindeki paket oluşturucular ödünç alınan
girdileri kabul eder. `LongPacketInput.new` uzun paket türünü, sürümü, hedef
ve kaynak bağlantı kimliklerini, belirteci, paket numarasını, onaylanan en
büyük numarayı, çerçeveleri ve yönlü anahtarları (`QuicSpaceKeys`) alır.
`ShortPacketInput.new` hedef kimliği, spin bitini, anahtar aşamasını, paket
numarasını, onaylanan en büyük numarayı, çerçeveleri ve yönlü anahtarları
alır. Girdiyi `build_long_packet` veya `build_short_packet` işlevine iletin.
Örneğin, bir baytlık bir paket numarası ve bir baytlık bir `PING`, PN alanı
konumundan 4 bayt sonra başlayan 16 baytlık başlık koruma örneğinin
bulunabilmesi için iki `PADDING` baytı gerektirir. Paket numaraları 2⁶²
değerinin altında olmalıdır (`TxError.InvalidPacketNumber`); Retry paketleri
kendi bütünlük etiketi biçimini kullandığı için `LongPacketType.Retry`,
`TxError.InvalidLongPacketType` ile reddedilir.

[`build_long_packet_integration_kat`](#references), RFC 9001 §A.1 Initial
anahtarlarıyla tüm ardışık düzeni çalıştırır ve HP sonrası yapısal
değişmezleri (form/fixed bitleri, big-endian sürüm, korunan DCID, sınırlı
AEAD genişlemesi) doğrular.
[`build_short_packet_integration_kat`](#references) bunun 1-RTT
karşılığıdır.

Paketleri birleştirmek için `core.net.quic.connection_sm.coalesce` kullanın:
`CoalescedPacket.initial`, `.zero_rtt`, `.handshake` veya `.one_rtt`
değerlerinden oluşan bir listeyi `CoalescePlan.new(version, dcid, scid, packets, pad_to)`
işlevine iletin ve `assemble(&plan)` çağrısı yapın. Her paketin numara alanı
için paket numarasını, onaylanan en büyük numarayı ve yönlü anahtarları
sağlayın. Kısa başlıklı bir paket en fazla bir kez ve yalnızca datagramın
sonunda görünebilir (`CoalesceError.MultipleShortHeaders` /
`CoalesceError.ShortHeaderNotLast`).

`pad_to`, bayt cinsinden asgari datagram boyutunu (`MAX_PLPMTU` ile sınırlı)
belirler. Son paket, kimliği doğrulanmış yükünün içinde ek `PADDING`
çerçevelerini taşır. Uzun bir paketin Length alanı bu dolguyu içerir ve bir
Length kodlama sınırını aşmak datagramı istenen asgari boyuttan biraz daha
büyük yapabilir. Boş bir plan, `pad_to` sıfır olduğunda boş bir datagram
üretir; `pad_to` sıfır olmadığında ise `CoalesceError.InvalidDatagramSize`
döndürür.

`core.net.quic.connection_sm.rx` içinde `parse_long_packet` ve
`parse_short_packet`, `Result<InboundPacket, RxError>` döndürür.
`InboundPacket.consumed()`, tüm varyantlarda (`VersionNegotiation` dahil)
paketteki tel baytlarının sayısını döndürür. `InboundPacket.Long(packet)`
veya `InboundPacket.Short(packet)` eşleştirmesi, `packet_number()` yöntemi
yeniden oluşturulan numarayı döndüren ve `payload()` yöntemi kimliği
doğrulanmış çerçeve baytlarını ödünç alan `InboundLongPacket` veya
`InboundShortPacket` verir. Bir AEAD etiket hatası `RxError.AeadFailure`
döndürür.

## Kaynaklar {#references}

- `vcs/specs/L2-standard/net/quic/initial_handshake_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/retry_vn_parse_kat.vr`
- `vcs/specs/L2-standard/net/quic/short_header_fields.vr`
- `vcs/specs/L2-standard/net/quic/short_header_parse_roundtrip.vr`
- `vcs/specs/L2-standard/net/quic/long_packet_type_bits.vr`
- `vcs/specs/L2-standard/net/quic/pn_encoding_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_long_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/build_short_packet_integration_kat.vr`
- `vcs/specs/L2-standard/net/quic/version_greased_predicate.vr`
- `vcs/specs/L2-standard/net/quic/version_negotiation_parse.vr`
- `vcs/specs/L2-standard/net/quic/rfc9001_retry_integrity_kat.vr`
