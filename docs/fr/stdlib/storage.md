---
sidebar_position: 27
title: storage
description: "Sous-système de stockage d'objets indépendant du backend — protocole ObjectStore, métadonnées et options de requête, taxonomie StorageError, adaptateur MemoryObjectStore thread-safe et client SigV4 compatible S3."
status: partial
status_detail: "Les types du protocole ObjectStore, l'adaptateur en mémoire MemoryObjectStore, le comportement du client S3 et les vecteurs de signature SigV4 sont couverts sous l'interpréteur dans core-tests/storage/{types,memory,s3/client,s3/signing} ; l'intégration S3 distante en conditions réelles et la parité AOT native restent suivies."
locale: "fr"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/fr/docs/stdlib/storage"
---

# `core.storage` — Stockage d'objets {#core-storage-object-storage}

`core.storage` fournit une interface de stockage d'objets indépendante du
backend en **Anneau 5 (domaine)** couvrant les opérations ponctuelles `put`,
`get`, `head`, `delete`, la pagination par jeton de continuation `list`, la
disponibilité de compartiment `head_bucket` et la présignature locale à durée
limitée `presign`.

Le code applicatif s'appuie sur le protocole `ObjectStore` et sélectionne un
adaptateur concret au moment de la construction — soit `MemoryObjectStore`,
thread-safe et sans réseau (`core.storage.memory`, réexporté à la racine), soit
`S3Client<C>` dans `core.storage.s3` pour AWS S3, MinIO, Cloudflare R2, Wasabi,
Backblaze B2 et autres passerelles compatibles S3.

Montez les types du protocole, les constructeurs d'options et
`MemoryObjectStore` depuis la racine
(`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`)
et les primitives client/signature S3 depuis `core.storage.s3` ou
`core.storage.s3.signing`.

## Démarrage rapide {#quick-start}

### Options d'objet pures et constructeur de configuration S3 (exécutables sans compartiment) {#pure-storage-options}

```verum
mount core.storage.{
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, s3_config};

fn main() {
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    assert(get_options_default().with_range(0, 1023).is_ok());
    assert(get_options_default().with_range(100, 50).is_err());
    assert(presign_options_get(900).is_ok());

    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let _cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    assert_eq(put_opts.content_type, "text/plain");
    print(f"storage ok: ct={put_opts.content_type}, owner={put_opts.user_metadata.get(&\"Owner\").unwrap()}\n");
}
```

### Téléversement, téléchargement et présignature avec `S3Client` {#s3-client-upload}

```verum
mount core.net.http.HttpClient;
mount core.storage.{
    GetOptions, ListOptions, ObjectStore, PutOptions, StorageError,
    get_options_default, presign_options_get, put_options_default,
};
mount core.storage.s3.{AwsCredentials, S3Client, s3_client, s3_config};

async fn upload_and_share<C: HttpClient>(http: C) -> Result<Text, StorageError> {
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-key");
    let cfg = s3_config("https://minio.local:9000", "us-east-1", "artifacts", creds)
        .with_path_style(true);
    let store: S3Client<C> = s3_client(cfg, http);

    // 1. Vérifier l'accessibilité du compartiment et les identifiants au démarrage.
    store.head_bucket().await?;

    // 2. Téléverser avec précondition de création uniquement et métadonnées utilisateur insensibles à la casse.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Téléchargement par plage (décalages d'octets inclusifs).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. URL GET présignée SigV4 locale synchrone (valide 15 minutes).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Paginer avec `list()` {#paginating-list}

Parcourez toutes les pages sous un préfixe en réinjectant `page.next_token` dans `ListOptions.continuation_token` jusqu’à `Maybe.None` :

```verum
mount core.storage.{ListOptions, ObjectStore, StorageError};

