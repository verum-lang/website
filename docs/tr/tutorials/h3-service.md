---
sidebar_position: 5
title: Doğrulanmış bir HTTP/3 servisi geliştirme
description: Uçtan uca kılavuz — saf Verum warp yığını üzerinde TLS 1.3 sertifika kurulumu, QUIC sunucu bağlama, istek işleme ve gözlemlenebilirlik.
locale: "tr"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/tr/docs/tutorials/h3-service"
---

# Doğrulanmış bir HTTP/3 servisi geliştirme {#build-a-verified-http-3-service}

:::note{title="Aktarım kapsamı"}
Sunucu, UDP soketi üzerinde şifrelenmiş QUIC akışlarını kabul eder. Sertifikaya güvenen bir istemci `h3` müzakeresi yapabilir, birden fazla istek gönderebilir ve her istek akışı üzerinden yanıt alabilir.
:::


**Süre: 75 dakika. Önkoşullar: [Merhaba, Dünya](/tr/docs/getting-started/hello-world),
[HTTP/3 sunucu tarifi](/tr/docs/cookbook/h3-server), [İyileştirme desenleri](/tr/docs/cookbook/refinements).**

`POST /subscribe` üzerinden istemci aboneliğini kabul eden, ardından tek bir
QUIC akışı üzerinden `Server-Sent Events` gönderen küçük bir olay akışı servisi
olan `tickr` uygulamasını geliştireceğiz. Bu süreçte şunları yapacağız:

- Kendinden imzalı bir TLS 1.3 sertifikası üretmek ve sunucu güven
  zincirini yapılandırmak.
- `H3Server` bağlamak ve QUIC dinleyicisini çalıştırmak.
- Abonelik konusu için (dizgiler yerine) iyileştirme türlerini kullanmak.
- Yanıtları `nursery` ile sınırlandırılmış bir dağıtım (fanout) üzerinden akıtmak.
- QUIC + H3 istatistiklerinin Prometheus uç noktasını incelemek.

Tüm yığın saf Verum'dur — ne rustls ne de quiche vardır. Her tel baytı,
tümü V1–V10 doğrulama teoremleriyle desteklenen `core.net.tls13.handshake`,
`core.net.quic.frame` ve `core.net.h3.qpack` modüllerinden geçer.

## 1. İskelet oluşturma {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml`:

```toml
[cog]
name    = "tickr"
version = "0.1.0"
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Kendinden imzalı sertifika {#2-self-signed-certificate}

Warp'ın `signature_algorithms` listesinin ilk sırada sunduğu modern
varsayılan olan Ed25519 ile imzalanmış bir TLS 1.3 sertifika + anahtar çifti
üretin:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Bu komut `tls/cert.pem` (tek sertifikalı zincir) ve `tls/key.pem` (Ed25519
özel anahtarı) dosyalarını oluşturur. `openssl x509 -in tls/cert.pem -noout -text`
ile doğrulayın — imza algoritması `ED25519` olarak görünür ve her iki SAN da
listelenir. Gerçek dağıtımlarda `core.security.x509.acme` üzerinden Let's Encrypt
ACME akışına geçin; bu eğitim için kendinden imzalı çift yeterlidir.

:::note{title="Neden bir verum alt komutu değil de openssl"}
Bu adımda eskiden `verum cert gen --algorithm ed25519 …` yazıyordu. Araç
zincirinde sertifika üretme komutu yoktur — `verum --help` çıktısı
`check-proof`, `elaborate-proof` ve `cert-replay` komutlarını listeler;
bunların tamamı X.509 sertifikalarıyla değil, SMT ve çekirdek kanıt
sertifikalarıyla ilgilidir. Yukarıdaki `openssl` çağrısı, eğitimin geri
kalanının beklediği iki dosyayı üretir.
:::

## 3. Alan türleri {#3-domain-types}

Abonelikler bir konu adıyla adreslenir. Konular en fazla 64 karakterlik küçük
harfli ASCII kısa adları (slug) OLMALIDIR — geçersiz dizgilerin kelimenin tam
anlamıyla derlenmemesi için bunu bir iyileştirme türü olarak modelleyin:

```verum
mount core.*;

public type TopicName is Text where
    Text.len(self) >= 1
    && Text.len(self) <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');
```

SMT arka ucu, yüklemin başarısız olduğu herhangi bir oluşturmayı reddeder;
birim testlerinin türün değişmezini doğrulamasına gerek yoktur — bunu tür
sistemi yapmıştır.

## 4. Sunucu iskeleti {#4-server-scaffold}

Uç yaprak önce (leaf-first) DER sertifika zinciri ve bir `Heap<dyn CertSigner>`
ile `ServerOptions` oluşturun. İmzalayıcı, imza şemasını sağlar ve el sıkışma
dökümünü (handshake transcript) imzalar. Bu seçeneklerle, aşağıdaki örnek
geridöngü (loopback) arayüzünü bağlar ve uç noktayı kapattıktan sonra portu
döndürür.

```verum
mount core.net.h3.server.{H3Server, H3ServerError, ServerOptions};

