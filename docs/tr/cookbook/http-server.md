---
title: HTTP sunucusu
description: 'Minimal ve tür güvenli bir HTTP sunucusu — yönlendirme, bağlam bağımlılık enjeksiyonu (DI), zarif kapanma, ara katman (middleware), TLS.'
locale: "tr"
canonicalId: "cookbook/http-server"
canonicalSha256: "012f72b190edea47"
slug: "/tr/docs/cookbook/http-server"
---

# HTTP sunucusu {#http-server}

Kompakt ancak gerçek bir HTTP sunucusu: tür güvenli rotalar, bağlamla
enjekte edilen bağımlılıklar, zarif kapanma (graceful shutdown), JSON
yanıtları ve ara katman ile TLS için kancalar. [`stdlib/net`](/tr/docs/stdlib/net)
üzerine inşa edilmiştir.

:::caution{title="Arka uç kapsamı"}

Paylaşılan atomik boşaltma (drain) bayrağı, yorumlayıcı ve yerel (native)
alıcı denetimleriyle kapsanmaktadır. Bu, sunucu yaşam döngüsünün tamamını
doğrulamaz. İstek işleme, zaman aşımları, iptal ve kaynak temizliği seçilen
arka uç üzerinden denetlenmelidir; yerel koruma (guard) temizliği hâlâ
eksiktir. Bkz. [Listener](/tr/docs/stdlib/net/weft/listener) ve
[asenkron arka uç kapsamı](/tr/docs/stdlib/async).

:::


## Minimal çalışan örnek {#minimum-working-example}

```verum
mount core.net.tcp.*;
mount core.net.http.*;
mount core.io.*;
mount core.async.*;

async fn serve() using [Database, Logger, Network] {
    let listener = TcpListener.bind("0.0.0.0:8080").await?;
    Logger.info("listening on :8080");

    nursery(on_error: wait_all) {
        loop {
            let (stream, peer) = listener.accept_async().await?;
            spawn handle(stream, peer);
        }
    }
    Result.Ok(())
}

async fn handle(mut stream: TcpStream, peer: SocketAddr)
    -> Result<(), Error>
    using [Database, Logger]
{
    let req = read_request(&mut stream).await?;
    Logger.info(f"{peer} {req.method} {req.path}");
    let resp = route(req).await.unwrap_or_else(error_response);
    write_response(&mut stream, &resp).await?;
    Result.Ok(())
}

fn error_response(e: Error) -> Response {
    // 500 oluşturucusu `internal_server_error`'dır; gövde oluşturucusu
    // `.with_body(..)` değil `.body(..)`'dır.
    Response.new(StatusCode.internal_server_error())
        .body(f"error: {e}".into_bytes())
}
```

`nursery`, kabul döngüsünü sararak `serve` dönmeden önce başlatılan her
işleyicinin tamamlanmasını sağlar. Bkz.
[cookbook/nursery](/tr/docs/cookbook/nursery).

## Yönlendirme {#routing}

