---
sidebar_position: 37
title: core.net.http2 — RFC 7540 HTTP/2 + RFC 7541 HPACK
description: "Saf Verum HTTP/2 kablo protokolü (çerçeve katmanı, SETTINGS, akış FSM'si) ve HPACK başlık sıkıştırması (statik/dinamik tablolar, Huffman, düz biçimler). Her türlü HTTP/2 istemcisi, sunucusu veya vekili için temel altyapı."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri core-tests/net/http2 içindeki 8 alt modülün tamamında geçer: error, hpack, static_table ve stream stable durumundadır; şemsiye, frame, settings ve huffman paketleri ise partial kapsama sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/http2"
canonicalSha256: "d1b7a0953f3b7fb7"
slug: "/tr/docs/stdlib/http2"
---

# `core.net.http2` — HTTP/2 + HPACK {#core-net-http2-http-2-hpack}

`core/rings.toml` içinde **Halka 5 — domain** katmanında yer alan HTTP/2
(RFC 7540 / RFC 9113) ve kardeş başlık sıkıştırma biçimi HPACK'in (RFC 7541)
saf Verum gerçekleştirimi. `core.net.http2`, bir HTTP/2 istemcisinin,
sunucusunun veya şeffaf vekilinin üzerine kurulduğu kablo düzeyindeki
ilkelleri — çerçeve kodlama/çözme, HPACK kodlayıcı/çözücü, `SETTINGS`
doğrulaması ve akış başına sonlu durum makinesi — sağlar.

## Bir HTTP/2 bileşeni seçme {#choosing-an-http2-component}

| Gereksinim | Kullanılacak | Modül |
| --- | --- | --- |
| 9 baytlık başlıkları ve tipli çerçeveleri (`DATA`, `HEADERS`, `SETTINGS`, `PING`, `GOAWAY`, `WINDOW_UPDATE`, `RST_STREAM`, `CONTINUATION`) ayrıştırma veya serileştirme | `FrameHeader`, `Http2Frame`, `FrameType`, `FrameFlags` | `core.net.http2.frame` |
| Bağlantı sınırlarını müzakere etme ve RFC §6.5.2 sınırlarını doğrulama | `Settings`, `SettingId`, `apply` | `core.net.http2.settings` |
| Başlık bloklarını statik/dinamik tablolarla sıkıştırma ve açma | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable` | `core.net.http2.hpack` |
| RFC §5.1 akış yaşam döngüsü geçişlerini izleme ve akış kimlikleri ayırma | `StreamFsm`, `StreamState`, `StreamEvent` | `core.net.http2.stream` |
| Paylaşılan Huffman kodeği veya 61 girdili statik başlık tablosu (QPACK tarafından da yeniden kullanılır) | `huffman`, `static_table` | `core.net.http2.huffman` / `core.net.http2.static_table` |
| Daha üst düzey ağ iletişimi, QUIC/HTTP/3 aktarımı veya servis ağı denetim düzlemleri | [`core.net`](./net), [`core.net.quic` / HTTP/3](./quic-http3) veya [`core.mesh`](./mesh) | Kardeş ağ / servis ağı modülleri |

## Belirtim uyumu {#spec-alignment}

| Belirtim | Başlık | Kapsam |
| --- | --- | --- |
| [RFC 7540](https://datatracker.ietf.org/doc/html/rfc7540) | HTTP/2 | Çerçeve katmanı, SETTINGS, akış FSM'si, GOAWAY, hata kodları |
| [RFC 7541](https://datatracker.ietf.org/doc/html/rfc7541) | HPACK | Statik tablo (§A), dinamik tablo, Huffman (§B), tamsayı kodeği (§5.1), düz biçimler (§6.1–§6.3) |
| [RFC 9113](https://datatracker.ietf.org/doc/html/rfc9113) | HTTP/2 (7540'ı yürürlükten kaldırır) | Netleştirmeler ileri taşınmıştır; kullanımdan kaldırılan akış öncelik ağacı uygulanmamıştır |

## Modül düzeni {#module-layout}

| Alt modül | Amaç |
| --- | --- |
| `core.net.http2` (`mod`) | `PREFACE` (24 baytlık sihirli dizi) ve temel çerçeveleme, SETTINGS, HPACK kodlayıcı/çözücü, akış FSM'si ve hata türlerinin yeniden dışa aktarımları (`StreamEvent`, `PriorityData`, settings sabitleri, `Http2DynamicTable`, `huffman` ve `static_table` için alt modülleri doğrudan bağlayın) |
| `core.net.http2.error` | Kapsam etiketli `Http2Error` varyantı, 14 RFC §7 sabitinin tamamıyla `ErrorCode`, `connection_error`, `stream_error` |
| `core.net.http2.frame` | `FrameHeader`, `Http2Frame` tipli ADT, `FrameType`, `FrameFlags`, `PriorityData`, `encode` / `decode_payload` |
| `core.net.http2.settings` | `Settings`, `SettingId`, RFC §6.5.2 varsayılanları, sınır denetleyen `apply` |
| `core.net.http2.huffman` | HPACK ve QPACK tarafından paylaşılan RFC 7541 Ek B Huffman kodlaması ve sınırlı kod çözme |
| `core.net.http2.static_table` | 61 girdili HPACK statik tablosu (RFC 7541 §A) |
| `core.net.http2.hpack` | `HpackEncoder`, `HpackDecoder`, `HeaderField`, `Http2DynamicTable`, `HpackError` |
| `core.net.http2.stream` | `StreamFsm`, `StreamState`, `StreamEvent`, `StreamTransitionError`, akış kimliği ayırıcıları |

## Hızlı başlangıç {#quick-start}

Bir HTTP/2 HPACK başlık bloğunu kodlayıp çözün ve bir istemci akış durum makinesini `Idle` durumundan `Closed` durumuna ilerletin:

```verum
mount core.net.http2.hpack.{HeaderField, HpackEncoder, HpackDecoder};
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState};

