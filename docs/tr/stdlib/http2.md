---
title: core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK
description: "Saf Verum ile yazılmış HTTP/2 kablo protokolü (çerçeve katmanı, SETTINGS, akış FSM'si) ve HPACK başlık sıkıştırması (statik/dinamik tablolar, Huffman, düz biçimler). Her türlü HTTP/2 istemcisi, sunucusu veya vekil sunucusu için temel altyapı."
status: partial
locale: "tr"
canonicalId: "stdlib/http2"
canonicalSha256: "b6fd890d41203a47"
slug: "/tr/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

HTTP/2 (RFC 7540) ve kardeş başlık sıkıştırma biçimi olan HPACK'in (RFC 7541)
saf Verum gerçekleştirimi. `core.net.http2`, bir istemcinin, sunucunun veya
şeffaf vekil sunucunun (proxy) üzerine inşa edildiği kablo düzeyindeki ilkelleri
— çerçeve kodlama / kod çözme, HPACK kodlayıcı / kod çözücü, akış durum
makinesi — sağlar.

## Belirtim uyumu {#spec-alignment}

| Belirtim | Başlık | Kapsam |
|----------|--------|--------|
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Çerçeve katmanı, SETTINGS, akış FSM'si, GOAWAY, hata kodları |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Statik tablo (§A), dinamik tablo, Huffman (§B), tamsayı kodlayıcı (§5.1), düz biçimler (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (7540'ı yürürlükten kaldırır) | Tüm netleştirmeler ileri taşınmıştır; akış öncelik ağacı kullanımdan kaldırılmıştır ve gerçekleştirilmemiştir |

## Modül düzeni {#module-layout}

| Alt modül | Amaç |
|-----------|------|
| `core.net.http2` (mod) | `PREFACE` (24 baytlık sihirli dizi), aşağıdaki genel arayüzün düz yeniden dışa aktarımları |
| `core.net.http2.error` | `Http2Error` kapsam etiketli varyantı, 14 RFC §7 sabitinin tamamıyla `ErrorCode` |
| `core.net.http2.frame` | `FrameHeader`, `Frame` türlendirilmiş ADT, `FrameType`, `FrameFlags`, kodlama / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, RFC §6.5.2 varsayılanları, sınır denetimli `apply` |
| `core.net.http2.huffman` | HPACK ve QPACK tarafından paylaşılan tabloyla RFC 7541 Ek B Huffman kodlaması ve sınırlı kod çözme |
| `core.net.http2.static_table` | 61 girdili HPACK statik tablosu (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError` |

## Bağlantı önsözü {#connection-preface}

Her HTTP/2 bağlantısı, ALPN ile uzlaşılan TLS tamamlandıktan hemen sonra
istemcinin tam olarak şu 24 baytı (RFC 7540 §3.5) iletmesiyle açılır:

```verum
mount core.net.http2.{PREFACE};

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
stream.write_all(&PREFACE).await?;

let mut got: [Byte; 24] = [0; 24];
read_exact(&mut stream, &mut got).await?;
if got != PREFACE {
    return Err(Http2Error.BadClientPreface);
}
```

Önsözden sonra her eş bir `SETTINGS` çerçevesi gönderir; SETTINGS isteğe
bağlı değildir ve diğer tüm çerçeve türlerinden önce görünür.

## Çerçeve boru hattı {#frame-pipeline}

```mermaid
flowchart LR
    R["9 baytlık başlığı oku"] --> D[FrameHeader.decode]
    D --> B{"length ≤ MAX_FRAME_SIZE?"}
    B -->|hayır| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|evet| P["Yükü oku"]
    P --> F[Frame.decode_payload]
    F --> M["varyanta göre yönlendir"]
```

Minimal bir döngü:

```verum
mount core.net.http2.{FrameHeader, Http2Frame, Settings, SettingId,
                      Http2Error, ErrorCode, connection_error};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let mut hdr_buf: [Byte; 9] = [0; 9];
        read_exact(&mut stream, &mut hdr_buf).await?;
        let header = FrameHeader.decode(&hdr_buf)?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR, &"over-limit".into(),
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Frame.decode_payload(&header, &payload)?;

        match frame {
            Frame.SettingsFrame { ack, params } => {
                if !ack {
                    for (id, value) in params.iter() {
                        settings.apply(*id, *value)?;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            }
            Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK kod çözme + akış FSM adımı + uygulama yönlendirmesi.
            }
            Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Akış kontrolü muhasebesi + gövde birleştirme.
            }
            Frame.GoAwayFrame { .. } => { return Ok(()); }
            _ => { /* PING, WINDOW_UPDATE, RST_STREAM bağlantı sürücüsü tarafından işlenir */ }
        }
    }
}
```

## Çerçeve türleri (RFC 7540 §6) {#frame-types-rfc-7540-6}

| Tür | Hex | Amaç | Geçerli akış kimliği |
|-----|-----|------|----------------------|
| `DataFrame` | 0x0 | Uygulama verisi; akış kontrollü | stream ≠ 0 |
| `HeadersFrame` | 0x1 | İstek / yanıt başlık bloğu | stream ≠ 0 |
| `PriorityFrame` | 0x2 | Tavsiye niteliğinde öncelik (9113'te kullanımdan kaldırıldı) | stream ≠ 0 |
| `RstStreamFrame` | 0x3 | Tek bir akışı sonlandırır | stream ≠ 0 |
| `SettingsFrame` | 0x4 | Bağlantı parametreleri / ACK | stream = 0 |
| `PushPromiseFrame` | 0x5 | Sunucu itme (server-push) rezervasyonu | stream ≠ 0 |
| `PingFrame` | 0x6 | Canlı tutma (keepalive) / RTT yoklaması | stream = 0 |
| `GoAwayFrame` | 0x7 | Düzgün bağlantı kapatma | stream = 0 |
| `WindowUpdateFrame` | 0x8 | Akış kontrolü kredisi | 0 veya akış kimliği |
| `ContinuationFrame` | 0x9 | HEADERS / PUSH_PROMISE kuyruğu | stream ≠ 0 |

Yanlış akış kimliğine sahip bir çerçeve, `ErrorCode.PROTOCOL_ERROR` içeren
bir `Http2Error.ConnectionError` olarak ortaya çıkar — .1, `stream 0`
bağlantı kapsamlı çerçeveler için ayrılmıştır ve istek/yanıt verisi taşıyamaz.

## `SettingId` ve `Settings` {#settingid-and-settings}

```verum
public type SettingId is { value: UInt16 };

