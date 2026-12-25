---
sidebar_position: 2
title: "HTTP/3 çerçeveleri (RFC 9114 §7)"
description: "İstek, yanıt ve denetim akışlarındaki her HTTP/3 çerçeve türünün bayt düzeyinde kesin kablo yerleşimi."
locale: "tr"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "144379506a04d945"
slug: "/tr/docs/stdlib/net/http3/frames"
---

# HTTP/3 çerçeveleri — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Her HTTP/3 çerçevesi ortak bir şekle sahiptir:

```
HTTP/3 Frame Format {
    Type (i),              ← QUIC varint
    Length (i),            ← QUIC varint: yük bayt sayısı
    Frame Payload (..),
}
```

Çerçeveler şunlar üzerinde taşınır:

- **Denetim akışı (Control stream)** — her eş tarafından bir kez açılan
  `0x00` akış türü ön ekli tek yönlü akış; `SETTINGS`, `CANCEL_PUSH`,
  `GOAWAY` ve `MAX_PUSH_ID` taşır.
- **İstek / yanıt akışları** — istemci tarafından başlatılan çift yönlü QUIC
  akışları (`4 × N` kimlikli, `2⁶² − 4`'e kadar); `DATA`, `HEADERS` ve
  (sunucu → istemci) `PUSH_PROMISE` taşır.
- **İtme akışı (Push stream)** — sunucu tarafından başlatılan, `0x01` akış
  türü ön ekini ve ardından `push_id` varint'ini taşıyan tek yönlü akış;
  `HEADERS` ve `DATA` taşır.

Hem Type hem de Length, QUIC değişken uzunluklu tamsayılarıdır (RFC 9000 §16).
İstek veya denetim akışlarındaki bilinmeyen çerçeve türleri YOKSAYILMALIDIR
(RFC 9114 §7.2.8). RFC 8701'deki `0x1F × N + 0x21` GREASE çerçeve türleri bu
disiplini sınar.

## Çerçeve kataloğu {#frame-catalogue}

| Tür | Ad | Denetim | İstek | Anlam |
|-----:|------|:-------:|:-------:|-----------|
| 0x00 | `DATA` | — | ✓ | Gövde bayt akışı |
| 0x01 | `HEADERS` | — | ✓ | QPACK kodlu alan bölümü |
| 0x03 | `CANCEL_PUSH` | ✓ | — | Bir sunucu itmesini reddet (`push_id` varint) |
| 0x04 | `SETTINGS` | ✓ | — | Parametre listesi `(id, value)` varint çiftleri |
| 0x05 | `PUSH_PROMISE` | — | ✓ | Sunucu itme duyurusu (`push_id` + başlıklar) |
| 0x07 | `GOAWAY` | ✓ | — | Zarif kapatma (`stream_id` veya `push_id`) |
| 0x0D | `MAX_PUSH_ID` | ✓ | — | İtme bütçesini artır (`max_push_id`) |
| herhangi | `ReservedFrame` | ikisi de | ikisi de | Doğrudan geçiş; RFC 9114 §7.2.8 uyarınca yoksayılır |

`core.net.h3.frame` içinde `encode_frame(&H3Frame, &mut List<Byte>)` ve
`decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>`,
`H3Frame` toplam türünü (`DataFrame`, `HeadersFrame`, `CancelPushFrame`,
`SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`, `MaxPushIdFrame`,
`ReservedFrame`) serileştirir ve ayrıştırır. Çözme hataları `H3FrameError`
(`Truncated`, `VarintFailure` veya `InvalidValue(Text)`) olarak yüzeye çıkar.

## SETTINGS çerçeve gövdesi (§7.2.4) {#settings-frame-body-7-2-4}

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

Kayıtlı tanımlayıcılar (`core.net.h3.frame` ve `core.net.h3.settings`):

| Kimlik | Ad | Varsayılan | RFC |
|---:|------|--------:|-----|
| 0x01 | `QPACK_MAX_TABLE_CAPACITY` | 0 | RFC 9204 §5 |
| 0x06 | `MAX_FIELD_SECTION_SIZE` | Belirtilmemiş | RFC 9114 §7.2.4.1 |
| 0x07 | `QPACK_BLOCKED_STREAMS` | 0 | RFC 9204 §5 |
| 0x08 | `ENABLE_CONNECT_PROTOCOL` | 0 (kapalı) | RFC 9220 |
| 0x33 | `H3_DATAGRAM` | 0 (kapalı) | RFC 9297 |

`H3Settings.defaults()`, `0x06` tanımlayıcısını dışarıda bırakır. Sonlu bir
azami sıkıştırılmamış alan bölümü boyutu duyurmak için `with_field_section_limit(n)`
çağırın. Sıfır açıkça kodlanır. `2⁶² − 1` (`QUIC_VARINT_MAX`) üzerindeki
değerler, bir QUIC değişken uzunluklu tamsayısına sığamadığı için
`H3Error.SettingOutOfRange` döndürür. `field_section_limit()`, eş ayarı
atladığında `Maybe.None`, bir değer sağladığında ise `Maybe.Some(n)` döndürür.
Bilinmeyen tanımlayıcılar `H3Settings.extras` içinde korunur.
Bkz. [RFC 9114 §4.2.2](https://www.rfc-editor.org/rfc/rfc9114#section-4.2.2).

`qpack_max_table_capacity=4`, `max_field_section_size=8` ile bayt düzeyinde
kesin `SETTINGS`:

```
[0x04]        ← SETTINGS türü
[0x04]        ← uzunluk = 4
[0x01 0x04]   ← qpack_max_table_capacity = 4
[0x06 0x08]   ← max_field_section_size = 8
```

Bkz. [`frame_encode_kat`](#references) ve
[`settings_codepoints`](#references).

## Çerçeve yasallığı (§7.2) {#frame-legality-7-2}

| Çerçeve | Denetimde | İstekte | İtmede |
|-------|:---:|:---:|:---:|
| `DATA` | ✗ | ✓ | ✓ |
| `HEADERS` | ✗ | ✓ | ✓ |
| `CANCEL_PUSH` | ✓ | ✗ | ✗ |
| `SETTINGS` | yalnızca ilk | ✗ | ✗ |
| `PUSH_PROMISE` | ✗ | ✓ (sunucu → istemci) | ✗ |
| `GOAWAY` | ✓ | ✗ | ✗ |
| `MAX_PUSH_ID` | ✓ | ✗ | ✗ |
| `ReservedFrame` | ✓ | ✓ | ✓ |

`H3Frame` türü iki yüklem yöntemi sunar:

```verum
implement H3Frame {
    public fn is_control_stream_legal(&self) -> Bool;
    public fn is_request_stream_legal(&self) -> Bool;
}
```

Yanlış akış üzerindeki yasa dışı bir çerçeve
`H3Error.UnexpectedFrame { on_stream_kind, frame_type }` üretir (yinelenen
bir `SETTINGS` çerçevesi ise `H3Error.SettingsRepeat` üretir); her ikisi de
kablo uygulama kodu `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`) ile eşleşir.

## Bağlantı kurulumu {#connection-establishment}

Her eş, akış türü ön ekini (denetim için varint `0x00`) ve hemen ardından
bir `SETTINGS` çerçevesini yazarak kendi denetim akışını açar:

```
[0x00]                                ← denetim akışı türü (varint)
[0x04] [len] [settings entries...]    ← SETTINGS çerçevesi
[sonraki denetim çerçeveleri...]
```

Diğer tek yönlü akış türleri (`UniStreamType`, `encode_stream_type` ve
`decode_stream_type` tarafından kodlanır/çözülür):

- **İtme akışı (Push stream)** — tür `0x01` (ardından `push_id` varint, sunucu tarafından başlatılır)
- **QPACK kodlayıcı akışı** — tür `0x02`
- **QPACK çözücü akışı** — tür `0x03`

Her uç nokta kendi denetim, kodlayıcı ve çözücü tek yönlü akışlarını yayar.
Bkz. [QPACK](./qpack).

## Sunucu itme akışı {#server-push-flow}

İstemci `MAX_PUSH_ID` duyurarak itmeye izin verir; sunucu bir istek akışı
üzerinde itilen kaynağın `push_id` değerine atıfta bulunan bir `PUSH_PROMISE`
gönderir, ardından yanıt başlıklarını ve gövdesini taşıyan tek yönlü bir itme
akışı açar.

`PUSH_PROMISE` kablo yerleşimi:

```
[0x05]                          ← tür
[length]                        ← varint: push_id_len + encoded_headers_len
[push_id]                       ← varint
[encoded_headers ...]           ← QPACK alan bölümü
```

Akış denetimi:

- `CANCEL_PUSH(push_id)` — taraflardan biri bekleyen bir itmeyi reddeder.
- `MAX_PUSH_ID(id)` — istemci sunucunun itme iznini artırır.

Bkz. [sunucu itmesi](./server-push).

## GOAWAY {#goaway}

Denetim akışı üzerindeki zarif kapatma sinyali. Yük tek bir varint'tir:

- **Sunucudan:** sunucunun işleyeceği, istemci tarafından başlatılmış son
  istek `stream_id` değeri.
- **İstemciden:** istemcinin kabul edeceği son `push_id` değeri.

Bu tanımlayıcının üzerindeki sonraki akışlar
`H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`) ile reddedilir.

## Kaynaklar {#references}

- `core/net/h3/frame.vr`
- `vcs/specs/L2-standard/net/h3/frame_encode_kat.vr`
- `vcs/specs/L2-standard/net/h3/frame_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/frame_type_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/settings_codepoints.vr`
- `vcs/specs/L2-standard/net/h3/frame_qpack_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/h3_error_variants.vr`
