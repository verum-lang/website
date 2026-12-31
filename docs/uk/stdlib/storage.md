---
sidebar_position: 27
title: storage
description: "Незалежна від бекенду підсистема об'єктного сховища — протокол ObjectStore, метадані та параметри запитів, таксономія StorageError, потокобезпечний адаптер MemoryObjectStore і S3-сумісний клієнт SigV4."
status: partial
status_detail: "Типи протоколу ObjectStore, адаптер у пам'яті MemoryObjectStore, поведінка клієнта S3 та вектори підписання SigV4 покриті в інтерпретаторі у core-tests/storage/{types,memory,s3/client,s3/signing}; жива інтеграція з віддаленим S3 та паритет нативного AOT залишаються у відстеженні."
locale: "uk"
canonicalId: "stdlib/storage"
canonicalSha256: "d695cbe94ab9beff"
slug: "/uk/docs/stdlib/storage"
---

# `core.storage` — Об’єктне сховище {#core-storage-object-storage}

`core.storage` надає незалежний від бекенду інтерфейс об’єктного сховища на рівні **Кільця 5 (domain)**, що охоплює одноразові операції `put`, `get`, `head`, `delete`, пагінований через токен продовження `list`, перевірку готовності бакета `head_bucket` та локальний обмежений за часом `presign`.

Прикладний код програмується відносно протоколу `ObjectStore` й обирає конкретний адаптер під час конструювання — або безмережевий потокобезпечний `MemoryObjectStore` (`core.storage.memory`, реекспортований із кореня), або `S3Client<C>` у `core.storage.s3` для AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2 та інших S3-сумісних шлюзів.

Підключайте типи протоколу, конструктори параметрів і `MemoryObjectStore` із кореня (`mount core.storage.{ObjectStore, MemoryObjectStore, StorageError, ObjectMetadata, UserMetadata, PutOptions, GetOptions, ListOptions, ListPage, PresignOptions, PresignMethod, put_options_default, get_options_default, presign_options_get};`), а клієнт S3 і примітиви підписання — з `core.storage.s3` або `core.storage.s3.signing`.

## Швидкий старт {#quick-start}

### Чисті параметри об'єктів і конструктор конфігурації S3 (виконується без бакета) {#pure-storage-options}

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

