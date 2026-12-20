---
title: HTTP/3-Server
description: Einen UDP-Endpunkt binden und Anfragen mit einem Callback oder einem asynchronen HTTP/3-Handler bedienen.
locale: "de"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/de/docs/cookbook/h3-server"
---

# HTTP/3-Server {#http-3-server}

## Einen UDP-Endpunkt binden {#bind-a-udp-endpoint}

Übergeben Sie eine Zertifikatskette und einen besitzenden Signer an
`ServerOptions.from_cert`. Das Binden öffnet den Socket. Die folgende Funktion
fragt das Betriebssystem nach einem freien lokalen Port und gibt ihn vor der
Rückkehr wieder frei.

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

## Eine Anfrage bedienen {#serve-a-request}

Übergeben Sie einen Callback an `run`, um vollständige Anfragen zu verarbeiten.
Jede Antwort kehrt auf ihrem jeweiligen Anfrage-Stream zurück. Dieser Callback
überträgt den Anfrage-Body in eine Antwort mit Status `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Rufen Sie nach dem Binden `server.run(echo).await` auf dem veränderlichen
Server auf. Zwei nebenläufige POST-Anfragen mit `left` und `right` erhalten
genau dieselben Bytes auf ihren jeweiligen Streams zurück.

Für asynchrone Arbeit implementieren Sie `H3Handler.serve(&self, request: H3Request)`
und übergeben ein besitzendes `Heap<dyn H3Handler>` an `run_with`. Der Server
teilt den Handler über alle Anfrage-Tasks hinweg. Jeder Task besitzt seine
Anfrage und die Nursery führt die Tasks zusammen, bevor deren Antworten für
die Übertragung eingereiht werden.

## Router-Muster {#router-pattern}

Für nicht-triviales Routing setzen Sie auf `core.net.weft.router` auf:

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Keine Middleware-Schicht und kein CORS- oder Rate-Limit-Modul"}

`Router` ist real und umfangreich — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. Was er nicht hat, ist `middleware`, und in `core/net/weft` gibt
es weder ein Modul `weft.cors` noch ein Modul `weft.rate_limit`, das ein
solcher Aufruf annehmen könnte. `permissive()` und `token_bucket(...)`
existieren nirgendwo.

`router.handler()` fehlt ebenfalls — `dispatch` ist der Einstiegspunkt, und
`nest` plus `fallback` bilden die heutige Form der Komposition. Kapseln Sie
übergreifende Belange in Ihrem eigenen Handler oder in einem mit `nest`
verschachtelten Sub-Router.

`H3Response` besteht aus `ok` / `status` / `with_header` / `to_field_list`;
es gibt keinen `.text(...)`-Body-Builder, sodass ein Handler den Body selbst
zusammenstellt.

:::

## Streaming-Antworten {#streaming-responses}

:::warning{title="Jeder Builder unten gehört zu den vier nicht existierenden"}

Dieselbe Messung wie in der Warnung unter **Minimaler funktionsfähiger
Server** oben, erneut geprüft:
`H3Response` hat `ok(body)`, `status(code)`, `with_header(name, value)`
und `to_field_list()`. Die Beispiele von hier bis zum Ende der Seite
verketten `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` und
`.header(…)` — nichts davon ist auf `H3Response` deklariert.

`.header` ist der heikelste Fall: Diese Methode IST real, auf `Request` und
`Response` in `core/net/http.vr`, nur eben nicht auf diesem Typ. Dass ein
Name irgendwo existiert, bedeutet nicht, dass er hier existiert — deshalb
wird die seitenweite Warnung wiederholt, statt vorauszusetzen, dass sie bis
hierher nachwirkt.

Diese Abschnitte beschreiben eine Schnittstelle, über die die Bibliothek noch
nicht verfügt; lesen Sie sie als Absichtserklärung, nicht als Anleitung.

:::

Für stückweise übertragene Bodies (Chunked Bodies) — Server-Sent Events,
große Downloads — verwenden Sie die asynchrone Writer-Form:

```verum
// ABSICHTSERKLÄRUNG, keine Anleitung — `.header` und `.streaming` sind auf
// `H3Response` nicht deklariert; siehe Warnung oben. Was heute kompiliert, ist
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // NICHT AUSGELIEFERT. `H3Response` hat vier Methoden — `ok`, `status`,
        // `with_header`, `to_field_list` — und kein `.streaming(…)`. Ein
        // Antwort-Body ist eine `List<Byte>`, die vorab an `ok` übergeben wird,
        // sodass kein Writer an eine Closure übergeben werden kann. Der Block
        // unten zeigt die Form, die eine Streaming-Oberfläche HÄTTE; er
        // kompiliert nicht.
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

## Server-Push (RFC 9114 §4.6) {#server-push-rfc-9114-4-6}

Der `push_emitter` verwaltet das `MAX_PUSH_ID`-Budget des Clients und
verfolgt ausstehende Promises:

```verum
// ABSICHTSERKLÄRUNG, keine Anleitung — das Paar `req.try_push` / `req.emit_pushed`
// unten existiert nicht, und ebenso wenig `.header` / `.text` /
// `.html` / `.bytes` auf `H3Response`. Die reale Push-Oberfläche ist im
// Kommentar innen benannt.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Eine verwandte Ressource versprechen, die der Client wahrscheinlich abruft.
        // `req.try_push` / `req.emit_pushed` existieren nicht. Server-Push
        // läuft über `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — und `reserve(encoded_headers)`
        // liefert `Result<PushReservation, PushError>`. Die Header gehen
        // KODIERT hinein, Sie erstellen also zuerst die Feldliste.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Direkt ausliefern.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Wenn der Client `MAX_PUSH_ID = 0` gesendet hat (Push deaktiviert), gibt
`try_push` `None` zurück und der Server fährt ohne Push fort.

## Den Listener stoppen {#stop-the-listener}

Ein Task kann den Server besitzen und `run` oder `run_with` mit `await`
ausführen. Das Abbrechen der umschließenden Nursery verwirft den Task samt
seinem Listener und gibt den UDP-Port für ein weiteres `bind` frei. Ein
inaktiver, besessener Server kann explizit mit `server.close().await`
geschlossen werden.

## Observability {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Vollständige Prometheus-Ausgabe über `core.net.h3.stats_prometheus.expose`
— aggregiert QUIC-Transportstatistiken + H3-Anfragezähler +
QPACK-Tabellen-Treffer-/Fehlerraten.

## Siehe auch {#see-also}

- [HTTP/3-Frames](/de/docs/stdlib/net/http3/frames) — was der Server ausgibt.
- [Server-Push](/de/docs/stdlib/net/http3/server-push) — Lebenszyklus von `push_id`.
- [QUIC-Server](/de/docs/cookbook/quic-server) — die darunterliegende
  Transportschicht.
- [`core.net.weft`](/de/docs/stdlib/net/weft/overview) — Middleware-Stack.
