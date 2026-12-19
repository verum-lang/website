---
title: "Client HTTP/3"
description: "Émettre des requêtes HTTP/3 avec `core.net.h3.client.H3Client` au-dessus de la pile QUIC pure Verum."
locale: "fr"
canonicalId: "cookbook/h3-client"
canonicalSha256: "12efbb3d85e533d8"
slug: "/fr/docs/cookbook/h3-client"
---

# Client HTTP/3 {#http-3-client}

Les API de messages et de trames HTTP/3 opèrent sur des octets de flux QUIC. Le
client de haut niveau résout actuellement le pair et met en file ses flux de contrôle,
mais son transport n'échange pas encore d'octets applicatifs. Les exemples ci-dessous
couvrent la configuration de la connexion et la manipulation des données de réponse en mémoire.

## Configurer une limite de section de champs {#configure-a-field-section-limit}

Annoncez une limite de 32 Kio sur les sections de champs non compressées envoyées par le pair.
Par défaut, ce paramètre est omis. Une valeur de zéro constitue une limite finie.

```verum
mount core.net.h3.settings.H3Settings;
mount core.net.h3.error.H3Error;

fn limited_settings() -> Result<H3Settings, H3Error> {
    H3Settings.defaults().with_field_section_limit(32768_u64)
}
```

Passez les paramètres retournés à `ClientOptions.default().with_settings(settings)`
avant de créer le client.

## Construire une requête {#build-a-request}

`H3Request.get(authority, path)` construit une requête GET. Utilisez
`H3Request.post(authority, path, body)` pour un corps d'octets détenu et enchaînez
`with_header(name, value)` pour fournir un type de contenu ou un autre champ.
`to_field_list()` émet d'abord les pseudo-en-têtes de la requête. Les en-têtes ordinaires
suivent dans l'ordre où vous les avez ajoutés. Passez la requête à `client.send(&req)`.
Les utilitaires `get(path)` et `post(path, content_type, body)` du client utilisent
l'autorité issue de l'URL de connexion.

## Lire une réponse {#read-a-response}

Lisez directement les champs. `status` est un `UInt16`, et `body` est une
`List<Byte>` détenue. Les listes `headers` et `trailers` contiennent des
valeurs `QpackHeaderField` avec des textes `name` et `value`. Itérez dans l'ordre de la liste
lorsque des noms répétés importent. Une liste `trailers` vide représente une réponse
sans section de champs de fin (`trailers`).

```verum
mount core.net.h3.request.H3Response;

fn response_size(response: &H3Response) -> (UInt16, Int) {
    (response.status, response.body.len())
}
```

Lors de la construction d'une réponse, utilisez `H3Response.ok(body)` pour le statut 200 ou
`H3Response.status(code)` pour choisir un statut explicitement. Ajoutez des en-têtes
avec `with_header(name, value)`. Vous pouvez assigner le corps et ajouter des `trailers`
avant de passer la réponse à `H3Connection.send_response`.
[Exemple de réponse HTTP/3](/fr/docs/stdlib/net/http3/)

## Transport et reprise de session {#transport-and-resumption}

`H3Client.connect` analyse une URL HTTPS et résout l'adresse du pair.
`connect_resumed` vérifie également la longueur des données précoces (*early data*) par rapport au ticket
de session TLS. Les deux constructeurs bâtissent une connexion HTTP/3 en mémoire. L'envoi de
requêtes, la réception de réponses et la confirmation de l'acceptation des données précoces avec un
pair nécessitent un transport de flux QUIC. Une limite de section de champs contrôle le dimensionnement des en-têtes HTTP/3
indépendamment de la limite de données précoces du ticket.

## Erreurs {#errors}

```verum
public type H3ClientError is
    | UrlParse(UrlError)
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

`H3Layer(_)` encapsule les codes d'erreur de la RFC 9114 §8.1 — voir
[`h3_error_variants`](/fr/docs/stdlib/net/http3/).

## Voir aussi {#see-also}

- [Trames HTTP/3](/fr/docs/stdlib/net/http3/frames) — la couche filaire
  émise par `H3Client`.
- [QPACK](/fr/docs/stdlib/net/http3/qpack) — comment les en-têtes de requête sont compressés.
- [`core.net.quic.api.QuicClient`](/fr/docs/cookbook/quic-client) — le
  transport sous-jacent.
