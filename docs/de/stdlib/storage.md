---
sidebar_position: 27
title: storage
description: "Backend-agnostisches Objektspeicher-Subsystem — ObjectStore-Protokoll, Metadaten und Anfrageoptionen, StorageError-Taxonomie, threadsicherer MemoryObjectStore-Adapter sowie S3-kompatibler SigV4-Client."
status: partial
status_detail: "ObjectStore-Protokolltypen, der In-Memory-Adapter MemoryObjectStore, das S3-Client-Verhalten und SigV4-Signaturvektoren sind unter dem Interpreter über core-tests/storage/{types,memory,s3/client,s3/signing} abgedeckt; Live-Integration mit Remote-S3 und native AOT-Parität bleiben nachverfolgt."
locale: "de"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/de/docs/stdlib/storage"
---

# `core.storage` — Objektspeicher {#core-storage-object-storage}

`core.storage` stellt eine backend-agnostische Objektspeicher-Schnittstelle auf
**Ring 5 (domain)** bereit und deckt einmalige Operationen `put`, `get`,
`head`, `delete`, fortsetzungsbasierte Paginierung mit `list`,
Bucket-Bereitschaftsprüfung `head_bucket` sowie lokales zeitlich begrenztes
`presign` ab.

Anwendungscode programmiert gegen das `ObjectStore`-Protokoll und wählt zur
Konstruktionszeit einen konkreten Adapter aus — entweder den netzwerkfreien,
threadsicheren `MemoryObjectStore` (`core.storage.memory`, an der Wurzel
re-exportiert) oder `S3Client<C>` in `core.storage.s3` für AWS S3, MinIO,
Cloudflare R2, Wasabi, Backblaze B2 und andere S3-kompatible Gateways.

