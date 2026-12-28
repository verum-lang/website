---
locale: "uk"
sidebar_position: 7
title: cache
description: "Незалежна від бекенда підсистема кешування — протокол CacheBackend, моделі CacheValue і CacheTtl, типізовані асинхронні допоміжні функції, адаптер LRU/TTL у пам'яті MemoryCache та RedisCacheAdapter поверх core.redis."
status: partial
status_detail: "core-tests/cache/types охоплює CacheValue, CacheTtl і CacheError, а core-tests/cache/memory тестує MemoryCache (усі вісім примітивів CacheBackend, витіснення LRU, монотонне завершення терміну дії TTL і типізовані асинхронні допоміжні функції) в інтерпретаторі; живі мережеві цикли RedisCacheAdapter потребують зовнішнього сервера Redis."
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/uk/docs/stdlib/cache"
---

# `core.cache` — Абстрактна підсистема кешування {#core-cache-abstract-cache-subsystem}

`core.cache` визначає незалежний від бекенда інтерфейс кешування, чітко розділений між двома рівнями:

- **`core.cache` і `core.cache.types`** містяться на **Рівні 3 (runtime)** — вони надають протокол `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError` та узагальнені асинхронні допоміжні функції без залежності від жодного конкретного мережевого сховища.
- **`core.cache.adapters`** міститься на **Рівні 5 (domain)** — прив’язує `CacheBackend` до конкретних бекендів зберігання: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (потокобезпечний кеш LRU + монотонний TTL у пам’яті, також реекспортований із `core.cache`) та `RedisCacheAdapter` поверх [`core.redis`](/uk/docs/stdlib/redis).

Код застосунку програмується проти `C: CacheBackend`, обираючи конкретний адаптер під час запуску. Адаптери ніколи не реалізують повторно мережеве кадрування чи пулинг з’єднань; вони делегують безпосередньо базовій підсистемі.

## Швидкий старт {#quick-start}

### Чисті допоміжні функції для значень і TTL (запускаються без сервера) {#pure-value-and-ttl-helpers}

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

### Узагальнений помічник cache-aside поверх `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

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

    // Обчислити або отримати з основного сховища, а потім кешувати на 5 хвилин.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Кеш у пам’яті з `MemoryCache` (працює без сервера) {#in-memory-cache-quick-start}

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

### Підключення `RedisCacheAdapter` та спуск до `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text записує байти UTF-8; get_text декодує як TextValue, так і байти UTF-8.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Атомарний інкремент лічильника через CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Позичити базовий RedisClient для команд, специфічних для Redis, як-от SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Вибір патерну кешування {#choosing-a-caching-pattern}

| Потреба | API | Примітки |
|---|---|---|
| Кешування рядків UTF-8 або корисного навантаження JSON | `get_text` / `set_text` із `CacheTtl` | При читанні приймає як `TextValue`, так і байти UTF-8 `Bytes` |
| Кешування сирих бінарних блобів | `get_bytes` / `set_bytes` | Уникає накладних витрат на валідацію UTF-8 |
| Атомарні лічильники обмеження частоти або влучань | `cache.incr_by(&key, delta)` | Повертає оновлений знаковий лічильник `Int` |
| Одноразове читання з вилученням | `get_and_delete` | Зручно для одноразових токенів або кешів nonce |
| Специфічні команди Redis (`SADD`, потоки, pub/sub) | `cache.client()` + `core.redis.commands` | Акуратний спуск до бекенда без обходу керування з'єднаннями |

## Структура модулів {#module-layout}

| Модуль | Рівень | Експорти |
| --- | --- | --- |
| `core.cache` | 3 | Кореневі реекспорти `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Визначення протоколу, значень/TTL/помилок та узагальнені асинхронні допоміжні функції. |
| `core.cache.adapters` | 5 | Реекспортує `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | Реалізація `CacheBackend` у `MemoryCache`: потокобезпечний кеш LRU + монотонний TTL у пам’яті. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter`, що реалізує `CacheBackend` поверх `core.redis.RedisClient`. |

## Модель значень і TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` успадковує `Eq`, `Clone` та `Debug`:

| Варіант | Корисне навантаження | Типове застосування |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Сире бінарне корисне навантаження або мережеві байти, повернуті байтово-орієнтованими сховищами. |
| `TextValue` | `(Text)` | Текст UTF-8 (наприклад, серіалізований JSON). |
| `Counter` | `(Int)` | Знаковий цілочисельний лічильник у парі з атомарним `incr_by`. |
| `StringSet` | `(List<Text>)` | Учасники груп тегування або інвалідації. |

