---
sidebar_position: 27
title: storage
description: Abstract object-store subsystem — ObjectStore protocol + concrete adapters (S3-compatible today; GCS / Azure Blob / local-filesystem future).
status: regression-only
---

# `core.storage` — Abstract object-storage subsystem

`core.storage` provides a backend-agnostic object-store interface
(S3-style get / put / head / delete / list / presign). Consumers
program against the `ObjectStore` protocol and pick a concrete
adapter at construction time.

Same composition discipline as `core.cache` and `core.search`:
protocol-level concerns (object metadata, errors, options) live in
`types.vr`; adapters delegate to engine-specific code (`core.storage.s3`
for any S3-compatible backend: AWS S3, MinIO, Cloudflare R2,
Wasabi, Backblaze B2; future adapters for GCS, Azure Blob,
local-filesystem).

## Layout

| File | What's in it |
|---|---|
| `mod.vr` | re-exports |
| `types.vr` | `ObjectStore` protocol + Metadata / Error / Options model |
| `s3/` | S3-compatible adapter (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Object metadata and request options

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
returns `Result<ObjectMetadata, StorageError>`. A backend supplies a byte count of
zero or greater and an `Rfc3339Time` modification time. Callers read them with
`content_length()` and `last_modified()`. The other accessors are `key()`,
`content_type()`, `etag()` and `user_metadata()`. Treat the ETag as an opaque
value supplied by the backend.

The S3 listing reads size and modification time from the service. PUT, GET
and HEAD currently report the client clock as the modification time. A ranged
GET reports the byte count of the response body. HEAD reports zero when the
service omits Content-Length.

`UserMetadata` stores text values under ASCII case-insensitive names.
`insert("Owner", "first")` and `insert("OWNER", "second")` address the same
entry. Use `get(&name)` for lookup or `as_map()` for read-only iteration.
The S3 adapter adds the `x-amz-meta-` prefix on upload.

| Request | Construction and constraints |
|---|---|
| PUT | `put_options_default()` selects `application/octet-stream`. Set `content_type`, `user_metadata`, `if_none_match` for create-only writes, or `if_match_etag` for a conditional overwrite. |
| GET | `get_options_default()` requests the whole object. `with_range(start, end_inclusive)` accepts `0 <= start <= end_inclusive` and returns a `Result`. Read the range with `byte_range()` and set `if_none_match` for an ETag condition. |
| LIST | `ListOptions.new(max_keys)` accepts 1 through 1000. The optional fields are `prefix`, `delimiter` and `continuation_token`. `max_keys()` reads back the limit. |
| Presign | `PresignOptions.new(method, expires_seconds)` accepts 1 through 604800 seconds. The methods are `Get`, `Put`, `Head` and `Delete`. `presign_options_get(seconds)` returns the same checked result for GET. Query overrides go in `extra_query`. |

`ListPage.objects` contains object metadata and `ListPage.common_prefixes`
contains the groups selected by a delimiter. Pass the opaque `next_token`
back on the following call. `None` ends the listing.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Storage errors

`StorageError.InvalidOptions` carries the reason an invalid range, page size
or expiry was rejected. A negative object length from an adapter produces
`StorageError.Backend`. The other cases are `NotFound`, `AccessDenied`,
`Network`, `InvalidKey`, `TooLarge { size, limit }`, `Conflict` and
`ChecksumMismatch { expected, computed }`. S3 maps HTTP 409 and 412 on
a conditional PUT to `Conflict`.

## ObjectStore protocol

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

`put` buffers a `List<Byte>` in a single request. `delete` is idempotent on
S3. `head_bucket` issues a bucket-level readiness request. `presign` computes
a time-limited URL locally using SHA-256 and HMAC-SHA-256.

Build an S3 client with `s3_config(endpoint, region, bucket, credentials)`
and `s3_client(config, http)`. The default puts the bucket in the hostname.
Use `config.with_path_style(true)` to put the bucket in the path for a
gateway. Object keys are raw text. The client encodes their UTF-8 bytes,
preserves slashes, and uses the resulting path and authority for both the
URL and its signature. A literal percent sign in a key is encoded as
`%25`. Transport settings belong to the supplied `HttpClient`.

For custom requests, `core.storage.s3.signing.sign_request` returns
`SignedHeaders`. Use `as_map()` to inspect them or `apply_to(&mut headers)`
to attach them. Supply a lowercase `host` header and a UTC timestamp in
`YYYYMMDDTHHMMSSZ` form. `AwsCredentials.new(id, secret)` constructs the
credentials. `with_session_token(token)` adds an STS token to the signing
inputs. Header and query signatures are checked against the published S3
examples. [Header example](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
and [query example](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Status

| File | Status | Notes |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — checked public construction, metadata lookup, pagination and invalid inputs. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — header and presigned GET vectors, session-signed binary PUT and invalid signing inputs; inventory status is `unverified`. |

## Adapter contract for new backends

1. Add `core/storage/<backend>/` with `mod.vr`.
2. Implement `ObjectStore` for `<Backend>Adapter`.
3. Map backend-native errors → `StorageError` variants. Use
   `StorageError.Backend(msg)` for unmappable cases — never
   silently swallow.
4. Surface continuation-based pagination via `ListPage.next_token`;
   one full backend list-call per `list()` invocation. NEVER
   server-side-buffer the full key set.
5. Add a regression test under `core-tests/storage/<backend>/`
   exercising the full protocol surface against a backend stub
   that returns both successful responses and service errors.
