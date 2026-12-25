---
title: Server HTTP/3
description: Associare un endpoint UDP e servire richieste con una callback o un handler HTTP/3 asincrono.
locale: "it"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/it/docs/cookbook/h3-server"
---

# Server HTTP/3 {#http-3-server}

## Associare un endpoint UDP {#bind-a-udp-endpoint}

Fornisci una catena di certificati e un firmatario proprietario a `ServerOptions.from_cert`.
L'associazione (bind) apre il socket. La funzione seguente chiede al sistema
operativo una porta locale disponibile e la rilascia prima di terminare.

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

## Servire una richiesta {#serve-a-request}

Passa una callback a `run` per gestire richieste complete. Ogni risposta torna
sul proprio stream di richiesta. Questa callback trasferisce il corpo della
richiesta in una risposta con stato `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Dopo il bind, chiama `server.run(echo).await` sul server mutabile. Due richieste
POST concorrenti contenenti `left` e `right` ricevono quegli stessi byte sui
rispettivi stream.

Per lavoro asincrono, implementa `H3Handler.serve(&self, request: H3Request)` e
passa un `Heap<dyn H3Handler>` di proprietà a `run_with`. Il server condivide
l'handler tra i task delle richieste. Ogni task possiede la propria richiesta
e la nursery attende il completamento di tutti i task prima che le relative
risposte vengano accodate per la trasmissione.

## Pattern del router {#router-pattern}

Per routing non banale, componi sopra `core.net.weft.router`:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Nessun livello middleware e nessun modulo CORS o rate-limit"}

`Router` è reale e completo — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. Ciò che non ha è `middleware`, e non esiste alcun modulo
`weft.cors` né `weft.rate_limit` in `core/net/weft` da poter utilizzare.
`permissive()` e `token_bucket(...)` non esistono da nessuna parte.

Anche `router.handler()` è assente — `dispatch` è il punto di ingresso, e
`nest` insieme a `fallback` sono il modo in cui si esprime oggi la
composizione. Incapsula le preoccupazioni trasversali nel tuo handler o in un
sub-router nidificato con `nest`.

`H3Response` dispone di `ok` / `status` / `with_header` / `to_field_list`;
non c'è alcun builder `.text(...)` per il corpo, quindi un handler assembla il
corpo autonomamente.

:::

## Risposte in streaming {#streaming-responses}

:::warning{title="Tutti i builder seguenti fanno parte dei quattro che non esistono"}

Stessa verifica riportata nell'avviso sotto **Server minimo funzionante**
sopra, ricontrollata:
`H3Response` dispone di `ok(body)`, `status(code)`, `with_header(name, value)`
e `to_field_list()`. Gli esempi da qui fino alla fine della pagina concatenano
`.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` e `.header(…)` — nessuno
dei quali è dichiarato su `H3Response`.

`.header` è il caso più insidioso: È reale, su `Request` e `Response` in
`core/net/http.vr`, ma non su questo tipo. Il fatto che un nome esista da
qualche parte non equivale alla sua presenza qui, ed è per questo che l'avviso
a livello di pagina viene ripetuto anziché darlo per acquisito fin qui.

Queste sezioni descrivono un'interfaccia che la libreria non possiede ancora;
leggile come intento progettuale, non come istruzioni eseguibili.

:::

Per corpi a blocchi (chunked) — server-sent events, download di grandi
dimensioni — usa la forma con writer asincrono:

```verum
// INTENTO, non istruzioni — `.header` e `.streaming` non sono dichiarati
// su `H3Response`; vedi l'avviso sopra. Ciò che compila oggi è
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // NON RILASCIATO. `H3Response` ha quattro metodi — `ok`, `status`,
        // `with_header`, `to_field_list` — e nessun `.streaming(…)`. Il corpo
        // di una risposta è un `List<Byte>` passato in anticipo a `ok`, quindi
        // non c'è alcun writer da passare a una closure. Il blocco seguente
        // mostra la forma che una superficie di streaming avrebbe; non compila.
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

`push_emitter` gestisce il budget `MAX_PUSH_ID` del client e tiene traccia
delle promesse in sospeso:

```verum
// INTENTO, non istruzioni — la coppia `req.try_push` / `req.emit_pushed`
// seguente non esiste, e non esistono neppure `.header` / `.text` /
// `.html` / `.bytes` su `H3Response`. La superficie reale di push è
// indicata nel commento interno.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Prometti una risorsa correlata che il client probabilmente richiederà.
        // `req.try_push` / `req.emit_pushed` non esistono. Il server push
        // passa tramite `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — e `reserve(encoded_headers)`
        // restituisce `Result<PushReservation, PushError>`. Gli header vanno
        // passati GIÀ CODIFICATI, quindi costruisci prima la lista dei campi.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Servi direttamente.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Se il client ha inviato `MAX_PUSH_ID = 0` (push disabilitato), `try_push`
restituisce `None` e il server prosegue senza effettuare il push.

## Fermare il listener {#stop-the-listener}

Un task può possedere il server e attendere `run` o `run_with` con `await`.
La cancellazione della nursery che lo racchiude elimina il task e il suo
listener, rilasciando la porta UDP per un altro bind. Un server inattivo e di
proprietà può essere chiuso esplicitamente con `server.close().await`.

## Osservabilità {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Esposizione Prometheus completa tramite `core.net.h3.stats_prometheus.expose`
— aggrega le statistiche di trasporto QUIC, i contatori delle richieste H3 e i
tassi di hit/miss della tabella QPACK.

## Vedi anche {#see-also}

- [Frame HTTP/3](/it/docs/stdlib/net/http3/frames) — ciò che il server emette.
- [Server push](/it/docs/stdlib/net/http3/server-push) — ciclo di vita di `push_id`.
- [Server QUIC](/it/docs/cookbook/quic-server) — il livello di trasporto
  sottostante.
- [`core.net.weft`](/it/docs/stdlib/net/weft/overview) — stack middleware.
