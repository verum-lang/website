---
title: "Client HTTP/3"
description: "Configurer les paramètres, les requêtes et les réponses d'un client HTTP/3 avec `core.net.h3.client.H3Client` au-dessus de la pile QUIC en pur Verum."
locale: "fr"
canonicalId: "cookbook/h3-client"
canonicalSha256: "18e7e772273ec313"
slug: "/fr/docs/cookbook/h3-client"
---

# Client HTTP/3 {#http-3-client}

Les API de messages et de trames HTTP/3 opèrent sur les octets des flux QUIC.
`H3Client` résout l'adresse du pair et met en file les flux unidirectionnels
initiaux de contrôle HTTP/3 et QPACK dans une `H3Connection` en mémoire, tandis
que ses points d'accroche d'envoi/réception du transport réseau QUIC ne sont pas
encore raccordés pour échanger des octets avec un pair. Les exemples ci-dessous
couvrent la configuration des options et paramètres du client, la construction
de requêtes et l'inspection des réponses en mémoire.

## Configurer une limite de section d'en-têtes {#configure-a-field-section-limit}

Annoncez une limite de 32 Kio sur les sections d'en-têtes non compressées
envoyées par le pair. `H3Settings.defaults()` omet ce paramètre
(`field_section_limit()` retourne `Maybe.None`). Passer `0_u64` annonce une
limite finie de zéro octet ; les valeurs supérieures à `QUIC_VARINT_MAX`
(`2⁶² − 1`) retournent `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Transmettez les paramètres retournés à
`ClientOptions.default().with_settings(settings)` avant de créer le client.
`ClientOptions.default()` démarre avec un magasin de confiance vide
(`TrustStore.empty()`), ALPN `[b"h3"]`, un `idle_timeout` de 30 secondes, un
`connect_timeout` de 10 secondes et `verify_hostname: true` ; appelez
`ClientOptions.with_system_trust()` pour charger les ancres de confiance du
système lorsqu'elles sont disponibles.

## Construire une requête {#build-a-request}

`H3Request.get(authority, path)` construit une requête HTTPS GET. Utilisez
`H3Request.post(authority, path, body)` pour un corps `List<Byte>` possédé et
enchaînez `with_header(name, value)` pour ajouter un en-tête `content-type` ou
tout autre champ d'en-tête. `to_field_list()` émet d'abord les quatre
pseudo-en-têtes de requête (`:method`, `:scheme`, `:authority`, `:path`), suivis
des en-têtes normaux dans l'ordre d'insertion.

```verum
mount core.net.h3.request.H3Request;

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}
```

Sur un `H3Client`, `send(&req).await` met la requête en file sur le prochain
flux bidirectionnel du client et pompe le transport jusqu'à l'arrivée d'une
réponse ou l'expiration de `idle_timeout`. Les méthodes utilitaires
`get(path).await` et `post(path, content_type, body).await` réutilisent
l'autorité analysée depuis l'URL de connexion.

## Lire une réponse {#read-a-response}

Lisez directement les champs publics de `H3Response` : `status` est un `UInt16`,
`body` est un `List<Byte>` possédé, et `headers` ainsi que `trailers` sont des
listes de valeurs `QpackHeaderField` (champs texte `name` et `value`). Itérez
dans l'ordre de la liste lorsque la répétition de noms d'en-têtes importe. Une
liste `trailers` vide représente une réponse sans section de pieds de message.

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Lors de la construction d'une réponse, utilisez `H3Response.ok(body)` pour le
statut `200_u16` ou `H3Response.status(code)` pour un code de statut explicite.
Ajoutez des en-têtes avec `with_header(name, value)`. Vous pouvez définir `body`
et `trailers` avant de passer la réponse à `H3Connection.send_response`.
Consultez la [présentation du module HTTP/3](/fr/docs/stdlib/net/http3/).

## Transport et reprise de session {#transport-and-resumption}

`H3Client.connect(url_text, opts).await` analyse une URL `https` (en retournant
`H3ClientError.UnsupportedScheme` pour tout autre schéma), résout l'adresse du
pair via `core.net.dns.resolve_async` (ou analyse directement un littéral IPv6
entre crochets) et crée une `H3Connection.new_client(opts.settings)` en mémoire.
Inspectez l'état résolu avec `authority()`, `peer_addr()` et `selected_alpn()`.

`H3Client.connect_resumed(url_text, opts, session, early_data).await` vérifie
d'abord `early_data.len()` par rapport à `session.early_data_limit()`, en
retournant `H3ClientError.EarlyDataTooLarge` en cas de dépassement avant de
déléguer à `H3Client.connect`. L'envoi de requêtes, la réception des réponses du
pair et la confirmation de l'acceptation des données précoces nécessitent un
transport de flux QUIC raccordé ; sans lui, `send`, `get` et `post` attendent
jusqu'à `opts.idle_timeout` et retournent `H3ClientError.Timeout`. Une limite de
section d'en-têtes contrôle la taille des en-têtes HTTP/3 indépendamment de la
limite de données précoces du ticket.

## Erreurs {#errors}

```verum
public type H3ClientError is
      UrlParse(UrlError)
    | UnsupportedScheme(Text)
    | Resolve(Text)
    | Trust(TrustError)
    | Transport(Text)
    | Handshake(Text)
    | H3Layer(H3Error)
    | Timeout
    | EarlyDataTooLarge(Int)
    | Closed;
```

`H3Layer(_)` enveloppe le modèle d'erreurs de la RFC 9114 §8.1 — consultez le
[catalogue des erreurs HTTP/3](/fr/docs/stdlib/net/http3/).

## Voir aussi {#see-also}

- [Trames HTTP/3](/fr/docs/stdlib/net/http3/frames) — la couche réseau émise par
  `H3Client`.
- [QPACK](/fr/docs/stdlib/net/http3/qpack) — comment les en-têtes de requête
  sont compressés.
- [`core.net.quic.api.QuicClient`](/fr/docs/cookbook/quic-client) — le transport
  sous-jacent.
