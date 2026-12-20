---
title: "Serveur HTTP/3"
description: "Lier un point de terminaison UDP et servir des requêtes avec un callback ou un gestionnaire HTTP/3 asynchrone."
locale: "fr"
canonicalId: "cookbook/h3-server"
canonicalSha256: "898344ed1a062135"
slug: "/fr/docs/cookbook/h3-server"
---

# Serveur HTTP/3 {#http-3-server}

## Lier un point de terminaison UDP {#bind-a-udp-endpoint}

Fournissez une chaîne de certificats et un signataire propriétaire à `ServerOptions.from_cert`.
La liaison (`bind`) ouvre le socket. La fonction suivante demande au système d'exploitation
un port local disponible et le libère avant de retourner.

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

## Servir une requête {#serve-a-request}

Passez un callback à `run` pour traiter des requêtes complètes. Chaque réponse revient sur son flux de requête. Ce callback transfère le corps de la requête dans une réponse avec le statut `200`.

```verum
mount core.net.h3.{H3Request, H3Response};

pure fn echo(request: H3Request) -> H3Response {
    let (_, _, _, _, _, body) = request.into_parts();
    H3Response.ok(body)
}
```

Après la liaison, appelez `server.run(echo).await` sur le serveur mutable. Deux requêtes POST concurrentes contenant `left` et `right` reçoivent ces mêmes octets sur leurs flux respectifs.

Pour un travail asynchrone, implémentez `H3Handler.serve(&self, request: H3Request)` et passez un `Heap<dyn H3Handler>` propriétaire à `run_with`. Le serveur partage le gestionnaire entre les tâches de requête. Chaque tâche possède sa requête et la pépinière (`nursery`) attend la fin des tâches avant que leurs réponses ne soient mises en file pour transmission.

## Patron de routeur {#router-pattern}

Pour un routage non trivial, composez au-dessus de `core.net.weft.router` :

```verum
mount core.net.weft.router.{Router};

let router = Router.new()
    .get(f"/health",    handle_health)
    .get(f"/users/:id", handle_user_get)
    .post(f"/users",    handle_user_post)
    .fallback(handle_404);

server.run(|req| router.dispatch(req)).await?;
```

:::caution{title="Aucune couche middleware, et aucun module CORS ou de limitation de débit"}

`Router` est réel et complet — `new` / `get` / `post` / `put` / `patch` /
`delete` / `route` / `nest` / `fallback` / `dispatch` / `match_request`
/ `handle`. Ce qu'il ne possède pas, c'est `middleware`, et il n'existe ni
`weft.cors` ni module `weft.rate_limit` dans `core/net/weft` à lui
passer. `permissive()` et `token_bucket(...)` n'existent nulle part.

`router.handler()` est également absent — `dispatch` est le point d'entrée, et
`nest` ainsi que `fallback` sont la manière dont la composition s'exprime aujourd'hui. Enveloppez
les préoccupations transversales dans votre propre gestionnaire, ou dans un sous-routeur imbriqué avec `nest`.

`H3Response` offre `ok` / `status` / `with_header` / `to_field_list` ;
il n'y a pas de constructeur de corps `.text(...)`, donc un gestionnaire assemble le corps
lui-même.

:::

## Réponses en flux continu {#streaming-responses}

:::warning{title="Chacun des constructeurs ci-dessous fait partie des quatre qui n'existent pas"}

Même mesure que l'avertissement sous **Serveur minimal viable**
ci-dessus, revérifiée :
`H3Response` possède `ok(body)`, `status(code)`, `with_header(name, value)`
et `to_field_list()`. Les exemples d'ici jusqu'à la fin de la page
enchaînent `.streaming(…)`, `.html(…)`, `.bytes(…)`, `.text(…)` et
`.header(…)` — dont aucun n'est déclaré sur `H3Response`.

`.header` est le plus trompeur d'entre eux : il EST bien réel, sur `Request` et
`Response` dans `core/net/http.vr`, mais pas sur ce type. Qu'un nom existe
quelque part ne signifie pas qu'il existe ici, raison pour laquelle l'avertissement au niveau de la page
est répété plutôt que supposé rester présent à l'esprit jusqu'ici.