fn main() {
    let mut enc = HpackEncoder.new();
    let mut headers: List<HeaderField> = List.new();
    headers.push(HeaderField.new(":method", "GET"));
    let mut block: List<Byte> = List.new();
    enc.encode(&headers, &mut block);

    let mut dec = HpackDecoder.new();
    let decoded = dec.decode(block.as_slice()).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].name(), ":method");
    assert_eq(*decoded[0].value(), "GET");

    let mut fsm = StreamFsm.new(1);
    fsm.step(&StreamEvent.SendHeaders { end_stream: true }).unwrap();
    fsm.step(&StreamEvent.RecvHeaders { end_stream: true }).unwrap();
    assert_eq(fsm.state(), StreamState.Closed);
}
```

## Bağlantı ön sözü {#connection-preface}

Her HTTP/2 bağlantısı, ALPN ile anlaşılan TLS (`h2`) tamamlandıktan hemen sonra
istemcinin tam olarak şu 24 baytı (RFC 9113 §3.4) iletmesiyle açılır:

```verum
mount core.net.http2.{PREFACE, Http2Error};
mount core.net.tcp.TcpStream;

// PREFACE: [Byte; 24] — "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"
// TcpStream üzerinde write_all_bytes(&PREFACE).await kullanın (TlsStream async write_all sunar).
// read_exact_24 yardımcısı aktarımdan 24 bayt okur ve G/Ç hatalarını Http2Error.IoFailure ile eşler.
async fn exchange_preface(stream: &mut TcpStream) -> Result<(), Http2Error> {
    stream.write_all_bytes(&PREFACE[..]).await
        .map_err(|e| Http2Error.IoFailure(f"{e}"))?;
    let got: [Byte; 24] = read_exact_24(stream).await?;
    if got != PREFACE {
        return Result.Err(Http2Error.BadClientPreface);
    }
    Result.Ok(())
}
```

Ön sözden sonra her eş bir `SETTINGS` çerçevesi gönderir; `SETTINGS`
çerçeveleri zorunludur ve diğer tüm çerçeve türlerinden önce gelir.

## Çerçeve hattı {#frame-pipeline}

```mermaid
flowchart LR
    R[Read 9-byte header] --> D[FrameHeader.decode]
    D --> B{"length <= MAX_FRAME_SIZE?"}
    B -->|no| G[GOAWAY + FRAME_SIZE_ERROR]
    B -->|yes| P[Read payload]
    P --> F[Http2Frame.decode_payload]
    F --> M[Dispatch by variant]