### Завантаження, вивантаження та попереднє підписання з `S3Client` {#s3-client-upload}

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

    // 1. Перевірити досяжність бакета та облікові дані під час запуску.
    store.head_bucket().await?;

    // 2. Завантажити з передумовою лише створення та нечутливими до регістру метаданими користувача.
    let mut put_opts: PutOptions = put_options_default();
    put_opts.content_type = "text/plain";
    put_opts.if_none_match = true;
    put_opts.user_metadata.insert("Owner", "release-bot");

    let payload: List<Byte> = "hello object store".as_bytes().to_list();
    let meta = store.put(&"releases/v1/notes.txt", &payload, &put_opts).await?;
    assert_eq(meta.content_length(), payload.len());

    // 3. Діапазонне завантаження (включні байтові зсуви).
    let get_opts: GetOptions = get_options_default().with_range(0, 4)?;
    let (_, slice) = store.get(&"releases/v1/notes.txt", &get_opts).await?;
    assert_eq(slice.len(), 5);

    // 4. Синхронний локальний попередньо підписаний URL GET SigV4 (дійсний 15 хвилин).
    let presign_opts = presign_options_get(900)?;
    store.presign(&"releases/v1/notes.txt", &presign_opts)
}
```

### Пагінація через `list()` {#paginating-list}

Обійдіть кожну сторінку під префіксом, передаючи `page.next_token` назад у `ListOptions.continuation_token`, доки не отримаєте `Maybe.None`:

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

## Вибір API об'єктного сховища {#choosing-an-object-storage-api}

| Потреба | API | Примітки |
| --- | --- | --- |
| Незалежна від бекенду прикладна логіка над бінарними об'єктами та префіксами | Протокол `ObjectStore` (`put`, `get`, `head`, `delete`, `list`, `head_bucket`, `presign`) | Відокремлює бізнес-код від будь-якого конкретного хмарного чи тестового адаптера |
| Швидкі детерміновані модульні та інтеграційні тести без мережевого введення-виведення | `MemoryObjectStore` (`core.storage`) | Потокобезпечний адаптер у пам'яті, що реалізує повну поверхню `ObjectStore` |
| Бакети AWS S3, MinIO, Cloudflare R2, Backblaze B2 або Wasabi | `S3Client<C>` (`core.storage.s3.{s3_config, s3_client}`) | HTTP і підписання SigV4 повністю на Verum; підтримує кінцеві точки path-style та virtual-host |
| Прямі обмежені за часом завантаження або вивантаження з браузера чи клієнта без проксування | `store.presign(&key, &presign_options_get(ttl))` | Синхронна локальна генерація URL із підписом SigV4 та явними межами TTL |
| Локальні файли POSIX/Windows або структуровані реляційні таблиці | [`core.io`](/uk/docs/stdlib/io) / [`core.database`](/uk/docs/stdlib/database) | Надавайте перевагу файловому введенню-виведенню для локальних дисків і Spindle для транзакційних даних SQL |

## Структура модулів {#module-layout}

| Модуль | Експорти |
| --- | --- |
| `core.storage` | Кореневі реекспорти `ObjectStore`, `MemoryObjectStore`, `StorageError`, `ObjectMetadata`, `UserMetadata`, параметрів, `ListPage` і типових конструкторів. |
| `core.storage.types` | Визначення протоколу, носії метаданих, валідовані будівники параметрів та `StorageError`. |
| `core.storage.memory` | `MemoryObjectStore` — потокобезпечний (`Mutex`, `Send`, `Sync`), безмережевий адаптер `ObjectStore`. |
| `core.storage.s3` | Реекспортує `S3Config`, `S3Client`, `s3_config`, `s3_client`, `sign_request`, `sigv4_presign` і `AwsCredentials`. |
| `core.storage.s3.client` | `S3Config`, `S3Client<C: HttpClient>`, `s3_config`, `s3_client` та реалізація `ObjectStore`. |
| `core.storage.s3.signing` | `SignedHeaders`, `sign_request`, `presign` і реекспортований `AwsCredentials` (із `core.security.aws_credentials`). |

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

:::note{title="presign є синхронним"}
Шість методів `ObjectStore` виконують мережеве введення-виведення та є `async fn`, тоді як `presign` — це **синхронна** функція `fn`: вона обчислює обмежений за часом підписаний URL локально за допомогою SHA-256 і HMAC-SHA-256 без жодного мережевого обміну.
:::

- `put` завантажує буферизований `List<Byte>` за один запит.
- `delete` ідемпотентний і завершується успіхом, навіть якщо ключа не існує.
- `head_bucket` перевіряє існування бакета й облікові дані (підходить для перевірок готовності під час запуску).

## Метадані та параметри запитів {#metadata-and-request-options}

### `UserMetadata` і `ObjectMetadata` {#usermetadata-and-objectmetadata}

`UserMetadata` виводить `Eq` і `Debug` (плюс ручний `Clone`) і нормалізує ключі метаданих із пошуком у нижньому регістрі ASCII: `insert("Owner", "a")` із наступним `insert("OWNER", "b")` оновлює той самий запис.

| Тип / Метод | Сигнатура | Опис |
| --- | --- | --- |
| `UserMetadata.new` | `fn new() -> UserMetadata` | Створити порожню нечутливу до регістру карту метаданих. |
| `UserMetadata.insert` | `fn insert(&mut self, name: Text, value: Text)` | Зберегти `value` за ключем `name.to_ascii_lowercase()`. |
| `UserMetadata.get` | `fn get(&self, name: &Text) -> Maybe<Text>` | Пошук без урахування регістру. |
| `UserMetadata.as_map` | `fn as_map(&self) -> &Map<Text, Text>` | Запозичити нормалізовану карту ключ-значення. |
| `ObjectMetadata.new` | `fn new(key: Text, content_length: Int, content_type: Text, etag: Text, last_modified: Maybe<Rfc3339Time>, user_metadata: UserMetadata) -> Result<ObjectMetadata, StorageError>` | Перевірити `content_length >= 0` (відхиляє від’ємні значення помилкою `StorageError.Backend`). |
| Аксесори `ObjectMetadata` | `key() -> &Text`, `content_length() -> Int`, `content_type() -> &Text`, `etag() -> &Text`, `last_modified() -> Maybe<Rfc3339Time>`, `user_metadata() -> &UserMetadata` | Запозичують або читають збережені поля метаданих (`@derive(Eq, Clone, Debug)`). `last_modified()` повертає `Maybe.None`, коли відповідь сервісу не містить позначки часу модифікації (наприклад, при `put`, що працює лише на запис). Трактуйте `etag` як непрозорий токен бекенду. |

### Типи параметрів і пагінація {#option-types-and-pagination}

| Тип | Конструктор / Методи | Поля та обмеження |
| --- | --- | --- |
| `PutOptions` | `put_options_default()` | Публічні `content_type` (типово `"application/octet-stream"`), `user_metadata`, `if_none_match: Bool` (лише створення `If-None-Match: *`), `if_match_etag: Maybe<Text>` (перезапис з оптимістичною конкурентністю). |
| `GetOptions` | `get_options_default()`, `with_range(mut self, start: Int, end_inclusive: Int) -> Result<GetOptions, StorageError>`, `byte_range(&self) -> Maybe<(Int, Int)>` | Приватне `range` (вимагає `0 <= start <= end_inclusive`, інакше `InvalidOptions`); публічне `if_none_match: Maybe<Text>`. |
| `ListOptions` | `ListOptions.new(max_keys: Int) -> Result<ListOptions, StorageError>`, `max_keys(&self) -> Int` | Публічні `prefix: Maybe<Text>`, `delimiter: Maybe<Text>`, `continuation_token: Maybe<Text>`; приватне `max_keys: Int { >= 1, <= 1000 }` (поза діапазоном повертає `InvalidOptions`). |
| `ListPage` | *(літерал запису)* | Публічні `objects: List<ObjectMetadata>`, `common_prefixes: List<Text>`, `next_token: Maybe<Text>` (`Maybe.None`, коли перелік вичерпано). |
| `PresignMethod` | `Get`, `Put`, `Head`, `Delete` | `@derive(Eq, Clone, Debug)`. |
| `PresignOptions` | `PresignOptions.new(method: PresignMethod, expires_seconds: Int) -> Result<PresignOptions, StorageError>`, `presign_options_get(expires_seconds: Int)`, `expires_seconds(&self) -> Int` | Публічні `method: PresignMethod`, `extra_query: Map<Text, Text>`; приватне `expires_seconds: Int { >= 1, <= 604800 }` (від 1 секунди до 7 днів). |

Пагінація передає `previous.next_token` безпосередньо до наступних `ListOptions`:

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Result.Ok(options)
}
```

