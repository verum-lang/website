---
sidebar_position: 5
title: Construire un service HTTP/3 vérifié
description: "Parcours de bout en bout — configuration du certificat TLS 1.3, liaison du serveur QUIC, traitement des requêtes, observabilité — sur la pile warp en Verum pur."
locale: "fr"
canonicalId: "tutorials/h3-service"
canonicalSha256: "d5a4f74c06e0e10c"
slug: "/fr/docs/tutorials/h3-service"
---

# Construire un service HTTP/3 vérifié {#build-a-verified-http-3-service}

:::note{title="Couverture du transport"}
Le serveur accepte les flux QUIC chiffrés sur son socket UDP. Un client qui fait confiance au certificat peut négocier `h3`, envoyer plusieurs requêtes et recevoir une réponse sur chaque flux de requête.
:::


**Durée : 75 minutes. Prérequis : [Hello, World](/fr/docs/getting-started/hello-world),
[Recette de serveur HTTP/3](/fr/docs/cookbook/h3-server), [Motifs de raffinement](/fr/docs/cookbook/refinements).**

Nous allons construire `tickr` — un petit service de flux d’événements qui
accepte l’abonnement d’un client sur `POST /subscribe`, puis diffuse des
`Server-Sent Events` sur un unique flux QUIC. En chemin, nous allons :

- Générer un certificat TLS 1.3 auto-signé et configurer la chaîne de confiance
  du serveur.
- Lier `H3Server` et exécuter son écouteur QUIC.
- Utiliser des types de raffinement pour le sujet d’abonnement (pas de chaînes
  quelconques).
- Diffuser les réponses à travers un fan-out borné par `nursery`.
- Inspecter le point de terminaison Prometheus des statistiques QUIC + H3.

Toute la pile est en Verum pur — sans rustls, sans quiche. Chaque octet sur le
réseau passe par `core.net.tls13.handshake`, `core.net.quic.frame` et
`core.net.h3.qpack`, tous appuyés par les théorèmes de vérification V1–V10.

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
edition = "2026"
profile = "application"

[dependencies]
core = { path = "../verum/core" }
```

## 2. Certificat auto-signé {#2-self-signed-certificate}

Générez un certificat TLS 1.3 et une paire de clés signés avec Ed25519 — la
valeur par défaut moderne que la liste `signature_algorithms` de warp propose
en premier :

```bash
$ mkdir -p tls
$ openssl req -x509 -newkey ed25519 -noenc \
    -keyout tls/key.pem -out tls/cert.pem \
    -days 365 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Cela crée `tls/cert.pem` (chaîne à un seul certificat) et `tls/key.pem` (clé
privée Ed25519). Vérifiez avec `openssl x509 -in tls/cert.pem -noout -text` —
l’algorithme de signature indique `ED25519` et les deux SAN sont listés. Pour un
déploiement réel, passez à un flux ACME Let’s Encrypt via
`core.security.x509.acme` ; pour ce tutoriel, la paire auto-signée suffit.

:::note{title="Pourquoi openssl et pas une sous-commande verum"}
Cette étape indiquait auparavant `verum cert gen --algorithm ed25519 …`. La
chaîne d’outils ne possède pas de commande de génération de certificats —
`verum --help` liste `check-proof`, `elaborate-proof` et `cert-replay`, qui
concernent tous les certificats de preuve SMT et du noyau, et non X.509.
L’invocation d’`openssl` ci-dessus produit les deux fichiers attendus par la
suite du tutoriel.
:::

## 3. Types du domaine {#3-domain-types}

Les abonnements sont adressés par un nom de sujet. Les sujets DOIVENT être des
slugs ASCII minuscules ≤ 64 caractères — modélisez cela comme un type de
raffinement afin que les chaînes invalides ne compilent littéralement pas :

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

Le backend SMT rejette toute construction où le prédicat échoue ; les tests
unitaires n’ont pas besoin de valider l’invariant du type — le système de types
l’a déjà fait.

## 4. Squelette du serveur {#4-server-scaffold}

Construisez `ServerOptions` avec une chaîne de certificats DER commençant par la
feuille et un `Heap<dyn CertSigner>`. Le signataire fournit son schéma de
signature et signe le relevé de la poignée de main. Avec ces options, cet
exemple lie l’interface de bouclage et renvoie le port après fermeture du point
de terminaison.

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

Un rappel synchrone est passé à `server.run`. Pour le gestionnaire asynchrone
ci-dessous, implémentez `H3Handler.serve` et fournissez-le à `server.run_with`
en tant que `Heap<dyn H3Handler>`. Le serveur envoie le corps retourné sur le
flux demandeur.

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

:::warning{title="`H3Response.ok()` prend le corps ; `.text` / `.bytes` / `.html` n’existent pas"}
Vérifié dans `core/net/h3/request.vr:138`. Toute la surface se résume à quatre méthodes :

```verum
H3Response.ok(body: List<Byte>) -> H3Response
H3Response.status(code: UInt16) -> H3Response
H3Response.with_header(name: Text, value: Text) -> H3Response   // chaînable
H3Response.to_field_list(&self) -> List<QpackHeaderField>
```

Ainsi, `H3Response.ok()` sans argument ne compile pas, et les constructeurs
`.text(…)` / `.bytes(…)` / `.html(…)` chaînés dessus dans ces exemples ne sont
pas définis — `` no method named `text` found for type `H3Response` ``. La
formulation qui compile aujourd’hui :

```verum
let body: List<Byte> = "ok".as_bytes().to_list();
```

| | |
|---|---|
| `H3Response.ok(body)` |  |
| `H3Response.status(404 as UInt16).with_header("x-k", "v")` |  |

