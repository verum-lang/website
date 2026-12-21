---
sidebar_position: 7
locale: "ru"
title: "Кэш (cache)"
description: "Абстрактная подсистема кэширования — протокол CacheBackend, модели значений и ошибок, типизированные вспомогательные функции и адаптер Redis."
status: regression-only
canonicalId: "stdlib/cache"
canonicalSha256: "e0dadf8c3aa8f95e"
slug: "/ru/docs/stdlib/cache"
---

# `core.cache` — Абстрактная подсистема кэширования {#core-cache-abstract-cache-subsystem}

Модуль `core.cache` предоставляет интерфейс кэширования, не привязанный к
конкретному бэкенду. Потребители программируют против протокола `CacheBackend` и
выбирают конкретный адаптер (в настоящее время `RedisCacheAdapter` поверх
`core.redis`) в момент конструирования.

Такое разделение отделяет *что* кэшируется (контракт протокола) от *где* оно
хранится (реализация бэкенда), позволяя вызывающему коду не зависеть от
конкретного хранилища.

## Структура модуля {#layout}

| Файл | Содержимое |
|---|---|
| `mod.vr` | Публичные реэкспорты (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, типизированные вспомогательные функции) |
| `types.vr` | Протокол `CacheBackend`, модели значений, TTL и ошибок, а также обобщённые вспомогательные функции |
| `adapters/mod.vr` | Зонтичный модуль адаптеров |
| `adapters/redis.vr` | Адаптер `RedisCacheAdapter` поверх `core.redis` |

Дисциплина композиции: адаптеры не переписывают заново задачи уровня протокола.
Они делегируют работу нижележащей многоцелевой подсистеме (например, `core.redis`
для Redis) и выставляют наружу только поверхность, соответствующую
`CacheBackend`. Дополнительные бэкенды размещаются в
`core/cache/adapters/<name>.vr` без необходимости менять вызывающий код.

## Модель значений {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // сырой байтовый блок
    | TextValue(Text)                // строка UTF-8 (обычно JSON)
    | Counter(Int)                   // монотонный счётчик — атомарные INCR/DECR
    | StringSet(List<Text>);         // множество строк (тегирование / группы инвалидации)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // без истечения срока действия
    | Seconds(Int { >= 1 })          // истечь через N секунд
    | Millis(Int { >= 1 });          // субсекундная точность

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` также экспортирует три вспомогательные функции для инспекции
значений и TTL:

- `cache_value_kind(&CacheValue) -> Text` — возвращает `"Bytes"`, `"TextValue"`,
  `"Counter"` или `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — возвращает `Maybe.None` для
  `Persistent`, округляет `Millis` вверх до целых секунд по формуле
  `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — возвращает `Maybe.None` для
  `Persistent` либо длительность в миллисекундах в остальных случаях.

Примечание о точности сопоставления с бэкендом: в `RedisCacheAdapter` метод
`set` кодирует `Bytes`, `TextValue` (UTF-8) и `Counter` (десятичный текст) в
строковые значения Redis, а `get` / `mget` возвращают сохранённые значения как
`CacheValue.Bytes`. Передача `CacheValue.StringSet` в `RedisCacheAdapter.set`
или `set_if_absent` возвращает `CacheError.Encoding`; для работы с множествами
Redis используйте `core.redis.commands.sadd` напрямую.

## Модель ошибок {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // ключ отсутствует или истёк
    | Network(Text)                                          // недоступность бэкенда
    | Encoding(Text)                                         // ошибка сериализации / десериализации
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // значение превысило лимит бэкенда
    | InvalidKey(Text)                                       // ключ нарушает ограничения бэкенда
    | Backend(Text);                                         // общая ошибка конкретного бэкенда
```

Бэкенд сообщает ожидаемый и фактически хранимый типы в публичных полях
`expected` и `found` варианта `CacheError.TypeMismatch`. `RedisCacheAdapter`
преобразует `RedisError.TypeMismatch` с сохранением обоих полей, напрямую
отображает `NotFound` и `Network`, а сбои `Auth`, `InvalidReply`,
`RedirectLoop` и `Backend` оборачивает в `CacheError.Backend`.

Реализации `Display` и `Debug` форматируют каждый вариант для журналирования.

## Протокол CacheBackend {#cachebackend-protocol}

Каждый конкретный бэкенд реализует восемь `async`-примитивов:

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

| Примитив | Назначение |
|---|---|
| `get(&self, key)` | Получить значение по ключу; `Maybe.None`, если ключ отсутствует или истёк |
| `set(&self, key, value, ttl)` | Сохранить значение с TTL; перезаписывает существующую запись |
| `set_if_absent(&self, key, value, ttl)` | Сохранить только при отсутствии ключа; возвращает `true`, если запись создана |
| `delete(&self, key)` | Удалить ключ; возвращает число удалённых ключей (`0` или `1`) |
| `mget(&self, keys)` | Получить несколько ключей; возвращает по одному элементу на ключ в порядке запроса |
| `incr_by(&self, key, delta)` | Атомарно увеличить счётчик; создаёт счётчик с `0`, если ключа нет |
| `expire(&self, key, ttl)` | Обновить TTL (`Persistent` снимает срок действия); `false`, если ключ отсутствует |
| `ping(&self)` | Проверка доступности (round-trip) |

Более высокоуровневые операции предоставляются как отдельные обобщённые
`async`-функции в `core.cache` (а не методы протокола по умолчанию):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (выполняет `get`, а затем `delete`, если ключ найден)

`RedisCacheAdapter` (`core.cache.adapters.redis`) создаётся через
`from_client(client: RedisClient)` или
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError> using [Logger]`.
Учтите, что при конечном TTL `RedisCacheAdapter.set_if_absent` вызывает `set_nx`,
а затем `pexpire` (две команды Redis вместо одной `SET ... NX PX`).

## Статус {#status}

| Файл | Статус | Примечания |
|---|---|---|
| `mod.vr` | **undocumented** | Только реэкспорты |
| `types.vr` | **regression-only** | Протокол, модели значений и ошибок, вспомогательные функции — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **undocumented** | Делегирует в `core.redis` |

## Контракт адаптера для новых бэкендов {#adapter-contract-for-new-backends}

Чтобы добавить бэкенд `XYZ`:

1. Добавьте файл `core/cache/adapters/xyz.vr`.
2. Реализуйте `CacheBackend` для `XyzAdapter`.
3. Делегируйте задачи уровня протокола — пул соединений, повторы, сокрытие
   секретов в логах — многоцелевой подсистеме `core.xyz`.
4. Предоставляйте наружу только методы, соответствующие `CacheBackend`.
5. Добавьте регрессионный тест в `core-tests/cache/xyz/`, проверяющий весь
   набор примитивов на заглушке бэкенда.

Протокол `CacheBackend` задаёт границу абстракции: вызывающий код остаётся
отвязанным от выбранного адаптера, а каждый адаптер сосредоточен исключительно
на трансляции вызовов `CacheBackend` в вызовы нижележащего клиента.