## Таксономія помилок {#error-taxonomy}

`StorageError` реалізує `Display`, `Debug`, `Clone`, `PartialEq` та `Eq` (структурна рівність для всіх варіантів і корисних навантажень):

| Варіант | Корисне навантаження | Значення |
| --- | --- | --- |
| `NotFound` | `(Text)` | Об’єкт або бакет не існує (S3 HTTP 404 для `get`, `head`, `head_bucket`). |
| `AccessDenied` | `(Text)` | Помилка авторизації або облікових даних (S3 HTTP 403 для `put`, `head_bucket`). |
| `Network` | `(Text)` | Збій транспорту або `HttpClient`. |
| `InvalidKey` | `(Text)` | Ключ порушує обмеження іменування бекенду. |
| `InvalidOptions` | `(Text)` | Невалідний байтовий діапазон, `max_keys`, `expires_seconds`, URL кінцевої точки чи назва бакета. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Корисне навантаження перевищує ліміт одного запиту бекенду. |
| `Conflict` | `(Text)` | Передумова не виконана (S3 HTTP 409 або 412 для умовного `put`). |
| `ChecksumMismatch` | `{ public expected: Text, public computed: Text }` | Розбіжність дайджесту цілісності. |
| `Backend` | `(Text)` | Невідображена помилка HTTP, збій підписання, від’ємна довжина або некоректна відповідь XML. |

## Адаптер у пам’яті (`core.storage.memory`) {#in-memory-adapter-core-storage-memory}

`MemoryObjectStore` надає потокобезпечний (`Mutex`, `Send`, `Sync`), безмережевий адаптер `ObjectStore` для внутрішньопроцесного зберігання, локальної розробки та детермінованого автономного тестування узагальненого коду `S: ObjectStore`.