```

Minimal bir çerçeve döngüsü (burada `read_exact_9`, `read_exact_owned` ve `send_settings_ack`, G/Ç hatalarını `Http2Error.IoFailure` ile eşleyen aktarım yardımcılarıdır):

```verum
mount core.net.tcp.{TcpStream};
mount core.net.http2.{
    FrameHeader, Http2Frame, Settings, Http2Error, ErrorCode, connection_error,
};

async fn run_frame_loop(
    mut stream: TcpStream,
    mut settings: Settings,
) -> Result<(), Http2Error> {
    loop {
        let hdr_buf: [Byte; 9] = read_exact_9(&mut stream).await?;
        let header = FrameHeader.decode(&hdr_buf[..])?;

        if (header.length as UInt32) > settings.max_frame_size {
            return Result.Err(connection_error(
                ErrorCode.FRAME_SIZE_ERROR,
                &"over-limit",
            ));
        }
        let payload = read_exact_owned(&mut stream, header.length).await?;
        let frame = Http2Frame.decode_payload(&header, payload.as_slice())?;

        match frame {
            Http2Frame.SettingsFrame { ack, params } => {
                if !ack {
                    let mut i: Int = 0;
                    while i < params.len() {
                        let (id, value) = params[i];
                        settings.apply(id, value)?;
                        i = i + 1;
                    }
                    send_settings_ack(&mut stream).await?;
                }
            },
            Http2Frame.HeadersFrame { stream_id, block_fragment, end_stream, .. } => {
                // HPACK kod çözme + StreamFsm adımı + uygulama dağıtımı.
            },
            Http2Frame.DataFrame { stream_id, data, end_stream, .. } => {
                // Akış denetimi muhasebesi + gövde birleştirme.
            },
            Http2Frame.GoAwayFrame { .. } => {
                return Result.Ok(());
            },
            _ => {
                // PING, WINDOW_UPDATE, RST_STREAM, PRIORITY, CONTINUATION, UnknownFrame
            },
        }
    }
}
```

## Çerçeve türleri (`Http2Frame`, RFC 9113 §6) {#frame-types-http2frame-rfc-9113-6}

| `Http2Frame` varyantı | `FrameType` kablo baytı | Amaç | Geçerli akış kimliği |
| --- | --- | --- | --- |
| `DataFrame` | `0x0` | Uygulama yükü; akış denetimli | akış ≠ 0 |
| `HeadersFrame` | `0x1` | İstek / yanıt başlık bloğu parçası | akış ≠ 0 |
| `PriorityFrame` | `0x2` | Tavsiye niteliğinde öncelik (RFC 9113'te kullanımdan kaldırıldı) | akış ≠ 0 |
| `RstStreamFrame` | `0x3` | Tek bir akışı sonlandır | akış ≠ 0 |
| `SettingsFrame` | `0x4` | Bağlantı parametreleri veya ACK | akış = 0 |
| `PushPromiseFrame` | `0x5` | Sunucu itme (server-push) rezervasyonu | akış ≠ 0 |
| `PingFrame` | `0x6` | Canlı tutma / RTT yoklaması (8 opak bayt) | akış = 0 |
| `GoAwayFrame` | `0x7` | Zarif bağlantı kapatma | akış = 0 |
| `WindowUpdateFrame` | `0x8` | Akış denetimi kredi artışı | 0 veya akış kimliği |
| `ContinuationFrame` | `0x9` | `HEADERS` / `PUSH_PROMISE` devam parçası | akış ≠ 0 |
| `UnknownFrame` | `> 0x9` | Ham olarak korunan tanınmayan uzantı çerçevesi | geçerli herhangi bir 31 bitlik kimlik |

Yanlış akış kimliğine gelen bir çerçeve `ErrorCode.PROTOCOL_ERROR` ile
`Http2Error.ConnectionError` olarak yüzeye çıkar — RFC 9113 §5.1 uyarınca
`stream 0` bağlantı kapsamlı çerçeveler için ayrılmıştır ve istek veya yanıt
verisi taşıyamaz. `Http2Frame.encode(&self, out: &mut List<Byte>) -> Result<(), Http2Error>`, `out`
sonuna herhangi bir bayt eklemeden önce akış kimliklerini, yük sınırlarını ve
öncelik bağımlılıklarını doğrular.

## `SettingId` ve `Settings` {#settingid-and-settings}

```verum
public type SettingId is {
    value: UInt16,
};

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

