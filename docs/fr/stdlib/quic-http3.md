---
sidebar_position: 38
title: "Pile QUIC, HTTP/3 et TLS 1.3"
description: "Présentation de la pile de transport en Verum pur : QUIC v1 (RFC 9000/9001/9002), TLS 1.3 (RFC 8446) et HTTP/3 (RFC 9114) + QPACK (RFC 9204)."
status: partial
status_detail: "Les codecs filaires et machines à états TLS 1.3 (y compris les machines à états de poignée de main client/serveur et les sessions à état typé TlsClient/TlsServer), QUIC v1 et HTTP/3/QPACK en Verum pur, ainsi que les adaptateurs serveur Weft HTTP/3 et TLS, sont implémentés dans core.net.{tls13, quic, h3, http3, weft} ; la conformité s’étend des sous-modules de constantes/codecs stables à une couverture partielle à l’exécution."
locale: "fr"
canonicalId: "stdlib/quic-http3"
canonicalSha256: "f456cd893a0f7a0b"
slug: "/fr/docs/stdlib/quic-http3"
---

# Pile QUIC, HTTP/3 et TLS 1.3 {#quic-http-3-tls-1-3-stack}

Verum embarque une pile de transport moderne complète en Verum pur dans l’**Anneau 5 — domain** (`core/rings.toml`), construite au-dessus des primitives cryptographiques de l’Anneau 1.5 (`core.security.{aead, cipher, ecc}`, `core.security.kdf.{hkdf, pbkdf2}`, `core.hash`, `core.mac`) et des sockets UDP/TCP V-LLSI sans bibliothèques TLS ou QUIC C externes.

## Choisir une couche de transport {#choosing-a-transport-layer}

| Besoin | Utiliser | Module |
| --- | --- | --- |
| Client ou serveur applicatif HTTP/3 sur QUIC v1 avec compression d’en-têtes QPACK | `Http3Client`, `Http3Server` | `core.net.http3` |
| Flux QUIC v1 bruts multiplexés bidirectionnels/unidirectionnels sur UDP | `QuicConnection`, `QuicListener`, `QuicStream`, `QuicConfig` | `core.net.quic` |
| Flux d’octets chiffrés TLS 1.3 sur TCP | `TlsStream`, `TlsConnector`, `TlsAcceptor`, `TlsConfig` | `core.net.tls` |
| Machines à états de protocole déterministes sans E/S (*sans-I/O*) pour boucles d’événements personnalisées, mandataires ou DST | `core.net.tls13.*`, `core.net.quic.{packet, frame, recovery}`, `core.net.h3.*` | Moteurs filaires sans E/S (*sans-I/O*) |
| HTTP/2 sur TCP+TLS ou routage serveur Weft HTTP/1.1–3 complet | [`core.net.http2`](/fr/docs/stdlib/http2) ou [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) | Modules HTTP connexes |

## Empilement des protocoles {#protocol-layering}

```mermaid
flowchart TB
    APP["Application / Weft Server (core.net.weft.{http3, h3})"]
    H3["HTTP/3 + QPACK (core.net.http3 runtime & core.net.h3 wire engine)"]
    QUIC["QUIC v1 Transport (core.net.quic: streams, packets, recovery, CC)"]
    TLS["TLS 1.3 Handshake & Key Schedule (core.net.tls13)"]
    UDP["UDP Transport (core.net.udp / core.net.quic.transport)"]
    SYS["V-LLSI Platform Syscalls (core.sys)"]

    APP --> H3
    H3 --> QUIC
    QUIC <--> TLS
    QUIC --> UDP
    UDP --> SYS
```

Contrairement à TCP+TLS où TLS encadre les enregistrements directement sur un flux d’octets, QUIC transporte les messages de poignée de main TLS 1.3 dans des trames `CRYPTO` et utilise le calendrier de clés TLS 1.3 (`core.net.tls13.keyschedule`) pour dériver les clés de protection des paquets et des en-têtes QUIC (`core.net.quic.crypto`).

## Démarrage rapide : requête client HTTP/3 {#quick-start-http-3-client-request}

`core.net.http3.Http3Client` ouvre une connexion QUIC v1 (négociant ALPN `"h3"`), établit les flux unidirectionnels de contrôle HTTP/3 et QPACK, et envoie les requêtes sur des flux QUIC bidirectionnels :

```verum
mount core.net.addr.{SocketAddr};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.quic.{QuicConfig};
mount core.net.http3.{Http3Client, Http3Error};

async fn fetch_h3(peer: &SocketAddr) -> Result<Text, Http3Error> {
    let config = QuicConfig.client(&"example.com")
        .with_alpn(&["h3"]);

    let client = Http3Client.connect(peer, config).await?;
    let headers: List<HeaderField> = List.new();
    let resp = client.request(Method.Get, &"/health", &headers, b"").await?;
    let body = Text.from_utf8_lossy(resp.body.as_slice());
    client.close().await?;
    Result.Ok(body)
}
```

Pour des flux QUIC multiplexés bruts sans cadrage HTTP/3, connectez-vous avec `core.net.quic.QuicConnection.connect(&peer, config)` et ouvrez des flux via `conn.open_bidi_stream().await` ou `conn.open_uni_stream().await`.

## Démarrage rapide exécutable {#quick-start}

Vous pouvez exercer localement la configuration QUIC sans E/S (*sans-I/O*), la validation d’identifiant de connexion et les primitives de paramètres HTTP/3 sans ouvrir de socket :

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.quic.{QuicConfig};
mount core.net.quic.connection_id.{ConnectionId};