- **Передумови та ETag:** `put` відхиляє порожні ключі з `StorageError.InvalidKey`, забезпечує `if_none_match` (лише створення) і `if_match_etag` (оптимістична конкурентність) із помилкою `StorageError.Conflict`, обчислює детерміновані шістнадцяткові SHA-256 ETag, записує UTC-позначки часу `Rfc3339Time` у `last_modified` та зберігає нечутливі до регістру `UserMetadata`.
- **Діапазони та умовний GET:** `get` перевіряє умовний `if_none_match` (`Conflict`, коли ETag збігається) та включні байтові діапазони RFC 7233 (`with_range(start, end_inclusive)`), повідомляючи повну довжину об’єкта в `ObjectMetadata.content_length()`.
- **Пагінація та ієрархія:** `list` повертає ключі в лексикографічному порядку, підтримує `prefix`, згортає ієрархічні префікси за `delimiter` у дедуплікований список `common_prefixes` та розбиває видачу на сторінки через `max_keys` і `continuation_token` / `next_token`.
- **Попереднє підписання та життєвий цикл:** `presign` синхронно видає `memory://<bucket>/<key>?method=<METHOD>&expires=<sec>` (плюс відсортовані параметри `extra_query`). Допоміжні методи включають `MemoryObjectStore.new()` (`Default`), `MemoryObjectStore.with_bucket(name)`, `bucket(&self)`, `len(&self)`, `is_empty(&self)`, `total_bytes(&self)`, `clear(&self)` і `Debug`.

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

## S3-сумісний адаптер і SigV4 (`core.storage.s3`) {#s3-compatible-adapter-and-sigv4-core-storage-s3}

### `S3Config`, `S3Client` та `AwsCredentials` {#s3config-s3client-and-awscredentials}

| Елемент | Сигнатура | Опис |
| --- | --- | --- |
| `AwsCredentials.new` | `fn new(access_key_id: Text, secret_access_key: Text) -> AwsCredentials` | Довгострокові облікові дані IAM (`Debug` рендерить `"AwsCredentials([redacted])"`). |
| `AwsCredentials.with_session_token` | `fn with_session_token(mut self, t: Text) -> AwsCredentials` | Прикріпити токен сесії STS / IRSA / IMDSv2 (`x-amz-security-token`). |
| `AwsCredentials.access_key_id` | `fn access_key_id(&self) -> &Text` | Запозичити ідентифікатор ключа доступу. |
| `s3_config` | `fn s3_config(endpoint: Text, region: Text, bucket: Text, creds: AwsCredentials) -> S3Config` | Створити конфігурацію S3 із типовою адресацією на основі віртуального хоста (`<bucket>.<authority>`). |
| `S3Config.with_path_style` | `fn with_path_style(mut self, enabled: Bool) -> S3Config` | Увімкнути адресацію на основі шляху (`<endpoint>/<bucket>/<key>`) для MinIO або шлюзів S3. |
| `s3_client` | `fn s3_client<C: HttpClient>(config: S3Config, http: C) -> S3Client<C>` | Сконструювати адаптер `ObjectStore` поверх `http`. |

Ключі об’єктів передаються як сирий текст: `S3Client` один раз виконує відсоткове кодування байтів UTF-8, зберігає роздільники `/`, кодує літеральний `%` як `%25` і застосовує точно той самий authority і канонічний шлях як до вихідного URL запиту, так і до підпису SigV4. Під час завантаження записи `UserMetadata` надсилаються з префіксом заголовка `x-amz-meta-`; під час `get` і `head` префікси заголовків відповіді `x-amz-meta-*` знімаються й відновлюються в `ObjectMetadata.user_metadata()`.

Метадані відповіді зберігають авторитетні значення сервісу: заголовки `Last-Modified` суворо розбираються як позначки часу RFC 9110/7231 IMF-fixdate (відхиляючи невалідні дати помилкою `StorageError.Backend` і повертаючи `Maybe.None` за відсутності заголовка — як-от у відповідях на `put` лише для запису — без вигадування локального годинникового часу). `head` вимагає валідного заголовка `Content-Length`, тож відсутня довжина відрізняється від об’єкта нульового розміру, а діапазонні відповіді `get` зі статусом `206 Partial Content` розбирають `Content-Range`, щоб повідомляти повну довжину об’єкта, а не довжину зрізу.