Ces sections décrivent une interface que la bibliothèque ne possède pas encore ; lisez-les
comme une intention, pas comme des instructions.

:::

Pour les corps fragmentés (*chunked*) — événements envoyés par le serveur (SSE), gros téléchargements — utilisez la
forme avec écrivain asynchrone :

```verum
// INTENTION, pas des instructions — `.header` et `.streaming` ne sont pas déclarés
// sur `H3Response` ; voir l'avertissement ci-dessus. Ce qui compile aujourd'hui est
// `H3Response.ok(body)` / `.status(code)` / `.with_header(n, v)`.
server.run(|req: H3Request| async move {
    if req.path() == f"/stream" {
        // NON LIVRÉ. `H3Response` a quatre méthodes — `ok`, `status`,
        // `with_header`, `to_field_list` — et aucun `.streaming(…)`. Un
        // corps de réponse est une `List<Byte>` passée à `ok` dès le départ, il n'y a donc
        // aucun écrivain à passer à une fermeture. Le bloc ci-dessous montre la
        // forme qu'AURAIT une surface de streaming ; il ne compile pas.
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

L'émetteur `push_emitter` gère le budget `MAX_PUSH_ID` du client et suit
les promesses en cours :

```verum
// INTENTION, pas des instructions — la paire `req.try_push` / `req.emit_pushed`
// ci-dessous n'existe pas, pas plus que `.header` / `.text` /
// `.html` / `.bytes` sur `H3Response`. La vraie surface de push est nommée dans
// le commentaire à l'intérieur.
mount core.net.h3.push.{PushEmitter};

server.run(|mut req: H3Request| async move {
    if req.path() == f"/" {
        // Promettre une ressource liée que le client est susceptible de récupérer.
        // `req.try_push` / `req.emit_pushed` n'existent pas. Le server push
        // passe par `core.net.h3.push.PushEmitter` — `reserve`,
        // `grant`, `is_cancelled`, `mark_cancelled`,
        // `mark_client_goneaway` — et `reserve(encoded_headers)`
        // renvoie `Result<PushReservation, PushError>`. Les en-têtes entrent
        // ENCODÉS, vous construisez donc d'abord la liste de champs.
        if let Some(push_id) = req.try_push(&f"/style.css").await {
            req.emit_pushed(push_id,
                H3Response.ok(f"body {{ font-family: sans-serif; }}"
                                  .as_bytes().to_list())
                    .with_header(f"content-type", f"text/css")).await?;
        }
        H3Response.ok(load_index_html().as_bytes().to_list())
    } else {
        // Servir directement.
        H3Response.ok(fs.read("/var/www" + req.path()).await?)
    }
}).await?;
```

Si le client a envoyé `MAX_PUSH_ID = 0` (push désactivé), `try_push`
renvoie `None` et le serveur poursuit sans effectuer de push.

## Arrêter l'écouteur {#stop-the-listener}

Une tâche peut détenir le serveur et attendre `run` ou `run_with`. Annuler la pépinière englobante détruit la tâche et son écouteur, libérant ainsi le port UDP pour une autre liaison. Un serveur inactif et détenu peut être fermé explicitement avec `server.close().await`.

## Observabilité {#observability}

```verum
let stats = server.stats();
print(f"active_conns={stats.active_connections} requests_handled={stats.requests_total}");
```

Exposition Prometheus complète via `core.net.h3.stats_prometheus.expose`
— agrège les statistiques de transport QUIC + les compteurs de requêtes H3 + les
taux de succès/échec de la table QPACK.

## Voir aussi {#see-also}

- [Trames HTTP/3](/fr/docs/stdlib/net/http3/frames) — ce que le serveur émet.
- [Server push](/fr/docs/stdlib/net/http3/server-push) — cycle de vie d'un `push_id`.
- [Serveur QUIC](/fr/docs/cookbook/quic-server) — la couche de transport
  sous-jacente.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — pile
  middleware.
