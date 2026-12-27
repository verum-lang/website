---
sidebar_position: 11
title: "Identità di workload SPIFFE"
description: "Configura TrustBundleProvider e SpiffeAuthLayer di Weft, i validatori JWT-SVID e X.509-SVID in puro Verum, i rifiuti HTTP delle credenziali e la semantica di corrispondenza di Principal."
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection e i validatori crittografici JWT-SVID e X.509-SVID in puro Verum (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) sono implementati in core.net.weft.spiffe; non esiste alcuna riga di conformità dedicata in INVENTORY.md."
locale: "it"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/it/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` integra l'identità di workload SPIFFE in una pipeline
middleware di Weft tramite `SpiffeAuthLayer<P>` e `TrustBundleProvider`,
supportato dai validatori crittografici in puro Verum al Ring 5 sia per
credenziali JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) sia per
credenziali X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`). Tutti
gli elementi pubblici sono riesportati dall'ombrello `core.net.weft`.

## Avvio rapido {#quick-start}

Effettuare il parsing di un identificatore di workload SPIFFE e ispezionare le varianti `AuthMode` e `AuthRejection`:

```verum
mount core.net.weft.spiffe.{AuthMode, AuthRejection};
mount core.security.spiffe.id.{SpiffeId};

fn main() {
    let mode = AuthMode.Jwt;
    let rej = AuthRejection.MissingCredential;
    let id = SpiffeId.parse(&"spiffe://prod.example.org/ns/api/sa/gateway").unwrap();
    assert(mode is AuthMode.Jwt);
    assert(rej is AuthRejection.MissingCredential);
    assert_eq(id.trust_domain().as_str(), "prod.example.org");
    print(f"weft spiffe ok: {id.to_uri()}\n");
}
```

## Tipi fondamentali {#core-types}

```verum
// Implementa `Copy` e `Clone`.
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

implement<P: TrustBundleProvider + Send + Sync + 'static> SpiffeAuthLayer<P> {
    public fn jwt(provider: P) -> SpiffeAuthLayer<P>;
    public fn mtls(provider: P) -> SpiffeAuthLayer<P>;
}
```

- `SpiffeAuthLayer.jwt(provider)` e `SpiffeAuthLayer.mtls(provider)` richiedono
  `P: TrustBundleProvider + Send + Sync + 'static`, assumendo la proprietà di
  un provider all'interno di `Shared<P>` e avvolgendo gli handler in
  `SpiffeAuthHandler<P, H>`. Avvolgere gli handler tramite
  `ServiceBuilder.layer(&auth)` condivide lo stesso handle del provider in modo
  che i trust bundle possano essere aggiornati sul posto.
- `JwtBundle` e `X509Bundle` provengono da `core.security.spiffe.svid`.

## Validatori crittografici SVID {#cryptographic-svid-validators}

Entrambe le modalità middleware delegano a validatori al Ring 5 in puro Verum
che possono anche essere chiamati direttamente nel codice applicativo o nei
test unitari deterministici:

```verum
public fn validate_jwt_svid(token: &Text, bundle: &JwtBundle)
    -> Result<Principal, AuthRejection>;

public fn validate_jwt_svid_at(token: &Text, bundle: &JwtBundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid(cert_pem: &Text, bundle: &X509Bundle)
    -> Result<Principal, AuthRejection>;

public fn validate_x509_svid_at(cert_pem: &Text, bundle: &X509Bundle, now_unix: Int)
    -> Result<Principal, AuthRejection>;
```

`validate_jwt_svid` e `validate_x509_svid` valutano la scadenza rispetto
all'ora epoch corrente di wall-clock (`core.time.system_time.epoch_seconds()`).
Le controparti `*_at` accettano un timestamp Unix esplicito (`now_unix: Int`)
per una verifica deterministica indipendente dall'orologio.