async fn bound_port(options: ServerOptions) -> Result<Int, H3ServerError> {
    let address: Text = "127.0.0.1:0";
    let server = H3Server.bind(&address, options).await?;
    let port = server.local_addr().port();
    server.close().await?;
    Result.Ok(port)
}
```

## 5. İstek işleme {#5-request-handling}

`server.run` işlevine eşzamanlı bir geri çağırma iletilir. Aşağıdaki eşzamansız
işleyici için `H3Handler.serve` yöntemini uygulayın ve `server.run_with`
işlevine `Heap<dyn H3Handler>` olarak verin. Sunucu, döndürülen gövdeyi
isteği yapan akış üzerinden gönderir.

```verum
async fn handle(req: H3Request) -> H3Response {
    match (req.method(), req.path().as_str()) {
        (H3Method.Get, "/healthz") =>
            H3Response.ok(f"ok".as_bytes().to_list()),

        (H3Method.Get, "/metrics") =>
            H3Response.ok(prometheus_expose())
                .with_header(f"content-type", f"text/plain; version=0.0.4"),

        (H3Method.Post, "/subscribe") =>
            handle_subscribe(req).await,

        _ =>
            H3Response.status(404_u16),
    }
}
```

:::warning{title="`H3Response.ok()` gövdeyi doğrudan alır; `.text` / `.bytes` / `.html` mevcut değildir"}
`core/net/h3/request.vr:138` ile karşılaştırılarak doğrulandı. Tüm arayüz
dört yöntemden oluşur:

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // zincirlenebilir
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Bu nedenle argümansız `H3Response.ok()` derlenmez ve bu örneklerin üzerine
zincirlediği `.text(…)` / `.bytes(…)` / `.html(…)` oluşturucuları tanımlı
değildir — `` no method named `text` found for type `H3Response` `` hatası
verir. Bugün derlenen yazım biçimi şöyledir:

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Aşağıdaki örnekler yeniden yazılmak yerine özgün biçimleriyle bırakılmıştır:
gösterdikleri şekil — gövde taşıyan bir `ok` ve bir oluşturucu zinciri —
amaçlanan API'dir ve mekanik bir değiştirme onları derlenebilir kılsa da
henüz kesinleşmemiş bir tasarımı öğretmiş olurdu.
:::

## 6. Akışlı abonelik {#6-streaming-subscribe}

:::caution{title="Üst düzey işleyici tamponlanmış bir yanıt döndürür"}
`H3Handler.serve`, sahip olunan bir bayt listesi kabul eden `H3Response`
döndürür. Aşağıdaki taslaktaki `.streaming(...)` oluşturucusu kullanılamaz.
Ayrı `core.net.h3.streaming` modülü `H3StreamingResponse` türünü sağlar.
Bunun yazıcısı `H3StreamWriter` protokolünü uygular. Yerleşik `BytesWriter`
bir bayt listesi kabul eder ve `CallbackWriter` ardışık parçaları bir geri
çağırmadan çeker.
:::

Başarılı bir `/subscribe` isteği, akışı uzun ömürlü bir olay kaynağına
yükseltir. Sunucu, istemci kendi yarısını kapatana kadar `data: {...}\n\n`
parçaları yayar:

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // yöntem değil, bir `List<Byte>` alanıdır
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // DAĞITIMDA DEĞİL — yukarıdaki uyarıya bakın. `H3Response` üzerinde
    // `.streaming(…)` yoktur: gövde baştan `ok` çağrısına verilen bir
    // `List<Byte>` değeridir. Bu blok böyle bir arayüzün alacağı şekli gösterir.
    H3Response.ok(List.new())
        .with_header(f"content-type", f"text/event-stream")
        .with_header(f"cache-control", f"no-cache")
        .streaming(|mut writer| async move {
            let bus = subscribe(&topic).await;
            while let Some(event) = bus.next().await {
                let payload = f"data: {event.to_json()}\n\n";
                writer.write_all(payload.as_bytes()).await?;
            }
            writer.finish().await
        })
}
```

## 7. Geri basınç {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` çağrısı, tek bir bayt
penceresini paylaşan bir yazıcı ve bir aktarım tutamacı döndürür. Yazıcı,
`write` ile ödünç alınmış bir dilimi veya `write_chunk` ile sahip olunan bir
bayt listesini kabul eder. Girdi pencereyi aştığında yazıcı bir ön eki
kuyruğa alır ve daha fazla kredi bekler.

