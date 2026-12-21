---
locale: "uk"
sidebar_position: 7
title: "Кешування (cache)"
description: "Абстрактна підсистема кешування — протокол CacheBackend, моделі значень і помилок, типізовані допоміжні функції та адаптер Redis."
status: regression-only
canonicalId: "stdlib/cache"
canonicalSha256: "e0dadf8c3aa8f95e"
slug: "/uk/docs/stdlib/cache"
---

# `core.cache` — Абстрактна підсистема кешування {#core-cache-abstract-cache-subsystem}

`core.cache` надає інтерфейс кешування, незалежний від конкретного бекенда.
Споживачі пишуть код проти протоколу `CacheBackend` і обирають конкретний
адаптер (наразі `RedisCacheAdapter` поверх `core.redis`) під час створення.

Це відокремлює *що* саме ви кешуєте (поверхню протоколу) від того, *де* це
зберігається (реалізація бекенда), дозволяючи коду викликача залишатися
незалежним від конкретного сховища.

## Структура {#layout}

| Файл | Вміст |
|---|---|
| `mod.vr` | Публічні реекспорти (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, типізовані допоміжні функції) |
| `types.vr` | Протокол `CacheBackend`, моделі значень, TTL і помилок, а також узагальнені допоміжні функції |
| `adapters/mod.vr` | Об'єднавчий модуль адаптерів |
| `adapters/redis.vr` | `RedisCacheAdapter` поверх `core.redis` |

Дисципліна композиції: адаптери не реалізують повторно задачі рівня протоколу.
Вони делегують базовій багатоцільовій підсистемі (як-от `core.redis` для Redis)
та експортують лише інтерфейс у формі `CacheBackend`. Додаткові бекенди
розміщуються у `core/cache/adapters/<name>.vr` без потреби змінювати код
викликачів.

## Модель значень {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // сире байтове навантаження
    | TextValue(Text)                // рядок UTF-8 (зазвичай JSON)
    | Counter(Int)                   // монотонний лічильник — атомарні INCR/DECR
    | StringSet(List<Text>);         // множина рядків (тегування / групи інвалідації)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // без терміну дії
    | Seconds(Int { >= 1 })          // закінчується через N секунд
    | Millis(Int { >= 1 });          // субсекундна точність

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` також експортує три допоміжні функції для інспектування значень і TTL:

- `cache_value_kind(&CacheValue) -> Text` — повертає `"Bytes"`, `"TextValue"`,
  `"Counter"` або `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — повертає `Maybe.None` для
  `Persistent` і округлює `Millis` угору до цілих секунд за формулою
  `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — повертає `Maybe.None` для
  `Persistent` або тривалість у мілісекундах в інших випадках.

Примітка щодо відповідності бекенду: у `RedisCacheAdapter` метод `set` кодує
`Bytes`, `TextValue` (UTF-8) і `Counter` (десятковий текст) у рядкові значення
Redis, а `get` / `mget` повертають збережені значення як `CacheValue.Bytes`.
Передавання `CacheValue.StringSet` до `RedisCacheAdapter.set` або
`set_if_absent` повертає `CacheError.Encoding`; для множин Redis використовуйте
`core.redis.commands.sadd` напряму.

## Модель помилок {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // ключ відсутній або прострочений
    | Network(Text)                                          // недоступність бекенда
    | Encoding(Text)                                         // серіалізація / десеріалізація
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // значення перевищило ліміт бекенда
    | InvalidKey(Text)                                       // ключ порушує обмеження бекенда
    | Backend(Text);                                         // загальний збій конкретного бекенда
```

Бекенд повідомляє очікуваний і фактично збережений типи в публічних полях
`expected` і `found` помилки `CacheError.TypeMismatch`. `RedisCacheAdapter`
перетворює `RedisError.TypeMismatch` зі збереженням обох полів, напряму
відображає `NotFound` і `Network`, а збої `Auth`, `InvalidReply`,
`RedirectLoop` і `Backend` обгортає в `CacheError.Backend`.

`Display` і `Debug` форматують кожен варіант для журналювання.

## Протокол CacheBackend {#cachebackend-protocol}

Кожен конкретний бекенд реалізує ці вісім `async`-примітивів:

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

| Примітив | Призначення |
|---|---|
| `get(&self, key)` | Отримати значення за ключем; `Maybe.None`, якщо ключ відсутній або прострочений |
| `set(&self, key, value, ttl)` | Зберегти значення з TTL; замінює наявний запис |
| `set_if_absent(&self, key, value, ttl)` | Зберегти лише за відсутності ключа; повертає `true`, якщо збережено |
| `delete(&self, key)` | Видалити ключ; повертає кількість видалених ключів (`0` або `1`) |
| `mget(&self, keys)` | Отримати кілька ключів; повертає по одному запису на кожен ключ у порядку запиту |
| `incr_by(&self, key, delta)` | Атомарне збільшення лічильника; створює з `0`, якщо ключ відсутній |
| `expire(&self, key, ttl)` | Оновити TTL (`Persistent` знімає обмеження часу життя); `false`, якщо ключ відсутній |
| `ping(&self)` | Перевірка працездатності (round-trip) |

Операції вищого рівня надаються як окремі узагальнені `async`-функції в
`core.cache` (а не як типові методи протоколу):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (виконує `get`, а за наявності значення — `delete`)

Створюйте `RedisCacheAdapter` (`core.cache.adapters.redis`) за допомогою
`from_client(client: RedisClient)` або
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError> using [Logger]`.
Зверніть увагу, що `RedisCacheAdapter.set_if_absent` викликає `set_nx`, а потім
`pexpire`, коли запитано скінченний TTL (дві команди Redis замість єдиної
`SET ... NX PX`).

## Статус {#status}

| Файл | Статус | Примітки |
|---|---|---|
| `mod.vr` | **без документації** | Лише реекспорти |
| `types.vr` | **лише регресійні тести** | Протокол, моделі значень і помилок, допоміжні функції — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **без документації** | Делегує `core.redis` |

## Контракт адаптера для нових бекендів {#adapter-contract-for-new-backends}

Щоб додати бекенд `XYZ`:

1. Додайте файл `core/cache/adapters/xyz.vr`.
2. Реалізуйте `CacheBackend` для `XyzAdapter`.
3. Делегуйте `core.xyz` (багатоцільовій підсистемі) задачі рівня протоколу —
   пули з'єднань, повторні спроби, маскування конфіденційних даних.
4. Відкривайте назовні лише методи, що відповідають формі `CacheBackend`.
5. Додайте регресійний тест у `core-tests/cache/xyz/`, який перевіряє повний
   набір примітивів на заглушці бекенда.

Протокол `CacheBackend` задає межу: викликачі залишаються відокремленими від
обраного адаптера, а кожен адаптер зосереджується лише на трансляції викликів
`CacheBackend` у виклики свого базового клієнта.