Binden Sie Protokolltypen, Optionskonstruktoren und `MemoryObjectStore` aus der
Wurzel ein (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`) sowie S3-Client-/Signatur-Primitive aus `core.storage.s3` oder `core.storage.s3.signing`.

## Schnellstart {#quick-start}

### Reine Objektoptionen und S3-Konfigurations-Builder (ohne Bucket ausführbar) {#pure-storage-options}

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

### Hochladen, Herunterladen und Presigning mit `S3Client` {#s3-client-upload}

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

    // 1. Bucket-Erreichbarkeit und Zugangsdaten beim Start prüfen.
    store.head_bucket().await?;

    // 2. Upload mit Create-Only-Vorbedingung und groß-/kleinschreibungsunabhängigen Benutzermetadaten.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Bereichs-Download (inklusive Byte-Offsets).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. Synchrone lokale vorzeichensignierte SigV4-GET-URL (gültig für 15 Minuten).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Paginieren mit `list()` {#paginating-list}

Durchlaufen Sie alle Seiten unter einem Präfix, indem Sie `page.next_token` zurück in `ListOptions.continuation_token` übergeben, bis `Maybe.None` erreicht ist:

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

## Eine Objektspeicher-API wählen {#choosing-an-object-storage-api}

| Bedarf | API | Hinweise |
| --- | --- | --- |
| Backend-agnostische Anwendungslogik über Blobs und Präfixe | `ObjectStore`-Protokoll (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Entkoppelt Geschäftslogik von konkreten Cloud- oder Testadaptern |
| Schnelle deterministische Unit- und Integrationstests ohne Netzwerk-E/A | `MemoryObjectStore` (`core.storage`) | Threadsicherer In-Memory-Adapter mit vollständiger `ObjectStore`-Oberfläche |
| AWS-S3-, MinIO-, Cloudflare-R2-, Backblaze-B2- oder Wasabi-Buckets | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | Rein in Verum implementiertes HTTP + SigV4-Signieren; unterstützt Path-Style- und Virtual-Host-Endpunkte |
| Direkte zeitlich begrenzte Browser- oder Client-Uploads/-Downloads ohne Proxy | `store.presign(&key, &presign_options_get(ttl))` | Synchrone lokale SigV4-URL-Erzeugung mit expliziten TTL-Grenzen |
| Lokale POSIX-/Windows-Dateien oder strukturierte relationale Tabellen | [`core.io`](/de/docs/stdlib/io) / [`core.database`](/de/docs/stdlib/database) | Bevorzugen Sie Dateisystem-E/A für lokale Datenträger und Spindle für transaktionale SQL-Daten |

## Modulaufbau {#module-layout}

| Modul | Exporte |
| --- | --- |
| `core.storage` | Wurzel-Re-Exports von `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, Optionen, `ListPage` und Standardkonstruktoren. |
| `core.storage.types` | Protokolldefinition, Metadatenträger, validierte Options-Builder und `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — threadsicherer (`Mutex`, `Send`, `Sync`), netzwerkfreier `ObjectStore`-Adapter. |
| `core.storage.s3` | Re-exportiert `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` und `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` und `ObjectStore`-Implementierung. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` und re-exportierte `AwsCredentials` (aus `core.security.aws_credentials`). |

## `ObjectStore`-Protokoll {#objectstore-protocol}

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

:::note{title="presign ist synchron"}
Sechs Methoden von `ObjectStore` führen Netzwerk-E/A aus und sind `async fn`,
während `presign` eine **synchrone** `fn` ist: Sie berechnet lokal mittels
SHA-256 und HMAC-SHA-256 ohne Netzwerk-Roundtrip eine zeitlich begrenzte
signierte URL.
:::

- `put` lädt eine gepufferte `List<Byte>` in einer einzigen Anfrage hoch.
- `delete` ist idempotent und gelingt auch dann, wenn der Schlüssel nicht existiert.
- `head_bucket` prüft Bucket-Existenz und Zugangsdaten (geeignet für Readiness-Prüfungen beim Start).

## Metadaten und Anfrageoptionen {#metadata-and-request-options}

### `UserMetadata` und `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` leitet `Eq` und `Debug` ab (plus manuelles `Clone`) und
normalisiert Metadatenschlüssel mit ASCII-Kleinschreibungs-Lookup:
`insert("Owner", "a")` gefolgt von `insert("OWNER", "b")` aktualisiert
denselben Eintrag.

| Typ / Methode | Signatur | Beschreibung |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Erzeugt eine leere groß-/kleinschreibungsunabhängige Metadaten-Map. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Speichert `value` unter `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Groß-/kleinschreibungsunabhängige Suche. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Leiht die normalisierte Schlüssel-Wert-Map aus. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Prüft `content_length >= 0` (weist negative Werte mit `StorageError.Backend` ab). |
| `ObjectMetadata`-Akzessoren | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Leihen oder lesen gespeicherte Metadatenfelder (`@derive(Eq, Clone, Debug)`). `last_modified()` gibt `Maybe.None` zurück, wenn die Dienstantwort keinen Änderungszeitstempel enthält (etwa bei einem reinen Schreib-`put`). Behandeln Sie `etag` als opakes Backend-Token. |

### Optionstypen und Paginierung {#option-types-and-pagination}

| Typ | Konstruktor / Methoden | Felder & Einschränkungen |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Öffentliches `content_type` (Standard `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (Create-Only `If-None-Match: *`), `if_match_etag: Maybe<Text>` (Überschreiben mit optimistischer Nebenläufigkeit). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Privates `range` (erfordert `0 <= start <= end_inclusive`, sonst `InvalidOptions`); öffentliches `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Öffentliches `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; privates `max_keys: Int { >= 1, <= 1000 }` (Werte außerhalb liefern `InvalidOptions`). |
| `ListPage` | *(Record-Literal)* | Öffentliches `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None`, wenn die Auflistung erschöpft ist). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Öffentliches `method: PresignMethod`, `extra_query: Map<Text, Text>`; privates `expires_seconds: Int { >= 1, <= 604800 }` (1 Sekunde bis 7 Tage). |