implement SettingId {
    public const HEADER_TABLE_SIZE: UInt16      = 0x1;
    public const ENABLE_PUSH: UInt16            = 0x2;
    public const MAX_CONCURRENT_STREAMS: UInt16 = 0x3;
    public const INITIAL_WINDOW_SIZE: UInt16    = 0x4;
    public const MAX_FRAME_SIZE: UInt16         = 0x5;
    public const MAX_HEADER_LIST_SIZE: UInt16   = 0x6;
}
```

### Varsayılan değerler ve sınırlar {#default-values-and-bounds}

| Parametre | RFC varsayılanı | Sınırlar |
|-----------|-----------------|----------|
| HEADER_TABLE_SIZE | 4096 | işaretsiz 32-bit, kesin üst sınır yok |
| ENABLE_PUSH | 1 (true) | 0 veya 1 — başka herhangi bir değer `PROTOCOL_ERROR` üretir |
| MAX_CONCURRENT_STREAMS | sınırsız | 0 yeni akışları devre dışı bırakır (geçerli) |
| INITIAL_WINDOW_SIZE | 65535 | ≤ 2³¹ − 1; taşma `FLOW_CONTROL_ERROR` üretir |
| MAX_FRAME_SIZE | 16384 | 2¹⁴ … 2²⁴ − 1; aralık dışı `PROTOCOL_ERROR` üretir |
| MAX_HEADER_LIST_SIZE | sınırsız | tavsiye niteliğinde — eşler yine de aşabilir |

`Settings.apply(id, value)` bu sınır denetimlerini gerçekleştirir ve ihlal
durumunda bir `Http2Error.ConnectionError` döndürür; böylece hatalı davranan
bir eş bağlantı durumunu sessizce bozamaz. Bilinmeyen `SettingId` değerleri
yok sayılır (§6.5.2, MUST).

## HPACK {#hpack}

HPACK bir başlık alanları dizisini *temsiller* (representations) olarak kodlar:

| Biçim | Ön ek | § | Kullanım |
|-------|-------|---|----------|
| İndeksli başlık alanı | `0b1xxxxxxx` | 6.1 | Statik/dinamik tablo girdisine referans verir |
| Artımlı indekslemeli düz biçim | `0b01xxxxxx` | 6.2.1 | Yayar + dinamik tabloya ekler |
| İndekslemesiz düz biçim | `0b0000xxxx` | 6.2.2 | Eklemeden yayar |
| Asla indekslenmeyen düz biçim | `0b0001xxxx` | 6.2.3 | Yayar; vekil sunucular asla indekslenmeyen olarak iletmelidir |
| Dinamik tablo boyutu güncellemesi | `0b001xxxxx` | 6.3 | Kod çözücünün dinamik tablosunu küçültür / büyütür |

### Kodlayıcı / kod çözücü çifti {#encoder-decoder-pair}

Bağlantının her yönü için bir kodlayıcı ve bir kod çözücü tutun. Burada ilk düz alan dinamik tabloya girer. İkincisi asla indekslenmeyen (never-indexed) temsili kullanır.

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder, HpackError};

fn encode_and_read() -> Result<List<HeaderField>, HpackError> {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new("x-key", "second"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);
    enc.encode_never_indexed(&HeaderField.new("x-another", "third"), &mut block);
    let mut dec = HpackDecoder.new();
    dec.decode(block.as_slice())
}
```

