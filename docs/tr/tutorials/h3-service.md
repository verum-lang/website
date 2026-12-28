---
sidebar_position: 5
title: Doğrulanmış bir HTTP/3 servisi geliştirme
description: Uçtan uca kılavuz — saf Verum Weft ve HTTP/3 yığını üzerinde TLS 1.3 sertifika kurulumu, QUIC sunucu bağlama, istek işleme, akış ve gözlemlenebilirlik.
locale: "tr"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/tr/docs/tutorials/h3-service"
---

# Doğrulanmış bir HTTP/3 servisi geliştirme {#build-a-verified-http-3-service}

:::note{title="Aktarım kapsamı"}
Sunucu, UDP soketi üzerinde şifrelenmiş QUIC akışlarını kabul eder. Sertifikaya güvenen bir istemci `h3` müzakeresi yapabilir, birden fazla istek gönderebilir ve her istek akışı üzerinden yanıt alabilir.
:::

**Süre: 75 dakika. Önkoşullar: [Merhaba, Dünya](/tr/docs/getting-started/hello-world),
[HTTP/3 sunucu tarifi](/tr/docs/cookbook/h3-server), [İyileştirme desenleri](/tr/docs/cookbook/refinements).**

Sağlık ve Prometheus metrik uç noktalarının yanı sıra doğrulanan bir abonelik
uç noktasına sahip kompakt bir HTTP/3 servisi olan `tickr` uygulamasını
geliştireceğiz. Bu süreçte şunları yapacağız:

- Kendinden imzalı bir Ed25519 TLS 1.3 sertifikası üretmek ve `ServerOptions`
  yapılandırmak.
- `H3Server` bağlamak ve `H3Request` ile `H3Response` üzerinde `H3Handler`
  uygulamak.
- Abonelik konularını (ham dizgiler yerine) iyileştirme türleri olarak
  modellemek.
- `H3StreamingResponse`, `H3StreamWriter` ve `H3DataSink` ile akışlı yanıt
  gövdeleri uygulamak.
- `WeftMetricsRegistry` ve `MetricsLayer` ile Prometheus metriklerini dışa
  açmak ve `WeftH3Server` aracılığıyla Weft uygulamalarını HTTP/3'e
  köprülemek.

Tüm yığın saf Verum'dur — harici TLS veya QUIC kütüphanesi yoktur. Her tel
baytı, V1–V10 doğrulama teoremleriyle desteklenen `core.net.tls13.handshake`,
`core.net.quic.frame` ve `core.net.h3.qpack` modüllerinden geçer.

## Hızlı başlangıç {#quick-start}

TLS ve UDP soketlerini bağlamadan önce `tickr` uygulamasının saf HTTP/3
yönlendirme işleyicisini ve iyileştirilmiş `TopicName` alan türünü
çevrimdışı olarak deneyin:

```verum
mount core.net.h3.request.{H3Request, H3Response};

type TopicName is Text { self.len() > 0 };

fn route_tickr(req: H3Request) -> H3Response {
    let (_, _, _, path, _, _) = req.into_parts();
    if path == "/health" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else if path == "/metrics" {
        H3Response.status(200_u16).with_header("content-type", "text/plain")
    } else {
        H3Response.status(404_u16)
    }
}

fn main() {
    let topic: TopicName = "orders.v1";
    assert_eq(topic, "orders.v1");

    let health = route_tickr(H3Request.get("tickr.local", "/health"));
    assert_eq(health.status, 200_u16);
    let miss = route_tickr(H3Request.get("tickr.local", "/unknown"));
    assert_eq(miss.status, 404_u16);
    print(f"h3-service ok: health={health.status}, miss={miss.status}");
}
```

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

[language]
profile = "application"
```

`core` standart kütüphanesi araç zincirinin içine gömülüdür (`verum new`
ayrıca bildirim sürümü sabitlemesi için varsayılan olarak `[dependencies]`
altına `stdlib = "0.1"` yazar, ancak `core.*` modülleri ek bağımlılık
eklemeden otomatik olarak çözümlenir).

## 2. Kendinden imzalı sertifika {#2-self-signed-certificate}

Verum'un TLS 1.3 el sıkışmasının (`core.net.tls13`) tercih ettiği varsayılan
imza algoritması olan Ed25519 ile imzalanmış bir TLS 1.3 sertifikası ve özel
anahtarı üretin:

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Bu komut `tls/cert.pem` (tek sertifikalı bir zincir) ve `tls/key.pem` (bir
Ed25519 özel anahtarı) dosyalarını oluşturur.
`openssl x509 -in tls/cert.pem -noout -text` ile doğrulayın — imza
algoritması `ED25519` olarak görünür ve her iki SAN da listelenir. Üretim
dağıtımlarında CA imzalı sertifikalar sağlayın (örneğin harici bir ACME
istemcisi aracılığıyla) ve PEM zincirini
`core.security.x509.credential.Certificate.from_pem_chain` ile yükleyin.

## 3. Alan türleri {#3-domain-types}

Abonelikler bir konu adıyla adreslenir. Konular 1 ila 64 baytlık küçük
harfli ASCII kısa adları (slug) olmalıdır — geçersiz dizgilerin sınırda
reddedilmesi için bunu bir iyileştirme türü olarak modelleyin:

```verum
mount core.text.Text;

