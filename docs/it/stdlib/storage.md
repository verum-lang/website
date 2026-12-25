---
sidebar_position: 27
title: storage
description: Sottosistema astratto di object store — protocollo ObjectStore e adattatori concreti (oggi compatibile con S3; in futuro GCS / Azure Blob / filesystem locale).
status: regression-only
locale: "it"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/it/docs/stdlib/storage"
---

# `core.storage` — Sottosistema astratto di object storage {#core-storage-abstract-object-storage-subsystem}

`core.storage` fornisce un'interfaccia di object store indipendente dal backend
(operazioni in stile S3: get / put / head / delete / list / presign). I consumatori
programmano rispetto al protocollo `ObjectStore` e scelgono un adattatore
concreto al momento della costruzione.

Stessa disciplina di composizione di `core.cache` e `core.search`:
gli aspetti a livello di protocollo (metadati degli oggetti, errori, opzioni) risiedono in
`types.vr`; gli adattatori delegano a codice specifico del motore (`core.storage.s3`
per qualsiasi backend compatibile con S3: AWS S3, MinIO, Cloudflare R2,
Wasabi, Backblaze B2; futuri adattatori per GCS, Azure Blob,
filesystem locale).

## Struttura {#layout}

| File | Contenuto |
|---|---|
| `mod.vr` | riesportazioni |
| `types.vr` | protocollo `ObjectStore` + modello Metadata / Error / Options |
| `s3/` | adattatore compatibile con S3 (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Metadati degli oggetti e opzioni di richiesta {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
restituisce `Result<ObjectMetadata, StorageError>`. Un backend fornisce un conteggio di byte
maggiore o uguale a zero e un timestamp di modifica `Rfc3339Time`. I chiamanti li leggono con
`content_length()` e `last_modified()`. Gli altri metodi di accesso sono `key()`,
`content_type()`, `etag()` e `user_metadata()`. Tratta l'ETag come un valore opaco
fornito dal backend.

Il listing S3 legge dimensione e timestamp di modifica dal servizio. PUT, GET
e HEAD riportano attualmente l'orologio del client come timestamp di modifica. Una GET
con intervallo (ranged) riporta il conteggio di byte del corpo della risposta. HEAD riporta zero quando il
servizio omette Content-Length.

`UserMetadata` memorizza valori testuali sotto nomi ASCII insensibili alle maiuscole/minuscole.
`insert("Owner", "first")` e `insert("OWNER", "second")` si riferiscono alla stessa
voce. Usa `get(&name)` per la ricerca o `as_map()` per l'iterazione in sola lettura.
L'adattatore S3 aggiunge il prefisso `x-amz-meta-` al momento del caricamento.

| Richiesta | Costruzione e vincoli |
|---|---|
| PUT | `put_options_default()` seleziona `application/octet-stream`. Imposta `content_type`, `user_metadata`, `if_none_match` per scritture di sola creazione, oppure `if_match_etag` per una sovrascrittura condizionale. |
| GET | `get_options_default()` richiede l'intero oggetto. `with_range(start, end_inclusive)` accetta `0 <= start <= end_inclusive` e restituisce un `Result`. Leggi l'intervallo con `byte_range()` e imposta `if_none_match` per una condizione ETag. |
| LIST | `ListOptions.new(max_keys)` accetta valori da 1 a 1000. I campi opzionali sono `prefix`, `delimiter` e `continuation_token`. `max_keys()` rilegge il limite impostato. |
| Presign | `PresignOptions.new(method, expires_seconds)` accetta valori da 1 a 604800 secondi. I metodi sono `Get`, `Put`, `Head` e `Delete`. `presign_options_get(seconds)` restituisce lo stesso risultato verificato per GET. Eventuali override della query vanno in `extra_query`. |

`ListPage.objects` contiene i metadati degli oggetti e `ListPage.common_prefixes`
contiene i gruppi selezionati da un delimitatore. Passa il `next_token` opaco
alla chiamata successiva. `None` termina il listing.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Errori di archiviazione {#storage-errors}

`StorageError.InvalidOptions` contiene il motivo per cui un intervallo, una dimensione di pagina
o una scadenza non valida è stata rifiutata. Una lunghezza di oggetto negativa proveniente da un adattatore produce
`StorageError.Backend`. Gli altri casi sono `NotFound`, `AccessDenied`,
`Network`, `InvalidKey`, `TooLarge { size, limit }`, `Conflict` e
`ChecksumMismatch { expected, computed }`. S3 mappa i codici HTTP 409 e 412 su
una PUT condizionale a `Conflict`.

## Protocollo ObjectStore {#objectstore-protocol}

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

`put` bufferizza un `List<Byte>` in una singola richiesta. `delete` è idempotente su
S3. `head_bucket` invia una richiesta di verifica della disponibilità a livello di bucket. `presign` calcola
localmente un URL a validità temporanea utilizzando SHA-256 e HMAC-SHA-256.

Costruisci un client S3 con `s3_config(endpoint, region, bucket, credentials)`
e `s3_client(config, http)`. L'impostazione predefinita inserisce il bucket nel nome host.
Usa `config.with_path_style(true)` per inserire il bucket nel percorso per un
gateway. Le chiavi degli oggetti sono testo grezzo. Il client codifica i rispettivi byte UTF-8,
preserva gli slash e utilizza il percorso e l'autorità risultanti sia per
l'URL che per la firma. Un segno di percentuale letterale in una chiave viene codificato come
`%25`. Le impostazioni di trasporto appartengono al `HttpClient` fornito.

Per richieste personalizzate, `core.storage.s3.signing.sign_request` restituisce
`SignedHeaders`. Usa `as_map()` per ispezionarli o `apply_to(&mut headers)`
per allegarli. Fornisci un header `host` in minuscolo e un timestamp UTC nel
formato `YYYYMMDDTHHMMSSZ`. `AwsCredentials.new(id, secret)` costruisce le
credenziali. `with_session_token(token)` aggiunge un token STS agli input
della firma. Le firme degli header e delle query sono verificate rispetto agli esempi S3
pubblicati. [Esempio con header](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
ed [esempio con query](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Stato {#status}

| File | Stato | Note |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — costruzione pubblica verificata, ricerca dei metadati, paginazione e input non validi. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — vettori GET con header e presigned, PUT binaria firmata con sessione e input di firma non validi; lo stato nell'inventario è `unverified`. |

## Contratto dell'adattatore per nuovi backend {#adapter-contract-for-new-backends}

1. Aggiungi `core/storage/<backend>/` con `mod.vr`.
2. Implementa `ObjectStore` per `<Backend>Adapter`.
3. Mappa gli errori nativi del backend → varianti di `StorageError`. Usa
   `StorageError.Backend(msg)` per i casi non mappabili — non
   ignorarli mai silenziosamente.
4. Esponi la paginazione basata su continuation tramite `ListPage.next_token`;
   una chiamata completa list al backend per ogni invocazione di `list()`. NON
   bufferizzare mai lato server l'intero insieme di chiavi.
5. Aggiungi un test di regressione sotto `core-tests/storage/<backend>/`
   che eserciti l'intera superficie del protocollo contro uno stub del backend
   che restituisca sia risposte riuscite sia errori di servizio.
