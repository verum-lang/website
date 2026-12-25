---
sidebar_position: 27
title: "스토리지 (storage)"
description: "추상 객체 스토리지 서브시스템 — ObjectStore 프로토콜 및 구체 어댑터(현재 S3 호환 지원, 향후 GCS / Azure Blob / 로컬 파일시스템 지원 예정)."
status: regression-only
locale: "ko"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/ko/docs/stdlib/storage"
---

# `core.storage` — 추상 객체 스토리지 서브시스템 {#core-storage-abstract-object-storage-subsystem}

`core.storage`는 백엔드에 비종속적인 객체 스토리지 인터페이스(S3 스타일의 get / put / head / delete / list / presign)를 제공합니다. 소비자는 `ObjectStore` 프로토콜을 기준으로 프로그래밍하고 생성 시점에 구체 어댑터를 선택합니다.

`core.cache` 및 `core.search`와 동일한 구성 원칙을 따릅니다. 프로토콜 수준의 관심사(객체 메타데이터, 오류, 옵션)는 `types.vr`에 위치하며, 어댑터는 엔진별 코드(모든 S3 호환 백엔드인 AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2를 위한 `core.storage.s3`; 향후 GCS, Azure Blob, 로컬 파일시스템 어댑터 추가 예정)에 위임합니다.

## 구성 {#layout}

| 파일 | 내용 |
|---|---|
| `mod.vr` | 재내보내기(re-exports) |
| `types.vr` | `ObjectStore` 프로토콜 + 메타데이터 / 오류 / 옵션 모델 |
| `s3/` | S3 호환 어댑터 (AWS sigv4, MinIO, R2, Wasabi, B2) |

## 객체 메타데이터 및 요청 옵션 {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`는 `Result<ObjectMetadata, StorageError>`를 반환합니다. 백엔드는 0 이상의 바이트 수와 `Rfc3339Time` 수정 시각을 제공합니다. 호출자는 `content_length()`와 `last_modified()`로 이를 읽습니다. 다른 접근자로는 `key()`, `content_type()`, `etag()`, `user_metadata()`가 있습니다. ETag는 백엔드가 제공하는 불투명(opaque) 값으로 취급합니다.

S3 목록 조회는 서비스로부터 크기와 수정 시각을 읽어옵니다. PUT, GET, HEAD는 현재 클라이언트 시계를 수정 시각으로 보고합니다. 범위 지정(ranged) GET은 응답 본문의 바이트 수를 보고합니다. HEAD는 서비스가 Content-Length를 생략할 때 0을 보고합니다.

`UserMetadata`는 ASCII 대소문자를 구분하지 않는 이름 아래 텍스트 값을 저장합니다. `insert("Owner", "first")`와 `insert("OWNER", "second")`는 동일한 항목을 가리킵니다. 조회에는 `get(&name)`을, 읽기 전용 순회에는 `as_map()`을 사용합니다. S3 어댑터는 업로드 시 `x-amz-meta-` 접두사를 추가합니다.

| 요청 | 생성 및 제약 조건 |
|---|---|
| PUT | `put_options_default()`는 `application/octet-stream`을 선택합니다. `content_type`, `user_metadata`, 생성 전용 쓰기를 위한 `if_none_match`, 또는 조건부 덮어쓰기를 위한 `if_match_etag`를 설정합니다. |
| GET | `get_options_default()`는 전체 객체를 요청합니다. `with_range(start, end_inclusive)`는 `0 <= start <= end_inclusive`를 허용하며 `Result`를 반환합니다. `byte_range()`로 범위를 읽고, ETag 조건을 위해 `if_none_match`를 설정합니다. |
| LIST | `ListOptions.new(max_keys)`는 1부터 1000까지 허용합니다. 선택적 필드는 `prefix`, `delimiter`, `continuation_token`입니다. `max_keys()`로 제한 값을 다시 읽습니다. |
| Presign | `PresignOptions.new(method, expires_seconds)`는 1초부터 604800초까지 허용합니다. 메서드는 `Get`, `Put`, `Head`, `Delete`입니다. `presign_options_get(seconds)`는 GET에 대해 동일한 검사된 결과를 반환합니다. 쿼리 오버라이드는 `extra_query`에 넣습니다. |

