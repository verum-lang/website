---
sidebar_position: 27
title: storage
description: Backend-agnostic object-storage subsystem — ObjectStore protocol, metadata and request options, StorageError taxonomy, thread-safe MemoryObjectStore adapter, and S3-compatible SigV4 client.
status: partial
status_detail: "ObjectStore protocol types, MemoryObjectStore in-memory adapter, S3 client behavior, and SigV4 signing vectors are covered under the interpreter across core-tests/storage/{types,memory,s3/client,s3/signing}; live remote S3 integration and native AOT parity remain tracked."
---

# `core.storage` — Object storage

`core.storage` provides a backend-agnostic object-storage interface at **Ring 5 (domain)** covering single-shot `put`, `get`, `head`, `delete`, continuation-paginated `list`, bucket readiness `head_bucket`, and local time-limited `presign`.

Application code composes against the `ObjectStore` protocol and selects a concrete adapter at construction time — either the zero-network thread-safe `MemoryObjectStore` (`core.storage.memory`, re-exported at the root) or `S3Client<C>` in `core.storage.s3` for AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2, and other S3-compatible gateways.

Mount protocol types, option constructors, and `MemoryObjectStore` from the root (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`) and S3 client/signing primitives from `core.storage.s3` or `core.storage.s3.signing`.

## Quick start {#quick-start}

### Pure object options and S3 config builder (runnable without a bucket) {#pure-storage-options}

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

### Uploading, downloading, and presigning with `S3Client` {#s3-client-upload}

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

    // 1. Verify bucket reachability and credentials at startup.
    store.head_bucket().await?;

    // 2. Upload with create-only precondition and case-insensitive user metadata.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Ranged download (inclusive byte offsets).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. Synchronous local SigV4 presigned GET URL (valid for 15 minutes).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Paginating with `list()` {#paginating-list}

Walk every page under a prefix by feeding `page.next_token` back into `ListOptions.continuation_token` until `Maybe.None`:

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

## Choosing an object-storage API {#choosing-an-object-storage-api}

| Need | API | Notes |
| --- | --- | --- |
| Backend-agnostic application logic over blobs and prefixes | `ObjectStore` protocol (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Decouples business code from any concrete cloud or test adapter |
| Fast deterministic unit and integration tests without network I/O | `MemoryObjectStore` (`core.storage`) | Thread-safe in-memory adapter implementing the full `ObjectStore` surface |
| AWS S3, MinIO, Cloudflare R2, Backblaze B2, or Wasabi buckets | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | Pure-Verum HTTP + SigV4 signing; supports path-style and virtual-host endpoints |
| Direct time-limited browser or client uploads/downloads without proxying | `store.presign(&key, &presign_options_get(ttl))` | Synchronous local SigV4 URL generation with explicit TTL bounds |
| Local POSIX/Windows files or structured relational tables | [`core.io`](/docs/stdlib/io) / [`core.database`](/docs/stdlib/database) | Prefer filesystem I/O for local disks and Spindle for transactional SQL data |

## Module layout

| Module | Exports |
| --- | --- |
| `core.storage` | Root re-exports of `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, options, `ListPage`, and default constructors. |
| `core.storage.types` | Protocol definition, metadata carriers, validated option builders, and `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — thread-safe (`Mutex`, `Send`, `Sync`) zero-network `ObjectStore` adapter. |
| `core.storage.s3` | Re-exports `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign`, and `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client`, and `ObjectStore` implementation. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign`, and re-exported `AwsCredentials` (from `core.security.aws_credentials`). |

## `ObjectStore` protocol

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

:::note{title="presign is synchronous"}
Six `ObjectStore` methods perform network I/O and are `async fn`, while `presign` is a **synchronous** `fn`: it computes a time-limited signed URL locally using SHA-256 and HMAC-SHA-256 with no network round-trip.
:::

- `put` uploads a buffered `List<Byte>` in a single request.
- `delete` is idempotent and succeeds even if the key does not exist.
- `head_bucket` probes bucket existence and credentials (suitable for startup readiness checks).

## Metadata and request options

### `UserMetadata` and `ObjectMetadata`

`UserMetadata` derives `Eq` and `Debug` (plus manual `Clone`) and normalizes metadata keys with ASCII lowercase lookup: `insert("Owner", "a")` followed by `insert("OWNER", "b")` updates the same entry.

| Type / Method | Signature | Description |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Create an empty case-insensitive metadata map. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Store `value` under `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Case-insensitive lookup. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Borrow the normalized key-value map. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Validate `content_length >= 0` (rejecting negative values with `StorageError.Backend`). |
| `ObjectMetadata` accessors | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Borrow or read stored metadata fields (`@derive(Eq, Clone, Debug)`). `last_modified()` returns `Maybe.None` when the service response carries no modification timestamp (for example, a write-only `put`). Treat `etag` as an opaque backend token. |

### Option types and pagination

| Type | Constructor / Methods | Fields & constraints |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Public `content_type` (default `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (create-only `If-None-Match: *`), `if_match_etag: Maybe<Text>` (optimistic-concurrency overwrite). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Private `range` (requires `0 <= start <= end_inclusive`, else `InvalidOptions`); public `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Public `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; private `max_keys: Int { >= 1, <= 1000 }` (out-of-range returns `InvalidOptions`). |
| `ListPage` | *(record literal)* | Public `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None` when listing is exhausted). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Public `method: PresignMethod`, `extra_query: Map<Text, Text>`; private `expires_seconds: Int { >= 1, <= 604800 }` (1 second to 7 days). |

