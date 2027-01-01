---
sidebar_position: 2
title: "HTTP/3 çerçeveleri (RFC 9114 §7)"
description: "Her HTTP/3 çerçeve türünün kablo yerleşimi, akış yasallığı kuralları, SETTINGS tanımlayıcıları, tek yönlü akış ön ekleri ve GOAWAY anlambilimi."
status: partial
status_detail: "HTTP/3 çerçeve kodekleri ve akış türü yardımcıları core.net.h3.{frame, settings} içinde gerçekleştirilmiştir ve core-tests/net/h3/frame, core-tests/net/h3/settings ve core-tests/net/h3 içinde kısmi yorumlayıcı uyumluluk kapsamına sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/http3/frames"
canonicalSha256: "9cb78422f01a5002"
slug: "/tr/docs/stdlib/net/http3/frames"
---

# HTTP/3 çerçeveleri — RFC 9114 §7 {#http-3-frames-rfc-9114-7}

Her HTTP/3 çerçevesi RFC 9114 §7.1 kablo biçimini paylaşır:

```text
HTTP/3 Frame Format {
    Type (i),              // QUIC variable-length integer
    Length (i),            // QUIC variable-length integer: payload byte length
    Frame Payload (..),
}
```

Çerçeveler üç QUIC akış kategorisi üzerinde taşınır:

- **Denetim akışı (Control stream)** — her eş tarafından bir kez açılan, `0x00` akış türü ön ekli tek yönlü akış; `SETTINGS`, `CANCEL_PUSH`, `GOAWAY` ve `MAX_PUSH_ID` taşır.
- **İstek / yanıt akışları** — istemci tarafından başlatılan çift yönlü akışlar (`4 * N` kimlikleri); `DATA`, `HEADERS` ve (sunucudan istemciye) `PUSH_PROMISE` taşır.
- **İtme (Push) akışları** — sunucu tarafından başlatılan, `0x01` akış türü ön eki ve ardından `push_id` gelen tek yönlü akışlar; `HEADERS` ve `DATA` taşır.

İstek veya denetim akışlarındaki bilinmeyen çerçeve türleri `H3Frame.ReservedFrame`
olarak korunur ve RFC 9114 §7.2.8 uyarınca yoksayılır (GREASE türleri
`0x1F * N + 0x21` dahil).

## Hızlı başlangıç {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.frame.{
    H3Frame, UniStreamType,
    encode_frame, decode_frame, encode_stream_type, decode_stream_type,
    SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE,
};