| Parametre | RFC varsayılanı | `Settings.apply` tarafından uygulanan sınırlar |
| --- | --- | --- |
| `HEADER_TABLE_SIZE` | `4096` | İşaretsiz 32 bit, kesin üst sınır yok |
| `ENABLE_PUSH` | `1` (`true`) | `0` veya `1` — diğer herhangi bir değer `PROTOCOL_ERROR` döndürür |
| `MAX_CONCURRENT_STREAMS` | `0xFFFFFFFF` (sınırsız) | `0` yeni akışları devre dışı bırakır (yasal) |
| `INITIAL_WINDOW_SIZE` | `65535` | `<= 2³¹ − 1` (`0x7FFFFFFF`); taşma `FLOW_CONTROL_ERROR` döndürür |
| `MAX_FRAME_SIZE` | `16384` | `16384` (`2¹⁴`) ile `16777215` (`2²⁴ − 1`) arası; aralık dışı `PROTOCOL_ERROR` döndürür |
| `MAX_HEADER_LIST_SIZE` | `0xFFFFFFFF` (sınırsız) | Tavsiye niteliğinde — eşler yine de daha büyük listeler gönderebilir |

`Settings.apply(id, value)` bu sınır denetimlerini gerçekleştirir ve ihlal
durumunda `Http2Error.ConnectionError` döndürür; böylece hatalı davranan bir
eş bağlantı durumunu sessizce zehirleyemez. Bilinmeyen `SettingId` değerleri
RFC 9113 §6.5.2 uyarınca yoksayılır.

## HPACK (`core.net.http2.hpack`) {#hpack-core-net-http2-hpack}

HPACK bir başlık alanları dizisini kablo temsilleri olarak kodlar:

| Biçim | Ön ek | RFC 7541 bölümü | Kullanım |
| --- | --- | --- | --- |
| Dizinli başlık alanı | `0b1xxxxxxx` | §6.1 | Statik veya dinamik tablo girdisine başvur |
| Artımlı dizinlemeli düz | `0b01xxxxxx` | §6.2.1 | Yay ve dinamik tabloya ekle |
| Dizinlemesiz düz | `0b0000xxxx` | §6.2.2 | Eklemeden yay |
| Asla dizinlenmeyen düz | `0b0001xxxx` | §6.2.3 | Yay; vekiller asla dizinlenmeyen kodlamayı korumalıdır (sırlar için) |
| Dinamik tablo boyutu güncellemesi | `0b001xxxxx` | §6.3 | Çözücünün dinamik tablosunu küçült veya büyüt |

### Kodlayıcı / çözücü çifti {#encoder-decoder-pair}

