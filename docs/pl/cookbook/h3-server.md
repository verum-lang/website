---
title: Serwer HTTP/3
description: Powiązanie punktu końcowego UDP i obsługa żądań za pomocą wywołania zwrotnego lub asynchronicznego handlera HTTP/3.
locale: "pl"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/pl/docs/cookbook/h3-server"
---

# Serwer HTTP/3 {#http-3-server}

## Powiązanie punktu końcowego UDP {#bind-a-udp-endpoint}

Przekaż łańcuch certyfikatów i podpisujący obiekt (signer) na własność do `ServerOptions.from_cert`. Powiązanie otwiera gniazdo. Poniższa funkcja prosi system operacyjny o wolny port lokalny i zwalnia go przed powrotem.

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

## Obsługa żądania {#serve-a-request}

Przekaż wywołanie zwrotne do `run`, aby obsługiwać kompletne żądania. Każda odpowiedź wraca tym samym strumieniem co żądanie. Ten callback przenosi ciało żądania do odpowiedzi o statusie `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Po powiązaniu wywołaj `server.run(echo).await` na mutowalnym serwerze. Dwa współbieżne żądania POST zawierające `left` i `right` otrzymają te same bajty na swoich odpowiednich strumieniach.

Do zadań asynchronicznych zaimplementuj `H3Handler.serve(&self, request: H3Request)` i przekaż posiadany `Heap<dyn H3Handler>` do `run_with`. Serwer współdzieli handler między zadaniami żądań. Każde zadanie jest właścicielem swojego żądania, a żłobek (nursery) oczekuje na zakończenie zadań przed zakolejkowaniem ich odpowiedzi do wysłania.

## Wzorzec routera {#router-pattern}

Dla bardziej złożonego routingu buduj na bazie `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Brak warstwy middleware oraz brak modułów CORS i ograniczania przepustowości"}

`Router` jest prawdziwy i rozbudowany — udostępnia `new` / `get` / `post` / `put` / `patch` / `delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request` / `handle`. Nie ma natomiast `middleware`, a w `core/net/weft` nie ma modułów `weft.cors` ani `weft.rate_limit`, które mogłoby przyjmować. `permissive()` oraz `token_bucket(...)` nigdzie nie istnieją.

Brakuje też `router.handler()` — punktem wejścia jest `dispatch`, a kompozycję wyraża się obecnie poprzez `nest` i `fallback`. Obuduj przekrojowe aspekty we własnym handlerze lub w zagnieżdżonym przez `nest` podrouterze.

`H3Response` ma `ok` / `status` / `with_header` / `to_field_list`; nie ma metody budującej ciało `.text(...)`, więc handler składa ciało odpowiedzi samodzielnie.

:::

## Odpowiedzi strumieniowe {#streaming-responses}

:::warning{title="Wszystkie poniższe metody budujące należą do czterech nieistniejących"}

Ten sam stan faktyczny, co w ostrzeżeniu w sekcji **Minimum viable server** powyżej, sprawdzony ponownie: `H3Response` udostępnia metody `ok(body)`, `status(code)`, `with_header(name, value)` oraz `to_field_list()`. Przykłady od tego miejsca do końca strony wywołują łańcuchowo `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` oraz `.header(…)` — żadna z nich nie jest zadeklarowana w `H3Response`.

Najbardziej podchwytliwa jest metoda `.header`: ona NAPRAWDĘ istnieje, ale na typach `Request` i `Response` w `core/net/http.vr`, a nie na tym typie. Fakt, że jakaś nazwa istnieje w innym miejscu, nie oznacza, że istnieje tutaj — dlatego ostrzeżenie powtarzamy w tym miejscu, zamiast zakładać, że czytelnik pamięta je z góry strony.

Te sekcje opisują interfejs, którego biblioteka jeszcze nie posiada; traktuj je jako zamysł projektowy, a nie gotowe instrukcje.

:::

Dla ciał przesyłanych w porcjach — Server-Sent Events, duże pobierania — użyj asynchronicznej postaci pisarza (writer):

```verum
// ZAMYSŁ PROJEKTOWY, nie instrukcje — `.header` i `.streaming` nie są
// zadeklarowane na `H3Response`; zobacz ostrzeżenie powyżej. Dziś kompiluje się
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // NIEDOSTARCZONE. `H3Response` ma cztery metody — `ok`, `status`,
        // `with_header`, `to_field_list` — i nie ma `.streaming(…)`. Ciało
        // odpowiedzi jest przekazywane z góry jako `List<Byte>` do `ok`,
        // więc nie ma pisarza, który można by przekazać domknięciu. Poniższy
        // blok pokazuje kształt, jaki MIAŁOBY API strumieniowe; nie kompiluje się.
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

## Server push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

`push_emitter` zarządza budżetem `MAX_PUSH_ID` klienta oraz śledzi otwarte obietnice:

```verum
// ZAMYSŁ PROJEKTOWY, nie instrukcje — para `req.try_push` / `req.emit_pushed`
// poniżej nie istnieje, podobnie jak `.header` / `.text` / `.html` / `.bytes`
// na `H3Response`. Rzeczywiste API push wskazano w komentarzu poniżej.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Obiecaj powiązany zasób, który klient prawdopodobnie pobierze.
        // `req.try_push` / `req.emit_pushed` nie istnieją. Server push
        // przechodzi przez `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — a `reserve(encoded_headers)` zwraca
        // `Result<PushReservation, PushError>`. Nagłówki trafiają tam
        // ZAKODOWANE, więc najpierw musisz zbudować listę pól.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Obsłuż bezpośrednio.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Jeśli klient wysłał `MAX_PUSH_ID = 0` (push wyłączony), `try_push` zwraca `None`, a serwer kontynuuje bez wypychania zasobów.

## Zatrzymanie nasłuchiwania {#stop-the-listener}

Zadanie może posiadać serwer na własność i oczekiwać na `run` lub `run_with`. Anulowanie nadrzędnego żłobka (nursery) niszczy zadanie wraz z jego gniazdem nasłuchującym, zwalniając port UDP do ponownego powiązania. Bezczynny serwer posiadany na własność można zamknąć jawnie przez `server.close().await`.

## Obserwowalność {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Pełna ekspozycja metryk Prometheus przez `core.net.h3.stats_prometheus.expose` — agreguje statystyki transportu QUIC, liczniki żądań H3 oraz współczynniki trafień/chybień tabeli QPACK.

## Zobacz też {#see-also}

- [Ramki HTTP/3](/pl/docs/stdlib/net/http3/frames) — co emituje serwer.
- [Server push](/pl/docs/stdlib/net/http3/server-push) — cykl życia `push_id`.
- [Serwer QUIC](/pl/docs/cookbook/quic-server) — warstwa transportowa poniżej.
- [`core.net.weft`](/pl/docs/stdlib/net/weft/overview) — stos middleware.