### Validazione JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Controllo di header e algoritmo**: decodifica l'header protetto JWS tramite `core.security.jwt.decode_header_only`, rifiuta `alg=none` (`JwtError.AlgNone`), HMAC simmetrici e tutti gli algoritmi non EdDSA, accettando soltanto `JwtAlgorithm.EdDSA`.
2. **Parsing JWKS Ed25519 RFC 7517**: analizza `bundle.jwks()` con decodifica JSON rigorosa (`core.encoding.json.decode_bytes_strict`, limitata a 1 MiB) ed estrae le chiavi pubbliche `"kty": "OKP"` / `"crv": "Ed25519"` (rispettando gli opzionali `"alg": "EdDSA"` e `"use": "sig"`, validando il materiale di chiave pubblica `"x"` canonico di 32 byte in base64url senza padding a 43 caratteri e rifiutando voci `"kid"` duplicate o qualsiasi JWK contenente il campo chiave privata `"d"`). La selezione della chiave abbina il `kid` dell'header oppure ripiega sull'unica chiave in un bundle a chiave singola; bundle malformati, `kid` sconosciuti o ricerche ambigue multi-chiave restituiscono `AuthRejection.UntrustedSource`.
3. **Firma EdDSA e verifica temporale**: verifica crittograficamente il JWS compatto tramite `core.security.jwt.verify_compact` con `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (margine di tolleranza di 60 secondi per clock skew su `exp` e `nbf`).
4. **Claim SPIFFE obbligatori e legame al trust domain**: richiede un claim numerico `exp` (rifiutando i token scaduti con `AuthRejection.Expired`) e un claim stringa `sub` analizzabile tramite `SpiffeId.parse`. Verifica `spiffe_id.is_member_of(bundle.trust_domain())`, restituendo `AuthRejection.UntrustedSource` in caso di mancata corrispondenza del trust domain.
5. **Costruzione di `Principal`**: copia i claim JWT di primo livello di tipo stringa, intero e booleano in `Principal.claims` (`Map<Text, Text>`, vince la prima chiave incontrata) e imposta `Principal.expires_at` dalla durata residua fino a `exp`.

### Validazione X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **Catena PEM e decodifica DER**: decodifica il certificato foglia e gli eventuali intermedi dal PEM tramite `Certificate.from_pem_chain(cert_pem)` e analizza ciascun certificato con `core.security.x509.certificate.parse_certificate`.
2. **Controlli sulla foglia SPIFFE**: rifiuta qualsiasi certificato foglia con `BasicConstraints cA=TRUE` (`leaf.is_ca()`), richiede `leaf.allows_client_auth()` (EKU assente oppure che consenta `clientAuth` / `anyExtendedKeyUsage`) e richiede che `leaf.uri_sans()` contenga **esattamente un** URI SAN analizzabile come `SpiffeId` appartenente a `bundle.trust_domain()` (restituendo `AuthRejection.UntrustedSource` per un trust domain non corrispondente).
3. **Costruzione e validazione del percorso RFC 5280 §6.1**: carica `bundle.cas()` in `core.security.x509.trust_store.TrustStore`, costruisce le catene candidate con `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` ed esegue `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) per verificare firme, intervalli di validità, concatenamento DN emittente/soggetto, limiti CA/keyCertSign/pathLen, vincoli sui nomi ed estensioni critiche. Se nessun percorso candidato supera la validazione, qualsiasi `PathError.Expired` viene mappato in `AuthRejection.Expired` e gli altri errori di validazione in `AuthRejection.InvalidCredential`.
4. **Costruzione di `Principal`**: deriva `expires_at` da `leaf.validity_unix_bounds()` (`notAfter`) e popola `Principal.claims` con `"spiffe.trust_domain"` e `"spiffe.path"`.

## Gestione delle richieste e mappatura dei rifiuti HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`**: legge l'intestazione `authorization`, richiede il
  prefisso `Bearer ` e invoca `validate_jwt_svid` rispetto a `provider.jwt_bundle()`.
- **`AuthMode.Mtls`**: legge la catena di certificati PEM da
  `x-weft-client-cert` e invoca `validate_x509_svid` rispetto a
  `provider.x509_bundle()` (tratta questa intestazione come input non verificato
  a meno che non venga rimossa e popolata esclusivamente da un terminatore TLS
  fidato).
- In caso di validazione riuscita, `SpiffeAuthHandler` imposta
  `x-weft-spiffe-id` con `principal.spiffe_id().to_uri()` prima di invocare
  l'handler interno.
- In caso di rifiuto, `SpiffeAuthHandler<P, H>` restituisce una `Response` HTTP
  completata (mantenendo `Handler.Error = H.Error`):

| Condizione della richiesta | Variante `AuthRejection` | Stato HTTP | Corpo della risposta |
| --- | --- | :---: | --- |
| Intestazione richiesta mancante | `MissingCredential` | `401` | `missing credential` |
| Intestazione JWT priva del prefisso `Bearer `, usa `alg=none` o algoritmo non supportato, fallisce la verifica EdDSA, oppure manca/è malformato `exp`/`sub` | `InvalidCredential` | `401` | `invalid credential` |
| PEM/DER X.509 malformato, foglia con `cA=TRUE`, EKU vieta `clientAuth`, conteggio URI SAN diverso da 1 o SPIFFE ID non valido, oppure validazione del percorso RFC 5280 §6.1 fallita | `InvalidCredential` | `401` | `invalid credential` |
| JWT-SVID scaduto (`exp` oltre i 60 s di tolleranza) o catena di certificati X.509-SVID scaduta | `Expired` | `401` | `credential expired` |
| Trust bundle assente/malformato, JWK `kid` sconosciuto/ambiguo, nessun percorso X.509 verso una CA del bundle, oppure SPIFFE ID esterno a `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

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

## Esempio completo di middleware {#worked-server-example}

```verum
mount core.base.protocols.{Send, Sync};
mount core.net.http.{Method, Response};
mount core.net.weft.error.{WeftError};
mount core.net.weft.handler.{Handler, WeftRequest};
mount core.net.weft.response_ext.{resp_text};
mount core.net.weft.router.{Router};
mount core.net.weft.service.{ServiceBuilder};
mount core.net.weft.spiffe.{SpiffeAuthHandler, SpiffeAuthLayer, TrustBundleProvider};
mount core.security.spiffe.svid.{JwtBundle, X509Bundle};

type StaticBundles is {
    trust_domain: Text,
    jwks_json: Text,
};

implement Send for StaticBundles {}
implement Sync for StaticBundles {}

implement TrustBundleProvider for StaticBundles {
    fn x509_bundle(&self) -> Maybe<X509Bundle> { Maybe.None }
    fn jwt_bundle(&self) -> Maybe<JwtBundle> {
        Maybe.Some(JwtBundle.new(self.trust_domain.clone(), self.jwks_json.clone()))
    }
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

fn build_spiffe_app(bundles: StaticBundles) -> SpiffeAuthHandler<StaticBundles, Router> {
    let router = Router.new()
        .route("/whoami", Method.Get, WhoAmIHandler);

    let auth = SpiffeAuthLayer.jwt(bundles);
    ServiceBuilder.new(router)
        .layer(&auth)
        .build()
}
```

## Voci correlate {#see-also}

- [`core.security.spiffe`](/it/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, trust bundle ed helper `X509Certificate.{allows_client_auth, uri_sans}`.
- [Handler ed estrattori FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Modello degli errori](./error)