Bir bağlantının her yönü için bir `HpackEncoder` ve bir `HpackDecoder` tutun.
Aşağıdaki örnekte ilk başlık dinamik tabloya girerken ikincisi asla
dizinlenmeyen temsili kullanır:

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

Çözücü alanları kablo sırasıyla döndürür. Her alanın `name()` ve `value()`
yöntemleri metnini ödünç alır. Geçersiz dizinler `HpackError.InvalidIndex` üretir.

### Dinamik tablo boyutlandırma {#dynamic-table-sizing}

Dinamik tablo `core.net.http2.settings.DEFAULT_HEADER_TABLE_SIZE = 4096`
baytla başlar. `decoder.set_max_table_size(size)` çağrısı izin verilen üst
sınırı günceller ve `size` geçerli tablo sınırından küçük olduğunda tabloyu
hemen küçültür; etkin tablo boyutunun büyütülmesi ise eş bir başlık bloğu
içinde bir §6.3 dinamik tablo boyutu güncelleme yönergesi yaydığında
gerçekleşir. Kodlayıcı `schedule_resize(new_max)` aracılığıyla bir yeniden
boyutlandırma planlar ve bir sonraki kodlanmış başlık bloğunun önüne bir
§6.3 boyut güncellemesi ekler.

Her girdi `name.len() + value.len() + 32` bayta mal olur. Geçerli azami
boyuttan daha büyük bir girdi eklemek dinamik tabloyu temizlerken çözülen
başlık alanını yine de yayar.

### Huffman kodeki (`core.net.http2.huffman`) {#huffman-codec-core-net-http2-huffman}

`core.net.http2.huffman`, RFC 7541 §5.2 / Ek B Huffman dize kodlamasını ve sınırlı kod çözmeyi (`core.net.h3` QPACK ile paylaşımlı) sunar:

| İşlev / Tür | İmza / Varyantlar | Anlam |
| --- | --- | --- |
| `encode` | `fn(input: &[Byte], out: &mut List<Byte>)` | EOS dolgulu tek bir Huffman kodlu dizeyi `out` sonuna ekler |
| `encoded_length` | `fn(input: &[Byte]) -> Int` | Sondaki EOS öneki dolgusu dâhil kesin kodlanmış bayt uzunluğu |
| `decode` | `fn(input: &[Byte], max_output: Int, out: &mut List<Byte>) -> Result<Int, DecodeError>` | En fazla `max_output` çözülmüş sekizli ekler ve eklenen bayt sayısını döndürür; hata durumunda `out` değişmeden kalır |
| `DecodeError` | `Invalid` \| `OutputTooLarge { limit: Int }` | EOS dışı veya `> 7` bitlik dolguyu, açık EOS simgelerini ve `max_output` sınırını aşan çıktıları reddeder (`Display`, `Debug`, `PartialEq`, `Eq`) |

## Statik tablo (`core.net.http2.static_table`) {#static-table-core-net-http2-statictable}

`core.net.http2.static_table.entry(index)` bir `Maybe<HpackStaticEntry>`
döndürür. `1` ile `61` arasındaki dizinler `:authority` girdisinden
`www-authenticate` girdisine kadar RFC 7541 Ek A girdilerini seçer; diğer
herhangi bir dizin `Maybe.None` verir. Hem `name()` hem de `value()` statik
metni ödünç alır. `Http2DynamicTable.lookup` ile birleşik aramada `62` dizini
en yeni dinamik girdiyi seçer.

