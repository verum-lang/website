---
sidebar_position: 27
title: storage
description: "Sous-système abstrait de stockage d’objets — protocole ObjectStore + adaptateurs concrets (compatible S3 aujourd’hui ; GCS / Azure Blob / système de fichiers local à l’avenir)."
status: regression-only
locale: "fr"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/fr/docs/stdlib/storage"
---

# `core.storage` — Sous-système abstrait de stockage d’objets {#core-storage-abstract-object-storage-subsystem}

`core.storage` fournit une interface de stockage d’objets indépendante du
backend (de style S3 : get / put / head / delete / list / presign). Les
consommateurs programment contre le protocole `ObjectStore` et choisissent un
adaptateur concret au moment de la construction.

Même discipline de composition que `core.cache` et `core.search` : les aspects
au niveau du protocole (métadonnées d’objet, erreurs, options) résident dans
`types.vr` ; les adaptateurs délèguent au code propre au moteur
(`core.storage.s3` pour tout backend compatible S3 : AWS S3, MinIO, Cloudflare
R2, Wasabi, Backblaze B2 ; adaptateurs futurs pour GCS, Azure Blob, système de
fichiers local).

## Organisation des fichiers {#layout}

| Fichier | Contenu |
|---|---|
| `mod.vr` | réexportations |
| `types.vr` | protocole `ObjectStore` + modèle Métadonnées / Erreurs / Options |
| `s3/` | adaptateur compatible S3 (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Métadonnées d’objet et options de requête {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
renvoie `Result<ObjectMetadata, StorageError>`. Un backend fournit un nombre
d’octets supérieur ou égal à zéro et une date de modification `Rfc3339Time`. Les
appelants les lisent avec `content_length()` et `last_modified()`. Les autres
accesseurs sont `key()`, `content_type()`, `etag()` et `user_metadata()`. Traitez
l’ETag comme une valeur opaque fournie par le backend.

Le listage S3 lit la taille et l’heure de modification auprès du service. PUT,
GET et HEAD signalent actuellement l’horloge client comme heure de modification.
Un GET avec plage d’octets signale le nombre d’octets du corps de réponse. HEAD
signale zéro lorsque le service omet `Content-Length`.

`UserMetadata` stocke des valeurs textuelles sous des noms insensibles à la
casse ASCII. `insert("Owner", "first")` et `insert("OWNER", "second")` ciblent
la même entrée. Utilisez `get(&name)` pour la consultation ou `as_map()` pour
l’itération en lecture seule. L’adaptateur S3 ajoute le préfixe `x-amz-meta-`
lors du téléversement.

| Requête | Construction et contraintes |
|---|---|
| PUT | `put_options_default()` sélectionne `application/octet-stream`. Définissez `content_type`, `user_metadata`, `if_none_match` pour une écriture en création uniquement, ou `if_match_etag` pour un écrasement conditionnel. |
| GET | `get_options_default()` demande l’objet entier. `with_range(start, end_inclusive)` accepte `0 <= start <= end_inclusive` et renvoie un `Result`. Lisez la plage avec `byte_range()` et définissez `if_none_match` pour une condition sur l’ETag. |
| LIST | `ListOptions.new(max_keys)` accepte de 1 à 1000. Les champs optionnels sont `prefix`, `delimiter` et `continuation_token`. `max_keys()` relit la limite. |
| Presign | `PresignOptions.new(method, expires_seconds)` accepte de 1 à 604800 secondes. Les méthodes sont `Get`, `Put`, `Head` et `Delete`. `presign_options_get(seconds)` renvoie le même résultat vérifié pour GET. Les surcharges de requête vont dans `extra_query`. |

`ListPage.objects` contient les métadonnées d’objet et
`ListPage.common_prefixes` contient les groupes sélectionnés par un délimiteur.
Passez le jeton opaque `next_token` lors de l’appel suivant. `None` termine le
listage.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Erreurs de stockage {#storage-errors}

`StorageError.InvalidOptions` porte la raison pour laquelle une plage, une
taille de page ou une expiration invalide a été rejetée. Une longueur d’objet
négative provenant d’un adaptateur produit `StorageError.Backend`. Les autres
variantes sont `NotFound`, `AccessDenied`, `Network`, `InvalidKey`,
`TooLarge { size, limit }`, `Conflict` et
`ChecksumMismatch { expected, computed }`. S3 associe les codes HTTP 409 et 412
sur un PUT conditionnel à `Conflict`.

## Protocole `ObjectStore` {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(&self, key: &Text, data: &List<Byte>, options: &PutOptions)
        -> Result<ObjectMetadata, StorageError>;
    async fn get(&self, key: &Text, options: &GetOptions)
        -> Result<(ObjectMetadata, List<Byte>), StorageError>;
    async fn head(&self, key: &Text)
        -> Result<ObjectMetadata, StorageError>;
    async fn delete(&self, key: &Text)
        -> Result<(), StorageError>;
    async fn list(&self, options: &ListOptions)
        -> Result<ListPage, StorageError>;
    fn presign(&self, key: &Text, options: &PresignOptions)
        -> Result<Text, StorageError>;
    async fn head_bucket(&self)
        -> Result<(), StorageError>;
};
```

`put` met en tampon un `List<Byte>` dans une seule requête. `delete` est
idempotent sur S3. `head_bucket` émet une requête de disponibilité au niveau du
compartiment (bucket). `presign` calcule localement une URL à durée limitée à
l’aide de SHA-256 et HMAC-SHA-256.

Construisez un client S3 avec `s3_config(endpoint, region, bucket, credentials)`
et `s3_client(config, http)`. Par défaut, le nom du compartiment est placé dans
le nom d’hôte. Utilisez `config.with_path_style(true)` pour placer le
compartiment dans le chemin pour une passerelle. Les clés d’objet sont du texte
brut. Le client encode leurs octets UTF-8, préserve les barres obliques et
utilise le chemin et l’autorité résultants à la fois pour l’URL et pour sa
signature. Un signe pourcent littéral dans une clé est encodé en `%25`. Les
paramètres de transport appartiennent au `HttpClient` fourni.

Pour des requêtes personnalisées, `core.storage.s3.signing.sign_request` renvoie
`SignedHeaders`. Utilisez `as_map()` pour les inspecter ou
`apply_to(&mut headers)` pour les attacher. Fournissez un en-tête `host` en
minuscules et un horodatage UTC au format `YYYYMMDDTHHMMSSZ`.
`AwsCredentials.new(id, secret)` construit les identifiants.
`with_session_token(token)` ajoute un jeton STS aux entrées de signature. Les
signatures d’en-tête et de requête sont vérifiées par rapport aux exemples S3
publiés :
[exemple avec en-tête](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
et
[exemple par chaîne de requête](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Statut {#status}

| Fichier | Statut | Notes |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — vérification de la construction publique, de la consultation des métadonnées, de la pagination et des entrées invalides. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — vecteurs GET avec en-tête et présignés, PUT binaire signé par session et entrées de signature invalides ; le statut d’inventaire est `unverified`. |

## Contrat d’adaptateur pour de nouveaux backends {#adapter-contract-for-new-backends}

1. Ajouter `core/storage/<backend>/` avec `mod.vr`.
2. Implémenter `ObjectStore` pour `<Backend>Adapter`.
3. Associer les erreurs natives du backend aux variantes de `StorageError`.
   Utiliser `StorageError.Backend(msg)` pour les cas non mappables — ne jamais
   ignorer silencieusement.
4. Exposer la pagination par jeton de continuation via `ListPage.next_token` ;
   un appel complet de listage backend par invocation de `list()`. Ne JAMAIS
   mettre en tampon tout l’ensemble de clés côté serveur.
5. Ajouter un test de régression sous `core-tests/storage/<backend>/` exerçant
   toute la surface du protocole contre un bouchon de backend renvoyant à la fois
   des réponses réussies et des erreurs de service.