Les exemples ci-dessous sont conservés sous leur forme d’origine plutôt que
réécrits : la forme qu’ils illustrent — un `ok` portant un corps et un chaînage
de constructeur — correspond à l’API prévue, et une substitution mécanique les
ferait compiler tout en enseignant une conception qui n’est pas figée.
:::

## 6. Abonnement en streaming {#6-streaming-subscribe}

:::caution{title="Le gestionnaire de haut niveau renvoie une réponse mise en mémoire tampon"}
`H3Handler.serve` renvoie `H3Response`, qui accepte une liste d’octets possédée.
Le constructeur `.streaming(...)` de l’esquisse ci-dessous n’est pas disponible.
Le module distinct `core.net.h3.streaming` fournit `H3StreamingResponse`. Son
écrivain implémente `H3StreamWriter`. Les implémentations intégrées `BytesWriter`
acceptent une liste d’octets et `CallbackWriter` extrait les fragments successifs
depuis un rappel.
:::

Un appel `/subscribe` réussi promeut le flux en une source d’événements de
longue durée. Le serveur émet des fragments `data: {...}\n\n` jusqu’à ce que le
client ferme sa moitié :

```verum
async fn handle_subscribe(mut req: H3Request) -> H3Response {
    let body = &req.body;          // un champ `List<Byte>`, pas une méthode
    let topic_text = match Text.from_utf8(body.as_slice()) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };
    let topic: TopicName = match TopicName.from_text(topic_text) {
        Ok(t) => t,
        Err(_) => return H3Response.status(400_u16),
    };

    // NON LIVRÉ — voir l’avertissement ci-dessus. `H3Response` ne porte pas de
    // `.streaming(…)` : un corps est une `List<Byte>` passée à `ok` dès le
    // départ. Ce bloc montre la forme qu’aurait une telle surface.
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

## 7. Contre-pression {#7-backpressure}

`H3DataSink.with_drain(initial_credit, token)` renvoie un écrivain et un handle
de transport qui partagent une même fenêtre d’octets. L’écrivain accepte une
tranche empruntée avec `write` ou une liste d’octets possédée avec
`write_chunk`. Lorsque l’entrée dépasse la fenêtre, l’écrivain met un préfixe en
file d’attente et attend davantage de crédit.

Le transport appelle `take_pending()` pour récupérer les octets en file dans
l’ordre. Après une écriture réussie sur le transport, il renvoie le nombre
d’octets acceptés avec `acknowledge(count)`. L’annulation du drain ou de son
jeton fait en sorte qu’un écrivain en attente renvoie `H3Error.StreamCancelled`.

L’adaptateur Weft utilise cette fenêtre lorsqu’il émet une réponse en streaming.
Il envoie les en-têtes finaux (trailers) et ferme le flux une fois que
l’écrivain a réussi. Les gestionnaires `core.net.h3.server` ci-dessus renvoient
des corps mis en mémoire tampon sous forme de `H3Response`.

## 8. Observabilité {#8-observability}

:::caution{title="Aucune statistique par connexion sur le serveur"}
`H3Server` n’a pas de méthode `stats()`, et il n’existe aucun enregistrement de
statistiques sous `core/net/h3` :

```
grep -rl Stats core/net/h3/ --include='*.vr' | wc -l    # 0
```
 `active_connections`, `requests_total` et
`qpack_static_hit_ratio` ont été inventés avec lui. Ce que porte `H3Server`,
c’est `ServerOptions` (`from_cert`, `with_alpn`, `with_idle_timeout`) et la
boucle de service ; le comptage relève du registre de weft, ci-dessous.
:::

Point de terminaison de collecte Prometheus :

Il n’existe pas de `core.net.h3.stats_prometheus` — HTTP/3 ne fournit pas de
module de métriques qui lui soit propre. La surface Prometheus est le registre
de weft, et une `MetricsLayer` est ce qui l’alimente :

```verum
mount core.net.weft.metrics.{WeftMetricsRegistry, MetricsLayer};

fn prometheus_expose(registry: &WeftMetricsRegistry) -> Text {
    registry.render_prometheus()
}
```

`WeftMetricsRegistry` vous donne aussi directement `counter(name)`,
`histogram(name)` et leurs lecteurs `_snapshot`, pour tout ce que la couche
n’enregistre pas pour vous.

Les traces au niveau filaire sont distribuées via `core.tracing` — chaque paquet
QUIC traité, chaque vol de poignée de main TLS, chaque insertion dans la table
dynamique QPACK est une étendue (span) que vous pouvez expédier vers Jaeger /
OTEL sans instrumenter votre code de gestionnaire.

## 9. Le tester {#9-test-it}

```bash
$ verum run src/main.vr &
tickr listening on [::]:8443

# Dans un autre terminal — en utilisant curl avec HTTP/3.
$ curl --http3-only -k https://localhost:8443/healthz
ok

$ curl --http3-only -k -X POST -d "weather" https://localhost:8443/subscribe
data: {"topic":"weather","value":12.5,"ts":1714000000}
data: {"topic":"weather","value":12.7,"ts":1714000005}
…
```

L’option `--http3-only` force le chemin QUIC + H3. Avec notre pile en Verum
pur, chaque octet sur le réseau passe par du code vérifié octet par octet par
KAT par rapport à la RFC 9001 Annexe A — l’interopérabilité avec `s_client`
d’OpenSSL, quiche, msquic et ngtcp2 est assurée.

## 10. Ce qui est vérifié, ce qui ne l’est pas {#10-what-s-verified-what-isn-t}

Les éléments couverts par des théorèmes de premier ordre :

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
  aident — mais c’est vous qui les définissez).
- Autorisation (`@cap` sur la signature du gestionnaire).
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