async fn count_prefix<S: ObjectStore>(store: &S, prefix: Text) -> Result<Int, StorageError> {
    let mut total = 0;
    let mut token: Maybe<Text> = Maybe.None;
    loop {
        let mut opts = ListOptions.new(1000)?;
        opts.prefix = Maybe.Some(prefix.clone());
        opts.continuation_token = token;
        let page = store.list(&opts).await?;
        total = total + page.objects.len();
        match page.next_token {
            Maybe.Some(next) => { token = Maybe.Some(next); }
            Maybe.None => break,
        }
    }
    Result.Ok(total)
}
```

## Choisir une API de stockage d'objets {#choosing-an-object-storage-api}

| Besoin | API | Notes |
| --- | --- | --- |
| Logique applicative indépendante du backend sur des blobs et des préfixes | Protocole `ObjectStore` (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Découple le code métier de tout adaptateur cloud ou de test concret |
| Tests unitaires et d'intégration rapides et déterministes sans E/S réseau | `MemoryObjectStore` (`core.storage`) | Adaptateur en mémoire thread-safe implémentant toute la surface d'`ObjectStore` |
| Compartiments AWS S3, MinIO, Cloudflare R2, Backblaze B2 ou Wasabi | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | HTTP et signature SigV4 en pur Verum ; prend en charge les points de terminaison par chemin et virtual-hosted |
| Téléversements/téléchargements directs navigateur ou client à durée limitée sans mandataire | `store.presign(&key, &presign_options_get(ttl))` | Génération locale synchrone d'URL SigV4 avec bornes de TTL explicites |
| Fichiers POSIX/Windows locaux ou tables relationnelles structurées | [`core.io`](/fr/docs/stdlib/io) / [`core.database`](/fr/docs/stdlib/database) | Préférez les E/S système de fichiers pour les disques locaux et Spindle pour les données SQL transactionnelles |

## Organisation des modules {#module-layout}

| Module | Exportations |
| --- | --- |
| `core.storage` | Réexportations racine de `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, options, `ListPage` et constructeurs par défaut. |
| `core.storage.types` | Définition du protocole, porteurs de métadonnées, constructeurs d'options validés et `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — adaptateur `ObjectStore` sans réseau et thread-safe (`Mutex`, `Send`, `Sync`). |
| `core.storage.s3` | Réexporte `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` et `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` et implémentation de `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` et réexportation de `AwsCredentials` (depuis `core.security.aws_credentials`). |

## Protocole `ObjectStore` {#objectstore-protocol}

```verum
public type ObjectStore is protocol {
    async fn put(
        &self,
        key:     &Text,
        data:    &List<Byte>,
        options: &PutOptions,
    ) -> Result<ObjectMetadata, StorageError>;

    async fn get(
        &self,
        key:     &Text,
        options: &GetOptions,
    ) -> Result<(ObjectMetadata, List<Byte>), StorageError>;

    async fn head(&self, key: &Text) -> Result<ObjectMetadata, StorageError>;

    async fn delete(&self, key: &Text) -> Result<(), StorageError>;

    async fn list(&self, options: &ListOptions) -> Result<ListPage, StorageError>;

    fn presign(
        &self,
        key:     &Text,
        options: &PresignOptions,
    ) -> Result<Text, StorageError>;

    async fn head_bucket(&self) -> Result<(), StorageError>;
};
```

:::note{title="presign est synchrone"}
Six méthodes d'`ObjectStore` effectuent des E/S réseau et sont des `async fn`,
tandis que `presign` est une `fn` **synchrone** : elle calcule localement une
URL signée à durée limitée à l'aide de SHA-256 et HMAC-SHA-256 sans aucun
aller-retour réseau.
:::

- `put` téléverse un `List<Byte>` tamponné en une seule requête.
- `delete` est idempotente et réussit même si la clé n'existe pas.
- `head_bucket` sonde l'existence du compartiment et les identifiants (adapté
  aux contrôles de disponibilité au démarrage).

## Métadonnées et options de requête {#metadata-and-request-options}

### `UserMetadata` et `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` dérive `Eq` et `Debug` (plus `Clone` manuel) et normalise les
clés de métadonnées avec une recherche en minuscules ASCII :
`insert("Owner", "a")` suivi de `insert("OWNER", "b")` met à jour la même
entrée.

| Type / Méthode | Signature | Description |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Crée une table de métadonnées vide insensible à la casse. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Stocke `value` sous `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Consultation insensible à la casse. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Emprunte la table clé-valeur normalisée. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Valide `content_length >= 0` (rejette les valeurs négatives avec `StorageError.Backend`). |
| Accesseurs `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Empruntent ou lisent les champs de métadonnées stockés (`@derive(Eq, Clone, Debug)`). `last_modified()` renvoie `Maybe.None` lorsque la réponse du service ne comporte aucun horodatage de modification (par exemple un `put` en écriture seule). Traitez `etag` comme un jeton backend opaque. |

### Types d'options et pagination {#option-types-and-pagination}

