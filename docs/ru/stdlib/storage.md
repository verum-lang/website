---
sidebar_position: 27
title: storage
description: "Абстрактная подсистема объектного хранилища — протокол ObjectStore и конкретные адаптеры (на сегодня S3-совместимые; в будущем GCS / Azure Blob / локальная файловая система)."
status: regression-only
locale: "ru"
canonicalId: "stdlib/storage"
canonicalSha256: "df5a54e15d4a0047"
slug: "/ru/docs/stdlib/storage"
---

# `core.storage` — абстрактная подсистема объектного хранилища {#core-storage-abstract-object-storage-subsystem}

`core.storage` предоставляет не зависящий от бэкенда интерфейс объектного хранилища
(в стиле S3: get / put / head / delete / list / presign). Потребители работают
через протокол `ObjectStore` и выбирают конкретный адаптер во время конструирования.

Та же композиционная дисциплина, что и в `core.cache` и `core.search`:
задачи уровня протокола (метаданные объектов, ошибки, параметры) находятся в
`types.vr`; адаптеры делегируют работу коду конкретного движка (`core.storage.s3`
для любого S3-совместимого бэкенда: AWS S3, MinIO, Cloudflare R2, Wasabi, Backblaze B2;
будущие адаптеры для GCS, Azure Blob, локальной файловой системы).

## Структура {#layout}

| Файл | Содержимое |
|---|---|
| `mod.vr` | реэкспорты |
| `types.vr` | протокол `ObjectStore` + модель метаданных / ошибок / параметров |
| `s3/` | S3-совместимый адаптер (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Метаданные объектов и параметры запросов {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
возвращает `Result<ObjectMetadata, StorageError>`. Бэкенд передаёт неотрицательное
количество байтов и время модификации `Rfc3339Time`. Вызывающий код читает их с помощью
`content_length()` и `last_modified()`. Остальные методы доступа — `key()`,
`content_type()`, `etag()` и `user_metadata()`. Рассматривайте ETag как непрозрачное
значение, предоставляемое бэкендом.

Листинг S3 считывает размер и время модификации от сервиса. PUT, GET и HEAD в настоящее
время сообщают клиентские часы в качестве времени модификации. Диапазонный GET
возвращает количество байтов тела ответа. HEAD возвращает ноль, когда сервис опускает
Content-Length.

`UserMetadata` хранит текстовые значения под именами без учёта регистра ASCII.
`insert("Owner", "first")` и `insert("OWNER", "second")` обращаются к одной и той же
записи. Используйте `get(&name)` для поиска или `as_map()` для обхода только для чтения.
Адаптер S3 добавляет префикс `x-amz-meta-` при загрузке.

| Запрос | Конструирование и ограничения |
|---|---|
| PUT | `put_options_default()` выбирает `application/octet-stream`. Задайте `content_type`, `user_metadata`, `if_none_match` для записи только при создании или `if_match_etag` для условной перезаписи. |
| GET | `get_options_default()` запрашивает объект целиком. `with_range(start, end_inclusive)` принимает `0 <= start <= end_inclusive` и возвращает `Result`. Прочитайте диапазон через `byte_range()` и задайте `if_none_match` для условия по ETag. |
| LIST | `ListOptions.new(max_keys)` принимает значения от 1 до 1000. Необязательные поля: `prefix`, `delimiter` и `continuation_token`. `max_keys()` возвращает заданный предел. |
| Presign | `PresignOptions.new(method, expires_seconds)` принимает от 1 до 604800 секунд. Методы: `Get`, `Put`, `Head` и `Delete`. `presign_options_get(seconds)` возвращает такой же проверенный результат для GET. Переопределения query-параметров задаются в `extra_query`. |

`ListPage.objects` содержит метаданные объектов, а `ListPage.common_prefixes` — группы,
выделенные разделителем. Передайте непрозрачный `next_token` обратно при следующем вызове.
`None` завершает листинг.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Ошибки хранилища {#storage-errors}

`StorageError.InvalidOptions` содержит причину отклонения недопустимого диапазона,
размера страницы или срока действия. Отрицательная длина объекта от адаптера порождает
`StorageError.Backend`. Остальные варианты: `NotFound`, `AccessDenied`, `Network`,
`InvalidKey`, `TooLarge { size, limit }`, `Conflict` и
`ChecksumMismatch { expected, computed }`. S3 сопоставляет HTTP 409 и 412 при условном
PUT с `Conflict`.

## Протокол ObjectStore {#objectstore-protocol}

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

`put` буферизует `List<Byte>` в одном запросе. `delete` идемпотентен в S3.
`head_bucket` выполняет запрос проверки готовности на уровне бакета. `presign` вычисляет
URL с ограниченным сроком действия локально с помощью SHA-256 и HMAC-SHA-256.

Создавайте клиент S3 с помощью `s3_config(endpoint, region, bucket, credentials)` и
`s3_client(config, http)`. По умолчанию бакет помещается в имя хоста. Используйте
`config.with_path_style(true)`, чтобы поместить бакет в путь для шлюза. Ключи объектов —
это сырой текст. Клиент кодирует их байты UTF-8, сохраняет косые черты и использует
полученные путь и authority как для URL, так и для его подписи. Буквальный знак процента
в ключе кодируется как `%25`. Параметры транспорта принадлежат переданному `HttpClient`.

Для пользовательских запросов `core.storage.s3.signing.sign_request` возвращает
`SignedHeaders`. Используйте `as_map()` для их просмотра или `apply_to(&mut headers)`
для их добавления. Передайте заголовок `host` в нижнем регистре и метку времени UTC в
формате `YYYYMMDDTHHMMSSZ`. `AwsCredentials.new(id, secret)` конструирует учётные данные.
`with_session_token(token)` добавляет токен STS к входным данным подписи. Подписи
заголовков и query-параметров сверены с опубликованными примерами S3:
[пример с заголовками](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
и [пример со строкой запроса](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Статус {#status}

| Файл | Статус | Примечания |
|---|---|---|
| `types.vr` | **regression-only** | [core-tests/storage/types](https://github.com/verum-lang/verum/tree/main/core-tests/storage/types) — проверены публичное конструирование, поиск метаданных, пагинация и недопустимые входные данные. |
| `s3/signing.vr` | **unverified** | [core-tests/storage/s3/signing](https://github.com/verum-lang/verum/tree/main/core-tests/storage/s3/signing) — векторы заголовков и предподписанного GET, бинарный PUT с сессионной подписью и недопустимые входные данные подписи; статус в реестре — `unverified`. |

## Контракт адаптера для новых бэкендов {#adapter-contract-for-new-backends}

1. Добавьте `core/storage/<backend>/` с файлом `mod.vr`.
2. Реализуйте `ObjectStore` для `<Backend>Adapter`.
3. Преобразуйте нативные ошибки бэкенда в варианты `StorageError`. Используйте
   `StorageError.Backend(msg)` для несопоставимых случаев — никогда не подавляйте
   ошибки молча.
4. Предоставьте пагинацию на основе продолжений (continuation) через `ListPage.next_token`;
   один полный вызов списка бэкенда на каждый вызов `list()`. НИКОГДА не буферизуйте
   полный набор ключей на стороне сервера.
5. Добавьте регрессионный тест в `core-tests/storage/<backend>/`, проверяющий всю
   поверхность протокола на заглушке бэкенда, возвращающей как успешные ответы,
   так и ошибки сервиса.
