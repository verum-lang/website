---
title: HTTP/3 sunucusu
description: Bir UDP uç noktasını bağlama ve istekleri bir geri çağrım ya da asenkron bir HTTP/3 işleyicisiyle sunma.
locale: "tr"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/tr/docs/cookbook/h3-server"
---

# HTTP/3 sunucusu {#http-3-server}

## Bir UDP uç noktasını bağlama {#bind-a-udp-endpoint}

`ServerOptions.from_cert` işlevine bir sertifika zinciri ve sahipli bir
imzalayıcı sağlayın. Bağlama (bind) soketi açar. Aşağıdaki işlev işletim
sisteminden kullanılabilir bir yerel port ister ve dönmeden önce onu serbest
bırakır.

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

## Bir isteği sunma {#serve-a-request}

Tamamlanmış istekleri işlemek için `run` yöntemine bir geri çağrım geçirin.
Her yanıt kendi istek akışı üzerinden döner. Bu geri çağrım, istek gövdesini
`200` durum kodlu bir yanıta aktarır.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Bağladıktan sonra değişebilir (mutable) sunucu üzerinde `server.run(echo).await`
çağırın. `left` ve `right` içeren iki eşzamanlı POST isteği, aynı baytları
kendi akışları üzerinden alır.

Asenkron çalışma için `H3Handler.serve(&self, request: H3Request)`
protokolünü gerçekleştirin ve `run_with` yöntemine sahipli bir
`Heap<dyn H3Handler>` geçirin. Sunucu, işleyiciyi istek görevleri arasında
paylaşır. Her görev kendi isteğinin sahibidir ve yanıtlar iletim için sıraya
alınmadan önce `nursery` görevleri birleştirir.

## Yönlendirici kalıbı {#router-pattern}

Basit olmayan yönlendirmeler için `core.net.weft.router` üzerine inşa edin:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Ara katman katmanı yok ve CORS ya da hız sınırlama modülü yok"}

`Router` gerçek ve zengindir — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. Sahip olmadığı şey ise `middleware`dir ve `core/net/weft`
içinde bir ara katmanın alabileceği `weft.cors` veya `weft.rate_limit`
modülü yoktur. `permissive()` ve `token_bucket(...)` hiçbir yerde mevcut
değildir.

`router.handler()` da mevcut değildir — giriş noktası `dispatch`tir ve
bileşim bugün `nest` artı `fallback` ile ifade edilir. Kesişen (cross-cutting)
sorumlulukları kendi işleyicinize ya da `nest` edilmiş bir alt yönlendiriciye
sarın.

`H3Response` yalnızca `ok` / `status` / `with_header` / `to_field_list`
içerir; bir `.text(...)` gövde oluşturucusu yoktur, dolayısıyla bir işleyici
gövdeyi kendisi kurar.

:::

## Akış yanıtları {#streaming-responses}

:::warning{title="Aşağıdaki her oluşturucu, mevcut olmayan dörtten biridir"}

Yukarıdaki **Minimal uygulanabilir sunucu** altındaki uyarıyla aynı ölçüm,
yeniden denetlendi:
`H3Response` üzerinde `ok(body)`, `status(code)`, `with_header(name, value)`
ve `to_field_list()` bulunur. Buradan sayfanın sonuna kadar olan örnekler
`.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` ve `.header(…)`
zincirler — bunların hiçbiri `H3Response` üzerinde bildirilmemiştir.

`.header` aralarındaki en keskin örnektir: `core/net/http.vr` içindeki
`Request` ve `Response` üzerinde GERÇEKTEN vardır, ancak bu tür üzerinde
yoktur. Bir adın başka bir yerde var olması burada da var olduğu anlamına
gelmez; bu yüzden sayfa düzeyindeki uyarı bu kadar aşağıya kadar taşındığı
varsayılmadan tekrarlanmaktadır.