## Akış durum makinesi (`core.net.http2.stream`) {#stream-state-machine-core-net-http2-stream}

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> ReservedLocal: send PUSH_PROMISE
    Idle --> ReservedRemote: recv PUSH_PROMISE
    Idle --> Open: send/recv HEADERS (no END_STREAM)
    Idle --> HalfClosedLocal: send HEADERS + END_STREAM
    Idle --> HalfClosedRemote: recv HEADERS + END_STREAM
    ReservedLocal --> HalfClosedRemote: send HEADERS
    ReservedRemote --> HalfClosedLocal: recv HEADERS
    Open --> HalfClosedLocal: send END_STREAM
    Open --> HalfClosedRemote: recv END_STREAM
    HalfClosedLocal --> Closed: recv END_STREAM or RST_STREAM
    HalfClosedRemote --> Closed: send END_STREAM or RST_STREAM
    Open --> Closed: RST_STREAM
    ReservedLocal --> Closed: RST_STREAM
    ReservedRemote --> Closed: RST_STREAM
    Closed --> [*]
```

```verum
mount core.net.http2.stream.{StreamFsm, StreamEvent, StreamState, StreamTransitionError};

fn drive_client_stream() -> Result<(), StreamTransitionError> {
    let mut fsm = StreamFsm.new(3);  // istemci akışları tek sayıdır
    let send_hdrs = StreamEvent.SendHeaders { end_stream: false };
    let send_data = StreamEvent.SendData { end_stream: true };
    let recv_hdrs = StreamEvent.RecvHeaders { end_stream: true };

    fsm.step(&send_hdrs)?;  // Idle -> Open
    fsm.step(&send_data)?;  // Open -> HalfClosedLocal
    fsm.step(&recv_hdrs)?;  // HalfClosedLocal -> Closed
    assert_eq(fsm.state(), StreamState.Closed);
    Result.Ok(())
}
```

Geçersiz geçişler `StreamTransitionError.InvalidTransition { state, event }`
olarak yüzeye çıkar; bağlantı sürücüsü bunları önem derecesine bağlı olarak
akış düzeyinde `PROTOCOL_ERROR` ile bir `RST_STREAM` ya da bağlantı düzeyinde
bir `GOAWAY` çerçevesine çevirir (RFC 9113 §5.4).

### Akış kimliği ayırma {#stream-id-allocation}

| Rol | Eşlik (Parity) | Yardımcı |
| --- | --- | --- |
| İstemci tarafından başlatılan | Tek | `next_client_stream_id(current) -> Maybe<UInt32>` |
| Sunucu itmesi (push) | Çift | `next_server_stream_id(current) -> Maybe<UInt32>` |

Her ikisi de 31 bitlik kimlik uzayı (`0x7FFFFFFF`) tükendiğinde `Maybe.None`
döndürür — sürücü bu durumda `GOAWAY` göndermeli ve bağlantıyı kapatmalıdır
(RFC 9113 §5.1.1).

## Hata modeli (`core.net.http2.error`) {#error-model-core-net-http2-error}

```verum
public type Http2Error is
    | ConnectionError { public code: ErrorCode, public reason: Text }
    | StreamError { public stream_id: UInt32, public code: ErrorCode, public reason: Text }
    | NeedMore
    | BadClientPreface
    | MalformedFrame(Text)
    | HpackError(Text)
    | FrameSizeExceeded { public size: Int, public limit: Int }
    | IoFailure(Text)
    | ExcessiveRstStream;