Pagination forwards `previous.next_token` directly into the next `ListOptions`:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Error taxonomy

`StorageError` implements `Display`, `Debug`, `Clone`, `PartialEq`, and `Eq` (structural equality across variants and payloads):

| Variant | Payload | Meaning |
| --- | --- | --- |
| `NotFound` | `(Text)` | Object or bucket does not exist (S3 HTTP 404 on `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Authorization or credential failure (S3 HTTP 403 on `put`, `head_bucket`). |
| `Network` | `(Text)` | Transport or `HttpClient` failure. |
| `InvalidKey` | `(Text)` | Key violates backend naming constraints. |
| `InvalidOptions` | `(Text)` | Invalid byte range, `max_keys`, `expires_seconds`, endpoint URL, or bucket name. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Payload exceeds backend single-request limit. |
| `Conflict` | `(Text)` | Precondition failed (S3 HTTP 409 or 412 on conditional `put`). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Integrity digest mismatch. |
| `Backend` | `(Text)` | Unmapped HTTP error, signing failure, negative length, or malformed XML response. |

## In-memory adapter (`core.storage.memory`)

`MemoryObjectStore` provides a thread-safe (`Mutex`, `Send`, `Sync`), zero-network `ObjectStore` adapter for single-process storage, local development, and deterministic offline testing of generic `S: ObjectStore` code.

- **Preconditions & ETags:** `put` rejects empty keys with `StorageError.InvalidKey`, enforces `if_none_match` (create-only) and `if_match_etag` (optimistic concurrency) with `StorageError.Conflict`, computes deterministic SHA-256 hex ETags, records UTC `Rfc3339Time` `last_modified` timestamps, and preserves case-insensitive `UserMetadata`.
- **Ranges & conditional GET:** `get` enforces conditional `if_none_match` (`Conflict` when ETag matches) and RFC 7233 inclusive byte ranges (`with_range(start, end_inclusive)`), reporting the full object length in `ObjectMetadata.content_length()`.
- **Pagination & hierarchy:** `list` returns keys in lexicographic order, supports `prefix`, collapses hierarchy prefixes under `delimiter` into deduplicated `common_prefixes`, and paginates with `max_keys` and `continuation_token` / `next_token`.
- **Presign & lifecycle:** `presign` synchronously emits `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (plus sorted `extra_query` parameters). Convenience methods include `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)`, and `Debug`.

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

## S3-compatible adapter and SigV4 (`core.storage.s3`)

### `S3Config`, `S3Client`, and `AwsCredentials`

| Item | Signature | Description |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Long-lived IAM credentials (`Debug` renders `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Attach an STS / IRSA / IMDSv2 session token (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Borrow the access key ID. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Build an S3 configuration defaulting to virtual-hosted addressing (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Enable path-style addressing (`<endpoint>/<bucket>/<key>`) for MinIO or S3 gateways. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Construct an `ObjectStore` adapter backed by `http`. |

Object keys are passed as raw text: `S3Client` percent-encodes UTF-8 bytes once, preserves `/` separators, encodes literal `%` as `%25`, and applies the exact same authority and canonical path to both the outgoing request URL and the SigV4 signature. On upload, `UserMetadata` entries are sent with the `x-amz-meta-` header prefix; on `get` and `head`, `x-amz-meta-*` response headers are stripped and restored into `ObjectMetadata.user_metadata()`.

Response metadata preserves authoritative service values: `Last-Modified` headers are parsed strictly as RFC 9110/7231 IMF-fixdate timestamps (rejecting invalid dates with `StorageError.Backend`, and yielding `Maybe.None` when absent—such as on write-only `put` responses—without fabricating local wall-clock time). `head` requires a valid `Content-Length` header so a missing length is distinct from a zero-byte object, and ranged `206 Partial Content` `get` responses parse `Content-Range` to report the complete object length rather than the slice length.

### Low-level AWS Signature V4 signing (`core.storage.s3.signing`)

For custom AWS REST requests outside `ObjectStore`, call the SigV4 helpers directly (verified against the AWS [header auth](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) and [query auth](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html) test vectors):

| Item | Signature | Notes |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Requires a lowercase `"host"` entry in `req_headers` and UTC `YYYYMMDDTHHMMSSZ` timestamp. Produces `authorization`, `x-amz-date`, `x-amz-content-sha256`, and optional `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Inspect or merge the signed headers onto an outgoing header map. |
| `presign` *(re-exported as `sigv4_presign` in `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Computes SigV4 query parameters (`UNSIGNED-PAYLOAD`, signing `host`) valid for `1..=604800` seconds. |

## Current limitations

- **Single-shot `put`:** `S3Client.put` buffers the full `List<Byte>` in one HTTP `PUT`; multipart upload is not implemented.

## Status

| File | Status | Notes |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata`, and option validation covered under the interpreter. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — thread-safe in-memory `ObjectStore` adapter covered across preconditions, SHA-256 ETags, byte ranges, prefix/delimiter pagination, and presigning under the interpreter. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — SigV4 header, presigned GET, STS session PUT, and invalid-input vectors covered under the interpreter. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — S3 target addressing, key encoding, request signing, and `ObjectStore` adapter behavior covered under the interpreter. |

## Adapter contract for new backends

1. Place the adapter under `core/storage/<backend>/` with `mod.vr` and implement `ObjectStore`.
2. Map native service errors to `StorageError` variants, using `StorageError.Backend(msg)` for unmappable errors rather than swallowing them.
3. Preserve continuation-based pagination via `ListPage.next_token` (one backend list call per `list()` invocation — never buffer an entire bucket in memory).
4. Add a regression suite under `core-tests/storage/<backend>/` exercising both success and error responses against a backend stub.

## See also

- [`core.net`](/docs/stdlib/net) — `HttpClient`, `Request`, `Response`, and URL percent-encoding.
- [`core.security`](/docs/stdlib/security) — `AwsCredentials` and cryptographic primitives.
- [`core.time`](/docs/stdlib/time) — `Rfc3339Time` parsing and ISO 8601 basic formatting.
- [`core.cache`](/docs/stdlib/cache) — cache protocol sharing the same adapter discipline.
- [`core.search`](/docs/stdlib/search) — search protocol sharing the same adapter discipline.
