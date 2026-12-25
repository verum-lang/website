---
sidebar_position: 11
title: "Identità di workload SPIFFE"
description: "Configura la sorgente condivisa dei trust bundle di Weft e interpreta i rifiuti HTTP delle credenziali."
locale: "it"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/it/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` e `SpiffeAuthLayer.mtls(provider)` avvolgono un handler Weft. Entrambi i costruttori assumono la proprietà di un `TrustBundleProvider` all'interno di un `Shared<P>`. Gli handler costruiti dallo stesso layer tramite `Layer.wrap` condividono tale provider, in modo che la sua cache di trust bundle possa essere aggiornata sul posto. Il provider deve implementare `TrustBundleProvider + Send + Sync + 'static`.

Tutti gli elementi pubblici in `core.net.weft.spiffe` sono inoltre riesportati dal modulo ombrello `core.net.weft`.

```verum
public type AuthMode is
    | Jwt
    | Mtls;

public type AuthRejection is
    | MissingCredential
    | InvalidCredential(Text)
    | Expired
    | UntrustedSource;
```

## Gestione delle richieste {#request-handling}

Il layer JWT legge l'header `authorization` e richiede il prefisso `Bearer `. Il layer mTLS legge il testo del certificato fornito in `x-weft-client-cert`; tratta tale testo come input non verificato.

In entrambe le modalità le attuali funzioni di verifica di Weft (`runtime_validate_jwt_svid` e `runtime_validate_x509_svid` in `core/net/weft/spiffe.vr`) falliscono in modo sicuro (fail-closed) e restituiscono `AuthRejection.InvalidCredential` ogni volta che è presente un bundle. Ogni richiesta riceve pertanto un rifiuto e l'applicazione interna non riceve alcun principal autenticato. Quando la verifica ha successo, `SpiffeAuthHandler` imposta `x-weft-spiffe-id` con `principal.spiffe_id().to_uri()` prima di invocare l'handler interno.

| Input | Variante di rifiuto | Stato HTTP | Corpo della risposta |
|---|---|---|---|
| Credenziale richiesta assente | `MissingCredential` | 401 | `missing credential` |
| L'header JWT non ha il prefisso `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Credenziale presente, trust bundle corrispondente assente | `UntrustedSource` | 403 | `untrusted issuer` |
| Credenziale e tipo di bundle corrispondente presenti | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` mappa sullo stato HTTP 401 con corpo `credential expired`. `AuthRejection` espone `http_status(&self) -> Int`, `public_message(&self) -> Text` e implementa `IntoResponse`.

Un rifiuto è una risposta HTTP completata. `SpiffeAuthHandler<P, H>` implementa `Handler` e il suo tipo associato `Error` rimane `H.Error` dell'handler interno.

## Trust bundle {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

Il layer richiede al provider il bundle corrispondente su ciascuna richiesta che fornisce una credenziale nella forma attesa. Il provider possiede la propria cache, la policy di aggiornamento e qualsiasi lavoro di aggiornamento in background. `JwtBundle` e `X509Bundle` sono dichiarati in `core.security.spiffe.svid`.

## Dati del principal {#principal-data}

`Principal` è un record che rappresenta un'identità SPIFFE convalidata con i seguenti metodi di accesso:

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` confronta l'URI proveniente da `spiffe_id.to_uri()` un segmento delimitato da `/` alla volta. Un `*` corrisponde a un segmento completo e non attraversa `/`. Il gate delle richieste non può produrre un `Principal` finché la verifica delle credenziali non ha successo.

Consulta il [contratto dell'handler Weft](./handler) e la [composizione dei layer](./service).
