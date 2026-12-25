---
sidebar_position: 11
title: "Identità di workload SPIFFE"
description: "Configura TrustBundleProvider e SpiffeAuthLayer di Weft, interpreta i rifiuti HTTP delle credenziali e ispeziona la semantica di corrispondenza di Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal e AuthRejection sono implementati in core.net.weft.spiffe; la verifica crittografica SVID attualmente fallisce in modo sicuro (fail-closed) in attesa dell'integrazione del verificatore, e non esiste alcuna riga di conformità dedicata in INVENTORY.md."
locale: "it"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/it/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integra l'identità di workload SPIFFE in una pipeline
middleware di Weft tramite `SpiffeAuthLayer<P>` e `TrustBundleProvider`. Tutti
gli elementi pubblici sono riesportati dall'ombrello `core.net.weft`.

:::warning{title="Limitazione attuale di validazione SVID fail-closed"}
Entrambi i punti di ingresso per la validazione a runtime
(`runtime_validate_jwt_svid` e `runtime_validate_x509_svid` in
`core/net/weft/spiffe.vr`) attualmente **falliscono in modo sicuro
(fail-closed)** e restituiscono `AuthRejection.InvalidCredential` ogni volta
che è presente un trust bundle corrispondente. Di conseguenza,
`SpiffeAuthLayer` rifiuta attualmente ogni richiesta con HTTP 401 (o 403 quando
non è caricato alcun trust bundle) e nessun `Principal` autenticato raggiunge
l'handler interno finché la verifica crittografica SVID non sarà collegata.
:::

## Tipi fondamentali {#core-types}

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;

public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

- `SpiffeAuthLayer.jwt(provider)` e `SpiffeAuthLayer.mtls(provider)` assumono
  la proprietà di un `TrustBundleProvider` all'interno di `Shared<P>`.
  Avvolgere gli handler tramite `ServiceBuilder.layer(&auth)` condivide lo
  stesso handle del provider in modo che i trust bundle possano essere
  aggiornati sul posto.
- `JwtBundle` e `X509Bundle` provengono da `core.security.spiffe.svid`.

## Gestione delle richieste e mappatura dei rifiuti HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: legge l'intestazione `authorization` e richiede il
  prefisso `Bearer `.
- **`AuthMode.Mtls`**: legge il testo del certificato del peer da
  `x-weft-client-cert` (tratta questa intestazione come input non verificato a
  meno che non venga rimossa e popolata esclusivamente da un terminatore TLS
  fidato).
- In caso di validazione riuscita, `SpiffeAuthHandler` imposta
  `x-weft-spiffe-id` con `principal.spiffe_id().to_uri()` prima di invocare
  l'handler interno.
- In caso di rifiuto, `SpiffeAuthHandler<P, H>` restituisce una `Response` HTTP
  completata (mantenendo `Handler.Error = H.Error`):

| Condizione della richiesta | Variante `AuthRejection` | Stato HTTP | Corpo della risposta |
| --- | --- | :---: | --- |
| Intestazione richiesta mancante | `MissingCredential` | `401` | `missing credential` |
| L'intestazione JWT è priva del prefisso `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Credenziale presente, trust bundle corrispondente assente | `UntrustedSource` | `403` | `untrusted issuer` |
| Credenziale e trust bundle corrispondente presenti (percorso attuale fail-closed) | `InvalidCredential` | `401` | `invalid credential` |
| SVID scaduto | `Expired` | `401` | `credential expired` |

`AuthRejection` espone `http_status(&self) -> Int`,
`public_message(&self) -> Text` e implementa `IntoResponse`.

## Ispezione di `Principal` {#principal-inspection}

`Principal` rappresenta un'identità SPIFFE convalidata ed espone:

| Metodo | Firma | Semantica |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Prende in prestito lo SPIFFE ID analizzato |
| `expires_at` | `expires_at(&self) -> Instant` | Restituisce il timestamp di scadenza della credenziale |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Prende in prestito i claim JWT/SVID verificati |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Confronta `spiffe_id.to_uri()` segmento per segmento (delimitato da `/`); `*` corrisponde a un intero segmento senza attraversare `/` |

## Esempio completo di server {#worked-server-example}

```verum
mount core.net.http.{Method, Response};
mount core.net.weft.app.{WeftApp};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    jwt: Maybe<JwtBundle>,
    x509: Maybe<X509Bundle>,
};

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { self.x509.clone() }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> { self.jwt.clone() }
    fn reload(&self) -> Result<(), Text> { Result.Ok(()) }
}

type WhoAmIHandler is ();

implement Handler for WhoAmIHandler {
    type Error = WeftError;

    async fn handle(&self, req: WeftRequest) -> Result<Response, WeftError> {
        let caller = match req.header(&"x-weft-spiffe-id") {
            Maybe.Some(id) => id.clone(),
            Maybe.None     => "unauthenticated",
        };
        Result.Ok(resp_text(f"caller={caller}"))
    }
}

async fn run_spiffe_server(bundles: StaticBundles) -> Result<(), Text> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    let app = ServiceBuilder.new(router)
        .layer(&auth)
        .build();

    let server = WeftApp.new(app).bind("127.0.0.1:8443")?;
    server.serve().await
}
```

## Voci correlate {#see-also}

- [Handler ed estrattori FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Modello degli errori](./error)
