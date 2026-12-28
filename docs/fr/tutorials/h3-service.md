---
sidebar_position: 5
title: Construire un service HTTP/3 vérifié
description: "Parcours de bout en bout — configuration du certificat TLS 1.3, liaison du serveur QUIC, traitement des requêtes, streaming et observabilité — sur la pile Weft et HTTP/3 en Verum pur."
locale: "fr"
canonicalId: "tutorials/h3-service"
canonicalSha256: "f3ef006b417b5e59"
slug: "/fr/docs/tutorials/h3-service"
---

# Construire un service HTTP/3 vérifié {#build-a-verified-http-3-service}

:::note{title="Couverture du transport"}
Le serveur accepte les flux QUIC chiffrés sur son socket UDP. Un client qui fait confiance au certificat peut négocier `h3`, envoyer plusieurs requêtes et recevoir une réponse sur chaque flux de requête.
:::

**Durée : 75 minutes. Prérequis : [Hello, World](/fr/docs/getting-started/hello-world),
[Recette de serveur HTTP/3](/fr/docs/cookbook/h3-server), [Motifs de raffinement](/fr/docs/cookbook/refinements).**

Nous allons construire `tickr` — un service HTTP/3 compact doté de points de
terminaison de santé et de métriques Prometheus ainsi que d’un point de
terminaison d’abonnement validé. En chemin, nous allons :

- Générer un certificat TLS 1.3 auto-signé Ed25519 et configurer
  `ServerOptions`.
- Lier `H3Server` et implémenter `H3Handler` sur `H3Request` et
  `H3Response`.
- Modéliser les sujets d’abonnement comme des types de raffinement (pas de
  chaînes brutes).
- Implémenter des corps de réponse en streaming avec `H3StreamingResponse`,
  `H3StreamWriter` et `H3DataSink`.
- Exposer des métriques Prometheus avec `WeftMetricsRegistry` et `MetricsLayer`
  et relier les applications Weft à HTTP/3 via `WeftH3Server`.

Toute la pile est en Verum pur — aucune bibliothèque TLS ou QUIC externe.
Chaque octet sur le réseau passe par `core.net.tls13.handshake`,
`core.net.quic.frame` et `core.net.h3.qpack`, appuyés par les théorèmes de
vérification V1–V10.

## Démarrage rapide {#quick-start}

Testez hors ligne le gestionnaire de routes HTTP/3 pur de `tickr` ainsi que le
type métier raffiné `TopicName` avant de brancher TLS et les sockets UDP :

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

## 1. Initialisation {#1-scaffold}

```bash
$ verum new tickr
$ cd tickr
```

`verum.toml` :

```toml
[cog]
name    = "tickr"
version = "0.1.0"

[language]
profile = "application"
```

La bibliothèque standard `core` est intégrée à la chaîne d’outils (`verum new` écrit également `stdlib = "0.1"` sous `[dependencies]` par défaut pour figer la version dans le manifeste, mais les modules `core.*` sont résolus automatiquement sans ajouter de dépendances supplémentaires).

## 2. Certificat auto-signé {#2-self-signed-certificate}

Générez un certificat TLS 1.3 et une clé privée signés avec Ed25519 —
l’algorithme de signature par défaut privilégié par la poignée de main TLS 1.3
de Verum (`core.net.tls13`) :

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Cela crée `tls/cert.pem` (une chaîne à un seul certificat) et `tls/key.pem`
(une clé privée Ed25519). Vérifiez avec
`openssl x509 -in tls/cert.pem -noout -text` — l’algorithme de signature
indique `ED25519` et les deux SAN sont listés. Pour les déploiements en
production, approvisionnez des certificats signés par une autorité de
certification (par exemple via un client ACME externe) et chargez la chaîne PEM
avec `core.security.x509.credential.Certificate.from_pem_chain`.

## 3. Types du domaine {#3-domain-types}

Les abonnements sont adressés par un nom de sujet. Les sujets doivent être des
slugs ASCII minuscules de 1 à 64 octets — modélisez cela comme un type de
raffinement afin que les chaînes invalides soient rejetées à la frontière :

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

Une fois qu’un `TopicName` est construit, les gestionnaires en aval n’ont plus
besoin de le revalider — le raffinement voyage avec le type.

## 4. Squelette du serveur {#4-server-scaffold}

Construisez `ServerOptions` avec une chaîne de certificats DER commençant par la
feuille (chargée via `Certificate.from_pem_chain` et convertie avec
`.der_bytes()`) et un `Heap<dyn CertSigner>` qui signe le relevé de la poignée
de main TLS 1.3. Avec ces options, `H3Server.bind` ouvre le socket UDP :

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

## 5. Traitement des requêtes {#5-request-handling}

Un rappel synchrone `fn(H3Request) -> H3Response` peut être passé à
`server.run`. Pour les gestionnaires asynchrones, implémentez `H3Handler.serve`
et passez un `Heap<dyn H3Handler>` à `server.run_with`.

`H3Request` garde ses champs privés et transfère la propriété via
`req.into_parts()` (ou emprunte la charge utile via `req.body_bytes()`).
`H3Response` expose `H3Response.ok(body: List<Byte>)`,
`H3Response.status(code: UInt16)` et `.with_header(name: Text, value: Text)`
enchaînable :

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

## 6. Réponses en streaming {#6-streaming-responses}

