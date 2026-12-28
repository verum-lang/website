---
sidebar_position: 7
locale: "ru"
title: "Кэш (cache)"
description: "Независимая от бэкенда подсистема кэширования — протокол CacheBackend, модели CacheValue и CacheTtl, типизированные асинхронные помощники, адаптер в памяти MemoryCache с LRU/TTL и RedisCacheAdapter поверх core.redis."
status: partial
status_detail: "Набор core-tests/cache/types покрывает CacheValue, CacheTtl и CacheError, а core-tests/cache/memory проверяет MemoryCache (все восемь примитивов CacheBackend, вытеснение LRU, истечение срока действия по монотонному TTL и типизированные асинхронные помощники) в интерпретаторе; реальные сетевые обращения RedisCacheAdapter требуют внешнего сервера Redis."
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/ru/docs/stdlib/cache"
---

# `core.cache` — Абстрактная подсистема кэширования {#core-cache-abstract-cache-subsystem}

`core.cache` определяет независимый от бэкенда интерфейс кэширования, чётко разделённый между двумя уровнями Ring:

- **`core.cache` и `core.cache.types`** находятся на уровне **Ring 3 (runtime)** — они предоставляют протокол `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError` и обобщённые асинхронные вспомогательные функции без какой-либо зависимости от конкретного сетевого хранилища.
- **`core.cache.adapters`** находится на уровне **Ring 5 (domain)** — он связывает `CacheBackend` с конкретными бэкендами хранения: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (потокобезопасный кэш в памяти с LRU и монотонным TTL, также реэкспортируемый из `core.cache`) и `RedisCacheAdapter` поверх [`core.redis`](/ru/docs/stdlib/redis).

Код приложения программируется против `C: CacheBackend`, выбирая конкретный адаптер при запуске. Адаптеры никогда не реализуют заново сетевое кадрирование или пулы соединений; они делегируют работу непосредственно нижележащей подсистеме.

## Быстрый старт {#quick-start}

### Чистые помощники для значений и TTL (запускаются без сервера) {#pure-value-and-ttl-helpers}

```verum
mount core.cache.{CacheTtl, CacheValue, cache_value_kind, ttl_to_millis, ttl_to_seconds};

fn main() {
    let ttl = CacheTtl.Seconds(300);
    assert_eq(ttl_to_seconds(&ttl), Maybe.Some(300));
    assert_eq(ttl_to_millis(&ttl), Maybe.Some(300_000));

    let val = CacheValue.TextValue("active");
    let kind = cache_value_kind(&val);
    assert_eq(kind, "TextValue");
    print(f"kind={kind}, ttl_s=300\n");
}
```

### Обобщённый помощник cache-aside поверх `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, get_text, set_text,
};