### Низькорівневе підписання AWS Signature V4 (`core.storage.s3.signing`) {#low-level-aws-signature-v4-signing-core-storage-s3-signing}

Для власних REST-запитів AWS поза `ObjectStore` викликайте помічники SigV4 напряму (перевірено за тестовими векторами AWS [автентифікації в заголовку](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html) та [автентифікації в рядку запиту](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-query-string-auth.html)):

| Елемент | Сигнатура | Примітки |
| --- | --- | --- |
| `sign_request` | `fn sign_request(method: &Text, url_path: &Text, query_pairs: &List<(Text, Text)>, req_headers: &Map<Text, Text>, body: &List<Byte>, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text) -> Result<SignedHeaders, Text>` | Вимагає запису `"host"` у нижньому регістрі в `req_headers` і позначки часу UTC `YYYYMMDDTHHMMSSZ`. Формує `authorization`, `x-amz-date`, `x-amz-content-sha256` та опційний `x-amz-security-token`. |
| `SignedHeaders.as_map` / `apply_to` | `fn as_map(&self) -> &Map<Text, Text>`, `fn apply_to(&self, target: &mut Map<Text, Text>)` | Інспектує або об’єднує підписані заголовки з вихідною картою заголовків. |
| `presign` *(реекспортується як `sigv4_presign` у `core.storage.s3`)* | `fn presign(method: &Text, url_path: &Text, base_query_pairs: &List<(Text, Text)>, host: &Text, creds: &AwsCredentials, region: &Text, service: &Text, now_iso8601_basic: &Text, expires_seconds: Int) -> Result<List<(Text, Text)>, Text>` | Обчислює параметри запиту SigV4 (`UNSIGNED-PAYLOAD`, підписання `host`), дійсні впродовж `1..=604800` секунд. |

## Поточні обмеження {#current-limitations}

- **Одноразовий `put`:** `S3Client.put` буферизує весь `List<Byte>` в одному HTTP `PUT`; багаточастинне завантаження не реалізовано.

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `types.vr` | **partial** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — `StorageError`, `PresignMethod`, `ObjectMetadata` і валідація параметрів покриті в інтерпретаторі. |
| `memory.vr` | **partial** | [core-tests/storage/memory](https://github.com/verum-lang/verum/tree/main/core-tests/storage/memory) — потокобезпечний адаптер `ObjectStore` у пам’яті покритий в інтерпретаторі за передумовами, SHA-256 ETag, байтовими діапазонами, пагінацією за префіксом/роздільником і попереднім підписанням. |
| `s3/signing.vr` | **partial** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — заголовок SigV4, попередньо підписаний GET, STS-сесійний PUT та вектори невалідного вводу покриті в інтерпретаторі. |
| `s3/client.vr` | **partial** | [core-tests/storage/s3/client](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/client) — цільова адресація S3, кодування ключів, підписання запитів та поведінка адаптера `ObjectStore` покриті в інтерпретаторі. |

## Контракт адаптера для нових бекендів {#adapter-contract-for-new-backends}

1. Розмістіть адаптер у `core/storage/<backend>/` із `mod.vr` і реалізуйте `ObjectStore`.
2. Відображайте нативні помилки сервісу на варіанти `StorageError`, використовуючи `StorageError.Backend(msg)` для помилок, що не відображаються, замість їх проковтування.
3. Зберігайте пагінацію на основі токена продовження через `ListPage.next_token` (один виклик списку бекенду на виклик `list()` — ніколи не буферизуйте весь бакет у пам’яті).
4. Додайте регресійний набір тестів у `core-tests/storage/<backend>/`, що перевіряє як успішні, так і помилкові відповіді проти заглушки бекенду.

## Див. також {#see-also}

- [`core.net`](/uk/docs/stdlib/net) — `HttpClient`, `Request`, `Response` та відсоткове кодування URL.
- [`core.security`](/uk/docs/stdlib/security) — `AwsCredentials` та криптографічні примітиви.
- [`core.time`](/uk/docs/stdlib/time) — розбір `Rfc3339Time` і базове форматування ISO 8601.
- [`core.cache`](/uk/docs/stdlib/cache) — протокол кешування, що поділяє ту саму дисципліну адаптерів.
- [`core.search`](/uk/docs/stdlib/search) — протокол пошуку, що поділяє ту саму дисципліну адаптерів.