Paginierung reicht `previous.next_token` direkt in die nächsten `ListOptions`
weiter:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Fehlertaxonomie {#error-taxonomy}

`StorageError` implementiert `Display`, `Debug`, `Clone`, `PartialEq` und `Eq` (strukturelle Gleichheit über Varianten und Nutzlasten hinweg):

| Variante | Nutzlast | Bedeutung |
| --- | --- | --- |
| `NotFound` | `(Text)` | Objekt oder Bucket existiert nicht (S3 HTTP 404 bei `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Autorisierungs- oder Zugangsdatenfehler (S3 HTTP 403 bei `put`, `head_bucket`). |
| `Network` | `(Text)` | Transport- oder `HttpClient`-Fehler. |
| `InvalidKey` | `(Text)` | Schlüssel verstößt gegen Namenskonventionen des Backends. |
| `InvalidOptions` | `(Text)` | Ungültiger Byte-Bereich, `max_keys`, `expires_seconds`, Endpunkt-URL oder Bucket-Name. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Nutzlast überschreitet das Einzelanfragen-Limit des Backends. |
| `Conflict` | `(Text)` | Vorbedingung fehlgeschlagen (S3 HTTP 409 oder 412 bei bedingtem `put`). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Abweichung des Integritäts-Digests. |
| `Backend` | `(Text)` | Nicht abgebildeter HTTP-Fehler, Signierfehler, negative Länge oder fehlerhafte XML-Antwort. |

## In-Memory-Adapter (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` stellt einen threadsicheren (`Mutex`, `Send`, `Sync`), netzwerkfreien `ObjectStore`-Adapter für Einzelprozess-Speicherung, lokale Entwicklung und deterministisches Offline-Testen von Code bereit, der generisch über `S: ObjectStore` ist.

- **Vorbedingungen & ETags:** `put` lehnt leere Schlüssel mit `StorageError.InvalidKey` ab, erzwingt `if_none_match` (Create-Only) und `if_match_etag` (optimistische Nebenläufigkeit) mit `StorageError.Conflict`, berechnet deterministische hexadezimale SHA-256-ETags, erfasst UTC-`Rfc3339Time`-Zeitstempel für `last_modified` und bewahrt groß-/kleinschreibungsunabhängige `UserMetadata`.
- **Bereiche & bedingtes GET:** `get` erzwingt bedingtes `if_none_match` (`Conflict` bei passendem ETag) sowie inklusive Byte-Bereiche nach RFC 7233 (`with_range(start, end_inclusive)`) und meldet die vollständige Objektlänge in `ObjectMetadata.content_length()`.
- **Paginierung & Hierarchie:** `list` liefert Schlüssel in lexikografischer Reihenfolge, unterstützt `prefix`, fasst Hierarchiepräfixe unter `delimiter` zu deduplizierten `common_prefixes` zusammen und paginiert mit `max_keys` sowie `continuation_token` / `next_token`.
- **Presigning & Lebenszyklus:** `presign` erzeugt synchron `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (zuzüglich sortierter `extra_query`-Parameter). Komfortmethoden umfassen `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` und `Debug`.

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

## S3-kompatibler Adapter und SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` und `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Element | Signatur | Beschreibung |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Langlebige IAM-Zugangsdaten (`Debug` gibt `"AwsCredentials([redacted])"` aus). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Fügt ein STS-/IRSA-/IMDSv2-Sitzungstoken an (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Leiht die Access Key ID aus. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Erstellt eine S3-Konfiguration mit standardmäßiger Virtual-Hosted-Adressierung (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Aktiviert Path-Style-Adressierung (`<endpoint>/<bucket>/<key>`) für MinIO oder S3-Gateways. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Konstruiert einen durch `http` gestützten `ObjectStore`-Adapter. |

Objektschlüssel werden als Rohtext übergeben: `S3Client` kodiert UTF-8-Bytes
einmalig per Prozentkodierung, bewahrt `/`-Trennzeichen, kodiert literales `%`
als `%25` und wendet exakt dieselbe Authority und denselben kanonischen Pfad
sowohl auf die ausgehende Anfrage-URL als auch auf die SigV4-Signatur an. Beim
Upload werden `UserMetadata`-Einträge mit dem Header-Präfix `x-amz-meta-`
gesendet; bei `get` und `head` werden `x-amz-meta-*`-Antwort-Header entfernt und
in `ObjectMetadata.user_metadata()` wiederhergestellt.

Antwort-Metadaten bewahren maßgebliche Dienstwerte: `Last-Modified`-Header
werden strikt als RFC-9110-/7231-IMF-Fixdate-Zeitstempel geparst (ungültige
Daten werden mit `StorageError.Backend` zurückgewiesen, und bei Abwesenheit —
etwa bei reinen Schreib-`put`-Antworten — wird `Maybe.None` geliefert, ohne
lokale Systemzeit zu fingieren). `head` erfordert einen gültigen
`Content-Length`-Header, sodass eine fehlende Länge von einem Null-Byte-Objekt
unterscheidbar ist, und Bereichs-`get`-Antworten mit `206 Partial Content`
parsen `Content-Range`, um die vollständige Objektlänge statt der Teillänge zu
melden.

### Low-Level-AWS-Signatur-V4-Signierung (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Für benutzerdefinierte AWS-REST-Anfragen außerhalb von `ObjectStore` rufen Sie
die SigV4-Helfer direkt auf (verifiziert gegen die AWS-Testvektoren für
[Header-Authentifizierung](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
und [Query-Authentifizierung](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)):

| Element | Signatur | Hinweise |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Erfordert einen kleingeschriebenen `"host"`-Eintrag in `req_headers` und einen UTC-Zeitstempel `YYYYMMDDTHHMMSSZ`. Erzeugt `authorization`, `x-amz-date`, `x-amz-content-sha256` und optional `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Inspiziert die signierten Header oder überträgt sie in eine ausgehende Header-Map. |
| `presign` *(als `sigv4_presign` in `core.storage.s3` re-exportiert)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Berechnet SigV4-Query-Parameter (`UNSIGNED-PAYLOAD`, signierender `host`) gültig für `1..=604800` Sekunden. |

## Aktuelle Einschränkungen {#current-limitations}

- **Einmaliges `put`:** `S3Client.put` puffert die vollständige `List<Byte>` in einem einzigen HTTP-`PUT`; Multipart-Upload ist nicht implementiert.

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata` und Optionsvalidierung unter dem Interpreter abgedeckt. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — threadsicherer In-Memory-`ObjectStore`-Adapter über Vorbedingungen, SHA-256-ETags, Byte-Bereiche, Präfix-/Delimiter-Paginierung und Presigning unter dem Interpreter abgedeckt. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — Vektoren für SigV4-Header, vorzeichensigniertes GET, STS-Session-PUT und ungültige Eingaben unter dem Interpreter abgedeckt. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — S3-Zieladressierung, Schlüsselkodierung, Anfragesignierung und `ObjectStore`-Adapterverhalten unter dem Interpreter abgedeckt. |

## Adapter-Vertrag für neue Backends {#adapter-contract-for-new-backends}

1. Legen Sie den Adapter unter `core/storage/<backend>/` mit `mod.vr` ab und implementieren Sie `ObjectStore`.
2. Bilden Sie native Dienstfehler auf `StorageError`-Varianten ab und verwenden Sie `StorageError.Backend(msg)` für nicht abbildbare Fehler, statt sie zu verschlucken.
3. Bewahren Sie fortsetzungsbasierte Paginierung über `ListPage.next_token` (ein Backend-List-Aufruf pro `list()`-Aufruf — puffern Sie niemals einen ganzen Bucket im Speicher).
4. Fügen Sie unter `core-tests/storage/<backend>/` eine Regressions-Suite hinzu, die sowohl Erfolgs- als auch Fehlerantworten gegen einen Backend-Stub prüft.

## Siehe auch {#see-also}

- [`core.net`](/de/docs/stdlib/net) — `HttpClient`, `Request`, `Response` und URL-Prozentkodierung.
- [`core.security`](/de/docs/stdlib/security) — `AwsCredentials` und kryptografische Primitive.
- [`core.time`](/de/docs/stdlib/time) — `Rfc3339Time`-Parsing und einfache ISO-8601-Formatierung.
- [`core.cache`](/de/docs/stdlib/cache) — Cache-Protokoll mit derselben Adapter-Disziplin.
- [`core.search`](/de/docs/stdlib/search) — Such-Protokoll mit derselben Adapter-Disziplin.