fn main() {
    let _cfg = QuicConfig.client(&"example.com").with_alpn(&["h3"]);
    let cid = ConnectionId.from_bytes(b"h3-demo").unwrap();
    let settings = H3Settings.defaults().with_field_section_limit(16_384_u64).unwrap();
    assert_eq(cid.len(), 7);
    assert_eq(settings.field_section_limit(), Maybe.Some(16_384_u64));
    print(f"quic-http3 overview ok: cid={cid.len()}B\n");
}
```

## Sections de référence {#reference-sections}

Chaque couche de protocole dispose d’une référence multi-pages dédiée reflétant l’arborescence des modules `core.net.*` :

| Couche | Module(s) | Section de référence | Sous-pages |
| --- | --- | --- | --- |
| **TLS 1.3** | `core.net.tls13` (et enveloppe de flux `core.net.tls`) | [`core.net.tls13`](/fr/docs/stdlib/net/tls/) | [Poignée de main](/fr/docs/stdlib/net/tls/handshake), [Extensions](/fr/docs/stdlib/net/tls/extensions), [Calendrier de clés](/fr/docs/stdlib/net/tls/keyschedule), [Couche d’enregistrement](/fr/docs/stdlib/net/tls/record-layer) |
| **QUIC v1** | `core.net.quic` | [`core.net.quic`](/fr/docs/stdlib/net/quic/) | [Trames](/fr/docs/stdlib/net/quic/frames), [Paquets](/fr/docs/stdlib/net/quic/packets), [Cryptographie](/fr/docs/stdlib/net/quic/crypto), [Paramètres de transport](/fr/docs/stdlib/net/quic/transport-params), [Récupération](/fr/docs/stdlib/net/quic/recovery) |
| **HTTP/3 et QPACK** | `core.net.h3` et `core.net.http3` | [`core.net.h3` / `core.net.http3`](/fr/docs/stdlib/net/http3/) | [Trames](/fr/docs/stdlib/net/http3/frames), [QPACK](/fr/docs/stdlib/net/http3/qpack), [Priorité](/fr/docs/stdlib/net/http3/priority), [Server push](/fr/docs/stdlib/net/http3/server-push) |

## Runtime haut niveau vs moteurs de protocole sans E/S {#high-level-runtime-vs-sans-i-o-protocol-engines}

| Couche | API runtime asynchrone haut niveau | Moteur filaire et machine à états sans E/S (*sans-I/O*) |
| --- | --- | --- |
| **TLS 1.3** | `core.net.tls.{TlsStream, TlsConnector, TlsAcceptor, TlsConfig}` | `core.net.tls13.{record, keyschedule, handshake, session}` |
| **QUIC v1** | `core.net.quic.{QuicConnection, QuicListener, QuicStream, QuicConfig}` | `core.net.quic.{packet, frame, crypto, recovery, stream_sm, connection_sm, api, transport}` |
| **HTTP/3** | `core.net.http3.{Http3Client, Http3Server}` | `core.net.h3.{connection, frame, settings, priority, push, streaming, webtransport, qpack, client, server}` |

Choisissez les API runtime haut niveau pour écrire des applications réseau. Utilisez directement les moteurs de protocole sans E/S (*sans-I/O*) pour l’intégration dans des boucles d’événements personnalisées, l’écriture de tests de simulation déterministes ou la construction de mandataires et d’analyseurs de protocoles.

## Exemples du livre de recettes {#cookbook-examples}

- [`quic-client`](/fr/docs/cookbook/quic-client) — ouverture d’une connexion QUIC v1 et échange de données sur flux bidirectionnel.
- [`quic-server`](/fr/docs/cookbook/quic-server) — liaison d’un `QuicListener` et acceptation de flux multiplexés.
- [`h3-client`](/fr/docs/cookbook/h3-client) — émission de requêtes HTTP/3 sur QUIC.
- [`h3-server`](/fr/docs/cookbook/h3-server) — service de réponses HTTP/3 avec `Http3Server`.

## Statut {#status}

| Couche / module | Statut | Suite de conformité |
| --- | --- | --- |
| `core.net.tls` | **partial** | [core-tests/net/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls) |
| `core.net.tls13` | **partial** | [core-tests/net/tls13](https://github.com/verum-lang/verum/tree/main/core-tests/net/tls13) — enregistrements, calendrier de clés, poignées de main `ClientSm` / `ServerSm` et sessions à état typé `TlsClient` / `TlsServer` |
| `core.net.quic` | **partial** | [core-tests/net/quic](https://github.com/verum-lang/verum/tree/main/core-tests/net/quic) |
| `core.net.h3` | **partial** | [core-tests/net/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/h3) |
| `core.net.http3` | **partial** | [core-tests/net/http3](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3) |
| `core.net.http3.qpack` | **stable** | [core-tests/net/http3/qpack](https://github.com/verum-lang/verum/tree/main/core-tests/net/http3/qpack) |
| `core.net.weft.{h3, tls}` | **partial** | [core-tests/net/weft/h3](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/h3) et [core-tests/net/weft/tls](https://github.com/verum-lang/verum/tree/main/core-tests/net/weft/tls) — `WeftH3Config` / `WeftH3RequestHandler` et `TlsHttp1Runner` |

## Voir aussi {#see-also}

- [`core.net`](/fr/docs/stdlib/net) — vue d’ensemble réseau, TCP, UDP, DNS, HTTP/1.1 et enveloppe de flux TLS.
- [`core.net.http2`](/fr/docs/stdlib/http2) — cadrage HTTP/2 et HPACK sur TCP+TLS.
- [`core.net.weft`](/fr/docs/stdlib/net/weft/overview) — framework serveur HTTP avec intégration HTTP/1.1, HTTP/2 et HTTP/3.
