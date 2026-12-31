---
sidebar_position: 27
title: "스토리지 (storage)"
description: "백엔드에 비종속적인 객체 스토리지 서브시스템 — ObjectStore 프로토콜, 메타데이터 및 요청 옵션, StorageError 분류 체계, 스레드 안전한 MemoryObjectStore 어댑터, 그리고 S3 호환 SigV4 클라이언트."
status: partial
status_detail: "ObjectStore 프로토콜 타입, MemoryObjectStore 인메모리 어댑터, S3 클라이언트 동작 및 SigV4 서명 벡터는 core-tests/storage/{types,memory,s3/client,s3/signing} 전반에서 인터프리터 커버리지를 갖추고 있습니다. 라이브 원격 S3 통합 및 네이티브 AOT 동등성은 계속 추적 중입니다."
locale: "ko"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/ko/docs/stdlib/storage"
---

# `core.storage` — 객체 스토리지 {#core-storage-object-storage}

`core.storage`는 **Ring 5 (domain)**에서 단일 요청 `put`, `get`, `head`, `delete`, 연속 토큰 기반 페이지네이션 `list`, 버킷 준비 상태 확인 `head_bucket`, 그리고 로컬 시간 제한 `presign`을 아우르는 백엔드 비종속적 객체 스토리지 인터페이스를 제공합니다.

애플리케이션 코드는 `ObjectStore` 프로토콜에 맞춰 작성하고, 생성 시점에 구체 어댑터를 선택합니다 — 네트워크가 필요 없는 스레드 안전 `MemoryObjectStore`(`core.storage.memory`, 루트에서 재내보내기) 또는 AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2 및 기타 S3 호환 게이트웨이를 지원하는 `core.storage.s3`의 `S3Client<C>` 중 하나를 선택할 수 있습니다.

프로토콜 타입, 옵션 생성자 및 `MemoryObjectStore`는 루트(`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`)에서 마운트하고, S3 클라이언트/서명 프리미티브는 `core.storage.s3` 또는 `core.storage.s3.signing`에서 마운트하십시오.

## 빠른 시작 {#quick-start}

### 순수 객체 옵션 및 S3 구성 빌더 (버킷 없이 실행 가능) {#pure-storage-options}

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

### `S3Client`로 업로드, 다운로드 및 사전 서명하기 {#s3-client-upload}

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

    // 1. 시작 시 버킷 도달 가능 여부와 자격 증명을 확인합니다.
    store.head_bucket().await?;

    // 2. 생성 전용 선행 조건 및 대소문자를 구분하지 않는 사용자 메타데이터와 함께 업로드합니다.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. 범위 지정 다운로드 (양 끝 바이트 오프셋 포함).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. 동기식 로컬 SigV4 사전 서명 GET URL (15분간 유효).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### `list()`로 페이지네이션하기 {#paginating-list}

`Maybe.None`이 될 때까지 `page.next_token`을 `ListOptions.continuation_token`에 다시 전달하여 접두사 아래의 모든 페이지를 순회합니다:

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

## 객체 스토리지 API 선택하기 {#choosing-an-object-storage-api}