```verum
async fn route(req: Request) -> Result<Response, Error>
    using [Database]
{
    match (req.method, req.path) {
        // Statik rotalar. Yanıt oluşturucuları `Response` üzerindeki
        // yöntemler değil, `core/net/weft/response_ext.vr` içindeki
        // SERBEST İŞLEVLERDİR.
        (Method.Get, "/health") =>
            Result.Ok(resp_text("OK\n")),

        (Method.Get, "/version") =>
            Result.Ok(resp_json(json.stringify(&version_value()))),

        // Dinamik rotalar
        (Method.Get, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_get_user(id).await
        }

        (Method.Post, "/users") => handle_create_user(req).await,

        (Method.Delete, path) if path.starts_with("/users/") => {
            let id: Int = path.strip_prefix("/users/").unwrap()
                .parse_int()
                .ok_or(Error.BadRequest)?;
            handle_delete_user(id).await
        }

        _ => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

Basit yönlendirmelerin ötesindeki her şey için yol parametrelerini, ara
katmanları ve düzenli ifade rotalarını destekleyen bir yönlendirici
kütüphanesi (ör. `http_router` cog'u) kullanın.

## Etiketli değişmezlerle JSON yanıtları {#json-responses-with-tagged-literals}

`find_user` sizin kendi yardımcınızdır — `Database` bağlamı bilinçli
olarak dardır (`query`, `execute`, `begin`, `commit`, `rollback`,
`is_connected`) ve alan sorguları bunun üzerinde yaşar:

```verum
fn find_user(id: Int) -> Result<Maybe<User>, Text> using [Database] {
    let rows = Database.query("SELECT id, name, email FROM users WHERE id = $1",
                              [f"{id}"])?;
    Result.Ok(rows.first().map(User.from_row))
}
```

```verum
async fn handle_get_user(id: Int) -> Result<Response, Error>
    using [Database]
{
    match find_user(id)? {
        Maybe.Some(u) => {
            let body = json#"""
                {
                    "id":    ${u.id},
                    "name":  ${u.name},
                    "email": ${u.email}
                }
            """.into_bytes();
            Result.Ok(Response.new(StatusCode.ok())
                .header("content-type", "application/json")
                .body(body))
        }
        Maybe.None => Result.Ok(Response.new(StatusCode.not_found())),
    }
}
```

`json#"""..."""`, `${…}` ifadelerini enjeksiyon güvenli birleştirmeyle
enterpole eder — JSON doğrulayıcısı bir değer konumu ile bir anahtar
konumunun farkını bilir. Bkz.
[dil/etiketli-degismezler](/tr/docs/language/tagged-literals#interpolation-expr-inside-tagged-literals).

## İstek ayrıştırma {#request-parsing}

### Sorgu parametreleri {#query-parameters}

```verum
let filter = req.query_param(&"filter").unwrap_or("all");
let limit: Int = req.query_param(&"limit")
    .and_then(|s| s.parse_int())
    .unwrap_or(100);
```

### JSON gövdesi {#json-body}

```verum
mount core.net.weft.handler.{WeftRequest};
mount core.net.weft.response_ext.{resp_text, resp_json, resp_bad_request};
mount core.encoding.json;

async fn handle_create_user(req: WeftRequest) -> Result<Response, Error>
    using [Database]
{
    // Bir sunucu isteği gövdesini bir ALAN olarak taşır; `read_body()` ve
    // `read_body_limited(n)` yoktur — uzunluğu kendiniz denetleyin.
    let body = req.body_bytes();
    if body.len() > 1024 * 64 {
        return Result.Ok(resp_bad_request());
    }
    // `json.parse` METİN alır; bayt giriş noktası `json.decode_bytes`'tır.
    // İkisi de `JsonValue` döndürür — bu yolda tek çağrılık tür güvenli
    // kod çözme yoktur; tıpkı yanıt tarafında tek çağrılık tür güvenli
    // kodlama olmadığı gibi, bu yüzden gereken alanları değerden okuyun.
    let doc = json.decode_bytes(body)?;
    let payload = CreateUserRequest.from_json(&doc)?;   // sizin yardımcınız
    let user = create_user(&payload)?;      // Database.execute üzerinde yardımcınız
    Result.Ok(resp_json(json.stringify(&user_to_json(&user))))
}
@derive(Deserialize)
type CreateUserRequest is {
    name:  Text { !self.is_empty() && self.len() <= 128 },
    email: EmailAddr,
};
```

:::note{title="Bu sayfadaki dört ad gerçek değildi ve JSON olanı kodunuzu değiştirir"}
Her biri `core/` ile karşılaştırılarak düzeltildi ve doğrulandı:

* **`Response.json(value)` mevcut değildir ve hiçbir şey sizin için bir
  kaydı serileştirmez.** `resp_json(body: Text)` zaten oluşturulmuş olan
  JSON **metnini** alır — yalnızca içerik türünü ayarlar, başka bir şey
  yapmaz. Bir `JsonValue` oluşturun ve `json.stringify` ile dizgeye
  çevirin (`core/encoding/json.vr`); yanıt yolunda bir `@derive(Serialize)`
  gidiş-dönüşü yoktur. Yazdıklarınızı değiştirme olasılığı en yüksek
  düzeltme budur.
* `Response.with_body(..)` bir yöntem değildir. Oluşturucular serbest
  işlevlerdir: `resp_status`, `resp_ok`, `resp_text`, `resp_json`,
  `resp_not_found`, `resp_bad_request`, `resp_internal_error`,
  `resp_with_header`, `resp_with_body_text`, `resp_with_body_bytes`.
* `.into_ok()` hiçbir yerde yoktur. `Result.Ok(..)` yazın.
* `req.read_body_limited(n)` yoktur; gövdeyi okuyup uzunluğunu kendiniz
  denetleyin.

Örnekler şu API yazımlarını kullanır:

* **`req.uri` yoktur.** Bir sunucu işleyicisi, alanları `method`, `path`,
  `raw_query`, `headers`, `body`, `path_params`, `peer_addr` olan bir
  `WeftRequest` alır. Dolayısıyla `req.uri.path()` yerine `req.path`,
  `req.uri.query_param(..)` yerine ise isteğin kendi üzerindeki bir yöntem
  olan `req.query_param(&..)` kullanılır.
* **`req.read_body()` da yoktur.** Gövde bir alandır; `req.body_bytes()`
  ve `req.body_text()` onu okur.
* **`StatusCode.internal_error()`, aslında `internal_server_error()`'dır.**
  Adlandırılmış oluşturucular şunlardır: `ok`, `created`, `no_content`,
  `bad_request`, `unauthorized`, `forbidden`, `not_found`,
  `internal_server_error`.
* **`Response` oluşturucuları `.header(name, value)` ve `.body(bytes)`'dir**
  — `with_` öneki, yanıtı ilk argüman olarak alan serbest `resp_with_*`
  işlevlerine aittir.

`StatusCode.ok()`, `Method.Get`, `json.parse` ve `@derive(Deserialize)`
GERÇEKTEN vardır ve değişmemiştir.
:::

:::danger{title="Bir yanıttaki İKİNCİ üstbilgi Katman 0'da hayatta kalmaz"}
Denetlendi ve sınır kesindir — ilki çalışır:

```verum
Response.new(StatusCode.ok()).header("a", "1")              // sorunsuz
Response.new(StatusCode.ok()).header("a", "1").header("b", "2")
// Null işaretçi başvurusu çözme: op=opcode 0x63, Headers.set (pc=24) konumunda
```

`Headers.set`, itmeden (push) önce var olan herhangi bir girdiyi
`self.entries.retain(…)` ile kaldırır ve BOŞ OLMAYAN bir liste üzerinde
`List.retain` o işlem kodunda (opcode) çöker — `List` alanlı on iki
satırlık bir kullanıcı kaydı, hiçbir standart kütüphane türü olmadan bunu
yeniden üretir. Boş bir listede döngü gövdesi hiç çalışmaz; ilk üstbilginin
yerleşmesinin nedeni budur.

Bu durum serbest oluşturucuları da beraberinde götürür: `resp_with_header`,
`resp_with_body_text` ve `resp_with_body_bytes` tümü `set` çağrısına
ulaşır ve gövdeli olanlar ayrıca `content-length` de yazar; dolayısıyla tek
başlarına ikinci bir yazma oluştururlar. `Headers.append` (yalnızca push
yapar) çalışır ve `headers.get` / `get_all` ile okumak da çalışır.

`Response.header` kendisi düzeltilmiştir: eskiden mevcut olmayan bir
`Headers.insert` çağırır ve aday eşlem listesiyle panik yapardı.
:::

`name` üzerindeki iyileştirme (refinement) seri kaldırma (deserialization)
sırasında doğrulanır — boş veya çok uzun bir ada sahip gövdeler işleyiciye
ulaşmadan reddedilir.

### Üstbilgi okuma {#header-reading}

```verum
let ua = req.headers.get("user-agent").unwrap_or("unknown");
let auth = req.headers.get("authorization")
    .and_then(|h| h.strip_prefix("Bearer "))
    .ok_or(Error.Unauthorized)?;
```

## Zarif kapanma {#graceful-shutdown}

Linux ve macOS üzerinde bir sunucu, kabul döngüsü çalışırken SIGINT veya
SIGTERM sinyallerini bekleyebilir. SIGHUP'ın "yapılandırmayı yeniden yükle"
anlamını korumasını istiyorsanız bu iki sinyali açıkça seçin.

```verum
mount core.signal.{wait_for, SignalStreamError};
mount core.sys.signal.Signal;

async fn server_stop_signal() -> Result<Signal, SignalStreamError> {
    let watched = [Signal.Int, Signal.Term];
    wait_for(&watched).await
}
```

`server_stop_signal()` çağrısını kabul döngüsünün yanında çalıştırın.
`Ok(signal)` durumunda sunucunun `GracefulShutdown` denetleyicisi üzerinde
`shutdown.initiate()` çağrısı yapın ve yeni bağlantıları kabul etmeyi
durdurun. `Err(error)` durumunu sinyalleri izleme hatası olarak ele alın.
Her bağlantının `shutdown.track()` korumasını (guard) işleyicisi çıkana
kadar canlı tutun, ardından dönmeden önce `shutdown.wait_drained(timeout)`
çağrısını bekleyin. Bkz. [sinyal aboneliği başvurusu](../stdlib/signal.md).

## Geri basınç (Backpressure) {#backpressure}

Eşzamanlı bağlantıları bir `Semaphore` ile sınırlandırın:

```verum
let sem = Semaphore.new(1000);

nursery {
    loop {
        let (stream, peer) = listener.accept_async().await?;
        let permit = sem.acquire().await;      // dolduğunda engeller
        spawn async move {
            handle(stream, peer).await
                .unwrap_or_else(log_error);
            drop(permit);
        };
    }
}
```

1000 yuvayla 1001. istek, semafor bir izin serbest bırakana kadar TCP
`SYN` bekleme kuyruğunda bekler.

## Ara katman (Middleware) {#middleware}

Basit bir ara katman zinciri kalıbı:

```verum
type Middleware is fn(Request, Next) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

type Next is fn(Request) -> Future<Output = Result<Response, Error>>
    using [Database, Logger];

async fn with_logging(req: Request, next: Next) -> Result<Response, Error>
    using [Logger]
{
    let start = Clock.now();
    let resp = next(req.clone()).await;
    let elapsed = Clock.now() - start;

    match &resp {
        Result.Ok(r)  => Logger.info(f"{req.method} {req.path} {r.status} {elapsed}"),
        Result.Err(e) => Logger.error(f"{req.method} {req.path} error: {e}"),
    }
    resp
}

async fn with_auth(req: Request, next: Next) -> Result<Response, Error> {
    let auth = req.headers.get("authorization")
        .ok_or(Error.Unauthorized)?;
    if !validate_token(auth) {
        return Result.Ok(Response.new(StatusCode.unauthorized()));
    }
    next(req).await
}
```

Ara katman listesini bir çekirdek işleyicinin etrafına katlayarak (fold)
bileştirin:

```verum
let middlewares = List.from([with_logging, with_auth]);
let handler = middlewares.iter().rfold(
    route as Next,
    |inner, mw| Next.from(move |req| mw(req, inner.clone())),
);
```

Verum `List<T>` kullanır (Rust'ın `Vec<T>` türünü değil) ve listeleri
`List.from([...])` ya da `[a, b, c]` değişmezleriyle oluşturur — asla
`vec!` makrosuyla değil.

## TLS {#tls}

`TlsListener` ve `TlsConfig.new()` yoktur. Sunucu tarafı yapılandırma için
`TlsConfig.server()` ve soket için `TlsAcceptor` kullanır; kimlik ise dosya
yolları yerine ayrıştırılmış değerler olarak girer:

```verum
mount core.net.tls.{TlsConfig, TlsAcceptor};
mount core.security.x509.credential.{Certificate, PrivateKey};

let cert = Certificate.from_pem(&fs.read_text("/etc/tls/cert.pem").await?)?;
let key  = PrivateKey.from_pem(&fs.read_text("/etc/tls/key.pem").await?)?;

let tls_config = TlsConfig.server()
    .with_identity(cert, key)
    .with_alpn(["h2", "http/1.1"]);

let acceptor = TlsAcceptor.from_config(tls_config);
```

`with_cert_file` / `with_key_file` / `with_alpn_protocols` mevcut değildir;
gerçek adlar `with_identity` ve `with_alpn` şeklindedir ve yapılandırma
ayrıca `with_min_version` / `with_max_version` / `with_verify_mode`
taşır.

Döngünün geri kalanı aynıdır — `acceptor.accept(stream)`, aynı okuma/yazma
arayüzünü gerçekleştiren bir `TlsStream` döndürür.

## Testler {#tests}

```verum
@test
async fn test_health_endpoint() {
    let mock_db = MockDatabase.empty();
    let mock_log = NullLogger.new();

    provide Database = mock_db,
            Logger = mock_log {
        let req = Request.new(Method.Get, "/health");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
        assert_eq(resp.body, b"OK\n");
    }
}

@test
async fn test_user_not_found() {
    let mock_db = MockDatabase.empty();
    provide Database = mock_db,
            Logger = NullLogger.new() {
        let req = Request.new(Method.Get, "/users/999");
        let resp = route(req).await.unwrap();
        assert_eq(resp.status.code(), 404);
    }
}
```

## Üretim denetim listesi {#production-checklist}

| Konu                   | Ne yapılmalı                                     |
|------------------------|--------------------------------------------------|
| **Geri basınç**        | `Semaphore.new(max_connections)`.                |
| **Okuma sınırları**    | `req.body_bytes().len()` işleyicide denetlenir — `read_body_limited` yoktur. |
| **Zaman aşımları**     | G/Ç çevresinde `timeout(30.secs(), req.parse())`. |
| **Zarif kapanma**      | SIGINT → kabulü durdur → nursery'yi boşalt.      |
| **TLS**                | `TlsAcceptor.from_config(TlsConfig.server()…)`.  |
| **CORS**               | `Access-Control-*` üstbilgilerini ayarlayan ara katman. |
| **Metrikler**          | Her işleyiciyi sarın; `Metrics.observe(...)` yayınlayın. |
| **Günlükleme**         | Yapılandırılmış — istek kimliğiyle `Logger.info(f"...")`. |
| **Kimlik doğrulama**   | Ara katman — yönlendirmeden önce doğrulayın.     |
| **Hız sınırlama**      | [cookbook/resilience](/tr/docs/cookbook/resilience) içinde `RateLimiter`. |

## Ayrıca bakınız {#see-also}

- **[`stdlib/net`](/tr/docs/stdlib/net)** — `Request`, `Response`,
  `TcpStream`, `TlsAcceptor`, `TlsStream`.
- **[Nursery](/tr/docs/cookbook/nursery)** — yapısal kapanma.
- **[Dayanıklılık](/tr/docs/cookbook/resilience)** — yeniden deneme, devre
  kesici, hız sınırlayıcı.
- **[TCP](/tr/docs/cookbook/tcp)** — alttaki soket katmanı.
- **[Etiketli Değişmezler](/tr/docs/language/tagged-literals)** — `json#`,
  `url#`, `d#`.
- **[HTTP istemcisi](/tr/docs/cookbook/http-client)** — karşı taraf.
- **[tutorials/http-service](/tr/docs/tutorials/http-service)** —
  gerçek bir servisin adım adım inşası.
