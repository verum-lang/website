---
title: "Client HTTP/3"
description: "Envoyer des requêtes HTTP/3 sur QUIC avec core.net.http3.Http3Client et configurer les paramètres, le cadrage et les requêtes HTTP/3 de bas niveau avec core.net.h3."
locale: "fr"
canonicalId: "cookbook/h3-client"
canonicalSha256: "41be3db62a011dfb"
slug: "/fr/docs/cookbook/h3-client"
---

# Client HTTP/3 {#http-3-client}

Verum fournit un outillage client HTTP/3 à deux niveaux :

- **`core.net.http3.client.Http3Client`** — client HTTP/3 de bout en bout en Verum pur au-dessus de `QuicConnection` (RFC 9114 + QPACK RFC 9204), prêt à appeler des serveurs QUIC en direct et à échanger des requêtes et réponses HTTP/3.
- **`core.net.h3`** — cadrage HTTP/3 canonique au niveau filaire (`core.net.h3.frame`), `SETTINGS` (`H3Settings`), `H3Request` / `H3Response`, `H3Connection` et la façade en mémoire `core.net.h3.client.H3Client`.

`core.net.http3.error.Http3ErrorCode` est une réexportation directe de
`core.net.h3.error.H3ErrorCode`, et les constantes filaires de trame /
`SETTINGS` résident dans `core.net.h3.frame`.

## Démarrage rapide {#quick-start}

Configurez des `H3Settings` RFC 9114, construisez une `H3Request`, encodez-la en
champs d'en-tête QPACK et réanalysez-la avec `parse_request_from_fields` :

```verum
mount core.net.h3.request.{H3Request, parse_request_from_fields};
mount core.net.h3.settings.{H3Settings};

fn main() {
    let settings = H3Settings.defaults()
        .with_field_section_limit(16384_u64)
        .unwrap();
    assert_eq(settings.field_section_limit(), Maybe.Some(16384_u64));

    let req = H3Request.get("api.verum-lang.org", "/v1/health")
        .with_header("accept", "application/json");
    let fields = req.to_field_list();
    let parsed = parse_request_from_fields(&fields, List.new()).unwrap();
    let (_, _, authority, path, _, _) = parsed.into_parts();
    assert_eq(authority, "api.verum-lang.org");
    assert_eq(path, "/v1/health");
    print(f"h3-client ok: {authority}{path}");
}
```

## Requêtes HTTP/3 de bout en bout avec `Http3Client` {#end-to-end-http-3-requests-with-http3client}

`Http3Client.connect(&peer, config).await?` établit une connexion QUIC
(en ajoutant automatiquement ALPN `"h3"` si `config.alpn` est vide), ouvre les
trois flux unidirectionnels de la RFC 9114 §6.2 (contrôle avec `SETTINGS`,
encodeur QPACK et décodeur QPACK) et renvoie un descripteur client réutilisable.

Émettez des requêtes avec `client.request(method, &path, &headers, body_slice).await?`
et fermez proprement avec `client.close().await?` :

```verum
mount core.collections.list.{List};
mount core.net.addr.{SocketAddr};
mount core.net.dns.{resolve_async};
mount core.net.http.{Method};
mount core.net.http2.hpack.{HeaderField};
mount core.net.http3.client.{Http3Client, Http3Response};
mount core.net.quic.{QuicConfig};
mount core.time.duration.{Duration};

async fn fetch_and_post(host: &Text, port: Int) -> Result<Text, Text> {
    let addrs = resolve_async(host, port).await.map_err(|e| f"dns: {e}")?;
    let peer: SocketAddr = addrs.first()
        .ok_or("dns returned no addresses")?;

    let alpn: [Text; 1] = ["h3"];
    let config = QuicConfig.client(host)
        .with_alpn(&alpn)
        .with_max_idle_timeout(Duration.from_secs(30));

    let client = Http3Client.connect(&peer, config)
        .await
        .map_err(|e| f"h3 connect: {e}")?;

    // 1. Requête GET
    let get_headers: List<HeaderField> = [
        HeaderField.new("accept", "application/json"),
    ];
    let get_resp: Http3Response = client
        .request(Method.Get, &"/v1/health", &get_headers, &[])
        .await
        .map_err(|e| f"h3 GET: {e}")?;
    print(f"GET /v1/health -> {get_resp.status.code()} ({get_resp.body.len()} bytes)");

    // 2. Requête POST avec charge utile JSON
    let payload: Text = "{\"name\":\"widget\"}";
    let post_headers: List<HeaderField> = [
        HeaderField.new("content-type", "application/json"),
        HeaderField.new("accept", "application/json"),
    ];
    let post_resp: Http3Response = client
        .request(Method.Post, &"/v1/items", &post_headers, payload.as_bytes())
        .await
        .map_err(|e| f"h3 POST: {e}")?;

    let body_text = Text.from_utf8_lossy(post_resp.body.as_slice());

    client.close().await.map_err(|e| f"h3 close: {e}")?;
    Result.Ok(body_text)
}
```

Inspectez `Http3Response` directement via ses champs publics :

| Champ | Type | Description |
| --- | --- | --- |
| `status` | `StatusCode` | Statut HTTP décodé (`resp.status.code()`, `resp.status.is_success()`). |
| `headers` | `List<HeaderField>` | En-têtes de réponse dans l’ordre filaire (`h.name()`, `h.value()`). |
| `body` | `List<Byte>` | Charge utile complète de la réponse réassemblée à partir des trames `DATA`. |
| `trailers` | `List<HeaderField>` | En-têtes finaux envoyés après `DATA`, le cas échéant. |

## Gestion de `Http3Error` et des codes d’erreur filaires {#handling-http3error-and-wire-error-codes}

