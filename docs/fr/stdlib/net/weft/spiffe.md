---
sidebar_position: 11
title: Identité de charge de travail SPIFFE
description: Configurez TrustBundleProvider et SpiffeAuthLayer dans Weft, interprétez les refus d’identifiants HTTP et inspectez la sémantique de correspondance de Principal.
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal et AuthRejection sont implémentés dans core.net.weft.spiffe ; la vérification cryptographique des SVID échoue actuellement par sécurité (fail closed) en attente d’intégration du vérificateur, et aucune ligne de conformité dédiée n’existe dans INVENTORY.md."
locale: "fr"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "4b8f98e2ecf6ac7a"
slug: "/fr/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` intègre l’identité de charge de travail SPIFFE dans un pipeline d’intergiciels Weft via `SpiffeAuthLayer<P>` et `TrustBundleProvider`. Tous les éléments publics sont réexportés depuis le module chapeau `core.net.weft`.

:::warning{title="Limitation actuelle de validation SVID à échec sécurisé"}
Les deux points d’entrée de validation à l’exécution (`runtime_validate_jwt_svid` et `runtime_validate_x509_svid` dans `core/net/weft/spiffe.vr`) **échouent actuellement par sécurité (fail closed)** et renvoient `AuthRejection.InvalidCredential` dès qu’un faisceau de confiance correspondant est présent. Par conséquent, `SpiffeAuthLayer` rejette actuellement toute requête avec HTTP 401 (ou 403 lorsqu’aucun faisceau de confiance n’est chargé), et aucun `Principal` authentifié n’atteint le gestionnaire interne tant que la vérification cryptographique SVID n’est pas raccordée.
:::

## Types principaux {#core-types}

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

- `SpiffeAuthLayer.jwt(provider)` et `SpiffeAuthLayer.mtls(provider)` prennent possession d’un `TrustBundleProvider` dans un `Shared<P>`. Envelopper des gestionnaires via `ServiceBuilder.layer(&auth)` partage le même descripteur de fournisseur afin que les faisceaux de confiance puissent être actualisés sur place.
- `JwtBundle` et `X509Bundle` proviennent de `core.security.spiffe.svid`.

## Traitement des requêtes et correspondance des rejets HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`** : lit l’en-tête `authorization` et exige le préfixe `Bearer `.
- **`AuthMode.Mtls`** : lit le texte du certificat pair dans `x-weft-client-cert` (traitez cet en-tête comme une entrée non vérifiée sauf s’il est purgé et renseigné exclusivement par un terminateur TLS de confiance).
- En cas de validation réussie, `SpiffeAuthHandler` inscrit `x-weft-spiffe-id` avec `principal.spiffe_id().to_uri()` avant d’invoquer le gestionnaire interne.
- En cas de refus, `SpiffeAuthHandler<P, H>` renvoie une `Response` HTTP complète (tout en conservant `Handler.Error = H.Error`) :

| Condition de la requête | Variante `AuthRejection` | Statut HTTP | Corps de la réponse |
| --- | --- | :---: | --- |
| En-tête requis absent | `MissingCredential` | `401` | `missing credential` |
| L’en-tête JWT est dépourvu du préfixe `Bearer ` | `InvalidCredential` | `401` | `invalid credential` |
| Identifiant présent, faisceau de confiance correspondant absent | `UntrustedSource` | `403` | `untrusted issuer` |
| Identifiant et faisceau de confiance correspondant présents (chemin fail-closed actuel) | `InvalidCredential` | `401` | `invalid credential` |
| SVID expiré | `Expired` | `401` | `credential expired` |

`AuthRejection` expose `http_status(&self) -> Int`, `public_message(&self) -> Text` et implémente `IntoResponse`.

## Inspection de `Principal` {#principal-inspection}

`Principal` représente une identité SPIFFE validée et expose :

| Méthode | Signature | Sémantique |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Emprunte le `SpiffeId` analysé |
| `expires_at` | `expires_at(&self) -> Instant` | Renvoie l’horodatage d’expiration de l’identifiant |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Emprunte les revendications JWT/SVID vérifiées |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Compare `spiffe_id.to_uri()` segment par segment (délimité par `/`) ; `*` correspond à un segment entier sans traverser `/` |

## Exemple complet de serveur {#worked-server-example}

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

## Voir aussi {#see-also}

- [Extracteurs Handler et FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Modèle d’erreurs](./error)
