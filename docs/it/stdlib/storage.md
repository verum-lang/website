---
sidebar_position: 27
title: storage
description: "Sottosistema di object storage indipendente dal backend — protocollo ObjectStore, metadati e opzioni di richiesta, tassonomia di StorageError, adattatore MemoryObjectStore thread-safe e client SigV4 compatibile S3."
status: partial
status_detail: "I tipi del protocollo ObjectStore, l'adattatore in memoria MemoryObjectStore, il comportamento del client S3 e i vettori di firma SigV4 sono coperti sotto l'interprete in core-tests/storage/{types,memory,s3/client,s3/signing}; l'integrazione con S3 remoto attivo e la parità AOT nativa restano tracciate."
locale: "it"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/it/docs/stdlib/storage"
---

# `core.storage` — Object storage {#core-storage-object-storage}

`core.storage` fornisce un'interfaccia di object storage indipendente dal backend al **Ring 5 (domain)** che copre operazioni a colpo singolo `put`, `get`, `head`, `delete`, `list` paginato con continuazione, verifica di disponibilità del bucket `head_bucket` e firma locale a tempo limitato `presign`.

Il codice applicativo si compone rispetto al protocollo `ObjectStore` e seleziona un adattatore concreto al momento della costruzione — l'adattatore `MemoryObjectStore` thread-safe senza rete (`core.storage.memory`, riesportato alla radice) oppure `S3Client<C>` in `core.storage.s3` per AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2 e altri gateway compatibili con S3.

Monta i tipi del protocollo, i costruttori di opzioni e `MemoryObjectStore` dalla radice (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`) e le primitive di client/firma S3 da `core.storage.s3` o `core.storage.s3.signing`.

## Avvio rapido {#quick-start}

### Opzioni pure per oggetti e builder di configurazione S3 (eseguibile senza un bucket) {#pure-storage-options}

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

### Caricamento, download e prefirma con `S3Client` {#s3-client-upload}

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

    // 1. Verifica la raggiungibilità del bucket e le credenziali all'avvio.
    store.head_bucket().await?;

    // 2. Carica con precondizione solo-creazione e metadati utente case-insensitive.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Download a intervallo (offset in byte inclusivi).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. URL GET prefirmato SigV4 sincrono locale (valido per 15 minuti).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Paginazione con `list()` {#paginating-list}

Scorri ogni pagina sotto un prefisso reinserendo `page.next_token` in `ListOptions.continuation_token` fino a `Maybe.None`:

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

## Scegliere un'API di object storage {#choosing-an-object-storage-api}

| Esigenza | API | Note |
| --- | --- | --- |
| Logica applicativa indipendente dal backend su blob e prefissi | Protocollo `ObjectStore` (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Disaccoppia il codice di business da qualsiasi adattatore cloud o di test concreto |
| Test unitari e di integrazione rapidi e deterministici senza I/O di rete | `MemoryObjectStore` (`core.storage`) | Adattatore in memoria thread-safe che implementa l'intera superficie di `ObjectStore` |
| Bucket AWS S3, MinIO, Cloudflare R2, Backblaze B2 o Wasabi | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | HTTP in puro Verum + firma SigV4; supporta endpoint path-style e virtual-host |
| Caricamenti/download diretti a tempo limitato da browser o client senza proxy | `store.presign(&key, &presign_options_get(ttl))` | Generazione locale sincrona di URL SigV4 con limiti di TTL espliciti |
| File locali POSIX/Windows o tabelle relazionali strutturate | [`core.io`](/it/docs/stdlib/io) / [`core.database`](/it/docs/stdlib/database) | Preferisci l'I/O su filesystem per dischi locali e Spindle per dati SQL transazionali |

## Struttura dei moduli {#module-layout}

| Modulo | Esportazioni |
| --- | --- |
| `core.storage` | Riesportazioni alla radice di `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, opzioni, `ListPage` e costruttori predefiniti. |
| `core.storage.types` | Definizione del protocollo, portatori di metadati, builder di opzioni validati e `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — adattatore `ObjectStore` thread-safe (`Mutex`, `Send`, `Sync`) senza rete. |
| `core.storage.s3` | Riesporta `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` e `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` e implementazione di `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` e `AwsCredentials` riesportato (da `core.security.aws_credentials`). |

## Protocollo `ObjectStore` {#objectstore-protocol}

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

:::note{title="presign è sincrono"}
Sei metodi di `ObjectStore` eseguono I/O di rete e sono `async fn`, mentre `presign` è una `fn` **sincrona**: calcola localmente un URL firmato a tempo limitato utilizzando SHA-256 e HMAC-SHA-256 senza alcun round-trip di rete.
:::

- `put` carica una `List<Byte>` bufferizzata in una singola richiesta.
- `delete` è idempotente e riesce anche se la chiave non esiste.
- `head_bucket` sonda l'esistenza del bucket e le credenziali (adatto ai controlli di disponibilità all'avvio).

## Metadati e opzioni di richiesta {#metadata-and-request-options}

### `UserMetadata` e `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` deriva `Eq` e `Debug` (oltre a `Clone` manuale) e normalizza le chiavi dei metadati con ricerca ASCII minuscola: `insert("Owner", "a")` seguito da `insert("OWNER", "b")` aggiorna la stessa voce.

| Tipo / Metodo | Firma | Descrizione |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Crea una mappa di metadati vuota insensibile alle maiuscole. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Memorizza `value` sotto `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Ricerca insensibile alle maiuscole. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Prende in prestito la mappa normalizzata chiave-valore. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Convalida `content_length >= 0` (rifiutando i valori negativi con `StorageError.Backend`). |
| Accessor di `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Prendono in prestito o leggono i campi di metadati memorizzati (`@derive(Eq, Clone, Debug)`). `last_modified()` restituisce `Maybe.None` quando la risposta del servizio non contiene un timestamp di modifica (ad esempio, una `put` di sola scrittura). Tratta `etag` come un token opaco del backend. |

### Tipi di opzione e paginazione {#option-types-and-pagination}

| Tipo | Costruttore / Metodi | Campi e vincoli |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Pubblici `content_type` (predefinito `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (solo creazione `If-None-Match: *`), `if_match_etag: Maybe<Text>` (sovrascrittura con concorrenza ottimistica). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Privato `range` (richiede `0 <= start <= end_inclusive`, altrimenti `InvalidOptions`); pubblico `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Pubblici `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; privato `max_keys: Int { >= 1, <= 1000 }` (fuori intervallo restituisce `InvalidOptions`). |
| `ListPage` | *(letterale record)* | Pubblici `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None` quando la lista è esaurita). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Pubblici `method: PresignMethod`, `extra_query: Map<Text, Text>`; privato `expires_seconds: Int { >= 1, <= 604800 }` (da 1 secondo a 7 giorni). |

