---
sidebar_position: 27
title: storage
description: "Не зависящая от бэкенда подсистема объектного хранилища — протокол ObjectStore, метаданные и параметры запросов, таксономия StorageError и S3-совместимый клиент с подписью SigV4."
status: regression-only
status_detail: "Набор core-tests/storage/types имеет регрессионное покрытие в интерпретаторе для StorageError и PresignMethod; наборы S3-клиента и подписания SigV4 остаются непроверенными в INVENTORY.md."
locale: "ru"
canonicalId: "stdlib/storage"
canonicalSha256: "f7cc599ca2e99d9c"
slug: "/ru/docs/stdlib/storage"
---

# `core.storage` — объектное хранилище {#core-storage-object-storage}

`core.storage` предоставляет не зависящий от бэкенда интерфейс объектного
хранилища на уровне **Ring 5 (domain)**, охватывающий однократные операции
`put`, `get`, `head`, `delete`, постраничный `list` с токенами продолжения,
проверку готовности бакета `head_bucket` и локальное подписание URL с
ограниченным сроком действия `presign`.

Прикладной код работает с протоколом `ObjectStore` и выбирает конкретный
адаптер — в настоящее время `S3Client<C>` в `core.storage.s3` для AWS S3,
MinIO, Cloudflare R2, Wasabi, Backblaze B2 и других S3-совместимых шлюзов —
во время конструирования.

Монтируйте типы протокола и конструкторы параметров из корня
(`mount core.storage.{ObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`),
а примитивы S3-клиента и подписания — из `core.storage.s3` или
`core.storage.s3.signing`.

## Быстрый старт {#quick-start}

### Чистые параметры объектов и строитель конфигурации S3 (выполняется без бакета) {#pure-storage-options}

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

### Загрузка, скачивание и предподписание с помощью `S3Client` {#s3-client-upload}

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

    // 1. Проверка доступности бакета и учётных данных при старте.
    store.head_bucket().await?;

    // 2. Загрузка с предусловием создания и регистронезависимыми метаданными.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Диапазонное скачивание (включённые байтовые смещения).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. Синхронный локальный предподписанный GET URL SigV4 (действует 15 минут).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Постраничный обход с `list()` {#paginating-list}

Обойдите все страницы под префиксом, передавая `page.next_token` обратно в `ListOptions.continuation_token` до получения `Maybe.None`:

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

## Структура модуля {#module-layout}

| Модуль | Экспорты |
| --- | --- |
| `core.storage` | Корневые реэкспорты `ObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, параметров, `ListPage` и конструкторов по умолчанию. |
| `core.storage.types` | Определение протокола, носители метаданных, валидируемые построители параметров и `StorageError`. |
| `core.storage.s3` | Реэкспорты `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` и `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` и реализация `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` и реэкспорт `AwsCredentials` (из `core.security.aws_credentials`). |

## Протокол `ObjectStore` {#objectstore-protocol}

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

:::note{title="presign является синхронной"}
Шесть методов `ObjectStore` выполняют сетевой ввод-вывод и являются `async fn`,
тогда как `presign` — это **синхронная** `fn`: она локально вычисляет
подписанный URL с ограниченным сроком действия при помощи SHA-256 и HMAC-SHA-256
без сетевых обращений.
:::

- `put` загружает буферизованный `List<Byte>` за один запрос.
- `delete` идемпотентна и завершается успешно, даже если ключ не существует.
- `head_bucket` проверяет существование бакета и учётные данные (подходит для проверок готовности при старте).

## Метаданные и параметры запросов {#metadata-and-request-options}

### `UserMetadata` и `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` выводит `Eq` и `Debug` (плюс ручной `Clone`) и нормализует ключи
метаданных с регистронезависимым поиском в нижнем регистре ASCII: `insert("Owner", "a")`
с последующим `insert("OWNER", "b")` обновляет ту же запись.

| Тип / метод | Сигнатура | Описание |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Создаёт пустую регистронезависимую карту метаданных. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Сохраняет `value` под ключом `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Регистронезависимый поиск. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Заимствует нормализованную карту «ключ — значение». |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Проверяет `content_length >= 0` (отрицательные значения отклоняются с `StorageError.Backend`). |
| Методы доступа `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Заимствование или чтение полей метаданных (`@derive(Eq, Clone, Debug)`). `last_modified()` возвращает `Maybe.None`, если ответ сервиса не содержит временной метки изменения (например, при `put` без чтения). Рассматривайте `etag` как непрозрачный токен бэкенда. |

### Типы параметров и пагинация {#option-types-and-pagination}

| Тип | Конструктор / методы | Поля и ограничения |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Публичные `content_type` (по умолчанию `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (создание только при отсутствии `If-None-Match: *`), `if_match_etag: Maybe<Text>` (перезапись с оптимистичной конкурентностью). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Приватное `range` (требует `0 <= start <= end_inclusive`, иначе `InvalidOptions`); публичное `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Публичные `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; приватное `max_keys: Int { >= 1, <= 1000 }` (выход за диапазон возвращает `InvalidOptions`). |
| `ListPage` | *(литерал записи)* | Публичные `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None`, когда список исчерпан). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Публичные `method: PresignMethod`, `extra_query: Map<Text, Text>`; приватное `expires_seconds: Int { >= 1, <= 604800 }` (от 1 секунды до 7 дней). |