Les opérations de `Http3Client` renvoient `Result<T, Http3Error>` (`core.net.http3.error`).
Filtrez sur les variantes de `Http3Error` et comparez `Http3ErrorCode` aux
constantes des RFC 9114 §8.1 et RFC 9204 §6 :

```verum
mount core.net.http3.error.{Http3Error, Http3ErrorCode};

fn is_retryable_h3(err: &Http3Error) -> Bool {
    match err {
        Http3Error.StreamError { code, .. } =>
            code.value() == Http3ErrorCode.H3_REQUEST_REJECTED
                || code.value() == Http3ErrorCode.H3_REQUEST_CANCELLED,
        Http3Error.ConnectionError { code, .. } =>
            code.value() == Http3ErrorCode.H3_EXCESSIVE_LOAD,
        _ => false,
    }
}
```

Les variantes de `Http3Error` sont `ConnectionError { code, reason }`,
`StreamError { stream_id, code, reason }`, `FrameError(Text)`,
`QpackError(Text)`, `ResponseWriter(H3Error)`, `NeedMore` et `Closed`.

## Paramètres, requêtes et cadrage `core.net.h3` de bas niveau {#low-level-core-net-h3-settings-requests-and-framing}

Utilisez `core.net.h3` directement lorsque vous construisez des machines à états
HTTP/3 personnalisées, que vous testez les codecs filaires QPACK / trames ou
que vous pilotez `H3Connection` sur votre propre transport.

### Configurer une limite de section d’en-têtes {#configure-a-field-section-limit}

Annoncez une limite de 32 Kio sur les sections d’en-têtes non compressées
envoyées par le pair. `H3Settings.defaults()` omet ce paramètre
(`field_section_limit()` renvoie `Maybe.None`). Passer `0_u64` annonce une
limite finie de zéro octet ; les valeurs supérieures à `QUIC_VARINT_MAX`
(2⁶² − 1) renvoient `H3Error.SettingOutOfRange`.

```verum
mount core.net.h3.settings.{H3Settings};
mount core.net.h3.error.{H3Error};

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Passez les paramètres obtenus à `ClientOptions.default().with_settings(settings)`
lors de la configuration de la structure d’options `core.net.h3.client`.
`ClientOptions.default()` démarre avec un magasin de confiance vide
(`TrustStore.empty()`), ALPN `[b"h3"]`, `idle_timeout` de 30 secondes,
`connect_timeout` de 10 secondes et `verify_hostname: true` ; appelez
`ClientOptions.with_system_trust()` pour charger les ancres de confiance du
système lorsqu’elles sont disponibles.

### Construire une `H3Request` et inspecter une `H3Response` {#build-an-h3request-and-inspect-an-h3response}

`H3Request.get(authority, path)` construit une requête HTTPS GET. Utilisez
`H3Request.post(authority, path, body)` pour un corps `List<Byte>` possédé et
chaînez `with_header(name, value)` pour ajouter des en-têtes ordinaires.
`to_field_list()` émet les quatre pseudo-en-têtes de requête (`:method`,
`:scheme`, `:authority`, `:path`) en premier, suivis des en-têtes ordinaires
dans l’ordre d’insertion.

```verum
mount core.net.h3.request.{H3Request, H3Response};

fn build_json_post(payload: List<Byte>) -> H3Request {
    H3Request.post("api.example.com", "/v1/items", payload)
        .with_header("content-type", "application/json")
}

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Sur `H3Response`, `status` est `UInt16`, `body` est `List<Byte>`, et
`headers` / `trailers` sont `List<QpackHeaderField>`. Construisez des réponses
avec `H3Response.ok(body)` ou `H3Response.status(code)` complétés par
`.with_header(name, value)`.

### Façade en mémoire `H3Client` et contrôles de reprise {#h3client-in-memory-facade-and-resumption-checks}

:::note{title="Http3Client vs core.net.h3.client.H3Client"}

Utilisez `core.net.http3.client.Http3Client` (première section ci-dessus) pour
les requêtes réseau en direct sur QUIC. `core.net.h3.client.H3Client` résout
l’adresse du pair et prépare une `H3Connection.new_client(opts.settings)` en
mémoire (exposant `authority()`, `peer_addr()` et `selected_alpn()`), tandis
que ses points d’accroche d’envoi/réception du transport QUIC ne sont pas
câblés pour échanger des octets avec le pair — appeler `send`, `get` ou `post`
attend jusqu’à `opts.idle_timeout` et renvoie `H3ClientError.Timeout`.

:::

`H3Client.connect(url_text, opts).await` valide une URL `https` (renvoyant
`H3ClientError.UnsupportedScheme` pour tout autre schéma) et résout le pair via
`core.net.dns.resolve_async` (ou analyse directement un littéral IPv6 entre
crochets). `H3Client.connect_resumed(url_text, opts, session, early_data).await`
vérifie d’abord `early_data.len()` par rapport à `session.early_data_limit()`,
renvoyant `H3ClientError.EarlyDataTooLarge` en cas de dépassement avant de
déléguer à `connect`.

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

## Voir aussi {#see-also}

- [Vue d’ensemble du module HTTP/3](/fr/docs/stdlib/net/http3/) — codes d’erreur et machine à états de connexion.
- [Trames HTTP/3](/fr/docs/stdlib/net/http3/frames) — encodage des trames filaires et constantes `SETTINGS`.
- [QPACK](/fr/docs/stdlib/net/http3/qpack) — comment les en-têtes de requête et de réponse sont compressés.
- [Client QUIC](/fr/docs/cookbook/quic-client) — le transport `QuicConnection` sous-jacent.
- [Serveur HTTP/3](/fr/docs/cookbook/h3-server) — la contrepartie serveur.