:::caution{title="H3Handler.serve mis en mémoire tampon vs H3StreamingResponse en streaming"}
`H3Handler.serve` renvoie une `H3Response` mise en mémoire tampon, qui possède
l’intégralité de son corps sous forme de `List<Byte>`. Les corps longue durée ou
découpés en blocs — tels que les Server-Sent Events ou les téléchargements
volumineux — utilisent `H3StreamingResponse`, `H3StreamWriter` et `H3DataSink` de
`core.net.h3.streaming`. Le module fournit également `BytesWriter` (enveloppant
une `List<Byte>` possédée) et `CallbackWriter` (tirant des blocs depuis un rappel
`fn() -> Maybe<List<Byte>> + Send`).
:::

Implémentez `H3StreamWriter` pour émettre des événements SSE dans un `H3DataSink`
avec contre-pression de contrôle de flux :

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

## 7. Contre-pression {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` renvoie un écrivain (`H3DataSink`)
et un descripteur de transport (`H3DataDrain`) partageant une même fenêtre
d’octets. L’écrivain accepte une tranche empruntée avec `write`, du texte UTF-8
avec `write_text`, ou une liste d’octets possédée avec `write_chunk`. Lorsqu’une
entrée dépasse le crédit disponible, l’écrivain met un préfixe en file d’attente
et attend du crédit supplémentaire.

Le transport appelle `take_pending()` pour drainer les octets en file dans
l’ordre. Après les avoir écrits sur le flux QUIC, il restitue du crédit avec
`acknowledge(count)`. L’annulation du drain ou de son `CancellationToken` amène
un écrivain en attente à renvoyer `Result.Err(H3Error.StreamCancelled)`.

L’adaptateur HTTP/3 de Weft utilise cette fenêtre lors de l’émission de réponses
en streaming, puis émet les en-têtes finaux (trailers) et ferme le flux une fois
que l’écrivain renvoie `Result.Ok(())`.

## 8. Observabilité et intégration Weft {#8-observability-and-weft-integration}

Les métriques sont collectées via `core.net.weft.metrics` :
`WeftMetricsRegistry` suit les compteurs nommés (`counter`) et les
histogrammes de latence en millisecondes (`histogram`), produit l’exposition
texte Prometheus via `render_prometheus()` et expose des instantanés
déterministes via `counter_snapshot()` et `histogram_snapshot()`.

Lorsque vous servez un `Handler` ou un `Router` Weft sur HTTP/3, enveloppez-le
dans `MetricsLayer` et montez-le sur `WeftH3Server` (`core.net.weft.h3`) :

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

Les traces au niveau filaire sont ventilées via `core.tracing` — le traitement
des paquets QUIC, les vols de poignée de main TLS et les mises à jour de table
QPACK émettent des étendues (spans) sans instrumentation supplémentaire dans le
code des gestionnaires.

## 9. Le tester {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on 0.0.0.0:8443

# Dans un autre terminal — en utilisant curl avec HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"subscribed":"weather"}

$ curl --http3-only -k https://localhost:8443/metrics
# TYPE tickr_requests_total counter
tickr_requests_total 3
```

L’option `--http3-only` force le chemin QUIC + HTTP/3. Chaque octet sur le
réseau traverse les modules TLS 1.3, QUIC et QPACK en Verum pur, conformes aux
vecteurs de test de la RFC 9001 Annexe A pour l’interopérabilité avec les
clients HTTP/3 standard.

## 10. Ce qui est vérifié, ce qui ne l’est pas {#10-what-s-verified-what-isn-t}

Invariants de protocole appuyés par une couverture de théorèmes :

| Théorème | Ce qu’il prouve |
|----------|-----------------|
| V1 | `derive_secret(s, L1, c) ≠ derive_secret(s, L2, c)` pour des étiquettes distinctes |
| V2 | Le compteur de génération KeyUpdate est monotone, écart pair ≤ 1 |
| V3 | `AckRanges.insert(pn)` préserve la non-superposition + ordre décroissant |
| V4 | L’espace PN respecte toujours `next_pn > largest_acked` |
| V5 | Invariant NewReno `cwnd ≥ 2 × MAX_DATAGRAM_SIZE` |
| V6 | Nombre de CID actifs ≤ `active_connection_id_limit` |
| V7 | Budget anti-amplification ≤ 3× octets reçus |
| V8 | Le `seq` d’enregistrement AEAD est strictement monotone par direction |
| V9 | Bornes des paramètres de transport (RFC 9000 §18.2) |
| V10 | Validation de chaîne X.509 : non vide + arête de signature complète |

Ce qui reste sous votre responsabilité en tant qu’auteur de l’application :

- Validation du schéma de sujet et de charge utile (les types de raffinement
  aident, et vous définissez les prédicats).
- Autorisation (injectez `using [Auth]` depuis `core.context.standard` ou
  appliquez des contrôles d’accès dans votre gestionnaire/intergiciel).
- Sémantique de stockage si vous persistez l’état des abonnements.

## Voir aussi {#see-also}

- [Recettes serveur HTTP/3](/fr/docs/cookbook/h3-server) — version plus concise
  de cet exemple.
- [Paquets QUIC](/fr/docs/stdlib/net/quic/packets) — le format filaire auquel
  se conforme chaque octet émis.
- [Poignée de main TLS 1.3](/fr/docs/stdlib/net/tls/handshake) — ce qui
  s’exécute dès le premier échange.
- [Vérification → réflexion des raffinements](/fr/docs/verification/refinement-reflection)
  — comment les théorèmes ci-dessus sont vérifiés.