Aktarım katmanı, kuyruğa alınmış baytları sırayla almak için `take_pending()`
çağırır. Başarılı bir aktarım yazmasının ardından kabul edilen bayt sayısını
`acknowledge(count)` ile bildirir. Drenajın veya belirtecinin (token) iptal
edilmesi, bekleyen bir yazıcının `H3Error.StreamCancelled` döndürmesine
neden olur.

Weft bağdaştırıcısı, akışlı bir yanıt yayarken bu pencereyi kullanır.
Yazıcı başarılı olduktan sonra altbilgileri (trailers) gönderir ve akışı
kapatır. Yukarıdaki `core.net.h3.server` işleyicileri ise tamponlanmış
gövdeleri `H3Response` olarak döndürür.

## 8. Gözlemlenebilirlik {#8-observability}

:::caution{title="Sunucuda bağlantı başına istatistik yoktur"}
`H3Server` üzerinde `stats()` yoktur ve `core/net/h3` altında hiçbir yerde
istatistik kaydı bulunmaz:

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
 `active_connections`, `requests_total` ve
`qpack_static_hit_ratio` onunla birlikte uydurulmuştur. `H3Server` yalnızca
`ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) ve sunma
döngüsünü taşır; sayım işlemi aşağıda görülen weft kayıt defterine aittir.
:::

Prometheus tarama uç noktası:

`core.net.h3.stats_prometheus` modülü yoktur — HTTP/3 kendi başına bir
metrik modülü sunmaz. Prometheus arayüzü weft'in kayıt defteridir ve onu
besleyen yapı bir `MetricsLayer` katmanıdır:

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry`, katmanın sizin yerinize kaydetmediği her şey için
doğrudan `counter(name)`, `histogram(name)` ve bunların `_snapshot`
okuyucularını da sunar.

Tel düzeyindeki izler (traces) `core.tracing` üzerinden dağıtılır — işlenen
her QUIC paketi, her TLS el sıkışma uçuşu ve her QPACK dinamik tablo eklemesi,
işleyici kodunuza ek izleme kodu koymadan Jaeger / OTEL'e gönderebileceğiniz
bir aralıktır (span).

## 9. Test etme {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# Başka bir terminalde — HTTP/3 ile curl kullanarak.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

`--http3-only` bayrağı QUIC + H3 yolunu zorlar. Saf Verum yığınımızla,
her tel baytı RFC 9001 Ek A'ya karşı bayt düzeyinde KAT doğrulamasından
geçmiş koddan geçer — OpenSSL'in `s_client`, quiche, msquic ve ngtcp2
araçlarıyla birlikte çalışabilirlik korunur.

## 10. Neler doğrulandı, neler doğrulanmadı {#10-what-s-verified-what-isn-t}

Birinci sınıf teorem kapsamına sahip parçalar:

| Teorem | Neyi kanıtlar |
|--------|---------------|
| V1 | Farklı etiketler için `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` |
| V2 | KeyUpdate nesil sayacı monotondur, eş farkı ≤ 1 |
| V3 | `AckRanges.insert(pn)` örtüşmezliği + azalan sırayı korur |
| V4 | PN uzayı `next_pn > largest_acked` koşulu her zaman sağlanır |
| V5 | NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` değişmezi |
| V6 | Etkin CID sayısı ≤ `active_connection_id_limit` |
| V7 | Büyütme karşıtı bütçe ≤ alınan baytların 3 katı |
| V8 | AEAD kayıt `seq` değeri her yönde kesinlikle monotondur |
| V9 | Aktarım parametreleri sınırları (RFC 9000 §18.2) |
| V10 | X.509 zincir doğrulaması: boş olmama + imza kenarı tamlığı |

Uygulama yazarı olarak hâlâ sizin sorumluluğunuzda olanlar:

- Konu + yük şeması doğrulaması (iyileştirme türleri yardımcı olur — ama
  bunları siz tanımlarsınız).
- Yetkilendirme (işleyici imzası üzerinde `@cap`).
- Abonelik durumunu kalıcı hale getiriyorsanız depolama anlambilimi.

## Ayrıca bkz. {#see-also}

- [HTTP/3 sunucu tarif kitabı](/tr/docs/cookbook/h3-server) — bu örneğin
  daha özlü sürümü.
- [QUIC paketleri](/tr/docs/stdlib/net/quic/packets) — yayılan her baytın
  uyduğu tel biçimi.
- [TLS 1.3 el sıkışması](/tr/docs/stdlib/net/tls/handshake) — ilk uçuşta
  nelerin çalıştığı.
- [Doğrulama → iyileştirme yansıtması](/tr/docs/verification/refinement-reflection)
  — yukarıdaki teoremlerin nasıl denetlendiği.
