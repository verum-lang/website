---
sidebar_position: 1
title: "core.net.h3 ve core.net.http3 — HTTP/3 + QPACK"
description: "QUIC üzerinden saf Verum HTTP/3 (RFC 9114), QPACK (RFC 9204), genişletilebilir öncelikler (RFC 9218), sunucu itmesi (server push), akış ve WebTransport."
status: partial
status_detail: "Yorumlayıcı uyumluluk testleri tüm HTTP/3 ve QPACK paketlerinde geçer: core.net.h3.error ve core.net.http3.qpack kararlıdır, şemsiye net/h3 ve net/http3 paketleri ile h3/{frame, settings, request, connection, client, server, streaming, webtransport, priority, push, qpack.*} ve http3/{client, error, frame, server} kısmi kapsama sahiptir; yerel AOT denkliği ayrı olarak izlenmektedir."
locale: "tr"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "82e50a29179bf2a3"
slug: "/tr/docs/stdlib/net/http3"
---

# `core.net.h3` ve `core.net.http3` — HTTP/3 + QPACK {#core-net-h3-core-net-http3-http-3-qpack}

Verum'un saf Verum HTTP/3 yığını (`core/rings.toml` içinde **Halka 5 — domain**),
[`core.net.quic`](/tr/docs/stdlib/net/quic/) üzerinde HTTP/3, QPACK başlık
sıkıştırması, genişletilebilir öncelikler, sunucu itmesi (server push), akışlı
yanıt yazıcıları ve WebTransport uygular.

## Bir HTTP/3 katmanı seçme {#choosing-an-http3-layer}

| Gereksinim | Ad alanı | Temel türler ve giriş noktaları |
| --- | --- | --- |
| QUIC/UDP soketleri üzerinden canlı HTTP/3 istemcisi veya sunucusu | `core.net.http3` | `Http3Client`, `Http3Server`, `Http3Request`, `Http3Response`, `ALPN` |
| Sans-I/O RFC 9114 durum makinesi, özel aktarımlar veya deterministik testler | `core.net.h3` | `H3Connection`, `H3Frame`, `H3Settings`, `H3Request`, `H3Response`, `H3Server` |
| Durumsuz veya dinamik QPACK başlık sıkıştırması (RFC 9204) | `core.net.h3.qpack` / `core.net.http3.qpack` | `QpackSession`, `encode_field_section`, `decode_field_section`, `QpackEncoder`, `QpackDecoder` |
| Genişletilebilir HTTP öncelikleri (RFC 9218) ve Weft zamanlaması | `core.net.h3.priority` / `core.net.weft.h3_priority` | `H3Priority`, `PriorityUpdate`, `parse_header`, `PrioritySlot` |
| Sunucu itmesi (server push), geri basınçlı akışlı gövdeler veya WebTransport | `core.net.h3.{push, streaming, webtransport}` | `PushEmitter`, `H3StreamingResponse`, `WtSession`, `WebTransportHandler` |

## Hızlı başlangıç {#quick-start}

Bir UDP soketi açmadan yinelenen başlıklar, kuyruk başlıkları (trailers) ve açık bir `H3Settings` alan bölümü sınırı içeren bir `H3Response` oluşturun:

```verum
mount core.net.h3.request.{H3Response};
mount core.net.h3.qpack.{QpackHeaderField};
mount core.net.h3.settings.{H3Settings};

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}

fn main() {
    let response = example_response();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(response.status, 404_u16);
    assert_eq(response.trailers.len(), 1);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"h3 ok: status={response.status}, body={response.body.len()}B\n");
}
```

## Belirtim uyumu {#specification-alignment}