`cache_value_kind(v: &CacheValue) -> Text` повертає `"Bytes"`, `"TextValue"`, `"Counter"` або `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` успадковує `Eq` і `Debug` та реалізує `Clone`. Уточнені цілочисельні корисні навантаження відхиляють недодатні тривалості дії:

| Варіант | Корисне навантаження | Значення |
| --- | --- | --- |
| `Persistent` | *(відсутнє)* | Без терміну дії; зберігається, доки не буде перезаписано або витіснено. |
| `Seconds` | `(Int { >= 1 })` | Завершується щонайменше через 1 секунду. |
| `Millis` | `(Int { >= 1 })` | Завершується щонайменше через 1 мілісекунду. |

| Помічник | Сигнатура | Поведінка |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` для `Persistent`; округлює `Millis(ms)` угору через `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` для `Persistent`; множить `Seconds(s)` на `1000`. |

## Таксономія помилок {#error-taxonomy}

`CacheError` реалізує `Display`, `Debug`, `Clone`, `PartialEq` та `Eq` (структурну рівність між варіантами та корисними навантаженнями):

| Варіант | Поля / Корисне навантаження | Значення |
| --- | --- | --- |
| `NotFound` | `(Text)` | Ключ відсутній або термін дії вичерпався. |
| `Network` | `(Text)` | Бекенд недосяжний або транспортний збій. |
| `Encoding` | `(Text)` | Значення неможливо закодувати для бекенда або кешовані байти не є коректним UTF-8. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Збережений вид значення не відповідає запитаному типізованому помічнику або типу ключа Redis. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Значення перевищило обмеження розміру бекенда. |
| `InvalidKey` | `(Text)` | Ключ порушив обмеження іменування бекенда. |
| `Backend` | `(Text)` | Загальна або невідображена помилка бекенда (збій автентифікації, некоректна відповідь, цикл перенаправлень). |

## Протокол `CacheBackend` {#cachebackend-protocol}

Кожен конкретний бекенд реалізує вісім примітивів `async`:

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

| Примітив | Повернення в разі успіху | Семантика |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None`, коли ключ відсутній або прострочений. |
| `set` | `()` | Зберігає або перезаписує запис із `ttl`. |
| `set_if_absent` | `Bool` | Зберігає лише тоді, коли ключ відсутній; `true` тоді й лише тоді, коли щойно збережено. |
| `delete` | `Int` | Кількість видалених ключів (`0` або `1`). |
| `mget` | `List<Maybe<CacheValue>>` | По одному запису на кожен запитаний ключ у вхідному порядку. |
| `incr_by` | `Int` | Атомарно додає `delta` (ініціалізуючи відсутні ключі з `0`); повертає нове значення лічильника. |
| `expire` | `Bool` | Оновлює TTL (`Persistent` знімає термін дії); `false`, якщо ключ не існує. |
| `ping` | `()` | Повний цикл перевірки працездатності бекенда. |

## Типізовані асинхронні допоміжні функції {#typed-async-helper-functions}

`core.cache` експортує п’ять узагальнених автономних функцій `async`, побудованих на `CacheBackend`:

| Функція | Сигнатура | Поведінка |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Приймає як `CacheValue.TextValue`, так і коректний UTF-8 `CacheValue.Bytes` (щоб значення, збережені через `RedisCacheAdapter`, проходили повний цикл безпосередньо). Повертає `CacheError.Encoding` для некоректного UTF-8 і `CacheError.TypeMismatch` для `Counter` або `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Повертає корисне навантаження `CacheValue.Bytes` або `CacheError.TypeMismatch` для будь-якого іншого варіанта. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Обгортає `value` в `CacheValue.TextValue` і делегує до `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Обгортає `value` в `CacheValue.Bytes` і делегує до `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Викликає `c.get(key).await?`, а потім `c.delete(key).await?`, якщо ключ присутній (дві операції, а не атомарний серверний `GETDEL`). |

## Адаптер у пам’яті (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (також реекспортується безпосередньо з `core.cache`) надає безмережевий, потокобезпечний (`Send` + `Sync`) `CacheBackend`, побудований на `Mutex` із завершенням терміну дії TTL за монотонним годинником (`Instant`) та опційним витісненням LRU за обмеженої ємності.

| Елемент | Сигнатура | Поведінка |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Створює необмежений кеш у пам’яті (`Default` делегує сюди). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Обмежує кількість живих записів до `max_entries` (панікує, якщо `< 1`); спершу очищує прострочені записи, а потім витісняє запис, до якого зверталися найдавніше. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Видаляє прострочені записи та повертає поточну кількість живих записів. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Повертає `Maybe.Some(cap)`, коли ємність обмежена, або `Maybe.None`, коли необмежена. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Негайно видаляє всі прострочені записи й повертає кількість звільнених записів. |
| `clear` | `fn clear(&self)` | Видаляє всі збережені записи. |

`MemoryCache` зберігає точні варіанти `CacheValue` (`Bytes`, `TextValue`, `Counter`, `StringSet`). Виклик `incr_by` на живому записі, що не є `Counter`, повертає `CacheError.TypeMismatch { expected: "Counter", found }`, тоді як виклик `set_if_absent` на простроченому ключі трактує його як відсутній і завершується успіхом.

## Адаптер Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Елемент | Сигнатура | Опис |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(приватне поле `inner: RedisClient`)* | Реалізація `CacheBackend`, що делегує до `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Обгортає вже підключений `RedisClient`. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Підключається через `core.redis.connect_url(url).await` та обгортає в `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Позичає базовий `RedisClient` для команд поза `CacheBackend` (множини, геші, відсортовані множини, потоки, pub/sub, скрипти Lua). |

### Точність значень у Redis та застереження {#redis-value-fidelity-and-caveats}

- **Кодування значень:** `set` та `set_if_absent` зберігають `Bytes`, `TextValue` (UTF-8) і `Counter` (десятковий текст) як рядкові значення Redis. `get` і `mget` завжди повертають `CacheValue.Bytes`; використовуйте `get_text` для прозорого декодування рядків UTF-8.
- **Відхилення `StringSet`:** передавання `CacheValue.StringSet` до `RedisCacheAdapter.set` або `set_if_absent` повертає `CacheError.Encoding`. Використовуйте `adapter.client()` із `core.redis.commands.sadd` / `smembers` для нативних множин Redis.
- **Неатомарний TTL у `set_if_absent`:** `RedisCacheAdapter.set_if_absent` виконує `SET ... NX`, а потім `PEXPIRE`, коли `ttl` скінченний (дві команди Redis замість однієї атомарної `SET ... NX PX`). Якщо з’єднання обірветься між командами, ключ може зберегтися без TTL.
- **Відображення помилок:** `RedisError.NotFound`, `Network` і `TypeMismatch { expected, found }` відображаються 1-до-1; `Auth`, `InvalidReply`, `RedirectLoop` і `Backend` відображаються на `CacheError.Backend`.

### Розподілене отримання оренди та пакетні читання {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` і `mget` підтримують просте отримання оренди (блокування) та пакетні читання на будь-якому `CacheBackend`:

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

## Семантика конкурентності та пам’яті {#concurrency-and-memory-semantics}

- **Спільний доступ:** `RedisCacheAdapter` делегує до `RedisClient`, який захищає пул бездіяльних TCP-з’єднань за допомогою `RwLock` і обмежує кількість одночасних активних запитів через `Semaphore`. Усі методи `CacheBackend` приймають `&self`, що дозволяє спільне конкурентне використання між асинхронними завданнями.
- **Запозичені входи:** ключі (`&Text`), значення (`&CacheValue`) і терміни дії (`&CacheTtl`) передаються за перевіреним CBGR посиланням, тож невдалі виклики або читання без змін уникають зайвих передавань володіння.

## Статус {#status}

| Файл | Статус | Примітки |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Лише кореневі реекспорти. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — покриття `CacheValue`, `CacheTtl`, `CacheError` та `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — покриття в інтерпретаторі всіх восьми методів `CacheBackend`, витіснення LRU, завершення терміну дії TTL, типізованих асинхронних допоміжних функцій, `Send`/`Sync` та `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Тонкий адаптер, що делегує до `core.redis`. |

## Контракт адаптера для нових бекендів {#adapter-contract-for-new-backends}

1. Додайте `core/cache/adapters/<name>.vr` і реалізуйте `CacheBackend`.
2. Делегуйте мережевий протокол, пулинг і повторні спроби базовому модулю сховища замість дублювання транспортної логіки всередині адаптера.
3. Відображайте помилки сховища в `CacheError` без втрати імен полів `TypeMismatch` і без приховування збоїв.
4. Додайте набір регресійних тестів у `core-tests/cache/<name>/`, що перевіряє всі вісім методів протоколу проти заглушки бекенда.

## Див. також {#see-also}

- [`core.redis`](/uk/docs/stdlib/redis) — повний клієнт Redis, типізовані команди, потоки, транзакції та скрипти Lua.
- [`core.storage`](/uk/docs/stdlib/storage) — абстрактний протокол об’єктного сховища.
- [`core.search`](/uk/docs/stdlib/search) — абстрактний протокол пошукового індексу.
- [`core.async`](/uk/docs/stdlib/async) — асинхронна модель виконання, яку використовує `CacheBackend`.