| Type | Constructeur / Méthodes | Champs et contraintes |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Publics `content_type` (défaut `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (`If-None-Match: *` en création uniquement), `if_match_etag: Maybe<Text>` (écrasement à concurrence optimiste). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Privé `range` (exige `0 <= start <= end_inclusive`, sinon `InvalidOptions`) ; public `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Publics `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>` ; privé `max_keys: Int { >= 1, <= 1000 }` (hors plage renvoie `InvalidOptions`). |
| `ListPage` | *(littéral d'enregistrement)* | Publics `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None` lorsque le listage est épuisé). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Publics `method: PresignMethod`, `extra_query: Map<Text, Text>` ; privé `expires_seconds: Int { >= 1, <= 604800 }` (de 1 seconde à 7 jours). |

La pagination transmet directement `previous.next_token` dans les
`ListOptions` suivants :

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Taxonomie des erreurs {#error-taxonomy}

`StorageError` implémente `Display`, `Debug`, `Clone`, `PartialEq` et `Eq` (égalité
structurelle entre variantes et charges utiles) :

| Variante | Charge utile | Signification |
| --- | --- | --- |
| `NotFound` | `(Text)` | L'objet ou le compartiment n'existe pas (S3 HTTP 404 sur `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Échec d'autorisation ou d'identifiants (S3 HTTP 403 sur `put`, `head_bucket`). |
| `Network` | `(Text)` | Échec de transport ou de `HttpClient`. |
| `InvalidKey` | `(Text)` | La clé viole les contraintes de nommage du backend. |
| `InvalidOptions` | `(Text)` | Plage d'octets, `max_keys`, `expires_seconds`, URL de point de terminaison ou nom de compartiment invalide. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | La charge utile dépasse la limite par requête unique du backend. |
| `Conflict` | `(Text)` | Échec de précondition (S3 HTTP 409 ou 412 sur un `put` conditionnel). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Discordance de condensat d'intégrité. |
| `Backend` | `(Text)` | Erreur HTTP non mappée, échec de signature, longueur négative ou réponse XML mal formée. |

## Adaptateur en mémoire (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` fournit un adaptateur `ObjectStore` thread-safe (`Mutex`, `Send`, `Sync`) et sans réseau pour le stockage mono-processus, le développement local et les tests hors ligne déterministes de code générique sur `S: ObjectStore`.

- **Préconditions et ETags :** `put` rejette les clés vides avec `StorageError.InvalidKey`, applique `if_none_match` (création uniquement) et `if_match_etag` (concurrence optimiste) avec `StorageError.Conflict`, calcule des ETags hexadécimaux SHA-256 déterministes, enregistre les horodatages UTC `Rfc3339Time` dans `last_modified` et préserve les `UserMetadata` insensibles à la casse.
- **Plages et GET conditionnel :** `get` applique `if_none_match` conditionnel (`Conflict` lorsque l'ETag correspond) ainsi que les plages d'octets inclusives RFC 7233 (`with_range(start, end_inclusive)`), en rapportant la longueur complète de l'objet dans `ObjectMetadata.content_length()`.
- **Pagination et hiérarchie :** `list` renvoie les clés par ordre lexicographique, prend en charge `prefix`, regroupe les préfixes hiérarchiques sous `delimiter` dans des `common_prefixes` dédupliqués et pagine à l'aide de `max_keys` et `continuation_token` / `next_token`.
- **Présignature et cycle de vie :** `presign` émet de manière synchrone `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (plus les paramètres triés de `extra_query`). Les méthodes pratiques incluent `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` et `Debug`.

```verum
mount core.storage.{
    MemoryObjectStore, ObjectStore, get_options_default, put_options_default,
};

async fn local_storage_example() {
    let store = MemoryObjectStore.with_bucket("artifacts".to_text());
    let mut put_opts = put_options_default();
    put_opts.content_type = "text/plain".to_text();
    put_opts.if_none_match = true;

    let payload: List<Byte> = [0x68_u8, 0x65_u8, 0x6C_u8, 0x6C_u8, 0x6F_u8];
    let meta = store.put(&"v1/hello.txt".to_text(), &payload, &put_opts).await.unwrap();
    assert_eq(meta.content_length(), 5);

    let range = get_options_default().with_range(0, 1).unwrap();
    let (_, slice) = store.get(&"v1/hello.txt".to_text(), &range).await.unwrap();
    assert_eq(slice.len(), 2);
}
```

## Adaptateur compatible S3 et SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` et `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Élément | Signature | Description |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Identifiants IAM longue durée (`Debug` affiche `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Attache un jeton de session STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Emprunte l'identifiant de clé d'accès. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Construit une configuration S3 avec adressage virtual-hosted par défaut (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Active l'adressage par chemin (`<endpoint>/<bucket>/<key>`) pour MinIO ou les passerelles S3. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Construit un adaptateur `ObjectStore` adossé à `http`. |

Les clés d'objet sont passées sous forme de texte brut : `S3Client` encode en
pourcentage les octets UTF-8 une seule fois, préserve les séparateurs `/`,
encode les `%` littéraux en `%25` et applique exactement la même autorité et le
même chemin canonique à l'URL de requête sortante et à la signature SigV4. À
l'envoi, les entrées `UserMetadata` sont transmises avec le préfixe d'en-tête
`x-amz-meta-` ; sur `get` et `head`, les en-têtes de réponse `x-amz-meta-*`
sont dépouillés de ce préfixe et restaurés dans `ObjectMetadata.user_metadata()`.

Les métadonnées de réponse préservent les valeurs faisant autorité du service :
les en-têtes `Last-Modified` sont analysés strictement comme des horodatages
IMF-fixdate RFC 9110/7231 (rejetant les dates invalides avec
`StorageError.Backend` et produisant `Maybe.None` lorsqu'ils sont absents —
par exemple sur les réponses `put` en écriture seule — sans fabriquer d'heure
locale d'horloge murale). `head` exige un en-tête `Content-Length` valide afin
qu'une longueur manquante se distingue d'un objet de zéro octet, et les
réponses `get` par plage `206 Partial Content` analysent `Content-Range` pour
rapporter la longueur complète de l'objet plutôt que la longueur de la tranche.

### Signature AWS Signature V4 bas niveau (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Pour des requêtes REST AWS personnalisées en dehors d'`ObjectStore`, appelez
directement les utilitaires SigV4 (vérifiés par rapport aux vecteurs de test AWS
[d'authentification par en-tête](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
et
[d'authentification par chaîne de requête](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)) :

| Élément | Signature | Notes |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Exige une entrée `"host"` en minuscules dans `req_headers` et un horodatage UTC `YYYYMMDDTHHMMSSZ`. Produit `authorization`, `x-amz-date`, `x-amz-content-sha256` et un éventuel `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Inspecte ou fusionne les en-têtes signés dans une table d'en-têtes sortante. |
| `presign` *(réexporté sous le nom `sigv4_presign` dans `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Calcule les paramètres de requête SigV4 (`UNSIGNED-PAYLOAD`, signature de `host`) valides pendant `1..=604800` secondes. |

## Limitations actuelles {#current-limitations}

- **`put` en un seul appel :** `S3Client.put` tamponne tout le `List<Byte>`
  dans un unique `PUT` HTTP ; le téléversement partitionné (*multipart*) n'est
  pas implémenté.

## Statut {#status}

| Fichier | Statut | Notes |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata` et validation des options couverts sous l'interpréteur. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — adaptateur `ObjectStore` en mémoire thread-safe couvert pour les préconditions, ETags SHA-256, plages d'octets, pagination par préfixe/délimiteur et présignature sous l'interpréteur. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — vecteurs d'en-tête SigV4, GET présigné, PUT de session STS et entrées invalides couverts sous l'interpréteur. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — adressage de cible S3, encodage des clés, signature de requêtes et comportement de l'adaptateur `ObjectStore` couverts sous l'interpréteur. |

## Contrat d'adaptateur pour de nouveaux backends {#adapter-contract-for-new-backends}

1. Placez l'adaptateur sous `core/storage/<backend>/` avec `mod.vr` et implémentez `ObjectStore`.
2. Associez les erreurs natives du service aux variantes de `StorageError`, en utilisant `StorageError.Backend(msg)` pour les erreurs non mappables plutôt que de les masquer.
3. Préservez la pagination par continuation via `ListPage.next_token` (un appel de listage backend par invocation de `list()` — ne tamponnez jamais tout un compartiment en mémoire).
4. Ajoutez une suite de régression sous `core-tests/storage/<backend>/` exerçant à la fois les réponses de succès et d'erreur contre un simulateur de backend.

## Voir aussi {#see-also}

- [`core.net`](/fr/docs/stdlib/net) — `HttpClient`, `Request`, `Response` et encodage en pourcentage d'URL.
- [`core.security`](/fr/docs/stdlib/security) — `AwsCredentials` et primitives cryptographiques.
- [`core.time`](/fr/docs/stdlib/time) — analyse `Rfc3339Time` et formatage ISO 8601 basique.
- [`core.cache`](/fr/docs/stdlib/cache) — protocole de cache partageant la même discipline d'adaptateur.
- [`core.search`](/fr/docs/stdlib/search) — protocole de recherche partageant la même discipline d'adaptateur.