| Belirtim | Başlık | Kapsam |
| --- | --- | --- |
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Çerçeve kodeği, `SETTINGS`, tek yönlü denetim/itme akışları, istekler, yanıtlar, sunucu itmesi |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: Field Compression for HTTP/3 | 99 girdili statik tablo, dinamik tablo, ön ekli tamsayılar, kodlayıcı/çözücü akışları, alan bölümleri |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | Extensible Prioritization Scheme for HTTP | `priority` başlığı, `PRIORITY_UPDATE` çerçeveleri, `H3Priority` sıralaması |
| [RFC 7541 Ek B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman tablosu | HPACK ve QPACK için paylaşılan kanonik Huffman kodeği |

## `core.net.h3` ve `core.net.http3` {#core-net-h3-vs-core-net-http3}

HTTP/3 yığını, tek bir kablo sabiti ve hata kodu doğruluk kaynağını paylaşan
işbirliği yapan iki ad alanına bölünmüştür:

- **`core.net.h3`**, **sans-I/O protokol motorudur**: RFC 9114 aktarım çerçeveleri (`H3Frame`), `H3Settings`, `H3Connection` durum makinesi, `H3Request`/`H3Response`, tam QPACK kodekleri (`static_table`, `dynamic_table`, `integer`, `huffman`, `instructions`, `encoder`, `decoder`, `session`), RFC 9218 öncelikleri (`H3Priority`), sunucu itmesi (`PushEmitter`), geri basınçlı akış (`H3DataSink`/`H3StreamingResponse`), WebTransport oturum ilkelleri (`WtSession`) ve türlendirilmiş protokol ön yüzleri (`H3Client`/`H3Server`).
- **`core.net.http3`**, doğrudan `core.net.h3` ve `core.net.quic.{QuicConnection, QuicListener, QuicStream}` üzerine kurulu **canlı QUIC çalışma zamanı katmanıdır**: şemsiyesi `Http3Client`, `Http3Server`, `ALPN = "h3"`, `Http3Error`, `Http3ErrorCode`, `H3FrameType`, `Http3Frame` ve HTTP/2 `HeaderField` değerlerini kabul eden `QpackEncoder`/`QpackDecoder` bağdaştırıcılarını yeniden dışa aktarır (`Http3Response` `core.net.http3.client` içinde, `Http3Request`/`Http3RequestHandle` ise `core.net.http3.server` içinde yer alır). Hata kodu türü doğrudan `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` ile birleştirilmiştir ve `core.net.http3.frame`, RFC 9114 çerçeve türü (`FT_*`) ve `SETTINGS` (`SETTING_*`) sabitlerini doğrudan `core.net.h3.frame` içinden alır.

Gerçek QUIC ağ bağlantıları açarken `core.net.http3.{Http3Client, Http3Server}`
kullanın. Özel bir aktarımı sürerken, deterministik test yaparken veya
HTTP/3 ile QPACK kodeklerini `core.net.weft.h3` (`WeftH3Config`, `WeftH3Server<H>`,
`WeftH3RequestHandler<H>`) ve `core.net.weft.http3` (`WeftQuicConfig`,
`Http3WeftServer<H>`) gibi vekil sunuculara ve çatılara gömerken doğrudan
`core.net.h3.*` kullanın.

## Modül haritası {#module-map}

| İlgi alanı | Modül | Temel türler ve işlevler |
| --- | --- | --- |
| Çerçeve kodeği | `core.net.h3.frame` | `H3Frame`, `H3FrameError`, `UniStreamType`, `encode_frame`, `decode_frame` |
| Ayarlar | `core.net.h3.settings` | `H3Settings`, `defaults`, `with_field_section_limit`, `from_entries`, `to_entries` |
| İstekler / yanıtlar | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method`, `parse_request_from_fields`, `parse_response_from_fields` |
| Bağlantı durum makinesi | `core.net.h3.connection` | `H3Connection`, `H3Role`, `H3Phase`, `StreamWrite`, `new_client`, `new_server`, `on_bidi_stream`, `on_uni_stream` |
| Öncelik (RFC 9218) | `core.net.h3.priority` | `H3Priority`, `PriorityUpdate`, `PriorityUpdateTarget`, `PriorityParseError`, `parse_header`, `encode_header` |
| Sunucu itmesi (RFC 9114 §4.6) | `core.net.h3.push` | `PushEmitter`, `PushReservation`, `PushError`, `PUSH_STREAM_TYPE` |
| Akışlı gövdeler | `core.net.h3.streaming` | `H3DataSink`, `H3DataDrain`, `H3StreamWriter`, `H3StreamingResponse`, `BytesWriter`, `CallbackWriter` |
| WebTransport | `core.net.h3.webtransport` | `SessionId`, `WtConnectRequest`, `WtSession`, `WtBidirectional`, `WtUnidirectional`, `WebTransportHandler` |
| QPACK kodlayıcı / çözücü | `core.net.h3.qpack.{encoder, decoder}` | `encode_field_section`, `decode_field_section`, `QpackHeaderField` |
| QPACK oturumu | `core.net.h3.qpack.session` | `QpackSession`, `QpackProgress` |
| QPACK tabloları | `core.net.h3.qpack.{static_table, dynamic_table}` | `STATIC_TABLE_SIZE` (`99`), `get`, `find`, `DynamicTable`, `DynEntry` |
| QPACK aktarım ilkelleri | `core.net.h3.qpack.{instructions, integer, huffman}` | Kodlayıcı/çözücü akış yönergeleri, RFC 9204 §4.1.1 ön ekli tamsayılar, RFC 7541 §B Huffman |
| Protokol ön yüzleri | `core.net.h3.{client, server}` | `H3Client`, `ClientOptions`, `H3Server`, `ServerOptions`, `H3Handler` |
| Hatalar | `core.net.h3.error` | `H3Error`, `H3ErrorCode` (`H3_NO_ERROR` .. `H3_VERSION_FALLBACK`, QPACK kodları `0x0200`–`0x0202`) |
| Canlı QUIC çalışma zamanı istemcisi | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Canlı QUIC çalışma zamanı sunucusu | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Çalışma zamanı bağdaştırıcıları | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `H3_SETTINGS_*` (`core.net.h3.frame` kaynağından), `QpackEncoder`, `QpackDecoder`, `Http3Error`, `Http3ErrorCode` (`core.net.h3.error.H3ErrorCode` yeniden dışa aktarımı) |

## İstek ve yanıt verileri {#request-and-response-data}

`H3Request.get(authority, path)` ve `H3Request.post(authority, path, body)`
istek oluşturur ve `.with_header(name, value)` alanları ekleme sırasıyla sona
ekler. Her `QpackHeaderField` genel `name` ve `value` alanları sunar.
`H3Request.body_bytes()` yükü ödünç alır ve `into_parts()` isteği
`(method, scheme, authority, target, headers, body)` olarak tüketir.

`H3Connection.send_response(stream_id, &response)`; `:status` ile başlayan
bir `HEADERS` çerçevesi, boş olmayan yükler için bir `DATA` çerçevesi ve
boş olmayan kuyruk başlıkları (trailers) için `FIN` ayarlı bir sondaki
`HEADERS` çerçevesi kuyruğa alır. `(stream_id, bytes, fin)` çıkarmak için
`drain_outbound()` ve `StreamWrite.into_parts()` çağrısı yapın. Eşler
baytları artımlı olarak teslim edebilir; `take_request()` ve
`take_response(stream_id)` `FIN` sonrasında tamamlanmış iletileri bir kez
döndürür. Bilgilendirici `1xx` yanıtları akışı son yanıt için açık tutarken,
ilk `HEADERS` öncesi `DATA` veya çerçeve ortasında `FIN` protokol hataları
döndürür.

Weft (`core.net.weft.h3_conversion`) ile köprü kurarken hedefler ilk `?`
işaretinde bölünür (olmayan sorgu `/cogs` ile boş sorgu `/cogs?` ayırt
edilir), yetki `host` ile eşlenir, yinelenen başlıklar sırayı korur, `TRACE`
`Method.Trace` ile eşlenir ve tanınmayan yöntemler `WeftError.MethodNotAllowed`
döndürür.

:::note{title="macOS yerel derleyici notu"}
HTTP/3 yanıt dönüşümü ve QPACK Huffman çözme yolları yorumlayıcıda çalışır;
yerel macOS AOT derlemesi şu anda Huffman çözücüsünün sabit boyutlu çalışma
dizisini ve Weft dönüşümünde denetim akışı boyunca paketlenmiş dizi
okumalarını reddetmektedir.
:::

## Birleşik hata kodları ve kablo sabitleri {#unified-error-codes-and-wire-constants}

`core.net.http3`, kablo tablolarını yinelemek yerine `core.net.h3` içindeki
protokol tanımlarını doğrudan yeniden kullanır:

- **`core.net.http3.error`**: hata kodlarını `public mount core.net.h3.error.H3ErrorCode as Http3ErrorCode;` ile birleştirir; böylece `Http3ErrorCode` ve `H3ErrorCode`, `Display`, `Debug`, `PartialEq` ve `Eq` ile birlikte tüm RFC 9114 §8.1 (`0x0100`–`0x0110`) ve RFC 9204 §6 (`0x0200`–`0x0202`) sabitlerini taşıyan özdeş türdür.
- **`core.net.http3.frame`**: `H3FrameType.to_u64` için `core.net.h3.frame` içinden RFC 9114 çerçeve türü sabitlerini (`FT_DATA`, `FT_HEADERS`, `FT_CANCEL_PUSH`, `FT_SETTINGS`, `FT_PUSH_PROMISE`, `FT_GOAWAY`, `FT_MAX_PUSH_ID`) bağlar ve `H3_SETTINGS_QPACK_MAX_TABLE_CAPACITY`, `H3_SETTINGS_MAX_FIELD_SECTION_SIZE` ile `H3_SETTINGS_QPACK_BLOCKED_STREAMS` sabitlerini doğrudan `core.net.h3.frame.{SETTING_QPACK_MAX_TABLE_CAPACITY, SETTING_MAX_FIELD_SECTION_SIZE, SETTING_QPACK_BLOCKED_STREAMS}` olarak takma adlandırır.

## Bağlantı ayarları ve aktarım ön yüzleri {#connection-settings-and-transport-facades}

- `H3Settings.defaults()`, `MAX_FIELD_SECTION_SIZE` (`0x06`) ayarını atlar;
  açık bir sınır bildirmek için (`0` dahil) `with_field_section_limit(max)`
  çağrısı yapın. Ayarları `ClientOptions.with_settings` veya
  `ServerOptions.with_settings` işlevine geçin.
- `core.net.h3` içinde `H3Server.bind` gerçek bir UDP uç noktası açar (`port 0`
  geçici bir port atar, `local_addr()` ile incelenir, `close().await` ile
  serbest bırakılır) ve tamamlanan her isteği bir kapanışa (`run`) veya
  `H3Handler.serve` (`run_with`) işlevine dağıtır. Weft uygulamaları için
  `core.net.weft.h3`, `H3Server` yapısını `WeftH3Config` (`server`,
  `with_max_concurrent_requests`, `with_alpn`, `with_idle_timeout`),
  `WeftH3Server<H>` (`bind`, `shutdown_token`, `shutdown`, `serve`) ve
  `WeftH3RequestHandler<H>` (`H3Handler` uygulayan) ile sarmalar. Buna karşılık
  `core.net.h3.client.H3Client` şu anda bir taslak aktarım okuma/yazma çifti
  bağlar — UDP üzerinden canlı QUIC istemci G/Ç'si için **`core.net.http3.Http3Client`**
  kullanın.
- `H3Client.connect` ve `H3Client.connect_resumed` (`core.net.h3.client`),
  konak içeren HTTPS URL'lerini doğrular (varsayılan port `443`, köşeli
  parantezli IPv6 değişmezlerini işler, `:authority` içinden kullanıcı
  bilgisini ve yolu soyar) ve `connect_resumed` eş çözümlemeden önce oturum
  biletinin iznini aşan sürdürülmüş erken veriyi reddeder.
  `Http3Client.connect(peer: &SocketAddr, config: QuicConfig)` doğrudan
  çözümlenmiş bir `SocketAddr` adresine bağlanır.

## QPACK (`core.net.h3.qpack` ve `core.net.http3.qpack`) {#qpack-core-net-h3-qpack-core-net-http3-qpack}

[QPACK](/tr/docs/stdlib/net/http3/qpack), 99 girdili bir statik tablo,
değişmezler/Huffman dizgeleri ve ayrılmış tek yönlü kodlayıcı ve çözücü
akışları üzerinden eşitlenen isteğe bağlı bir dinamik tablo kullanarak
başlıkları sıkıştırır.

- Durumsuz yalnızca-statik çerçeveleme için `encode_field_section` / `decode_field_section` (veya `QpackSession.new(0, 0)`) kullanın.
- Dinamik tablo sıkıştırması için `QpackSession.new(encoder_cap, decoder_cap)` (veya `core.net.http3.qpack.{QpackEncoder, QpackDecoder}`) oluşturun ve kodlayıcı güncellemeleri ile çözücü onaylarını sırayla değiş tokuş edin. Kod çözme `QpackProgress.Blocked` döndürdüğünde başlık bloğunu saklayın ve ek kodlayıcı akışı baytlarını uyguladıktan sonra yeniden deneyin.

## Öncelikler (`core.net.h3.priority`) {#priorities-core-net-h3-priority}

`H3Priority`, RFC 9218 aciliyetini (`0..=7`, `0` en yüksek, varsayılan `3`)
ve artımlı teslimatı (`Bool`, varsayılan `false`) modeller. Alanları özeldir;
bunları `urgency(&self) -> UInt8`, `is_incremental(&self) -> Bool` üzerinden
okuyun ve öncelik sırasını `beats(&self, other: &H3Priority) -> Bool` ile
karşılaştırın:

```verum
mount core.net.h3.priority.{H3Priority, parse_header};

fn inspect_priority() {
    let p = parse_header("u=1, i".as_bytes())
        .unwrap_or(H3Priority.default());

    assert_eq(p.urgency(), 1_u8);
    assert(p.is_incremental());
    assert(p.beats(&H3Priority.default()));
}
```

`H3Priority` tavsiye niteliğindedir; zamanlayıcılar ve Weft'in
`core.net.weft.h3_priority.PrioritySlot` yapısı bunu açıkça tüketir.

## Protokol değişmezleri {#protocol-invariants}

| Değişmez | Modül |
| --- | --- |
| Dinamik tablo bayt doluluğu asla uzlaşılan kapasiteyi aşmaz; başvurulan girdiler çıkarılmaz | `core.net.h3.qpack.dynamic_table` |
| Kanonik RFC 7541 Ek B Huffman çözücüsü EOS sembollerini ve geçersiz dolguyu reddeder | `core.net.h3.qpack.huffman` |
| Denetim, itme ve QPACK tek yönlü akış türleri çerçeve dağıtımından önce doğrulanır | `core.net.h3.{frame, connection}` |

## Derinlemesine sayfalar {#deep-dive-pages}

- [Çerçeveler (RFC 9114 §7)](/tr/docs/stdlib/net/http3/frames) — tüm çerçeve varyantları, akış türü ön ekleri, yasallık kuralları, `SETTINGS` kimlikleri, `GOAWAY`.
- [QPACK (RFC 9204)](/tr/docs/stdlib/net/http3/qpack) — ön ekli tamsayılar, statik/dinamik tablolar, kodlayıcı/çözücü akış yönergeleri, Huffman kodeği, oturum API'si.
- [Öncelik (RFC 9218)](/tr/docs/stdlib/net/http3/priority) — `H3Priority`, `PriorityUpdate`, Structured-Header ayrıştırma ve Weft `PrioritySlot`.
- [Sunucu itmesi (RFC 9114 §4.6)](/tr/docs/stdlib/net/http3/server-push) — `PushEmitter`, `PushReservation`, `MAX_PUSH_ID` ve `CANCEL_PUSH`.

## Durum {#status}

| Alt modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core.net.h3` (şemsiye) | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.h3.error` | **stable** | [core-tests/net/h3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3/error) |
| `core.net.http3` (şemsiye) | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.h3.{frame, settings, request, connection, client, server, streaming, webtransport, priority, push}` ve `core.net.h3.qpack.*` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3.error` | **partial** | [core-tests/net/http3/error](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/error) |

## Ayrıca bkz. {#see-also}

- [`core.net.quic`](/tr/docs/stdlib/net/quic/) — HTTP/3 akışlarını taşıyan QUIC v1 aktarımı.
- [`core.net.tls13`](/tr/docs/stdlib/net/tls/) — ALPN `"h3"` üzerinde uzlaşan TLS 1.3 el sıkışması.
- [`core.net.http2`](/tr/docs/stdlib/http2) — Huffman kod kitabını paylaşan HTTP/2 + HPACK.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — HTTP/3 işleyicilerini ve önceliklerini bütünleştiren HTTP sunucu çatısı.