| 요구 사항 | API | 비고 |
| --- | --- | --- |
| 블롭 및 접두사에 대한 백엔드 비종속 애플리케이션 로직 | `ObjectStore` 프로토콜(`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | 비즈니스 코드를 구체적인 클라우드 또는 테스트 어댑터로부터 분리 |
| 네트워크 I/O 없는 빠른 결정론적 단위 및 통합 테스트 | `MemoryObjectStore` (`core.storage`) | 전체 `ObjectStore` 표면을 구현하는 스레드 안전 인메모리 어댑터 |
| AWS S3, MinIO, Cloudflare R2, Backblaze B2 또는 Wasabi 버킷 | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | 순수 Verum HTTP + SigV4 서명; 경로 스타일 및 가상 호스트 엔드포인트 지원 |
| 프록시 없는 직접 시간 제한 브라우저 또는 클라이언트 업로드/다운로드 | `store.presign(&key, &presign_options_get(ttl))` | 명시적 TTL 경계를 갖춘 동기식 로컬 SigV4 URL 생성 |
| 로컬 POSIX/Windows 파일 또는 구조화된 관계형 테이블 | [`core.io`](/ko/docs/stdlib/io) / [`core.database`](/ko/docs/stdlib/database) | 로컬 디스크에는 파일시스템 I/O를, 트랜잭션 SQL 데이터에는 Spindle을 권장 |

## 모듈 구조 {#module-layout}

| 모듈 | 내보내기 |
| --- | --- |
| `core.storage` | `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, 옵션, `ListPage` 및 기본 생성자의 루트 재내보내기 |
| `core.storage.types` | 프로토콜 정의, 메타데이터 캐리어, 검증된 옵션 빌더 및 `StorageError` |
| `core.storage.memory` | `MemoryObjectStore` — 스레드 안전한(`Mutex`, `Send`, `Sync`) 무네트워크 `ObjectStore` 어댑터 |
| `core.storage.s3` | `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign`, `AwsCredentials` 재내보내기 |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` 및 `ObjectStore` 구현 |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` 및 재내보내진 `AwsCredentials` (`core.security.aws_credentials`에서 가져옴) |

## `ObjectStore` 프로토콜 {#objectstore-protocol}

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

:::note{title="presign은 동기 함수입니다"}
`ObjectStore`의 여섯 개 메서드는 네트워크 I/O를 수행하는 `async fn`이지만, `presign`은 **동기식** `fn`입니다. 네트워크 왕복 없이 SHA-256과 HMAC-SHA-256을 사용하여 로컬에서 시간 제한 서명 URL을 계산합니다.
:::

- `put`은 버퍼링된 `List<Byte>`를 단일 요청으로 업로드합니다.
- `delete`는 멱등적이며 키가 존재하지 않아도 성공합니다.
- `head_bucket`은 버킷 존재 여부와 자격 증명을 탐색합니다(시작 시 준비 상태 검사에 적합).

## 메타데이터 및 요청 옵션 {#metadata-and-request-options}

### `UserMetadata` 및 `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata`는 `Eq`와 `Debug`(및 수동 `Clone`)를 파생하며 ASCII 소문자 조회로 메타데이터 키를 정규화합니다. `insert("Owner", "a")` 다음에 `insert("OWNER", "b")`를 호출하면 동일한 항목이 갱신됩니다.

| 타입 / 메서드 | 시그니처 | 설명 |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | 대소문자를 구분하지 않는 빈 메타데이터 맵을 생성합니다. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | `name.to_ascii_lowercase()` 아래에 `value`를 저장합니다. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | 대소문자를 구분하지 않고 조회합니다. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | 정규화된 키-값 맵을 대여합니다. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | `content_length >= 0`을 검증합니다(음수 값은 `StorageError.Backend`로 거부). |
| `ObjectMetadata` 접근자 | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | 저장된 메타데이터 필드를 대여하거나 읽습니다(`@derive(Eq, Clone, Debug)`). `last_modified()`는 서비스 응답에 수정 타임스탬프가 없는 경우(예: 쓰기 전용 `put`) `Maybe.None`을 반환합니다. `etag`는 불투명한 백엔드 토큰으로 취급하십시오. |

### 옵션 타입 및 페이지네이션 {#option-types-and-pagination}

| 타입 | 생성자 / 메서드 | 필드 및 제약 조건 |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | 공개 `content_type` (기본값 `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (생성 전용 `If-None-Match: *`), `if_match_etag: Maybe<Text>` (낙관적 동시성 덮어쓰기). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | 비공개 `range` (`0 <= start <= end_inclusive` 필요, 아니면 `InvalidOptions`); 공개 `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | 공개 `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; 비공개 `max_keys: Int { >= 1, <= 1000 }` (범위 초과 시 `InvalidOptions` 반환). |
| `ListPage` | *(레코드 리터럴)* | 공개 `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (목록 조회가 끝나면 `Maybe.None`). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | 공개 `method: PresignMethod`, `extra_query: Map<Text, Text>`; 비공개 `expires_seconds: Int { >= 1, <= 604800 }` (1초 ~ 7일). |

페이지네이션은 `previous.next_token`을 다음 `ListOptions`로 직접 전달합니다:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## 오류 분류 체계 {#error-taxonomy}

`StorageError`는 `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`를 구현합니다(배리언트와 페이로드 전반의 구조적 동치):

| 배리언트 | 페이로드 | 의미 |
| --- | --- | --- |
| `NotFound` | `(Text)` | 객체 또는 버킷이 존재하지 않습니다 (`get`, `head`, `head_bucket`에서 S3 HTTP 404). |
| `AccessDenied` | `(Text)` | 인가 또는 자격 증명 실패 (`put`, `head_bucket`에서 S3 HTTP 403). |
| `Network` | `(Text)` | 전송 또는 `HttpClient` 실패. |
| `InvalidKey` | `(Text)` | 키가 백엔드 명명 제약을 위반합니다. |
| `InvalidOptions` | `(Text)` | 유효하지 않은 바이트 범위, `max_keys`, `expires_seconds`, 엔드포인트 URL 또는 버킷 이름. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | 페이로드가 백엔드 단일 요청 한도를 초과합니다. |
| `Conflict` | `(Text)` | 선행 조건 실패 (조건부 `put`에서 S3 HTTP 409 또는 412). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | 무결성 다이제스트 불일치. |
| `Backend` | `(Text)` | 매핑되지 않은 HTTP 오류, 서명 실패, 음수 길이 또는 잘못된 형식의 XML 응답. |

## 인메모리 어댑터 (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore`는 단일 프로세스 스토리지, 로컬 개발 및 제네릭 `S: ObjectStore` 코드의 결정론적 오프라인 테스트를 위해 스레드 안전하고(`Mutex`, `Send`, `Sync`) 네트워크가 필요 없는 `ObjectStore` 어댑터를 제공합니다.

- **선행 조건 및 ETag:** `put`은 빈 키를 `StorageError.InvalidKey`로 거부하고, `if_none_match`(생성 전용)와 `if_match_etag`(낙관적 동시성)를 `StorageError.Conflict`로 강제하며, 결정론적 SHA-256 16진수 ETag를 계산하고, UTC `Rfc3339Time` `last_modified` 타임스탬프를 기록하며, 대소문자를 구분하지 않는 `UserMetadata`를 보존합니다.
- **범위 지정 및 조건부 GET:** `get`은 조건부 `if_none_match`(ETag가 일치하면 `Conflict`) 및 RFC 7233 양 끝 포함 바이트 범위(`with_range(start, end_inclusive)`)를 적용하며, `ObjectMetadata.content_length()`에는 전체 객체 길이를 보고합니다.
- **페이지네이션 및 계층 구조:** `list`는 키를 사전순으로 반환하고, `prefix`를 지원하며, `delimiter` 아래의 계층 접두사를 중복 제거된 `common_prefixes`로 접고, `max_keys`와 `continuation_token` / `next_token`으로 페이지네이션합니다.
- **사전 서명 및 생명주기:** `presign`은 동기식으로 `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>`(및 정렬된 `extra_query` 매개변수)를 생성합니다. 편의 메서드로는 `MemoryObjectStore.new()`(`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` 및 `Debug`가 포함됩니다.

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

## S3 호환 어댑터 및 SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` 및 `AwsCredentials` {#s3config-s3client-and-awscredentials}

| 항목 | 시그니처 | 설명 |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | 장기 IAM 자격 증명 (`Debug`는 `"AwsCredentials([redacted])"` 출력). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | STS / IRSA / IMDSv2 세션 토큰(`x-amz-security-token`) 첨부. |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | 액세스 키 ID 대여. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | 가상 호스트 주소 지정(`<bucket>.<authority>`)을 기본으로 하는 S3 구성 생성. |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | MinIO 또는 S3 게이트웨이용 경로 스타일 주소 지정(`<endpoint>/<bucket>/<key>`) 활성화. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | `http` 기반의 `ObjectStore` 어댑터 생성. |

객체 키는 원시 텍스트로 전달됩니다. `S3Client`는 UTF-8 바이트를 한 번 퍼센트 인코딩하고, `/` 구분자를 보존하며, 리터럴 `%`를 `%25`로 인코딩하고, 나가는 요청 URL과 SigV4 서명 모두에 정확히 동일한 authority와 정규 경로를 적용합니다. 업로드 시 `UserMetadata` 항목은 `x-amz-meta-` 헤더 접두사와 함께 전송되며, `get` 및 `head` 시 `x-amz-meta-*` 응답 헤더는 접두사가 제거되어 `ObjectMetadata.user_metadata()`로 복원됩니다.

응답 메타데이터는 권위 있는 서비스 값을 그대로 보존합니다. `Last-Modified` 헤더는 RFC 9110/7231 IMF-fixdate 타임스탬프로 엄격하게 파싱됩니다(유효하지 않은 날짜는 `StorageError.Backend`로 거부하며, 쓰기 전용 `put` 응답처럼 헤더가 없는 경우에는 로컬 벽시계 시간을 지어내지 않고 `Maybe.None`을 반환합니다). `head`는 누락된 길이를 0바이트 객체와 구별할 수 있도록 유효한 `Content-Length` 헤더를 요구하며, 범위 지정 `206 Partial Content` `get` 응답은 슬라이스 길이가 아니라 전체 객체 길이를 보고하기 위해 `Content-Range`를 파싱합니다.

### 저수준 AWS Signature V4 서명 (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

`ObjectStore` 외부에서 사용자 정의 AWS REST 요청을 처리하려면 SigV4 도우미를 직접 호출하십시오(AWS [헤더 인증](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) 및 [쿼리 인증](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html) 테스트 벡터에 대해 검증됨):

| 항목 | 시그니처 | 비고 |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | `req_headers`에 소문자 `"host"` 항목과 UTC `YYYYMMDDTHHMMSSZ` 타임스탬프가 필요합니다. `authorization`, `x-amz-date`, `x-amz-content-sha256` 및 선택적 `x-amz-security-token`을 생성합니다. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | 나가는 헤더 맵에서 서명된 헤더를 검사하거나 병합합니다. |
| `presign` *(core.storage.s3에서 `sigv4_presign`으로 재내보내기)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | `1..=604800`초 동안 유효한 SigV4 쿼리 매개변수(`UNSIGNED-PAYLOAD`, 서명 `host`)를 계산합니다. |

## 현재 제한 사항 {#current-limitations}

- **단일 요청 `put`:** `S3Client.put`은 전체 `List<Byte>`를 단일 HTTP `PUT`으로 버퍼링합니다. 멀티파트 업로드는 구현되어 있지 않습니다.

## 상태 {#status}

| 파일 | 상태 | 비고 |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata` 및 옵션 검증이 인터프리터에서 커버됨. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — 선행 조건, SHA-256 ETag, 바이트 범위, 접두사/구분자 페이지네이션 및 사전 서명 전반에 걸쳐 스레드 안전한 인메모리 `ObjectStore` 어댑터가 인터프리터에서 커버됨. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — SigV4 헤더, 사전 서명 GET, STS 세션 PUT 및 잘못된 입력 벡터가 인터프리터에서 커버됨. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — S3 대상 주소 지정, 키 인코딩, 요청 서명 및 `ObjectStore` 어댑터 동작이 인터프리터에서 커버됨. |

## 새 백엔드용 어댑터 계약 {#adapter-contract-for-new-backends}

1. 어댑터를 `core/storage/<backend>/` 아래에 `mod.vr`과 함께 배치하고 `ObjectStore`를 구현합니다.
2. 네이티브 서비스 오류를 `StorageError` 배리언트로 매핑하고, 매핑할 수 없는 오류는 삼키지 말고 `StorageError.Backend(msg)`를 사용합니다.
3. `ListPage.next_token`을 통한 연속 토큰 기반 페이지네이션을 유지합니다(`list()` 호출당 백엔드 목록 조회 1회 — 버킷 전체를 메모리에 버퍼링하지 마십시오).
4. 백엔드 스텁을 대상으로 성공과 오류 응답을 모두 테스트하는 회귀 스위트를 `core-tests/storage/<backend>/` 아래에 추가합니다.

## 함께 보기 {#see-also}

- [`core.net`](/ko/docs/stdlib/net) — `HttpClient`, `Request`, `Response` 및 URL 퍼센트 인코딩.
- [`core.security`](/ko/docs/stdlib/security) — `AwsCredentials` 및 암호화 프리미티브.
- [`core.time`](/ko/docs/stdlib/time) — `Rfc3339Time` 파싱 및 ISO 8601 기본 포매팅.
- [`core.cache`](/ko/docs/stdlib/cache) — 동일한 어댑터 규율을 공유하는 캐시 프로토콜.
- [`core.search`](/ko/docs/stdlib/search) — 동일한 어댑터 규율을 공유하는 검색 프로토콜.
