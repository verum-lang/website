---
sidebar_position: 11
title: Identité de charge de travail SPIFFE
description: Configurez la source de faisceaux de confiance partagée de Weft et interprétez les refus d’identifiants HTTP.
locale: "fr"
canonicalId: "stdlib/net/weft/spiffe"
canonicalSha256: "78932b14881289a0"
slug: "/fr/docs/stdlib/net/weft/spiffe"
---

# `core.net.weft.spiffe` {#core-net-weft-spiffe}

`SpiffeAuthLayer.jwt(provider)` et `SpiffeAuthLayer.mtls(provider)` encapsulent un gestionnaire Weft. Les deux constructeurs prennent possession d’un `TrustBundleProvider`. Les gestionnaires construits à partir de la même couche partagent ce fournisseur, de sorte que son cache de faisceaux de confiance peut être actualisé sur place. Le fournisseur doit implémenter `Send` et `Sync` et satisfaire `'static`.

## Traitement des requêtes {#request-handling}

La couche JWT lit l’en-tête `authorization`. La couche mTLS lit le texte du certificat fourni dans `x-weft-client-cert`. Traitez ce texte comme une entrée non vérifiée. Dans les deux modes, les fonctions de vérification Weft renvoient `InvalidCredential` dès qu’un faisceau est présent. Chaque requête reçoit donc un refus, et l’application interne ne reçoit aucun principal authentifié. Les deux fonctions de vérification sont définies dans `core/net/weft/spiffe.vr`.

| Entrée | Statut HTTP | Corps de la réponse |
|---|---|---|
| Identifiant requis absent | 401 | `missing credential` |
| En-tête JWT dépourvu du préfixe `Bearer ` | 401 | `invalid credential` |
| Identifiant présent, faisceau de confiance correspondant absent | 403 | `untrusted issuer` |
| Identifiant et faisceau du type correspondant présents | 401 | `invalid credential` |

Un refus est une réponse HTTP complète. Le type `Error` du gestionnaire encapsulé reste le type d’erreur associé du gestionnaire interne.

## Faisceaux de confiance {#trust-bundles}

```verum
public type TrustBundleProvider is protocol {
    fn x509_bundle(&self) -> Maybe<X509Bundle>;
    fn jwt_bundle(&self) -> Maybe<JwtBundle>;
    fn reload(&self) -> Result<(), Text>;
};
```

La couche demande au fournisseur le faisceau correspondant pour chaque requête qui fournit un identifiant sous la forme attendue. Le fournisseur détient son cache, sa politique d’actualisation et tout traitement en arrière-plan. `JwtBundle` et `X509Bundle` sont déclarés dans `core.security.spiffe.svid`.

## Données du principal {#principal-data}

`Principal` est un enregistrement doté d’accesseurs pour l’identifiant SPIFFE, l’instant d’expiration et la carte des revendications. `Principal.matches(pattern)` compare l’URI un segment à la fois. Un `*` correspond à un segment complet. La porte de requête ne peut pas produire cet enregistrement tant que la vérification des identifiants n’a pas réussi.

Consultez le [contrat de gestionnaire Weft](./handler) et la [composition de couches](./service).