Kod çözücü, alanları kablo sırasıyla döndürür. Her alanın `name()` ve `value()` yöntemleri metnini ödünç alır. Geçersiz indeksler `HpackError.InvalidIndex` üretir.

### Dinamik tablo boyutlandırma {#dynamic-table-sizing}

Dinamik tablo `DEFAULT_HEADER_TABLE_SIZE = 4096` bayt ile başlar.
Eşin SETTINGS çerçevesi farklı bir `HEADER_TABLE_SIZE` bildirdiğinde,
kod çözücü boyutu hemen değiştirir (§6.3). Kodlayıcı `schedule_resize(new_max)`
aracılığıyla bir yeniden boyutlandırma planlayabilir — bir sonraki `encode`
çağrısı başlık bloğunun önüne bir §6.3 güncelleme temsili yerleştirir.

Her girdinin maliyeti adının ve değerinin bayt uzunlukları artı 32 bayttır.
Maksimumdan büyük bir ekleme dinamik tabloyu temizler. Aşırı büyük alan
yine de kodu çözülen başlık listesinde yer alır.

## Statik tablo (RFC 7541 §A) {#static-table-rfc-7541-a}

`core.net.http2.static_table.entry(index)` işlevi `Maybe<HpackStaticEntry>` döndürür.
1'den 61'e kadar olan indeksler `:authority`'den `www-authenticate`'e kadar
olan girdileri seçer. Başka herhangi bir indeks `Maybe.None` üretir. Hem `name()`
hem de `value()` statik metni ödünç alır. `Http2DynamicTable.lookup` ile
birleşik bir aramada, 62 indeksi en yeni dinamik girdiyi seçer.

## Akış durum makinesi (RFC 7540 §5.1) {#stream-state-machine-rfc-7540-5-1}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: PUSH_PROMISE gönder
    Idle --> ReservedRemote: PUSH_PROMISE al
    Idle --> Open: HEADERS gönder/al (END_STREAM yok)
    Idle --> HalfClosedLocal: HEADERS + END_STREAM gönder
    Idle --> HalfClosedRemote: HEADERS + END_STREAM al
    ReservedLocal --> HalfClosedRemote: HEADERS gönder
    ReservedRemote --> HalfClosedLocal: HEADERS al
    Open --> HalfClosedLocal: END_STREAM gönder
    Open --> HalfClosedRemote: END_STREAM al
    HalfClosedLocal --> Closed: END_STREAM veya RST_STREAM al
    HalfClosedRemote --> Closed: END_STREAM veya RST_STREAM gönder
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

