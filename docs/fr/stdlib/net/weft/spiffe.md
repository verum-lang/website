---
sidebar_position: 11
title: Identité de charge de travail SPIFFE
description: Configurez TrustBundleProvider et SpiffeAuthLayer dans Weft, les validateurs JWT-SVID et X.509-SVID en Verum pur, les refus d’identifiants HTTP et la sémantique de correspondance de Principal.
status: unverified
status_detail: "SpiffeAuthLayer, TrustBundleProvider, Principal, AuthRejection et les validateurs cryptographiques JWT-SVID et X.509-SVID en Verum pur (validate_jwt_svid, validate_jwt_svid_at, validate_x509_svid, validate_x509_svid_at) sont implémentés dans core.net.weft.spiffe ; aucune ligne de conformité dédiée n’existe dans INVENTORY.md."
locale: "fr"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "871982a9bcd8774c"
slug: "/fr/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`core.net.weft.spiffe` intègre l’identité de charge de travail SPIFFE dans un pipeline d’intergiciels Weft via `SpiffeAuthLayer<P>` et `TrustBundleProvider`, appuyés par des validateurs cryptographiques Ring-5 en Verum pur pour les identifiants JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) et X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`). Tous les éléments publics sont réexportés depuis le module chapeau `core.net.weft`.

## Démarrage rapide {#quick-start}

Analysez un identifiant de charge de travail SPIFFE et inspectez les variantes `AuthMode` et `AuthRejection` :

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

## Types principaux {#core-types}

```verum
// Implémente `Copy` et `Clone`.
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

- `SpiffeAuthLayer.jwt(provider)` et `SpiffeAuthLayer.mtls(provider)` requièrent `P: TrustBundleProvider + Send + Sync + 'static`, prennent possession d’un fournisseur dans un `Shared<P>` et enveloppent les gestionnaires dans `SpiffeAuthHandler<P, H>`. Envelopper des gestionnaires via `ServiceBuilder.layer(&auth)` partage le même descripteur de fournisseur afin que les faisceaux de confiance puissent être actualisés sur place.
- `JwtBundle` et `X509Bundle` proviennent de `core.security.spiffe.svid`.

## Validateurs cryptographiques SVID {#cryptographic-svid-validators}

Les deux modes d’intergiciel délèguent à des validateurs Ring-5 en Verum pur qui peuvent également être appelés directement dans le code applicatif ou dans des tests unitaires déterministes :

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

`validate_jwt_svid` et `validate_x509_svid` évaluent l’expiration par rapport à l’heure Unix courante de l’horloge système (`core.time.system_time.epoch_seconds()`). Leurs équivalents `*_at` acceptent un horodatage Unix explicite (`now_unix: Int`) pour une vérification déterministe sans dépendance à l’horloge.

### Validation JWT-SVID (`validate_jwt_svid` / `validate_jwt_svid_at`) {#jwt-svid-validation-validatejwtsvid-validatejwtsvidat}

1. **Application de l’en-tête et de l’algorithme** : décode l’en-tête protégé JWS via `core.security.jwt.decode_header_only`, rejette `alg=none` (`JwtError.AlgNone`), le HMAC symétrique et tous les algorithmes autres que EdDSA, en n’acceptant que `JwtAlgorithm.EdDSA`.
2. **Analyse JWKS Ed25519 RFC 7517** : analyse `bundle.jwks()` avec un décodage JSON strict (`core.encoding.json.decode_bytes_strict`, plafonné à 1 Mio) et extrait les clés publiques `"kty": "OKP"` / `"crv": "Ed25519"` (en respectant `"alg": "EdDSA"` et `"use": "sig"` facultatifs, en validant le matériel de clé publique `"x"` canonique de 32 octets en base64url sans remplissage de 43 caractères, et en rejetant les entrées `"kid"` en double ou tout JWK contenant le champ de clé privée `"d"`). La sélection de clé correspond au `kid` de l’en-tête ou se replie sur l’unique clé d’un faisceau à clé unique ; les faisceaux mal formés, un `kid` inconnu ou des recherches ambiguës à plusieurs clés renvoient `AuthRejection.UntrustedSource`.
3. **Vérification de signature EdDSA et d’horodatage** : vérifie cryptographiquement le JWS compact via `core.security.jwt.verify_compact` avec `VerifyOptions.new([JwtAlgorithm.EdDSA], now_unix, 60)` (marge de dérive d’horloge de 60 secondes sur `exp` et `nbf`).
4. **Revendications SPIFFE obligatoires et liaison au domaine de confiance** : exige une revendication `exp` numérique (rejetant les jetons expirés avec `AuthRejection.Expired`) et une revendication `sub` textuelle analysable via `SpiffeId.parse`. Vérifie `spiffe_id.is_member_of(bundle.trust_domain())`, renvoyant `AuthRejection.UntrustedSource` en cas de discordance du domaine de confiance.
5. **Construction de `Principal`** : copie les revendications JWT de premier niveau de type chaîne, entier et booléen dans `Principal.claims` (`Map<Text, Text>`, la première clé rencontrée l’emporte) et définit `Principal.expires_at` à partir de la durée de vie restante jusqu’à `exp`.

### Validation X.509-SVID (`validate_x509_svid` / `validate_x509_svid_at`) {#x-509-svid-validation-validatex509svid-validatex509svidat}