public type TopicName is Text where
    self.len() >= 1
    && self.len() <= 64
    && self.chars().all(|c|
        (c >= 'a' && c <= 'z')
        || (c >= '0' && c <= '9')
        || c == '-'
        || c == '_');

public fn parse_topic(raw: Text) -> Result<TopicName, Text> {
    if raw.len() >= 1
        && raw.len() <= 64
        && raw.chars().all(|c|
            (c >= 'a' && c <= 'z')
            || (c >= '0' && c <= '9')
            || c == '-'
            || c == '_')
    {
        Result.Ok(raw)
    } else {
        Result.Err("topic must be 1..=64 chars of [a-z0-9_-]")
    }
}
```

Bir `TopicName` oluşturulduktan sonra, aşağı yönlü işleyicilerin bunu yeniden
doğrulaması gerekmez — iyileştirme türle birlikte taşınır.

## 4. Sunucu iskeleti {#4-server-scaffold}

Uç yaprak önce (leaf-first) DER sertifika zinciri (`Certificate.from_pem_chain`
ile yüklenip `.der_bytes()` ile dönüştürülmüş) ve TLS 1.3 el sıkışma
dökümünü (handshake transcript) imzalayan bir `Heap<dyn CertSigner>` ile
`ServerOptions` oluşturun. Bu seçeneklerle `H3Server.bind` UDP soketini açar:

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

`server.run` işlevine eşzamanlı bir geri çağırma `fn(H3Request) -> H3Response`
iletilebilir. Eşzamansız işleyiciler için `H3Handler.serve` yöntemini
uygulayın ve `server.run_with` işlevine bir `Heap<dyn H3Handler>` geçirin.

`H3Request` alanlarını gizli tutar ve sahipliği `req.into_parts()` üzerinden
aktarır (veya `req.body_bytes()` üzerinden yükü ödünç alır). `H3Response`
ise `H3Response.ok(body: List<Byte>)`, `H3Response.status(code: UInt16)` ve
zincirlenebilir `.with_header(name: Text, value: Text)` yöntemlerini sunar:

```verum
mount core.net.h3.request.{H3Method, H3Request, H3Response};
mount core.net.h3.server.H3Handler;
mount core.net.weft.metrics.WeftMetricsRegistry;
mount self.domain.parse_topic;

public type TickrHandler is {
    public metrics: Shared<WeftMetricsRegistry>,
};

implement H3Handler for TickrHandler {
    async fn serve(&self, req: H3Request) -> H3Response {
        let (method, _scheme, _authority, path, _headers, body) = req.into_parts();
        self.metrics.counter(&Text.from("tickr_requests_total")).incr();

        match (method, path.as_str()) {
            (H3Method.Get, "/healthz") =>
                H3Response.ok("ok".into_bytes())
                    .with_header("content-type", "text/plain; charset=utf-8"),

            (H3Method.Get, "/metrics") => {
                let text = self.metrics.render_prometheus();
                H3Response.ok(text.into_bytes())
                    .with_header("content-type", "text/plain; version=0.0.4")
            }

            (H3Method.Post, "/subscribe") =>
                handle_subscribe(body).await,

            _ =>
                H3Response.status(404_u16),
        }
    }
}