async fn cached_profile<C: CacheBackend>(
    cache: &C,
    user_id: &Text,
) -> Result<Text, CacheError> {
    let key = f"profile:{user_id}";
    if let Maybe.Some(hit) = get_text(cache, &key).await? {
        return Result.Ok(hit);
    }

    // Вычислить или загрузить из основного хранилища, затем закэшировать на 5 минут.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Кэш в памяти с `MemoryCache` (запускается без сервера) {#in-memory-cache-quick-start}

```verum
mount core.cache.{
    CacheBackend, CacheTtl, CacheValue, MemoryCache,
    get_text, set_text,
};

async fn demo_memory_cache() {
    let cache = MemoryCache.with_capacity(256);
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await.unwrap();
    let state = get_text(&cache, &"session:42").await.unwrap();
    assert_eq(state, Maybe.Some("active"));

    let hits = cache.incr_by(&"session:42:hits", 1).await.unwrap();
    assert_eq(hits, 1);
    assert_eq(cache.len(), 2);
}
```

### Подключение `RedisCacheAdapter` и спуск к `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text записывает байты UTF-8; get_text декодирует и TextValue, и Bytes в UTF-8.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Атомарный инкремент счётчика через CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Заимствовать нижележащий RedisClient для команд, специфичных для Redis (например, SADD).
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Выбор паттерна кэширования {#choosing-a-caching-pattern}

| Задача | API | Примечания |
|---|---|---|
| Кэширование строк UTF-8 или JSON-нагрузок | `get_text` / `set_text` с `CacheTtl` | При чтении принимает как `TextValue`, так и `Bytes` в UTF-8 |
| Кэширование сырых бинарных блобов | `get_bytes` / `set_bytes` | Избегает накладных расходов на проверку UTF-8 |
| Атомарные счётчики ограничения частоты или обращений | `cache.incr_by(&key, delta)` | Возвращает обновлённый знаковый счётчик `Int` |
| Однократное чтение с вытеснением | `get_and_delete` | Удобно для одноразовых токенов или кэшей nonce |
| Специфичные для Redis команды (`SADD`, потоки, pub/sub) | `cache.client()` + `core.redis.commands` | Позволяет спуститься на уровень ниже без обхода управления соединениями |

## Структура модулей {#module-layout}

| Модуль | Ring | Экспорты |
| --- | --- | --- |
| `core.cache` | 3 | Корневые реэкспорты `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Протокол, определения значений/TTL/ошибок и обобщённые асинхронные вспомогательные функции. |
| `core.cache.adapters` | 5 | Реэкспортирует `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | Реализация `CacheBackend` для `MemoryCache`: потокобезопасный кэш в памяти с LRU и монотонным TTL. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter`, реализующий `CacheBackend` поверх `core.redis.RedisClient`. |

## Модель значений и TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` выводит `Eq`, `Clone` и `Debug`:

| Вариант | Полезная нагрузка | Типичное применение |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Сырая бинарная нагрузка или байты сетевого уровня, возвращаемые байтоориентированными хранилищами. |
| `TextValue` | `(Text)` | Текст UTF-8 (например, сериализованный JSON). |
| `Counter` | `(Int)` | Знаковый целочисленный счётчик в паре с атомарным `incr_by`. |
| `StringSet` | `(List<Text>)` | Тегирование или члены группы инвалидации. |

`cache_value_kind(v: &CacheValue) -> Text` возвращает `"Bytes"`, `"TextValue"`, `"Counter"` или `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` выводит `Eq` и `Debug` и реализует `Clone`. Уточнённые целочисленные полезные нагрузки отклоняют неположительные сроки действия:

| Вариант | Полезная нагрузка | Смысл |
| --- | --- | --- |
| `Persistent` | *(нет)* | Без срока действия; хранится до перезаписи или вытеснения. |
| `Seconds` | `(Int { >= 1 })` | Истекает не менее чем через 1 секунду. |
| `Millis` | `(Int { >= 1 })` | Истекает не менее чем через 1 миллисекунду. |

| Помощник | Сигнатура | Поведение |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` для `Persistent`; округляет `Millis(ms)` вверх через `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` для `Persistent`; умножает `Seconds(s)` на `1000`. |

## Таксономия ошибок {#error-taxonomy}

`CacheError` реализует `Display`, `Debug`, `Clone`, `PartialEq` и `Eq` (структурное равенство вариантов и их полезных нагрузок):

| Вариант | Поля / Полезная нагрузка | Смысл |
| --- | --- | --- |
| `NotFound` | `(Text)` | Ключ отсутствует или истёк. |
| `Network` | `(Text)` | Бэкенд недоступен или транспортный сбой. |
| `Encoding` | `(Text)` | Значение нельзя закодировать для бэкенда, или кэшированные байты не являются корректным UTF-8. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Вид сохранённого значения не совпадает с запрошенным типизированным помощником или типом ключа Redis. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Значение превысило предел размера бэкенда. |
| `InvalidKey` | `(Text)` | Ключ нарушил ограничения именования бэкенда. |
| `Backend` | `(Text)` | Общая или нераспознанная ошибка бэкенда (сбой аутентификации, некорректный ответ, цикл перенаправлений). |

## Протокол `CacheBackend` {#cachebackend-protocol}

Каждый конкретный бэкенд реализует восемь примитивов `async`:

```verum
public type CacheBackend is protocol {
    async fn get(&self, key: &Text) -> Result<Maybe<CacheValue>, CacheError>;
    async fn set(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<(), CacheError>;
    async fn set_if_absent(&self, key: &Text, value: &CacheValue, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn delete(&self, key: &Text) -> Result<Int, CacheError>;
    async fn mget(&self, keys: &List<Text>) -> Result<List<Maybe<CacheValue>>, CacheError>;
    async fn incr_by(&self, key: &Text, delta: Int) -> Result<Int, CacheError>;
    async fn expire(&self, key: &Text, ttl: &CacheTtl) -> Result<Bool, CacheError>;
    async fn ping(&self) -> Result<(), CacheError>;
};
```

| Примитив | Возврат при успехе | Семантика |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None`, если ключ отсутствует или истёк. |
| `set` | `()` | Сохраняет или перезаписывает запись с `ttl`. |
| `set_if_absent` | `Bool` | Сохраняет, только если ключ отсутствует; `true` тогда и только тогда, когда запись создана заново. |
| `delete` | `Int` | Число удалённых ключей (`0` или `1`). |
| `mget` | `List<Maybe<CacheValue>>` | По одной записи на каждый запрошенный ключ в исходном порядке. |
| `incr_by` | `Int` | Атомарно прибавляет `delta` (инициализируя отсутствующие ключи нулём); возвращает новое значение. |
| `expire` | `Bool` | Обновляет TTL (`Persistent` снимает срок действия); `false`, если ключ не существует. |
| `ping` | `()` | Проверка работоспособности бэкенда. |

## Типизированные асинхронные вспомогательные функции {#typed-async-helper-functions}

`core.cache` экспортирует пять обобщённых автономных `async`-функций поверх `CacheBackend`:

| Функция | Сигнатура | Поведение |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Принимает как `CacheValue.TextValue`, так и корректный UTF-8 `CacheValue.Bytes` (чтобы значения, записанные через `RedisCacheAdapter`, проходили круговой обмен напрямую). Возвращает `CacheError.Encoding` при некорректном UTF-8 и `CacheError.TypeMismatch` для `Counter` или `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Возвращает полезную нагрузку `CacheValue.Bytes` или `CacheError.TypeMismatch` для любого другого варианта. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Оборачивает `value` в `CacheValue.TextValue` и делегирует в `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Оборачивает `value` в `CacheValue.Bytes` и делегирует в `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Вызывает `c.get(key).await?`, а затем при наличии — `c.delete(key).await?` (две операции, а не атомарный серверный `GETDEL`). |

## Адаптер в памяти (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (также реэкспортируемый напрямую из `core.cache`) предоставляет не требующую сети потокобезопасную (`Send` + `Sync`) реализацию `CacheBackend` на основе `Mutex` с истечением срока действия по монотонным часам (`Instant`) и опциональным вытеснением LRU при ограниченной ёмкости.

| Элемент | Сигнатура | Поведение |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Создаёт неограниченный кэш в памяти (`Default` делегирует сюда). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Ограничивает число живых записей значением `max_entries` (паникует при `< 1`); сначала удаляет истёкшие записи, затем вытесняет наименее недавно использованную запись. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Удаляет истёкшие записи и возвращает текущее число живых записей. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Возвращает `Maybe.Some(cap)` при ограниченной ёмкости или `Maybe.None` при неограниченной. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Немедленно удаляет все истёкшие записи и возвращает количество очищенных. |
| `clear` | `fn clear(&self)` | Удаляет все хранимые записи. |

`MemoryCache` сохраняет точные варианты `CacheValue` (`Bytes`, `TextValue`, `Counter`, `StringSet`). Вызов `incr_by` для живой записи, не являющейся `Counter`, возвращает `CacheError.TypeMismatch { expected: "Counter", found }`, тогда как вызов `set_if_absent` для истёкшего ключа трактует его как отсутствующий и завершается успешно.

## Адаптер Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Элемент | Сигнатура | Описание |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(приватное поле `inner: RedisClient`)* | Реализация `CacheBackend`, делегирующая в `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Оборачивает уже подключённый `RedisClient`. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Подключается через `core.redis.connect_url(url).await` и оборачивает в `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Заимствует нижележащий `RedisClient` для команд вне `CacheBackend` (множества, хеши, упорядоченные множества, потоки, pub/sub, Lua-скрипты). |

### Точность значений Redis и оговорки {#redis-value-fidelity-and-caveats}

- **Кодирование значений:** `set` и `set_if_absent` сохраняют `Bytes`, `TextValue` (UTF-8) и `Counter` (десятичный текст) как строковые значения Redis. `get` и `mget` всегда возвращают `CacheValue.Bytes`; используйте `get_text` для прозрачного декодирования строк UTF-8.
- **Отклонение `StringSet`:** передача `CacheValue.StringSet` в `RedisCacheAdapter.set` или `set_if_absent` возвращает `CacheError.Encoding`. Используйте `adapter.client()` с `core.redis.commands.sadd` / `smembers` для нативных множеств Redis.
- **Неатомарный TTL в `set_if_absent`:** `RedisCacheAdapter.set_if_absent` отправляет `SET ... NX`, а при конечном `ttl` затем `PEXPIRE` (две команды Redis вместо одной атомарной `SET ... NX PX`). При обрыве соединения между командами ключ может остаться без TTL.
- **Отображение ошибок:** `RedisError.NotFound`, `Network` и `TypeMismatch { expected, found }` отображаются один к одному; `Auth`, `InvalidReply`, `RedirectLoop` и `Backend` отображаются в `CacheError.Backend`.

### Распределённый захват аренды и пакетное чтение {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` и `mget` поддерживают простой захват аренды и пакетное чтение для любого `CacheBackend`:

```verum
mount core.cache.{
    CacheBackend, CacheError, CacheTtl, CacheValue,
};

async fn try_acquire_and_inspect<C: CacheBackend>(
    cache: &C,
    owner: &Text,
) -> Result<Bool, CacheError> {
    let lock_val = CacheValue.TextValue(owner.clone());
    let acquired = cache
        .set_if_absent(&"lock:billing-sweep", &lock_val, &CacheTtl.Millis(5000))
        .await?;

    if acquired {
        let keys: List<Text> = ["job:last_run", "job:cursor"];
        let _snapshots = cache.mget(&keys).await?;
    }
    Result.Ok(acquired)
}
```

## Конкурентность и семантика памяти {#concurrency-and-memory-semantics}

- **Разделяемый доступ:** `RedisCacheAdapter` делегирует в `RedisClient`, который защищает пул простаивающих TCP-соединений с помощью `RwLock` и ограничивает число одновременных выполняющихся запросов через `Semaphore`. Все методы `CacheBackend` принимают `&self`, что допускает совместное конкурентное использование между асинхронными задачами.
- **Заимствованные входы:** ключи (`&Text`), значения (`&CacheValue`) и сроки действия (`&CacheTtl`) передаются по ссылке с проверкой CBGR, поэтому неуспешные вызовы и операции только для чтения избегают лишней передачи владения.

## Статус {#status}

| Файл | Статус | Примечания |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Только корневые реэкспорты. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — покрытие `CacheValue`, `CacheTtl`, `CacheError` и `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — покрытие в интерпретаторе всех восьми методов `CacheBackend`, вытеснения LRU, истечения TTL, типизированных асинхронных помощников, `Send`/`Sync` и `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Тонкий адаптер, делегирующий в `core.redis`. |

## Контракт адаптера для новых бэкендов {#adapter-contract-for-new-backends}

1. Добавьте `core/cache/adapters/<name>.vr` и реализуйте `CacheBackend`.
2. Делегируйте сетевой протокол, пулинг и повторные попытки нижележащему модулю хранилища, а не дублируйте транспортную логику внутри адаптера.
3. Отображайте ошибки хранилища в `CacheError` без потери имён полей `TypeMismatch` и без подавления сбоев.
4. Добавьте набор регрессионных тестов в `core-tests/cache/<name>/`, проверяющий все восемь методов протокола против заглушки бэкенда.

## См. также {#see-also}

- [`core.redis`](/ru/docs/stdlib/redis) — полноценный клиент Redis, типизированные команды, потоки, транзакции и скрипты Lua.
- [`core.storage`](/ru/docs/stdlib/storage) — абстрактный протокол объектного хранилища.
- [`core.search`](/ru/docs/stdlib/search) — абстрактный протокол поискового индекса.
- [`core.async`](/ru/docs/stdlib/async) — асинхронная модель выполнения, используемая в `CacheBackend`.