La paginazione inoltra `previous.next_token` direttamente nelle `ListOptions` successive:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Tassonomia degli errori {#error-taxonomy}

`StorageError` implementa `Display`, `Debug`, `Clone`, `PartialEq` ed `Eq` (uguaglianza strutturale su varianti e payload):

| Variante | Payload | Significato |
| --- | --- | --- |
| `NotFound` | `(Text)` | L'oggetto o il bucket non esiste (HTTP 404 S3 su `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Errore di autorizzazione o credenziali (HTTP 403 S3 su `put`, `head_bucket`). |
| `Network` | `(Text)` | Errore di trasporto o di `HttpClient`. |
| `InvalidKey` | `(Text)` | La chiave viola i vincoli di denominazione del backend. |
| `InvalidOptions` | `(Text)` | Intervallo di byte, `max_keys`, `expires_seconds`, URL dell'endpoint o nome del bucket non validi. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Il payload supera il limite per singola richiesta del backend. |
| `Conflict` | `(Text)` | Precondizione fallita (HTTP 409 o 412 S3 su `put` condizionale). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Mancata corrispondenza del digest di integrità. |
| `Backend` | `(Text)` | Errore HTTP non mappato, fallimento di firma, lunghezza negativa o risposta XML malformata. |

## Adattatore in memoria (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` fornisce un adattatore `ObjectStore` thread-safe (`Mutex`, `Send`, `Sync`) e senza rete per l'archiviazione in singolo processo, lo sviluppo locale e il testing offline deterministico di codice generico `S: ObjectStore`.

- **Precondizioni ed ETag:** `put` rifiuta chiavi vuote con `StorageError.InvalidKey`, applica `if_none_match` (solo creazione) e `if_match_etag` (concorrenza ottimistica) con `StorageError.Conflict`, calcola ETag esadecimali SHA-256 deterministici, registra timestamp `last_modified` UTC `Rfc3339Time` e preserva `UserMetadata` insensibile alle maiuscole.
- **Intervalli e GET condizionale:** `get` applica `if_none_match` condizionale (`Conflict` quando l'ETag corrisponde) e intervalli di byte inclusivi RFC 7233 (`with_range(start, end_inclusive)`), riportando la lunghezza completa dell'oggetto in `ObjectMetadata.content_length()`.
- **Paginazione e gerarchia:** `list` restituisce le chiavi in ordine lessicografico, supporta `prefix`, comprime i prefissi gerarchici sotto `delimiter` in `common_prefixes` deduplicati e pagina tramite `max_keys` e `continuation_token` / `next_token`.
- **Prefirma e ciclo di vita:** `presign` emette in modo sincrono `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (più i parametri `extra_query` ordinati). I metodi di convenienza includono `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` e `Debug`.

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

## Adattatore compatibile S3 e SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` e `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Elemento | Firma | Descrizione |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Credenziali IAM a lungo termine (`Debug` renderizza `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Allega un token di sessione STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Prende in prestito l'ID chiave di accesso. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Costruisce una configurazione S3 con indirizzamento predefinito virtual-hosted (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Abilita l'indirizzamento path-style (`<endpoint>/<bucket>/<key>`) per MinIO o gateway S3. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Costruisce un adattatore `ObjectStore` supportato da `http`. |

Le chiavi oggetto vengono passate come testo grezzo: `S3Client` esegue il percent-encoding dei byte UTF-8 una sola volta, preserva i separatori `/`, codifica `%` letterale come `%25` e applica esattamente la stessa authority e lo stesso percorso canonico sia all'URL della richiesta in uscita sia alla firma SigV4. In caricamento, le voci di `UserMetadata` vengono inviate con il prefisso di intestazione `x-amz-meta-`; su `get` e `head`, le intestazioni di risposta `x-amz-meta-*` vengono ripulite dal prefisso e ripristinate in `ObjectMetadata.user_metadata()`.

I metadati di risposta preservano i valori autorevoli del servizio: le intestazioni `Last-Modified` vengono analizzate rigorosamente come timestamp IMF-fixdate RFC 9110/7231 (rifiutando le date non valide con `StorageError.Backend` e restituendo `Maybe.None` quando assenti — ad esempio nelle risposte `put` di sola scrittura — senza fabbricare l'ora locale del clock di sistema). `head` richiede un'intestazione `Content-Length` valida affinché una lunghezza mancante sia distinta da un oggetto di zero byte, e le risposte `get` parziali `206 Partial Content` a intervallo analizzano `Content-Range` per riportare la lunghezza completa dell'oggetto anziché la lunghezza della porzione.

### Firma AWS Signature V4 a basso livello (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Per richieste REST AWS personalizzate al di fuori di `ObjectStore`, chiama direttamente gli helper SigV4 (verificati rispetto ai vettori di test AWS per [autenticazione tramite header](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) e [autenticazione tramite query](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)):

| Elemento | Firma | Note |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Richiede una voce `"host"` in minuscolo in `req_headers` e un timestamp UTC `YYYYMMDDTHHMMSSZ`. Produce `authorization`, `x-amz-date`, `x-amz-content-sha256` e l'opzionale `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Ispeziona o unisce le intestazioni firmate in una mappa di intestazioni in uscita. |
| `presign` *(riesportata come `sigv4_presign` in `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Calcola i parametri di query SigV4 (`UNSIGNED-PAYLOAD`, firma di `host`) validi per `1..=604800` secondi. |

## Limitazioni attuali {#current-limitations}

- **`put` a colpo singolo:** `S3Client.put` bufferizza l'intera `List<Byte>` in una sola `PUT` HTTP; il caricamento multipart non è implementato.

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata` e validazione delle opzioni coperti sotto l'interprete. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — adattatore `ObjectStore` in memoria thread-safe coperto sotto l'interprete per precondizioni, ETag SHA-256, intervalli di byte, paginazione con prefisso/delimitatore e prefirma. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — vettori per header SigV4, GET prefirmati, PUT di sessione STS e input non validi coperti sotto l'interprete. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — indirizzamento dei target S3, codifica delle chiavi, firma delle richieste e comportamento dell'adattatore `ObjectStore` coperti sotto l'interprete. |

## Contratto degli adattatori per nuovi backend {#adapter-contract-for-new-backends}

1. Colloca l'adattatore sotto `core/storage/<backend>/` con `mod.vr` e implementa `ObjectStore`.
2. Mappa gli errori nativi del servizio sulle varianti di `StorageError`, usando `StorageError.Backend(msg)` per gli errori non mappabili invece di sopprimerli.
3. Preserva la paginazione basata su continuazione tramite `ListPage.next_token` (una chiamata di lista al backend per invocazione di `list()` — non bufferizzare mai un intero bucket in memoria).
4. Aggiungi una suite di regressione sotto `core-tests/storage/<backend>/` che eserciti sia le risposte riuscite sia gli errori contro uno stub del backend.

## Vedi anche {#see-also}

- [`core.net`](/it/docs/stdlib/net) — `HttpClient`, `Request`, `Response` e percent-encoding degli URL.
- [`core.security`](/it/docs/stdlib/security) — `AwsCredentials` e primitive crittografiche.
- [`core.time`](/it/docs/stdlib/time) — parsing di `Rfc3339Time` e formattazione ISO 8601 base.
- [`core.cache`](/it/docs/stdlib/cache) — protocollo di cache che condivide la stessa disciplina di adattatore.
- [`core.search`](/it/docs/stdlib/search) — protocollo di ricerca che condivide la stessa disciplina di adattatore.