fn main() {
    // Bir denetim akışının başına 0x00 ön ekini ve ardından bir SETTINGS çerçevesi ekleyin.
    let mut wire: List<Byte> = List.new();
    encode_stream_type(&UniStreamType.ControlStream, &mut wire);

    let entries: List<(UInt64, UInt64)> = [
        (SETTING_QPACK_MAX_TABLE_CAPACITY, 4_u64),
        (SETTING_MAX_FIELD_SECTION_SIZE, 8_u64),
    ];
    let settings = H3Frame.SettingsFrame(entries);
    assert(settings.is_control_stream_legal());
    assert(!settings.is_request_stream_legal());
    encode_frame(&settings, &mut wire);

    // Tek yönlü akış ön ekini ve ardından SETTINGS çerçevesini çözün.
    let (stream_kind, prefix_len) = decode_stream_type(wire.as_slice()).unwrap();
    assert(stream_kind is UniStreamType.ControlStream);

    let (decoded, end_pos) = decode_frame(wire.as_slice(), prefix_len).unwrap();
    assert_eq(end_pos, wire.len());
    assert(decoded.is_control_stream_legal());
    print(f"h3 control stream + settings ok: {wire.len()}B\n");
}
```

## Çerçeve kataloğu {#frame-catalogue}

| Tür | Ad | Denetim | İstek | Anlambilim |
| ---: | --- | :---: | :---: | --- |
| `0x00` | `DATA` | — | Evet | Gövde bayt akışı |
| `0x01` | `HEADERS` | — | Evet | QPACK kodlu alan bölümü |
| `0x03` | `CANCEL_PUSH` | Evet | — | Bir sunucu itmesini reddet (`push_id` varint) |
| `0x04` | `SETTINGS` | Evet | — | `(id, value)` varint çiftlerinin parametre listesi |
| `0x05` | `PUSH_PROMISE` | — | Evet | Sunucu itme duyurusu (`push_id` + üstbilgiler) |
| `0x07` | `GOAWAY` | Evet | — | Zarif kapatma (`stream_id` veya `push_id`) |
| `0x0D` | `MAX_PUSH_ID` | Evet | — | Sunucu itme kimliği üst sınırını yükselt |
| diğer | `ReservedFrame` | Evet | Evet | Yoksayılan uzantı veya GREASE çerçevesi (RFC 9114 §7.2.8) |

`core.net.h3.frame`; `H3Frame` (`DataFrame`, `HeadersFrame`,
`CancelPushFrame`, `SettingsFrame`, `PushPromiseFrame`, `GoawayFrame`,
`MaxPushIdFrame`, `ReservedFrame`) üzerinde `encode_frame(&H3Frame, &mut List<Byte>)`
ve `decode_frame(&[Byte], Int) -> Result<(H3Frame, Int), H3FrameError>`
sağlar. Kod çözme hataları `H3FrameError` (`Truncated`, `VarintFailure`
veya `InvalidValue(Text)`) bildirir.

## `SETTINGS` çerçevesi (`0x04`, §7.2.4) {#settings-frame-0x04-7-2-4}

```text
SETTINGS Frame {
    Type (i) = 0x04,
    Length (i),
    Settings Entries (..) {
        Identifier (i),
        Value (i),
    }
}
```

`core.net.h3.frame` içindeki kayıtlı tanımlayıcılar (ilk üçü `core.net.h3` içinden yeniden dışa aktarılır):

| Kimlik | Sabit | Varsayılan | RFC |
| ---: | --- | ---: | --- |
| `0x01` | `SETTING_QPACK_MAX_TABLE_CAPACITY` | `0` | RFC 9204 §5 |
| `0x06` | `SETTING_MAX_FIELD_SECTION_SIZE` | Belirtilmemiş | RFC 9114 §7.2.4.1 |
| `0x07` | `SETTING_QPACK_BLOCKED_STREAMS` | `0` | RFC 9204 §5 |
| `0x08` | `SETTING_ENABLE_CONNECT_PROTOCOL` | `0` (kapalı) | RFC 9220 |
| `0x33` | `SETTING_H3_DATAGRAM` | `0` (kapalı) | RFC 9297 |

`H3Settings.defaults()`, `0x06` kimliğini atlar. Sonlu bir sıkıştırılmamış
üstbilgi boyutu sınırı (`0` dahil) duyurmak için `with_field_section_limit(n)`
çağrısı yapın; `2⁶² − 1` üzerindeki değerler `H3Error.SettingOutOfRange`
döndürür. `field_section_limit()` atlandığında `Maybe.None` ve sağlandığında
`Maybe.Some(n)` döndürür. Bilinmeyen tanımlayıcılar `H3Settings` içinde
korunur (`extras` alanı özeldir) ve `H3Settings.to_entries(&self)`
aracılığıyla incelenebilir.

`qpack_max_table_capacity = 4` ve `max_field_section_size = 8` ile örnek
`SETTINGS` çerçevesi:

```text
[0x04]        // SETTINGS type
[0x04]        // length = 4 bytes
[0x01 0x04]   // qpack_max_table_capacity = 4
[0x06 0x08]   // max_field_section_size = 8
```

## Akış yasallığı (§7.2) {#stream-legality-7-2}

| Çerçeve | Denetim akışı | İstek akışı | İtme (Push) akışı |
| --- | :---: | :---: | :---: |
| `DATA` | Hayır | Evet | Evet |
| `HEADERS` | Hayır | Evet | Evet |
| `CANCEL_PUSH` | Evet | Hayır | Hayır |
| `SETTINGS` | Yalnızca ilk çerçeve | Hayır | Hayır |
| `PUSH_PROMISE` | Hayır | Evet (sunucudan istemciye) | Hayır |
| `GOAWAY` | Evet | Hayır | Hayır |
| `MAX_PUSH_ID` | Evet | Hayır | Hayır |
| `ReservedFrame` | Evet | Evet | Evet |

`H3Frame`, `is_control_stream_legal(&self) -> Bool` ve
`is_request_stream_legal(&self) -> Bool` yöntemlerini açığa çıkarır. Yanlış
yerleştirilmiş çerçeveler `H3Error.UnexpectedFrame { on_stream_kind, frame_type }`
ve yinelenen `SETTINGS` çerçeveleri `H3Error.SettingsRepeat` üretir; her
ikisi de kablo kodu `H3ErrorCode.H3_FRAME_UNEXPECTED` (`0x0105`) değerine
eşlenir.

## Tek yönlü akış ön ekleri (§6.2) {#unidirectional-stream-prefixes-6-2}

Her eş, denetim akışını `0x00` varint ön eki ve hemen ardından `SETTINGS`
ile açar:

```text
[0x00]                                // ControlStream
[0x04] [len] [settings entries...]    // SETTINGS frame
[subsequent control frames...]
```

`UniStreamType` (`core.net.h3.frame` içinde `encode_stream_type` / `decode_stream_type`) şunları kapsar:

- `0x00` — Denetim akışı (`STREAM_TYPE_CONTROL`)
- `0x01` — İtme akışı (`STREAM_TYPE_PUSH`, ardından `push_id` varint)
- `0x02` — QPACK kodlayıcı akışı
- `0x03` — QPACK kod çözücü akışı

## `GOAWAY` (`0x07`) {#goaway-0x07}

Tek bir varint taşıyan denetim akışındaki zarif kapatma sinyali:

- **Sunucudan istemciye**: sunucunun işleyeceği son istemci tarafından başlatılan istek `stream_id`.
- **İstemciden sunucuya**: istemcinin kabul edeceği son `push_id`.

Bu eşiğin ötesindeki akışlar `H3ErrorCode.H3_REQUEST_CANCELLED` (`0x010C`)
ile reddedilir.

## Ayrıca bkz. {#see-also}

- [`core.net.h3` genel bakışı](/tr/docs/stdlib/net/http3/) — modül haritası ve uyumluluk durumu.
- [QPACK](/tr/docs/stdlib/net/http3/qpack) — `HEADERS` ve `PUSH_PROMISE` içinde alan bölümü kodlaması.
- [Sunucu itmesi](/tr/docs/stdlib/net/http3/server-push) — `PUSH_PROMISE`, `MAX_PUSH_ID` ve `CANCEL_PUSH`.