Bu bölümler kütüphanenin henüz sahip olmadığı bir arayüzü tarif eder; bunları
talimat olarak değil, niyet olarak okuyun.

:::

Parçalı gövdeler (chunked bodies) — sunucu gönderimli olaylar (SSE), büyük
indirmeler — için asenkron yazıcı biçimini kullanın:

```verum
// NİYET, talimat değil — `.header` ve `.streaming`, `H3Response` üzerinde
// bildirilmemiştir; yukarıdaki uyarıya bakın. Bugün derlenenler
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`'dir.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // SUNULMADI. `H3Response` dört yönteme sahiptir — `ok`, `status`,
        // `with_header`, `to_field_list` — ve `.streaming(…)` yoktur. Bir
        // yanıt gövdesi baştan `ok`'a verilen bir `List<Byte>` olduğundan,
        // bir kapanışa (closure) verilecek yazıcı yoktur. Aşağıdaki blok, bir
        // akış yüzeyinin ALACAĞI biçimdir; derlenmez.
        H3Response.ok(List.new())
            .with_header(f"content-type", f"text/event-stream")
            .streaming(|mut writer| async move {
                let mut i: Int = 0;
                while i < 100 {
                    writer.write_all(f"data: tick {i}\n\n".as_bytes()).await?;
                    Delay(Duration.from_secs(1)).await;
                    i = i + 1;
                }
                writer.finish().await
            })
    } else {
        H3Response.status(404_u16)
    }
}).await?;
```

## Sunucu itmesi — Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

`push_emitter`, istemcinin `MAX_PUSH_ID` bütçesini yönetir ve bekleyen
vaatleri (promises) izler:

```verum
// NİYET, talimat değil — aşağıdaki `req.try_push` / `req.emit_pushed`
// çifti mevcut değildir; `H3Response` üzerinde `.header` / `.text` /
// `.html` / `.bytes` de yoktur. Gerçek itme yüzeyi içerideki yorumda
// adlandırılmıştır.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // İstemcinin büyük olasılıkla getireceği ilgili bir varlığı vaat et.
        // `req.try_push` / `req.emit_pushed` mevcut değildir. Sunucu itmesi
        // `core.net.h3.push.PushEmitter` üzerinden gider — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — ve `reserve(encoded_headers)` dönüşü
        // `Result<PushReservation, PushError>` şeklindedir. Üstbilgiler
        // KODLANMIŞ olarak gider, bu nedenle önce alan listesini oluşturursunuz.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Doğrudan sun.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

İstemci `MAX_PUSH_ID = 0` gönderdiyse (itme devre dışı), `try_push` `None`
döndürür ve sunucu itme yapmadan devam eder.

## Dinleyiciyi durdurma {#stop-the-listener}

Bir görev sunucunun sahipliğini alabilir ve `run` veya `run_with` çağrısını
bekleyebilir. Çevreleyen `nursery`'yi iptal etmek görevi ve dinleyicisini
düşürür, UDP portunu başka bir bağlama için serbest bırakır. Boşta ve
sahipli bir sunucu `server.close().await` ile açıkça kapatılabilir.

## Gözlemlenebilirlik {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

`core.net.h3.stats_prometheus.expose` üzerinden tam Prometheus sunumu
— QUIC taşıma istatistiklerini + H3 istek sayaçlarını + QPACK tablo
isabet/ıskalama oranlarını bir araya getirir.

## Ayrıca bakınız {#see-also}

- [HTTP/3 çerçeveleri](/tr/docs/stdlib/net/http3/frames) — sunucunun
  yaydığı çerçeveler.
- [Sunucu itmesi](/tr/docs/stdlib/net/http3/server-push) — `push_id` yaşam
  döngüsü.
- [QUIC sunucusu](/tr/docs/cookbook/quic-server) — alttaki taşıma
  katmanı.
- [`core.net.weft`](/tr/docs/stdlib/net/weft/overview) — ara katman
  yığını.