1. **Chaîne PEM et décodage DER** : décode le certificat feuille et les certificats intermédiaires facultatifs depuis le PEM via `Certificate.from_pem_chain(cert_pem)` et analyse chaque certificat avec `core.security.x509.certificate.parse_certificate`.
2. **Contrôles de feuille SPIFFE** : rejette tout certificat feuille portant `BasicConstraints cA=TRUE` (`leaf.is_ca()`), exige `leaf.allows_client_auth()` (EKU absent ou autorisant `clientAuth` / `anyExtendedKeyUsage`), et exige que `leaf.uri_sans()` contienne **exactement un** SAN URI analysable en tant que `SpiffeId` appartenant à `bundle.trust_domain()` (renvoyant `AuthRejection.UntrustedSource` en cas de domaine de confiance discordant).
3. **Construction et validation de chemin RFC 5280 §6.1** : charge `bundle.cas()` dans `core.security.x509.trust_store.TrustStore`, construit des chaînes candidates avec `core.security.x509.path_building.build_paths(&leaf, &intermediates, &trust)` et exécute `core.security.x509.path_validation.validate_path` (`input_default(chain, now_unix)`) pour vérifier les signatures, les intervalles de validité, le chaînage DN émetteur/sujet, les limites CA/keyCertSign/pathLen, les contraintes de nom et les extensions critiques. Si aucun chemin candidat n’est validé, toute erreur `PathError.Expired` est projetée sur `AuthRejection.Expired` et les autres erreurs de validation sont projetées sur `AuthRejection.InvalidCredential`.
4. **Construction de `Principal`** : dérive `expires_at` depuis `leaf.validity_unix_bounds()` (`notAfter`) et remplit `Principal.claims` avec `"spiffe.trust_domain"` et `"spiffe.path"`.

## Traitement des requêtes et correspondance des rejets HTTP {#request-handling-and-http-rejection-mapping}

- **`AuthMode.Jwt`** : lit l’en-tête `authorization`, exige le préfixe `Bearer ` et appelle `validate_jwt_svid` sur `provider.jwt_bundle()`.
- **`AuthMode.Mtls`** : lit la chaîne de certificats PEM dans `x-weft-client-cert` et appelle `validate_x509_svid` sur `provider.x509_bundle()` (traitez cet en-tête comme une entrée non vérifiée sauf s’il est purgé et renseigné exclusivement par un terminateur TLS de confiance).
- En cas de validation réussie, `SpiffeAuthHandler` inscrit `x-weft-spiffe-id` avec `principal.spiffe_id().to_uri()` avant d’invoquer le gestionnaire interne.
- En cas de refus, `SpiffeAuthHandler<P, H>` renvoie une `Response` HTTP complète (tout en conservant `Handler.Error = H.Error`) :

| Condition de la requête | Variante `AuthRejection` | Statut HTTP | Corps de la réponse |
| --- | --- | :---: | --- |
| En-tête requis absent | `MissingCredential` | `401` | `missing credential` |
| En-tête JWT dépourvu du préfixe `Bearer `, utilisant `alg=none` ou un algorithme non pris en charge, échouant à la vérification EdDSA ou dépourvu de `exp`/`sub` valides | `InvalidCredential` | `401` | `invalid credential` |
| PEM/DER X.509 mal formé, feuille avec `cA=TRUE`, EKU interdisant `clientAuth`, nombre de SAN URI différent de 1 ou SPIFFE ID invalide, ou échec de validation de chemin RFC 5280 §6.1 | `InvalidCredential` | `401` | `invalid credential` |
| JWT-SVID expiré (`exp` au-delà de la marge de 60 s) ou chaîne de certificats X.509-SVID expirée | `Expired` | `401` | `credential expired` |
| Faisceau de confiance absent/mal formé, `kid` JWK inconnu/ambigu, aucun chemin X.509 vers une AC du faisceau ou SPIFFE ID hors de `bundle.trust_domain()` | `UntrustedSource` | `403` | `untrusted issuer` |

`AuthRejection` expose `http_status(&self) -> Int`, `public_message(&self) -> Text` et implémente `IntoResponse`.

## Inspection de `Principal` {#principal-inspection}

`Principal` représente une identité SPIFFE validée et expose :

| Méthode | Signature | Sémantique |
| --- | --- | --- |
| `spiffe_id` | `spiffe_id(&self) -> &SpiffeId` | Emprunte le `SpiffeId` analysé |
| `expires_at` | `expires_at(&self) -> Instant` | Renvoie l’horodatage d’expiration de l’identifiant |
| `claims` | `claims(&self) -> &Map<Text, Text>` | Emprunte les revendications JWT/SVID vérifiées |
| `matches` | `matches(&self, pattern: &Text) -> Bool` | Compare `spiffe_id.to_uri()` segment par segment (délimité par `/`) ; `*` correspond à un segment entier sans traverser `/` |

## Exemple complet d’intergiciel {#worked-server-example}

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

## Voir aussi {#see-also}

- [`core.security.spiffe`](/fr/docs/stdlib/security/spiffe) — `SpiffeId`, `X509Svid`, `JwtSvid`, faisceaux de confiance et utilitaires `X509Certificate.{allows_client_auth, uri_sans}`.
- [Extracteurs Handler et FromRequest](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [Modèle d’erreurs](./error)