```

### `ErrorCode` sabitleri (RFC 9113 §7) {#errorcode-constants-rfc-9113-7}

| Onaltılık | Sabit | Anlam |
| --- | --- | --- |
| `0x00` | `NO_ERROR` | Temiz kapatma |
| `0x01` | `PROTOCOL_ERROR` | Genel protokol ihlali |
| `0x02` | `INTERNAL_ERROR` | Eş dahili hatası |
| `0x03` | `FLOW_CONTROL_ERROR` | Pencere muhasebesi tutarsız |
| `0x04` | `SETTINGS_TIMEOUT` | `SETTINGS` ACK çok uzun sürdü |
| `0x05` | `STREAM_CLOSED` | Kapalı bir akışta çerçeve alındı |
| `0x06` | `FRAME_SIZE_ERROR` | Çerçeve `MAX_FRAME_SIZE` sınırını aştı |
| `0x07` | `REFUSED_STREAM` | Sunucu akışı işlemeyi reddetti — yeniden denemek güvenli |
| `0x08` | `CANCEL` | İsteğe artık gerek yok |
| `0x09` | `COMPRESSION_ERROR` | HPACK durumu bozuldu — bağlantı için ölümcül |
| `0x0A` | `CONNECT_ERROR` | `CONNECT` tüneli başarısız oldu |
| `0x0B` | `ENHANCE_YOUR_CALM` | Kabul denetimi — geri çekil (`ExcessiveRstStream` ile de eşlenir) |
| `0x0C` | `INADEQUATE_SECURITY` | TLS parametreleri çok zayıf |
| `0x0D` | `HTTP_1_1_REQUIRED` | Eş bu istekte HTTP/2 konuşamıyor |

`connection_error(code, reason)` ve `stream_error(stream_id, code, reason)`,
ham `UInt32` kodunu `ErrorCode.new` içinde sararak ve `reason` değerini
klonlayarak `ConnectionError` ve `StreamError` değerleri oluşturur.

## Akış denetimi {#flow-control}

`DEFAULT_INITIAL_WINDOW_SIZE` (`65535`), her eşin bir `WINDOW_UPDATE`
almadan önce ne kadar `DATA` iletebileceğini sınırlar. Her `DATA` çerçevesi
hem akış düzeyindeki hem de bağlantı düzeyindeki pencereleri azaltır; negatif
bir pencere `FLOW_CONTROL_ERROR` hatasıdır. Kablo katmanı çerçeve ilkellerini
izler ve doğrular; BDP güdümlü pencere otomatik ayarlaması ve akış başına
zamanlama bağlantı sürücüsü katmanına (`core.net.weft.http2` gibi) aittir.

## Bilinen sınırlamalar {#known-limitations}

- RFC 7540 §5.3 öncelik bağımlılık ağacı uygulanmamıştır (RFC 9113'te genişletilebilir öncelikler lehine kullanımdan kaldırılmıştır).
- Otomatik BDP pencere ayarlaması ve tam bağlantı çoklama bu kablo katmanı modülünün üzerinde yer alır.
- ALPN anlaşması (`h2`) `core.net.tls` tarafından yürütülür ve HTTP/2 sürücüsüne geçirilir.

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.net.http2` (şemsiye) | **partial** | [core-tests/net/http2](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2) |
| `core.net.http2.error` | **stable** | [core-tests/net/http2/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/error) |
| `core.net.http2.hpack` | **stable** | [core-tests/net/http2/hpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/hpack) |
| `core.net.http2.static_table` | **stable** | [core-tests/net/http2/static_table](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/static_table) |
| `core.net.http2.stream` | **stable** | [core-tests/net/http2/stream](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/stream) |
| `core.net.http2.frame` | **partial** | [core-tests/net/http2/frame](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/frame) |
| `core.net.http2.settings` | **partial** | [core-tests/net/http2/settings](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/settings) |
| `core.net.http2.huffman` | **partial** | [core-tests/net/http2/huffman](https://github.com/verum-lang/verum/tree/main/core-tests/net/http2/huffman) |

## Ayrıca bkz. {#see-also}

- [`core.net.http3` / `core.net.h3`](/tr/docs/stdlib/net/http3/) — Huffman tablosunu ve statik tablo modelini paylaşan HTTP/3 + QPACK.
- [`core.net.tls13`](/tr/docs/stdlib/net/tls/) — `h2` ALPN tanımlayıcısını müzakere eden TLS 1.3 el sıkışması.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — HTTP/2 bağlantılarını tümleştiren HTTP sunucu çerçevesi.
- [`core.compress`](/tr/docs/stdlib/compress) — yük sıkıştırması HPACK içinde değil, HTTP/2 çerçevelemesinin üzerinde yer alır.