async fn handle_subscribe(body: List<Byte>) -> H3Response {
    let raw = match Text.from_utf8(body.as_slice()) {
        Result.Ok(t)  => t.trim(),
        Result.Err(_) => return H3Response.status(400_u16),
    };
    let topic = match parse_topic(raw) {
        Result.Ok(t)  => t,
        Result.Err(_) => return H3Response.status(400_u16),
    };

    let ack = f"data: {{\"subscribed\":\"{topic}\"}}\n\n";
    H3Response.ok(ack.into_bytes())
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 6. Akışlı yanıtlar {#6-streaming-responses}

:::caution{title="Tamponlanmış H3Handler.serve ve akışlı H3StreamingResponse"}
`H3Handler.serve`, tam gövdesini `List<Byte>` olarak sahiplenen tamponlanmış
bir `H3Response` döndürür. Server-Sent Events veya büyük indirmeler gibi
uzun ömürlü ya da parçalı gövdeler `core.net.h3.streaming` modülündeki
`H3StreamingResponse`, `H3StreamWriter` ve `H3DataSink` bileşenlerini
kullanır. Modül ayrıca `BytesWriter` (sahipli bir `List<Byte>` sarmalar) ve
`CallbackWriter` (`fn() -> Maybe<List<Byte>> + Send` geri çağırmasından
parçalar çeker) türlerini de içerir.
:::

Akış denetimi geri basıncıyla bir `H3DataSink` içine SSE olayları yaymak için
`H3StreamWriter` uygulayın:

```verum
mount core.net.h3.error.H3Error;
mount core.net.h3.streaming.{H3DataSink, H3StreamWriter, H3StreamingResponse};
mount self.domain.TopicName;

public type TopicEventWriter is {
    public topic:  TopicName,
    public events: List<Text>,
};

implement H3StreamWriter for TopicEventWriter {
    async fn write_to(&mut self, sink: &mut H3DataSink) -> Result<(), H3Error> {
        for payload in &self.events {
            let frame = f"data: {{\"topic\":\"{self.topic}\",\"event\":{payload}}}\n\n";
            sink.write_text(&frame).await?;
        }
        Result.Ok(())
    }
}

public fn sse_response(topic: TopicName, events: List<Text>) -> H3StreamingResponse {
    let writer = Heap.new(TopicEventWriter { topic, events }) as Heap<dyn H3StreamWriter>;
    H3StreamingResponse.ok(writer)
        .with_header("content-type", "text/event-stream")
        .with_header("cache-control", "no-cache")
}
```

## 7. Geri basınç {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)`, tek bir bayt penceresini
paylaşan bir yazıcı (`H3DataSink`) ve bir aktarım tutamacı (`H3DataDrain`)
döndürür. Yazıcı, `write` ile ödünç alınmış bir dilimi, `write_text` ile
UTF-8 metni veya `write_chunk` ile sahip olunan bir bayt listesini kabul
eder. Bir girdi kullanılabilir krediyi aştığında yazıcı bir ön eki kuyruğa
alır ve ek kredi bekler.

Aktarım katmanı, kuyruğa alınmış baytları sırayla almak için `take_pending()`
çağırır. Bunları QUIC akışına yazdıktan sonra `acknowledge(count)` ile
krediyi geri iade eder. Drenajın veya `CancellationToken` belirtecinin iptal
edilmesi, bekleyen bir yazıcının `Result.Err(H3Error.StreamCancelled)`
döndürmesine neden olur.

Weft HTTP/3 bağdaştırıcısı akışlı yanıtları yayarken bu pencereyi kullanır,
ardından yazıcı `Result.Ok(())` döndürdüğünde altbilgileri (trailers) yayar
ve akışı kapatır.

## 8. Gözlemlenebilirlik ve Weft tümleştirmesi {#8-observability-and-weft-integration}

Metrikler `core.net.weft.metrics` üzerinden toplanır: `WeftMetricsRegistry`
adlandırılmış sayaçları (`counter`) ve milisaniye gecikme histogramlarını
(`histogram`) izler, `render_prometheus()` aracılığıyla Prometheus metin
sergilemesi üretir ve `counter_snapshot()` ile `histogram_snapshot()`
aracılığıyla belirlenimci anlık görüntüler sunar.

HTTP/3 üzerinden bir Weft `Handler` veya `Router` sunarken onu `MetricsLayer`
ile sarmalayın ve `WeftH3Server` (`core.net.weft.h3`) üzerine bağlayın:

```verum
mount core.net.weft.h3.{WeftH3Config, WeftH3Server};
mount core.net.weft.metrics.{MetricsLayer, WeftMetricsRegistry};
mount core.net.weft.service.Layer;
mount core.net.weft.router.Router;
mount core.net.tls13.handshake.server_sm.CertSigner;

async fn serve_weft_h3(
    router: Router,
    cert_chain: List<List<Byte>>,
    signer: Heap<dyn CertSigner>,
) -> Result<(), Text> {
    let (metrics_layer, _registry) = MetricsLayer.with_new_registry();
    let app = metrics_layer.wrap(router);

    let cfg = WeftH3Config.server(cert_chain, signer)
        .with_max_concurrent_requests(10_000);
    let server = WeftH3Server.bind(&"0.0.0.0:8443", app, cfg).await?;
    server.serve().await
}
```

Tel düzeyindeki izler (traces) `core.tracing` üzerinden dağıtılır — QUIC paket
işleme, TLS el sıkışma uçuşları ve QPACK tablo güncellemeleri, işleyici kodu
içinde ek izleme kodu gerektirmeden aralıklar (spans) yayar.

## 9. Test etme {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# Başka bir terminalde — HTTP/3 ile curl kullanarak.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

`--http3-only` bayrağı QUIC + HTTP/3 yolunu zorlar. Her tel baytı, standart
HTTP/3 istemcileriyle birlikte çalışabilirlik için RFC 9001 Ek A test
vektörlerine uyan Verum'un saf Verum TLS 1.3, QUIC ve QPACK modüllerinden
geçer.

## 10. Neler doğrulandı, neler doğrulanmadı {#10-what-s-verified-what-isn-t}

Teorem kapsamıyla desteklenen protokol değişmezleri:

| Teorem | Neyi kanıtlar |
|---|---|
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

- Konu ve yük şeması doğrulaması (iyileştirme türleri yardımcı olur ve
  yüklemleri siz tanımlarsınız).
- Yetkilendirme (`core.context.standard` içinden `using [Auth]` enjekte edin
  veya işleyicinizde/ara katmanınızda erişim denetimleri uygulayın).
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