Пагинация передаёт `previous.next_token` напрямую в следующий `ListOptions`:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Таксономия ошибок {#error-taxonomy}

`StorageError` реализует `Display`, `Debug`, `PartialEq` и `Eq` (структурное равенство по вариантам и полезной нагрузке):

| Вариант | Полезная нагрузка | Значение |
| --- | --- | --- |
| `NotFound` | `(Text)` | Объект или бакет не существует (S3 HTTP 404 при `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Ошибка авторизации или учётных данных (S3 HTTP 403 при `put`, `head_bucket`). |
| `Network` | `(Text)` | Сбой транспорта или `HttpClient`. |
| `InvalidKey` | `(Text)` | Ключ нарушает ограничения именования бэкенда. |
| `InvalidOptions` | `(Text)` | Некорректный диапазон байтов, `max_keys`, `expires_seconds`, URL конечной точки или имя бакета. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Полезная нагрузка превышает предел одного запроса бэкенда. |
| `Conflict` | `(Text)` | Нарушение предусловия (S3 HTTP 409 или 412 при условном `put`). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Несовпадение дайджеста целостности. |
| `Backend` | `(Text)` | Несопоставленная ошибка HTTP, сбой подписания, отрицательная длина или некорректный ответ XML. |

## S3-совместимый адаптер и SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` и `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Элемент | Сигнатура | Описание |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Долгоживущие учётные данные IAM (`Debug` отображает `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Прикрепляет сессионный токен STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Заимствует идентификатор ключа доступа. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Создаёт конфигурацию S3 с адресацией virtual-hosted по умолчанию (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Включает адресацию path-style (`<endpoint>/<bucket>/<key>`) для MinIO или S3-шлюзов. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Конструирует адаптер `ObjectStore` поверх `http`. |

Ключи объектов передаются в виде сырого текста: `S3Client` однократно
выполняет percent-кодирование байтов UTF-8, сохраняет разделители `/`, кодирует
буквальный `%` как `%25` и применяет ровно тот же authority и канонический путь
как к исходящему URL запроса, так и к подписи SigV4. При загрузке записи
`UserMetadata` отправляются с префиксом заголовков `x-amz-meta-`; при `get` и
`head` заголовки ответа `x-amz-meta-*` очищаются от префикса и восстанавливаются
в `ObjectMetadata.user_metadata()`.

Метаданные ответа сохраняют авторитетные значения сервиса: заголовки `Last-Modified`
строго разбираются как временные метки RFC 9110/7231 IMF-fixdate (отклоняя
некорректные даты с `StorageError.Backend` и возвращая `Maybe.None` при
отсутствии заголовка — например, в ответах на `put` без чтения — без подстановки
локального системного времени). `head` требует корректный заголовок
`Content-Length`, чтобы отсутствующая длина отличалась от объекта нулевого
размера, а диапазонные ответы `get` со статусом `206 Partial Content` разбирают
`Content-Range`, чтобы сообщать полную длину объекта вместо длины фрагмента.

### Низкоуровневое подписание AWS Signature V4 (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Для пользовательских REST-запросов AWS вне `ObjectStore` вызывайте
вспомогательные функции SigV4 напрямую (проверены на тестовых векторах AWS
[аутентификации по заголовкам](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
и [аутентификации в строке запроса](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)):

| Элемент | Сигнатура | Примечания |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Требует запись `"host"` в нижнем регистре в `req_headers` и временную метку UTC `YYYYMMDDTHHMMSSZ`. Формирует `authorization`, `x-amz-date`, `x-amz-content-sha256` и необязательный `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Инспекция или перенос подписанных заголовков в карту исходящих заголовков. |
| `presign` *(реэкспортируется как `sigv4_presign` в `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Вычисляет параметры строки запроса SigV4 (`UNSIGNED-PAYLOAD`, подписывая `host`), действительные в течение `1..=604800` секунд. |

## Текущие ограничения {#current-limitations}

- **Однократный `put`:** `S3Client.put` буферизует весь `List<Byte>` в одном HTTP-запросе `PUT`; составная загрузка (multipart upload) не реализована.

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — проверяемое конструирование, регистронезависимые метаданные, пагинация, `PresignMethod` и форматирование `StorageError`. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — векторы заголовков SigV4, предподписанного GET, STS-сессии PUT и некорректных входов. |
| `s3/client.vr` | **unverified** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — адресация целей S3, кодирование ключей, подписание запросов и поведение адаптера `ObjectStore`. |

## Контракт адаптера для новых бэкендов {#adapter-contract-for-new-backends}

1. Разместите адаптер в `core/storage/<backend>/` с файлом `mod.vr` и реализуйте `ObjectStore`.
2. Отобразите нативные ошибки сервиса в варианты `StorageError`, используя `StorageError.Backend(msg)` для несопоставленных ошибок вместо их сокрытия.
3. Сохраняйте пагинацию с токеном продолжения через `ListPage.next_token` (один вызов списка бэкенда на один вызов `list()` — никогда не буферизуйте весь бакет в памяти).
4. Добавьте регрессионный набор в `core-tests/storage/<backend>/`, проверяющий как успешные ответы, так и ответы с ошибками на заглушке бэкенда.

## См. также {#see-also}

- [`core.net`](/ru/docs/stdlib/net) — `HttpClient`, `Request`, `Response` и URL percent-кодирование.
- [`core.security`](/ru/docs/stdlib/security) — `AwsCredentials` и криптографические примитивы.
- [`core.time`](/ru/docs/stdlib/time) — разбор `Rfc3339Time` и базовое форматирование ISO 8601.
- [`core.cache`](/ru/docs/stdlib/cache) — протокол кэширования, разделяющий ту же дисциплину адаптеров.
- [`core.search`](/ru/docs/stdlib/search) — протокол поиска, разделяющий ту же дисциплину адаптеров.
