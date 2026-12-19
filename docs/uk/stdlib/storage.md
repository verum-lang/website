---
sidebar_position: 27
title: storage
description: "Абстрактна підсистема об'єктного сховища — протокол ObjectStore + конкретні адаптери (S3-сумісні наразі; GCS / Azure Blob / локальна файлова система у майбутньому)."
status: regression-only
locale: "uk"
canonicalId: "stdlib/storage"
canonicalSha256: "fa6f7ba4655c41ed"
slug: "/uk/docs/stdlib/storage"
---

# `core.storage` — абстрактна підсистема об'єктного сховища {#core-storage-abstract-object-storage-subsystem}

`core.storage` надає незалежний від бекенда інтерфейс об'єктного сховища
(операції get / put / head / delete / list / presign у стилі S3). Споживачі
програмують проти протоколу `ObjectStore` і обирають конкретний
адаптер під час конструювання.

Та сама дисципліна композиції, що й у `core.cache` та `core.search`:
питання рівня протоколу (метадані об'єктів, помилки, параметри) розміщено у
`types.vr`; адаптери делегують до коду конкретного рушія (`core.storage.s3`
для будь-якого S3-сумісного бекенда: AWS S3, MinIO, Cloudflare R2,
Wasabi, Backblaze B2; у майбутньому — адаптери для GCS, Azure Blob,
локальної файлової системи).

## Структура файлів {#layout}

| Файл | Що всередині |
|---|---|
| `mod.vr` | повторні експорти |
| `types.vr` | протокол `ObjectStore` + модель Metadata / Error / Options |
| `s3/` | S3-сумісний адаптер (AWS sigv4, MinIO, R2, Wasabi, B2) |

## Метадані об'єкта та параметри запиту {#object-metadata-and-request-options}

`ObjectMetadata.new(key, content_length, content_type, etag, last_modified, user_metadata)`
повертає `Result<ObjectMetadata, StorageError>`. Бекенд передає кількість байтів,
рівну нулю або більшу, та час модифікації `Rfc3339Time`. Викликач читає їх через
`content_length()` та `last_modified()`. Інші методи доступу — `key()`,
`content_type()`, `etag()` та `user_metadata()`. Вважайте ETag непрозорим
значенням, яке надає бекенд.

Лістинг S3 зчитує розмір і час модифікації із сервісу. PUT, GET
і HEAD наразі повертають клієнтський годинник як час модифікації. Діапазонний
GET повертає кількість байтів тіла відповіді. HEAD повертає нуль, коли
сервіс опускає Content-Length.

`UserMetadata` зберігає текстові значення за іменами, нечутливими до регістру ASCII.
`insert("Owner", "first")` та `insert("OWNER", "second")` звертаються до того самого
запису. Використовуйте `get(&name)` для пошуку або `as_map()` для ітерації лише для читання.
Адаптер S3 додає префікс `x-amz-meta-` під час завантаження.

| Запит | Конструювання та обмеження |
|---|---|
| PUT | `put_options_default()` обирає `application/octet-stream`. Задайте `content_type`, `user_metadata`, `if_none_match` для запису лише при створенні або `if_match_etag` для умовного перезапису. |
| GET | `get_options_default()` запитує весь об'єкт. `with_range(start, end_inclusive)` приймає `0 <= start <= end_inclusive` і повертає `Result`. Читайте діапазон через `byte_range()` та задайте `if_none_match` для умови за ETag. |
| LIST | `ListOptions.new(max_keys)` приймає значення від 1 до 1000. Необов'язкові поля: `prefix`, `delimiter` та `continuation_token`. `max_keys()` повертає задане обмеження. |
| Presign | `PresignOptions.new(method, expires_seconds)` приймає від 1 до 604800 секунд. Методи: `Get`, `Put`, `Head` та `Delete`. `presign_options_get(seconds)` повертає той самий перевірений результат для GET. Перевизначення параметрів запиту задаються в `extra_query`. |

`ListPage.objects` містить метадані об'єктів, а `ListPage.common_prefixes`
містить групи, виділені розділювачем. Передавайте непрозорий `next_token`
назад у наступному виклику. `None` завершує лістинг.

```verum
mount core.storage.{ListOptions, ListPage, StorageError};

fn next_page(previous: &ListPage) -> Result<ListOptions, StorageError> {
    let mut options = ListOptions.new(1000)?;
    options.continuation_token = previous.next_token.clone();
    Ok(options)
}
```

## Помилки сховища {#storage-errors}

`StorageError.InvalidOptions` містить причину відхилення некоректного діапазону, розміру сторінки
або часу дії. Від'ємна довжина об'єкта від адаптера породжує
`StorageError.Backend`. Інші варіанти: `NotFound`, `AccessDenied`,
`Network`, `InvalidKey`, `TooLarge { size, limit }`, `Conflict` та
`ChecksumMismatch { expected, computed }`. S3 зіставляє HTTP 409 та 412 при
умовному PUT із `Conflict`.

## Протокол `ObjectStore` {#objectstore-protocol}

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

`put` буферизує `List<Byte>` в одному запиті. `delete` є ідемпотентним в
S3. `head_bucket` надсилає запит готовності рівня бакета. `presign` обчислює
обмежений за часом URL локально за допомогою SHA-256 та HMAC-SHA-256.

Створіть клієнт S3 за допомогою `s3_config(endpoint, region, bucket, credentials)`
і `s3_client(config, http)`. За замовчуванням бакет розміщується в імені хоста.
Використовуйте `config.with_path_style(true)`, щоб розмістити бакет у шляху для
шлюзу. Ключі об'єктів є сирим текстом. Клієнт кодує їхні байти UTF-8,
зберігає скісні риски й використовує отриманий шлях та authority як для
URL, так і для його підпису. Буквальний знак відсотка в ключі кодується як
`%25`. Параметри транспорту належать переданому `HttpClient`.

Для довільних запитів `core.storage.s3.signing.sign_request` повертає
`SignedHeaders`. Використовуйте `as_map()` для їх перегляду або `apply_to(&mut headers)`
для їх додавання. Передайте заголовок `host` у нижньому регістрі та часову мітку UTC у
форматі `YYYYMMDDTHHMMSSZ`. `AwsCredentials.new(id, secret)` конструює
облікові дані. `with_session_token(token)` додає токен STS до вхідних даних
підпису. Підписи заголовків і параметрів запиту перевірені за опублікованими прикладами S3:
[приклад із заголовком](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sig-v4-header-based-auth.html)
та [приклад із рядком запиту](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-query-string-auth.html).

## Статус {#status}

| Файл | Статус | Примітки |
|---|---|---|
| `types.vr` | **regression-only** | Перевірено публічне конструювання, пошук метаданих, пагінацію та некоректні вхідні дані. |
| `s3/signing.vr` | **regression-only** | Вектори заголовків і попередньо підписаних GET, бінарний PUT із сесійним підписом та некоректні вхідні дані підпису. |

## Контракт адаптера для нових бекендів {#adapter-contract-for-new-backends}

1. Додайте `core/storage/<backend>/` із `mod.vr`.
2. Реалізуйте `ObjectStore` для `<Backend>Adapter`.
3. Зіставте нативні помилки бекенда з варіантами `StorageError`. Використовуйте
   `StorageError.Backend(msg)` для випадків без відповідника — ніколи
   не приховуйте помилки мовчки.
4. Надавайте пагінацію з продовженням через `ListPage.next_token`;
   один повний виклик лістингу бекенда на одне звернення `list()`. НІКОЛИ
   не буферизуйте повний набір ключів на боці сервера.
5. Додайте регресійний тест у `core-tests/storage/<backend>/`,
   що перевіряє всю поверхню протоколу на заглушці бекенда,
   яка повертає як успішні відповіді, так і помилки сервісу.
