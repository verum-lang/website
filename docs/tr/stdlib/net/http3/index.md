---
sidebar_position: 1
title: "core.net.h3 — HTTP/3 + QPACK"
description: "Saf Verum HTTP/3 (RFC 9114) + QPACK (RFC 9204) + genişletilebilir öncelikler (RFC 9218) — core.net.quic aktarımı üzerinde istemci ve sunucu ön yüzleri."
locale: "tr"
canonicalId: "stdlib/net/http3/index"
canonicalSha256: "81a44d8a5e5e26ed"
slug: "/tr/docs/stdlib/net/http3"
---

# `core.net.h3` — HTTP/3 + QPACK {#core-net-h3-http-3-qpack}

HTTP/3, QPACK başlık sıkıştırması ve genişletilebilir öncelikler şemasının
saf Verum uygulaması:

| Belirtim | Başlık | Kapsam |
|------|-------|-------|
| [RFC 9114](https://datatracker.ietf.org/doc/html/rfc9114) | HTTP/3 | Çerçeve katmanı, SETTINGS, akışlar, istekler, yanıtlar |
| [RFC 9204](https://datatracker.ietf.org/doc/html/rfc9204) | QPACK: HTTP/3 için Alan Sıkıştırma | Statik + dinamik tablolar, kodlayıcı ve çözücü durumu |
| [RFC 9218](https://datatracker.ietf.org/doc/html/rfc9218) | HTTP için Genişletilebilir Önceliklendirme Şeması | `priority` başlığı / `PRIORITY_UPDATE` çerçevesi |
| [RFC 7541 Ek B](https://datatracker.ietf.org/doc/html/rfc7541) | Huffman tablosu | QPACK dizge kodlaması tarafından yeniden kullanılır |

`core.net.h3`, [`core.net.quic`](/tr/docs/stdlib/net/quic/) üzerinde
RFC 9114 çerçeve kodlayıcı/çözücüsünü, RFC 9204 QPACK kodlayıcı/çözücüsünü,
RFC 9218 önceliklerini ve protokol durum makinesini sağlar. Bunun yanında
`core.net.http3`, doğrudan `core.net.quic.{QuicConnection, QuicListener, QuicStream}`
üzerinde canlı saf Verum `Http3Client` ve `Http3Server` çalışma zamanını
dışa aktarır ve başlık sıkıştırması için `core.net.h3.qpack` modülünü yeniden
kullanır. QUIC katmanı akışları sağlar; HTTP/3 çerçeveleri bunların içinde akar
ve QPACK, RFC'nin öngördüğü biçimde yön başına bir çift ayrılmış tek yönlü
akış kullanır.

## Modül haritası {#module-map}

| Sorumluluk | Modül | Temel türler |
|---------|--------|-----------|
| Çerçeve katmanı (DATA / HEADERS / SETTINGS / CANCEL_PUSH / …) | `core.net.h3.frame` | `H3Frame`, `H3FrameError` |
| Ayarlar | `core.net.h3.settings` | `H3Settings`, `H3SettingsId` |
| İstekler / yanıtlar | `core.net.h3.request` | `H3Request`, `H3Response`, `H3Method` |
| İstemci ön yüzü | `core.net.h3.client` | `H3Client`, `ClientOptions`, `H3ClientError` |
| Sunucu ön yüzü | `core.net.h3.server` | `H3Server`, `ServerOptions`, `H3Handler`, `H3ServerError` |
| Bağlantı sürücüsü | `core.net.h3.connection` | `H3Connection`, `new_client`, `new_server`, `on_bidi_stream` |
| Öncelik (RFC 9218) | `core.net.h3.priority` | `Priority`, `Urgency`, `Incremental` |
| QPACK kodlayıcı | `core.net.h3.qpack.encoder` | `encode_field_section` |
| QPACK çözücü | `core.net.h3.qpack.decoder` | `decode_field_section`, `QpackHeaderField` |
| QPACK statik tablosu (99 girdi) | `core.net.h3.qpack.static_table` | `STATIC_TABLE_SIZE`, `get`, `find` |
| QPACK dinamik tablosu | `core.net.h3.qpack.dynamic_table` | `DynamicTable`, kapasite + çıkarma (eviction) |
| Huffman (RFC 7541 Ek B) | `core.net.h3.qpack.huffman` | `encode`, `decode`, kanonik tablo |
| Hatalar | `core.net.h3.error` | `H3Error`, `H3ErrorCode` |
| Canlı QUIC çalışma zamanı istemcisi | `core.net.http3.client` | `Http3Client`, `Http3Response` |
| Canlı QUIC çalışma zamanı sunucusu | `core.net.http3.server` | `Http3Server`, `Http3Request`, `Http3RequestHandle` |
| Çalışma zamanı HTTP/3 çerçeveleme ve QPACK | `core.net.http3.{frame, qpack, error}` | `Http3Frame`, `H3FrameType`, `QpackEncoder`, `QpackDecoder`, `Http3Error` |

## İstek ve yanıt verileri {#request-and-response-data}

`H3Request.get(authority, path)` ve `H3Request.post(authority, path, body)`
istekler oluşturur. Bir alan eklemek için `with_header(name, value)` çağırın.
Döndürülen bir `H3Response`, durum kodunu, sıralı başlıklarını, gövde
baytlarını ve art başlıklarını (trailers) sunar. Her `QpackHeaderField`
genel `name` ve `value` alanlarına sahiptir. Yinelenen adlar eklenme
sıralarını korur.

`H3Request.body_bytes()` yükü ödünç alır. Bir isteği `into_parts()` ile
tüketmek; yöntemini, şemasını, yetkisini, istek hedefini, sıradan alanlarını
ve gövdesini bu sırayla verir. Weft hedefi ilk `?` işaretinden böler. `/cogs`
ve `/cogs?` hedefleri sırasıyla yok sayılan (absent) bir sorgu ve boş bir
sorgu üretir. HTTP/3 yetkisi `host` değerini sağlar. Diğer yinelenen başlık
alanları sıralarını korur. Uzantı yöntemi `TRACE`, `Method.Trace` ile eşleşir
ve desteklenmeyen bir yöntem `WeftError.MethodNotAllowed` döndürür.

Bir yanıtta yinelenen alanlar sağlamak için her değeri bir `Headers` içine
ekleyin ve `Response.with_headers(headers)` yöntemine iletin. Weft dönüşümü
durumu, sıralı alanları ve gövdeyi korur. macOS'ta yerel derleyici, denetim
akışı boyunca paketlenmiş bir diziyi okuyan bir dönüşümü reddeder; yorumlayıcı
aynı dönüşümü yürütür.

```verum
mount core.net.h3.request.H3Response;
mount core.net.h3.qpack.QpackHeaderField;

fn example_response() -> H3Response {
    let mut response = H3Response.status(404_u16)
        .with_header("vary", "accept-encoding")
        .with_header("vary", "origin");
    let body: List<Byte> = [0_u8, 255_u8];
    response.body = body;
    response.trailers.push(QpackHeaderField { name: "server", value: "" });
    response
}
```

`H3Connection.send_response(stream_id, &response)`, başında `:status` bulunan
bir `HEADERS` çerçevesini, boş olmayan gövde için bir `DATA` çerçevesini ve
boş olmayan art başlıklar için ikinci bir `HEADERS` çerçevesini kuyruğa alır.
Kuyruğa alınan yazma işlemi `FIN` taşır. Kodlanmış akış baytlarını almak için
`drain_outbound()` çağırın.

Akış kimliğini, baytları ve `FIN` bayrağını almak için her giden `StreamWrite`
üzerinde `into_parts()` çağırın. Bir eş çerçeveyi bayt bayt alabilir.
`take_request()` ve `take_response(stream_id)` tamamlanan iletileri `FIN`
sonrasında bir kez teslim eder. Bilgilendirme yanıtları akışı son yanıt için
açık bırakır. Bir yanıtın art başlıkları ilk başlıklarından ayrı tutulur.
İlk başlıklardan önce gelen `DATA` ve kısmi bir çerçeve içindeki `FIN`
hatadır. Bu gönderme ve alma yolları yorumlayıcıda yürütülür; macOS'ta yerel
derleme, Huffman çözücünün sabit boyutlu çalışma dizisinde durur.

## Bağlantı ayarları ve aktarım {#connection-settings-and-transport}

`H3Settings.defaults()`, alan bölümü boyutu sınırını belirtilmemiş bırakır.
Sıfır dahil sonlu bir sınır duyurmak için `with_field_section_limit(maximum)`
kullanın. Ortaya çıkan ayarları `ClientOptions.with_settings` veya
`ServerOptions.with_settings`'e iletin. Bağlantı bunları ilk denetim akışı
çerçevesinde yazar. Bkz. [HTTP/3 çerçeveleri](/tr/docs/stdlib/net/http3/frames).

HTTP/3 bağlantı sürücüsü QUIC akış baytlarını kabul eder ve giden yazmaları
kuyruğa alır. Yüksek düzeyli istemci bir eşi çözümler ve HTTP/3 durumunu
kurar. Aktarım okuması boş bir yığın döndürür ve yazması yığını atar; bu
nedenle bu ön yüz üzerinden yapılan bir istek ağ yanıtı almaz.
`H3Server.bind` bir UDP uç noktası açar ve geçersiz bir adres veya dolu bir
port için bağlama hatası döndürür. Uygun bir port istemek için port sıfır
geçin, bağlı adresi `local_addr()` ile okuyun ve `close().await` ile serbest
bırakın. Tamamlanan her istek için işleyici bir kez çağrılır. Sunucu gövdeyi
kimliği doğrulanmış QUIC akışından okur ve yanıt başlıkları ile gövdesini
aynı akış üzerinden gönderir. Dinleyici, sahibi olan görev iptal edildiğinde
soketini serbest bırakır.

Her iki istemci kurucusu da ana bilgisayar adı içeren bir HTTPS URL'si
gerektirir. Yetki bir port belirtmediğinde port 443'ü kullanırlar ve açık
portları HTTP yetkisinde korurlar. Köşeli ayraçlı bir IPv6 değişmezi yerel
olarak ayrıştırılır. Kullanıcı bilgisi ve istek yolu yetkiden hariç tutulur.
Devam ettirilen kurucu, biletin izninden daha büyük erken veriyi (early data)
eşi çözümlemeden önce reddeder.

Yüksek düzeyli istemci `get(path)`, `post(path, content_type, body)` ve
`send(&request)` yöntemlerini sunar. Sunucu, `run(handler)` ile bir kapanış
(closure) veya `run_with(handler)` ile bir `H3Handler.serve(&self, req)`
uygulamasını kabul eder.

## QPACK {#qpack}

[QPACK](./qpack.md), HTTP başlık alanlarını 99 girdilik statik bir tablo,
düz metin dizgeleri ve isteğe bağlı bir dinamik tablo kullanarak kodlar.
Kodlayıcı, tablo değişikliklerini ayrı bir akışta gönderir. Bir alan bölümü,
ihtiyaç duyduğu bir girdiden önce gelebilir.

### Tek oturum, her iki yön {#one-session-both-directions}

Her iki denetim akışını da kendiniz yönettiğinizde `core.net.h3.qpack.QpackSession`
kullanın. `new` için ilk argüman kodlayıcı tablosunu, ikincisi ise çözücü
tablosunu sınırlar. Her iki kapasite de sıfıra ayarlandığında, `encode_field_section`
ve `decode_field_section` herhangi bir denetim akışı trafiği olmadan çalışır.

Dinamik başvurular için kodlayıcı kapasitesini ayarlayın ve `encode_stream`
ile `decode_stream` yöntemlerini akış kimliği ve engellenen akış sınırı ile
çağırın. Kodlayıcı güncellemelerini ve çözücü geri bildirimini sırayla değiş
tokuş edin. Çözme `QpackProgress.Blocked` döndürdüğünde, özgün bloğu saklayın
ve kodlayıcı güncellemelerini işledikten sonra yeniden deneyin. Yeniden
denemeleri ve iptali çağıran taraf zamanlar.

### Bilinen yanıt test kapsamı {#known-answer-test-coverage}

| Test | Dosya |
|------|------|
| Statik tablo — 99 girdi + aralık dışı reddi | `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr` |
| Huffman gidiş-dönüşü (RFC 7541 §C.4 + 256 baytlık stres) | `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr` |
| Kodlayıcı/çözücü gidiş-dönüşü (4 gösterim varyantı) | `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr` |

## Öncelikler {#priorities}

`core.net.h3.priority`, `priority` başlığını (RFC 9218 §4) ve `PRIORITY_UPDATE`
çerçevesini (§6) ayrıştırır. Öncelikler iki parametre taşır:

- `u` — **aciliyet (urgency)**, 0–7 tamsayı (0 en yüksek), varsayılan 3.
- `i` — **artımlı (incremental)**, mantıksal değer, varsayılan `false`.
  `true` olduğunda sunucu, aynı aciliyet düzeyindeki birden çok eşzamanlı
  istekten gelen `DATA` parçalarını iç içe (interleave) gönderebilir.

```verum
// Tür `H3Priority`'dir ve `urgency` / `incremental` erişimci yöntemleri değil,
// ALANLARDIR. `Urgency` diye bir tür yoktur — aciliyet, RFC 9218 §4.1 uyarınca
// 0..7 aralığında bir `UInt8` değeridir (0 = en yüksek, varsayılan 3).
mount core.net.h3.priority.{H3Priority, parse_header};

// `parse_header` SERBEST bir işlevdir ve Text değil bayt olarak ham başlık
// DEĞERİNİ alır — `H3Priority.parse` yoktur.
let p = parse_header(&"u=1, i".as_bytes())
    .unwrap_or(H3Priority.default());
let _ = (p.urgency, p.incremental);        // UInt8, Bool
```

Öncelikler birer ipucudur — sunucu taraflı zamanlayıcı giden `DATA` çerçevelerini
sıralamak için bunları kullanır, ancak bunlara uymakla yükümlü değildir (§5 uyarınca).

## İyileştirme sözleşmeleri {#refinement-contracts}

H3 değişmezleri (H3'ün büyük kısmı bayt düzeyinde taşıma işlemidir, ancak QPACK
dinamik tablosu bir değişmez taşır):

| Değişmez | Modül |
|-----------|--------|
| Dinamik tablo boyutu ≤ müzakere edilen kapasite | `qpack.dynamic_table` |
| HEADERS çerçevesi Huffman ağacı iyi biçimli (RFC 7541 Ek B) | `qpack.huffman` |
| Denetim akışı kimliği < 4 (ayrılmış) | `connection` |

## Derinlemesine sayfalar {#deep-dive-pages}

- [Çerçeveler (RFC 9114 §7)](/tr/docs/stdlib/net/http3/frames) — 7 çerçeve türünün
  tümü bayt düzeyinde kesin olarak, denetim-karşı-istek yasallığı, SETTINGS tanımlayıcıları.
- [QPACK (RFC 9204)](/tr/docs/stdlib/net/http3/qpack) — statik + dinamik tablo,
  ön ekli tamsayı kodlayıcı/çözücüsü, Huffman, kodlayıcı / çözücü akış yönergeleri, alan bölümleri.
- [Öncelik (RFC 9218)](/tr/docs/stdlib/net/http3/priority) — H3Priority,
  PRIORITY_UPDATE çerçeveleri, Structured-Header ayrıştırma.
- [Sunucu itmesi (§4.6 + §7.2.5)](/tr/docs/stdlib/net/http3/server-push) —
  PushEmitter, push_id yaşam döngüsü, MAX_PUSH_ID / CANCEL_PUSH.

## Durum {#status}

`core.net.h3` ve `core.net.http3`; saf Verum HTTP/3 çerçeve kodlayıcı/çözücüsünü,
statik ve dinamik tablolu QPACK ilkellerini, RFC 9218 öncelik ayrıştırmasını,
sunucu itme yayıcısını ve istemci/sunucu ön yüzlerini sağlar. `net/h3` ve
`net/http3` genelindeki uyumluluk kapsamı kısmidir; çerçeve, QPACK, öncelik ve
itme paketleri için yorumlayıcı kapsamının yanında hedefli yerel AOT denetimleri
(çerçeve türleri, varint'ler, DATA, GOAWAY, SETTINGS ve denetim akışı ön ekleri)
bulunur. Dinamik tablolu QPACK oturumları, engellenen akışlar için çağıranın
açık zamanlamasını gerektirir ve macOS'ta yerel derleme yukarıda belirtilen
paketlenmiş dizi ve Huffman çalışma dizisi indirme (lowering) sınırlamalarına
takılır. Alt modül başına uyumluluk satırları için `core-tests/INVENTORY.md`
dosyasına başvurun.

## Ayrıca bakınız {#see-also}

- [`core.net.quic`](/tr/docs/stdlib/net/quic/) — HTTP/3'ün üzerine oturduğu aktarım.
- [`core.net.tls13`](/tr/docs/stdlib/net/tls/) — QUIC tarafından tüketilen TLS 1.3 el sıkışması.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — sunucu tarafında H3'ün
  üzerinde yer alan ara katman (devre kesiciler, yeniden denemeler, hız sınırlayıcılar).