`ListPage.objects`에는 객체 메타데이터가 담기며, `ListPage.common_prefixes`에는 구분자(delimiter)로 선택된 그룹이 담깁니다. 다음 호출 시 불투명한 `next_token`을 다시 전달합니다. `None`이면 목록 조회가 종료됩니다.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## 스토리지 오류 {#storage-errors}

`StorageError.InvalidOptions`는 잘못된 범위, 페이지 크기 또는 만료 시간이 거부된 이유를 담습니다. 어댑터에서 음수 객체 길이가 반환되면 `StorageError.Backend`가 생성됩니다. 그 밖의 사례로는 `NotFound`, `AccessDenied`, `Network`, `InvalidKey`, `TooLarge { size, limit }`, `Conflict`, `ChecksumMismatch { expected, computed }`가 있습니다. S3는 조건부 PUT에서 발생한 HTTP 409 및 412를 `Conflict`로 매핑합니다.

## ObjectStore 프로토콜 {#objectstore-protocol}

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

`put`은 단일 요청에서 `List<Byte>`를 버퍼링합니다. `delete`는 S3에서 멱등(idempotent)하게 동작합니다. `head_bucket`은 버킷 수준의 준비 상태 확인 요청을 보냅니다. `presign`은 SHA-256과 HMAC-SHA-256을 사용하여 시간 제한 URL을 로컬에서 계산합니다.

`s3_config(endpoint, region, bucket, credentials)`와 `s3_client(config, http)`로 S3 클라이언트를 생성합니다. 기본값은 버킷을 호스트 이름에 넣습니다. 게이트웨이용으로 버킷을 경로에 넣으려면 `config.with_path_style(true)`를 사용합니다. 객체 키는 원시 텍스트입니다. 클라이언트는 UTF-8 바이트를 인코딩하고 슬래시를 유지하며, 결과 경로와 권한(authority)을 URL과 서명 모두에 사용합니다. 키의 리터럴 퍼센트 기호는 `%25`로 인코딩됩니다. 전송 설정은 전달된 `HttpClient`에 속합니다.

사용자 지정 요청의 경우 `core.storage.s3.signing.sign_request`가 `SignedHeaders`를 반환합니다. 이를 검사하려면 `as_map()`을, 헤더에 첨부하려면 `apply_to(&mut headers)`를 사용합니다. 소문자 `host` 헤더와 `YYYYMMDDTHHMMSSZ` 형식의 UTC 타임스탬프를 제공하십시오. `AwsCredentials.new(id, secret)`은 자격 증명을 생성합니다. `with_session_token(token)`은 서명 입력에 STS 토큰을 추가합니다. 헤더 및 쿼리 서명은 공개된 S3 예제를 기준으로 검증되었습니다. [헤더 예제](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) 및 [쿼리 예제](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html)를 참고하십시오.

## 상태 {#status}

| 파일 | 상태 | 비고 |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — 공개 생성, 메타데이터 조회, 페이지네이션 및 잘못된 입력 검증. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — 헤더 및 사전 서명(presigned) GET 벡터, 세션 서명된 바이너리 PUT 및 잘못된 서명 입력; 인벤토리 상태는 `unverified`. |

## 새 백엔드를 위한 어댑터 계약 {#adapter-contract-for-new-backends}

1. `mod.vr`과 함께 `core/storage/<backend>/`를 추가합니다.
2. `<Backend>Adapter`에 대해 `ObjectStore`를 구현합니다.
3. 백엔드 네이티브 오류를 `StorageError` 배리언트로 매핑합니다. 매핑할 수 없는 경우에는 `StorageError.Backend(msg)`를 사용하며, 절대 조용히 무시하지 마십시오.
4. `ListPage.next_token`을 통해 연속 토큰(continuation) 기반 페이지네이션을 노출합니다. `list()` 호출당 전체 백엔드 목록 조회 호출을 한 번 수행하며, 전체 키 집합을 서버 측에 버퍼링해서는 안 됩니다.
5. 정상 응답과 서비스 오류를 모두 반환하는 백엔드 스텁을 대상으로 전체 프로토콜 표면을 검증하는 회귀 테스트를 `core-tests/storage/<backend>/` 아래에 추가합니다.
