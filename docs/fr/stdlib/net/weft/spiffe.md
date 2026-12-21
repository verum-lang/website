---
sidebar_position: 11
title: Identité de charge de travail SPIFFE
description: Configurez la source de faisceaux de confiance partagée de Weft et interprétez les refus d’identifiants HTTP.
locale: "fr"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "312d4a5c64c36d97"
slug: "/fr/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` et `SpiffeAuthLayer.mtls(provider)` encapsulent un gestionnaire Weft. Les deux constructeurs prennent possession d’un `TrustBundleProvider` dans un `Shared<P>`. Les gestionnaires construits à partir de la même couche via `Layer.wrap` partagent ce fournisseur, de sorte que son cache de faisceaux de confiance peut être actualisé sur place. Le fournisseur doit implémenter `TrustBundleProvider + Send + Sync + 'static`.

Tous les éléments publics de `core.net.weft.spiffe` sont également réexportés depuis le module chapeau `core.net.weft`.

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

## Traitement des requêtes {#request-handling}

La couche JWT lit l’en-tête `authorization` et exige le préfixe `Bearer `. La couche mTLS lit le texte du certificat fourni dans `x-weft-client-cert` ; traitez ce texte comme une entrée non vérifiée.

Dans les deux modes, les fonctions actuelles de vérification Weft (`runtime_validate_jwt_svid` et `runtime_validate_x509_svid` dans `core/net/weft/spiffe.vr`) échouent par sécurité (fail closed) et renvoient `AuthRejection.InvalidCredential` dès qu’un faisceau est présent. Chaque requête reçoit donc un refus, et l’application interne ne reçoit aucun principal authentifié. Lorsque la vérification réussit, `SpiffeAuthHandler` renseigne l’en-tête `x-weft-spiffe-id` avec `principal.spiffe_id().to_uri()` avant d’appeler le gestionnaire interne.

| Entrée | Variante de refus | Statut HTTP | Corps de la réponse |
|---|---|---|---|
| Identifiant requis absent | `MissingCredential` | 401 | `missing credential` |
| En-tête JWT dépourvu du préfixe `Bearer ` | `InvalidCredential` | 401 | `invalid credential` |
| Identifiant présent, faisceau de confiance correspondant absent | `UntrustedSource` | 403 | `untrusted issuer` |
| Identifiant et faisceau du type correspondant présents | `InvalidCredential` | 401 | `invalid credential` |

`AuthRejection.Expired` correspond au statut HTTP 401 avec le corps `credential expired`. `AuthRejection` expose `http_status(&self) -> Int` et `public_message(&self) -> Text`, et implémente `IntoResponse`.

Un refus est une réponse HTTP complète. `SpiffeAuthHandler<P, H>` implémente `Handler` et son type associé `Error` reste le type `H.Error` du gestionnaire interne.

## Faisceaux de confiance {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

La couche demande au fournisseur le faisceau correspondant pour chaque requête qui fournit un identifiant sous la forme attendue. Le fournisseur détient son cache, sa politique d’actualisation et tout travail de rafraîchissement en arrière-plan. `JwtBundle` et `X509Bundle` sont déclarés dans `core.security.spiffe.svid`.

## Données du principal {#principal-data}

`Principal` est un enregistrement représentant une identité SPIFFE validée, doté des accesseurs suivants :

```text
Principal.spiffe_id(&self) -> &SpiffeId
Principal.expires_at(&self) -> Instant
Principal.claims(&self) -> &Map<Text, Text>
Principal.matches(&self, pattern: &Text) -> Bool
```

`Principal.matches(pattern)` compare l’URI issue de `spiffe_id.to_uri()` un segment délimité par `/` à la fois. Un `*` correspond à un segment complet et ne franchit pas `/`. La porte de requête ne peut pas produire un `Principal` tant que la vérification des identifiants n’a pas réussi.

Consultez le [contrat de gestionnaire Weft](./handler) et la [composition de couches](./service).