let mut fsm = StreamFsm.new(3);  // istemci akışları tek sayıdır
fsm.step(&StreamEvent.SendHeaders { end_stream: false })?;  // Idle → Open
fsm.step(&StreamEvent.SendData { end_stream: true })?;       // Open → HalfClosedLocal
fsm.step(&StreamEvent.RecvHeaders { end_stream: true })?;    // HalfClosedLocal → Closed
assert_eq(fsm.state(), StreamState.Closed);
```

Geçersiz geçişler `StreamTransitionError.InvalidTransition { state, event }`
olarak ortaya çıkar; bağlantı sürücüsü bunları ciddiyetine bağlı olarak
akış düzeyinde `PROTOCOL_ERROR` ile bir `RST_STREAM`'e ya da bağlantı
düzeyinde bir `GOAWAY`'e dönüştürür (§5.4.1 ile §5.4.2).

### Akış kimliği tahsisi {#stream-id-allocation}

| Rol | Parite | Yardımcı |
|-----|--------|----------|
| İstemci tarafından başlatılan | Tek | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Sunucu itmesi | Çift | `next_server_stream_id(current) -> Maybe<UInt32>` |

Her ikisi de 31 bitlik kimlik alanı (`0x7FFFFFFF`) tükendiğinde `None`
döndürür — sürücü bu durumda `GOAWAY` göndermeli (MUST) ve bağlantıyı
kapatmalıdır (RFC 7540 §5.1.1).

## Hata modeli {#error-model}

```verum
public type Http2Error is
    | ConnectionError { code: ErrorCode, reason: Text }
    | StreamError { stream_id: UInt32, code: ErrorCode, reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { size: Int, limit: Int };
```

### `ErrorCode` sabitleri (RFC 7540 §7) {#errorcode-constants-rfc-7540-7}

| Hex | Ad | Anlam |
|-----|----|-------|
| 0x00 | `NO_ERROR` | Temiz kapatma |
| 0x01 | `PROTOCOL_ERROR` | Genel belirtim ihlali |
| 0x02 | `INTERNAL_ERROR` | Eş iç hatası |
| 0x03 | `FLOW_CONTROL_ERROR` | Pencere muhasebesi tutarsız |
| 0x04 | `SETTINGS_TIMEOUT` | SETTINGS ACK çok uzun sürdü |
| 0x05 | `STREAM_CLOSED` | Kapalı bir akışta çerçeve alındı |
| 0x06 | `FRAME_SIZE_ERROR` | Çerçeve MAX_FRAME_SIZE'ı aştı |
| 0x07 | `REFUSED_STREAM` | Sunucu akışı işlemeyi reddetti — yeniden denemek güvenli |
| 0x08 | `CANCEL` | İsteğe artık ihtiyaç yok |
| 0x09 | `COMPRESSION_ERROR` | HPACK durumu bozuldu — bağlantı için ölümcül |
| 0x0A | `CONNECT_ERROR` | CONNECT yöntemi tüneli başarısız oldu |
| 0x0B | `ENHANCE_YOUR_CALM` | Kabul kontrolü — hızı düşür |
| 0x0C | `INADEQUATE_SECURITY` | TLS parametreleri çok zayıf |
| 0x0D | `HTTP_1_1_REQUIRED` | Eş bu istekte HTTP/2 konuşamıyor |

`connection_error(code, reason)` ve `stream_error(stream_id, code, reason)`
kurallı oluşturuculardır; ham u32 kodunu `ErrorCode.new` içinde sarmalarlar
ve neden metnini klonlarlar.

## Akış kontrolü {#flow-control}

`INITIAL_WINDOW_SIZE` (varsayılan 65535), her eşin bir `WINDOW_UPDATE`
almadan önce ne kadar DATA iletebileceğini sınırlar. Her DATA çerçevesi hem
akış düzeyindeki hem de bağlantı düzeyindeki pencereyi azaltır; negatife
düşecek bir pencere `FLOW_CONTROL_ERROR` üretir. Çerçeve katmanı ham kredi
tamsayılarını takip eder; daha üst düzey orkestrasyon (BDP güdümlü otomatik
ayarlama, akış başına önceliklendirme) bu modülün üzerinde yer alır ve
genellikle weft ara katman (middleware) katmanında gerçekleştirilir.

## Ertelenenler {#deferred}

- Tam RFC 7540 §5.3 öncelik ağacı (HTTP/3 tarafından kullanılan genişletilebilir
  öncelikler şeması lehine RFC 9113'te kullanımdan kaldırıldı).
- Otomatik BDP tabanlı pencere otomatik ayarlaması (kablo katmanında değil,
  bağlantı sürücüsünde yer alır).
- ALPN uzlaşma bağlantısı — `core.net.tls` seçilen ALPN'i yüzeye çıkarır.

## Ayrıca bkz. {#see-also}

- [`stdlib/net/http3`](/tr/docs/stdlib/net/http3/) — HTTP/3 + QPACK;
  statik tablo yerleşim felsefesini paylaşır.
- [`stdlib/net/tls`](/tr/docs/stdlib/net/tls/) — `h2` ALPN tanımlayıcısını
  taşıyan TLS 1.3 el sıkışması.
- [`stdlib/compress`](/tr/docs/stdlib/compress) — isteğe bağlı
  `permessage-deflate` tarzı gövdeler HPACK'in içinde değil, üzerinde yer alır.
