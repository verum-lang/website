---
sidebar_position: 22
title: redis
description: "Wielozadaniowy klient Redis w Pierścieniu 5 — kodek RESP2/RESP3, pulowany klient TCP z płynnymi konstruktorami RedisConfig, 46 typowanych poleceń, Streams, publikowanie Pub/Sub, transakcje MULTI/EXEC oraz skrypty Lua."
status: partial
status_detail: "Kodowanie i dekodowanie przewodowe RESP2/RESP3 dla wszystkich 16 wariantów RespValue oraz typy PubSubMessage, StreamEntry i TxResult są pokryte w interpreterze w core-tests/redis/{protocol,codec,pubsub,stream,transaction}; integracja z działającym serwerem TCP oraz równoważność natywnego AOT pozostają śledzone."
locale: "pl"
canonicalId: "stdlib/redis"
canonicalSha256: "2fd21eed29dcb8e6"
slug: "/pl/docs/stdlib/redis"
---

# `core.redis` — Wielozadaniowy klient Redis {#core-redis-multi-purpose-redis-client}

`core.redis` jest wielozadaniowym klientem Redis w **Pierścieniu 5 (domain)**,
komunikującym się w protokole RESP3 (z automatycznym powrotem do RESP2) przez
TCP (`core.net.tcp`). Łączy pulę połączeń ograniczoną semaforem z typowanymi
opakowaniami dla napisów, kluczy/TTL, list, map (hashes), zbiorów, zbiorów
uporządkowanych, strumieni, publikowania pub/sub, potokowych transakcji
`MULTI`/`EXEC` oraz skryptów Lua po stronie serwera.

## Wybór API Redis {#choosing-a-redis-api}

| Potrzeba | Użyj | Moduł |
| --- | --- | --- |
| Niezależne od backendu buforowanie klucz/wartość z TTL oraz licznikami | [`core.cache`](/pl/docs/stdlib/cache) (`RedisCacheAdapter`) | `core.cache` |
| Konfiguracja pulowanego połączenia TCP, powrót `HELLO 3` / RESP2, surowe `exec` / `exec_bytes` oraz partie potokowe | `RedisConfig`, `connect` / `connect_url`, `exec_pipeline` | `core.redis.client` |
| Typowane napisy, klucze/TTL, listy, mapy (hashes), zbiory, zbiory uporządkowane i administracja serwerem (46 opakowań) | `get_text`, `set_ex`, `incr`, `hset`, `zadd`, `scan` itd. | `core.redis.commands` |
| Dzienniki zdarzeń tylko do dopisywania (append-only), grupy konsumentów i potwierdzenia odbioru | `StreamEntry`, `xadd`, `xread`, `xreadgroup`, `xack`, `xgroup_create` | `core.redis.stream` |
| Atomowe bloki `MULTI`/`EXEC`, publikowanie Pub/Sub lub skrypty Lua po stronie serwera | `transaction_run`, `publish`, `script_load`, `eval`, `evalsha` | `core.redis.transaction` / `pubsub` / `script` |
| Bezpośrednie ramkowanie i dekodowanie przewodowe RESP2/RESP3 bez aktywnego gniazda | `RespValue`, `encode`, `encode_command`, `Cursor`, `decode` | `core.redis.protocol` |

## Szybki start {#quick-start}

### Czysta konfiguracja klienta i koder RESP3 (uruchamialne bez serwera) {#pure-redis-config-and-resp3}

```verum
mount core.redis.{redis_config_default};
mount core.redis.protocol.{RespValue, encode};

fn main() {
    let cfg = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(2)
        .with_pool_size(16)
        .with_client_name("orders-worker");
    assert_eq(*cfg.address(), "127.0.0.1:6379");

    let wire = encode(&RespValue.SimpleString("PONG"));
    assert_eq(wire.len(), 7);
    print(f"redis ok: addr={cfg.address()}, pong={wire.len()}B\n");
}
```

### Asynchroniczny licznik i potok nad działającym serwerem Redis {#async-counter-and-pipeline}

```verum
mount core.redis.{
    RedisConfig, RedisError, connect, exec_pipeline, redis_config_default,
};
mount core.redis.commands as cmd;

async fn counter_and_pipeline() -> Result<Int, RedisError> {
    let cfg: RedisConfig = redis_config_default()
        .with_address("127.0.0.1:6379")
        .with_db(0)
        .with_pool_size(16)
        .with_client_name("orders-worker");

    let client = connect(cfg).await?;
    cmd.ping(&client).await?;

    cmd.set_ex(&client, &"session:1", "ready".as_bytes(), 60).await?;
    let val = cmd.get_text(&client, &"session:1").await?;
    assert_eq(val, Maybe.Some("ready"));

    // Wyślij wiele poleceń w jednej rundzie na połączeniu z puli.
    let batch: List<List<Text>> = [
        ["INCRBY", "quota:1", "5"],
        ["TTL", "session:1"],
    ];
    let _replies = exec_pipeline(&client, &batch).await?;
    cmd.incr(&client, &"quota:1").await
}
```

## Układ modułu {#module-layout}

| Moduł | Zawartość |
| --- | --- |
| `core.redis` | Reeksporty główne: `RedisClient`, `RedisConfig`, `RedisError`, `redis_config_default`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`, `RespValue`, `RespError`, `PubSubMessage`, `publish`, `TxResult`, `transaction_run`, `StreamEntry`, `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`, `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |
| `core.redis.protocol` | Kodek sieciowy RESP2/RESP3: `RespValue`, `RespError`, `encode`, `encode_command`, `encode_command_text`, `Cursor`, `cursor_new`, `decode`. |
| `core.redis.client` | Pulowany klient TCP, `RedisConfig` + płynne konstruktory, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline`. |
| `core.redis.commands` | 46 typowanych opakowań poleceń `async` dla napisów, kluczy/TTL, list, map, zbiorów, zbiorów uporządkowanych oraz administracji serwerem. |
| `core.redis.stream` | `StreamEntry` (z akcesorami `id()` / `fields()`), `xadd`, `xrange`, `xread`, `xreadgroup`, `xack`, `xgroup_create`. |
| `core.redis.pubsub` | ADT `PubSubMessage` oraz `publish`. |
| `core.redis.transaction` | `TxResult` oraz `run_simple` (reeksportowane w katalogu głównym jako `transaction_run`). |
| `core.redis.script` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush`. |

## Konfiguracja klienta i pula połączeń {#client-configuration-and-connection-pool}

`RedisConfig` przechowuje wszystkie pola jako prywatne oraz wyprowadza `Clone`
i `Debug`. Zacznij od `redis_config_default()` (łączenie z `127.0.0.1:6379`,
baza `0`, `pool_size = 16`, `command_timeout_ms = 5_000`, `connect_timeout_ms = 5_000`,
`tls = false`, `cluster_mode = false`, `max_redirects = 6`) i wywołuj łańcuchowo
płynne konstruktory `with_*`:

| Konstruktor / Metoda | Sygnatura | Uwagi |
| --- | --- | --- |
| `redis_config_default` | `fn redis_config_default() -> RedisConfig` | Kanoniczna domyślna konfiguracja dla pojedynczego węzła. |
| `with_address` | `fn with_address(mut self, address: Text) -> RedisConfig` | Ustawia punkt końcowy `"host:port"`. |
| `with_username` | `fn with_username(mut self, username: Text) -> RedisConfig` | Opcjonalna nazwa użytkownika ACL Redis 6+. |
| `with_password` | `fn with_password(mut self, password: Text) -> RedisConfig` | Opcjonalne hasło `AUTH`. |
| `with_db` | `fn with_db(mut self, db: Int { >= 0, <= 15 }) -> RedisConfig` | Logiczna baza wybierana przez `SELECT` po uzgadnianiu. |
| `with_pool_size` | `fn with_pool_size(mut self, pool_size: Int { >= 1, <= 1024 }) -> RedisConfig` | Maksymalna liczba współbieżnych poleceń/potoków (zezwolenia semafora). |
| `with_command_timeout_ms` | `fn with_command_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Limit czasu odczytu i zapisu na gniazdo w milisekundach. |
| `with_connect_timeout_ms` | `fn with_connect_timeout_ms(mut self, ms: Int { >= 1 }) -> RedisConfig` | Budżet limitu czasu połączenia TCP w milisekundach. |
| `with_tls` | `fn with_tls(mut self, enabled: Bool) -> RedisConfig` | Obecnie odrzucane z błędem `RedisError.Network` przed otwarciem gniazda (transport TLS nie jest jeszcze podłączony). |
| `with_cluster_mode` | `fn with_cluster_mode(mut self, enabled: Bool) -> RedisConfig` | Zwraca odpowiedzi `MOVED` / `ASK` jako `RedisError.Backend` do obsługi przez wywołującego. |
| `with_client_name` | `fn with_client_name(mut self, name: Text) -> RedisConfig` | Nazwa klienta wysyłana z `HELLO 3 ... SETNAME`. |
| `address` | `fn address(&self) -> &Text` | Pożycza skonfigurowany napis `"host:port"`. |

### Nawiązywanie połączenia i wykonanie niskopoziomowe {#connecting-and-low-level-execution}

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `connect` | `async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>` | Otwiera początkowe połączenie TCP, negocjuje `HELLO 3` (wracając do RESP2 `AUTH`, jeśli `HELLO` jest nieznane), wybiera niezerową bazę `db` i inicjalizuje pulę LIFO. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>` | Parsuje `redis://[user[:pass]@]host:port[/db]` (`db` z zakresu `0..=15`). `rediss://` ustawia `tls = true` i kończy się błędem `RedisError.Network` przed nawiązaniem połączenia. |
| `exec` | `async fn exec(client: &RedisClient, args: &[Text]) -> Result<RespValue, RedisError>` | Wykonuje jedno polecenie z argumentami tekstowymi na połączeniu z puli. |
| `exec_bytes` | `async fn exec_bytes(client: &RedisClient, args: &List<List<Byte>>) -> Result<RespValue, RedisError>` | Wykonanie pojedynczego polecenia bezpieczne binarnie. |
| `exec_pipeline` | `async fn exec_pipeline(client: &RedisClient, commands: &List<List<Text>>) -> Result<List<RespValue>, RedisError>` | Zapisuje wszystkie `commands` i odczytuje wszystkie odpowiedzi po kolei na jednym połączeniu z puli. |

Każde wywołanie `exec`, `exec_bytes` lub `exec_pipeline` pozyskuje jedno
zezwolenie semafora na czas pełnej wymiany; w przypadku błędu I/O gniazda lub
dekodowania połączenie jest odrzucane zamiast zwrotu do puli, a jego zezwolenie
zostaje zwolnione.

### `RedisError` {#rediserror}

`RedisError` implementuje `Display`, `Debug`, `Clone`, `PartialEq` i `Eq`: `NotFound(Text)`,
`Network(Text)`, `Auth(Text)`, `InvalidReply(Text)`,
`TypeMismatch { public expected: Text, public found: Text }`,
`RedirectLoop { public hops: Int }` oraz `Backend(Text)`.

## Typowane polecenia (`core.redis.commands`) {#typed-commands-core-redis-commands}

Wszystkie 46 funkcji poleceń w `core.redis.commands` są oznaczone jako
`pub async fn`, przyjmują `client: &RedisClient` jako pierwszy parametr i
zwracają `Result<T, RedisError>`. Mutacje bezpieczne binarnie przyjmują
`&[Byte]`, `&[List<Byte>]` lub `&[(Text, List<Byte>)]` (dla `mset`) i kierowane są przez `exec_bytes`.

### Napisy (16 funkcji) {#strings-16-functions}

| Funkcja | Parametry (po `client`) | Typ zwracany `T` |
| --- | --- | --- |
| `get` | `key: &Text` | `Maybe<List<Byte>>` |
| `get_text` | `key: &Text` | `Maybe<Text>` |
| `set` | `key: &Text, value: &[Byte]` | `()` |
| `set_ex` | `key: &Text, value: &[Byte], ttl_seconds: Int` | `()` |
| `set_px` | `key: &Text, value: &[Byte], ttl_ms: Int` | `()` |
| `set_nx` | `key: &Text, value: &[Byte]` | `Bool` |
| `del` | `keys: &[Text]` | `Int` |
| `exists` | `keys: &[Text]` | `Int` |
| `incr` | `key: &Text` | `Int` |
| `incr_by` | `key: &Text, delta: Int` | `Int` |
| `decr` | `key: &Text` | `Int` |
| `append` | `key: &Text, value: &[Byte]` | `Int` |
| `strlen` | `key: &Text` | `Int` |
| `mget` | `keys: &[Text]` | `List<Maybe<List<Byte>>>` |
| `mset` | `pairs: &[(Text, List<Byte>)]` | `()` |
| `getdel` | `key: &Text` | `Maybe<List<Byte>>` |

### Klucze i TTL (9 funkcji) {#keys-and-ttl-9-functions}

| Funkcja | Parametry (po `client`) | Typ zwracany `T` |
| --- | --- | --- |
| `expire` | `key: &Text, seconds: Int` | `Bool` |
| `pexpire` | `key: &Text, millis: Int` | `Bool` |
| `persist` | `key: &Text` | `Bool` |
| `ttl` | `key: &Text` | `Int` |
| `pttl` | `key: &Text` | `Int` |
| `type_of` | `key: &Text` | `Text` |
| `rename` | `src: &Text, dst: &Text` | `()` |
| `unlink` | `keys: &[Text]` | `Int` |
| `scan` | `cursor: Int, match_pattern: Maybe<&Text>, count: Maybe<Int>` | `(Int, List<Text>)` |

### Listy (6 funkcji) {#lists-6-functions}

| Funkcja | Parametry (po `client`) | Typ zwracany `T` |
| --- | --- | --- |
| `lpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `rpush` | `key: &Text, values: &[List<Byte>]` | `Int` |
| `lpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `rpop` | `key: &Text` | `Maybe<List<Byte>>` |
| `lrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `llen` | `key: &Text` | `Int` |

### Mapy (5 funkcji) {#hashes-5-functions}

| Funkcja | Parametry (po `client`) | Typ zwracany `T` |
| --- | --- | --- |
| `hset` | `key: &Text, field: &Text, value: &[Byte]` | `Int` |
| `hget` | `key: &Text, field: &Text` | `Maybe<List<Byte>>` |
| `hdel` | `key: &Text, fields: &[Text]` | `Int` |
| `hgetall` | `key: &Text` | `Map<Text, List<Byte>>` |
| `hincr_by` | `key: &Text, field: &Text, delta: Int` | `Int` |

### Zbiory (4 funkcje) {#sets-4-functions}

| Funkcja | Parametry (po `client`) | Typ zwracany `T` |
| --- | --- | --- |
| `sadd` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `srem` | `key: &Text, members: &[List<Byte>]` | `Int` |
| `smembers` | `key: &Text` | `List<List<Byte>>` |
| `sismember` | `key: &Text, member: &[Byte]` | `Bool` |

### Zbiory uporządkowane (3 funkcje) {#sorted-sets-3-functions}

| Funkcja | Parametry (po `client`) | Typ zwracany `T` |
| --- | --- | --- |
| `zadd` | `key: &Text, member: &[Byte], score: Float` | `Int` |
| `zrange` | `key: &Text, start: Int, stop: Int` | `List<List<Byte>>` |
| `zscore` | `key: &Text, member: &[Byte]` | `Maybe<Float>` |

### Serwer i administracja (3 funkcje) {#server-and-admin-3-functions}

| Funkcja | Parametry (po `client`) | Typ zwracany `T` |
| --- | --- | --- |
| `ping` | *(brak)* | `()` |
| `flushdb` | *(brak)* | `()` |
| `dbsize` | *(brak)* | `Int` |

## Redis Streams (`core.redis.stream`) {#redis-streams-core-redis-stream}

`StreamEntry` wyprowadza `Eq`, `Clone` i `Debug`, deklaruje publiczne pola
`id: Text` i `fields: List<(Text, List<Byte>)>`, a także udostępnia akcesory
tylko do odczytu:

- `entry.id(&self) -> &Text` — identyfikator strumienia nadany przez serwer (np. `"1700000000000-0"`).
- `entry.fields(&self) -> &List<(Text, List<Byte>)>` — pary pole/wartość w kolejności wstawiania.

| Funkcja | Dokładna sygnatura | Opis |
| --- | --- | --- |
| `xadd` | `async fn xadd(client: &RedisClient, stream: &Text, id: &Text, fields: &[(Text, List<Byte>)]) -> Result<Text, RedisError>` | Dopisuje wpis; przekaż `id = &"*"`, aby serwer nadał identyfikator. |
| `xrange` | `async fn xrange(client: &RedisClient, stream: &Text, start: &Text, end: &Text, count: Maybe<Int>) -> Result<List<StreamEntry>, RedisError>` | Odczytuje historyczne wpisy między `start` a `end` (na przykład od `"-"` do `"+"`). |
| `xread` | `async fn xread(client: &RedisClient, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Odczytuje jedną lub więcej par `(stream_name, last_id)`; zwraca pustą listę przy upływie limitu czasu lub odpowiedzi nil. |
| `xgroup_create` | `async fn xgroup_create(client: &RedisClient, stream: &Text, group: &Text, start_id: &Text, mkstream: Bool) -> Result<(), RedisError>` | Tworzy grupę konsumentów, opcjonalnie tworząc strumień (`MKSTREAM`). |
| `xreadgroup` | `async fn xreadgroup(client: &RedisClient, group: &Text, consumer: &Text, streams: &[(Text, Text)], count: Maybe<Int>, block_ms: Maybe<Int>) -> Result<List<(Text, List<StreamEntry>)>, RedisError>` | Konsumuje wpisy `(stream_name, id_or_">")` jako `consumer` w grupie `group`. |
| `xack` | `async fn xack(client: &RedisClient, stream: &Text, group: &Text, ids: &[Text]) -> Result<Int, RedisError>` | Potwierdza przetworzone identyfikatory wpisów; zwraca liczbę potwierdzonych wpisów. |

### Przykład grupy konsumentów strumieni {#streams-consumer-group-example}

```verum
mount core.redis.{
    RedisClient, RedisError, xack, xadd, xgroup_create, xreadgroup,
};

async fn process_one_event(client: &RedisClient) -> Result<(), RedisError> {
    xgroup_create(client, &"events", &"workers", &"0", true).await?;

    let fields: List<(Text, List<Byte>)> = [
        ("kind", "order.created".as_bytes().to_list()),
        ("order_id", "42".as_bytes().to_list()),
    ];
    let _msg_id = xadd(client, &"events", &"*", fields.as_slice()).await?;

    let streams: List<(Text, Text)> = [("events", ">")];
    let batches = xreadgroup(
        client, &"workers", &"worker-1", streams.as_slice(),
        Maybe.Some(10), Maybe.Some(1000),
    ).await?;

    let mut ack_ids: List<Text> = List.new();
    for (_stream, entries) in batches.iter() {
        for entry in entries.iter() {
            assert(!entry.fields().is_empty());
            ack_ids.push(entry.id().clone());
        }
    }
    let _ = xack(client, &"events", &"workers", ack_ids.as_slice()).await?;
    Result.Ok(())
}
```

## Pub/Sub (`core.redis.pubsub`) {#pub-sub-core-redis-pubsub}

`core.redis.pubsub` definiuje typ sumaryczny `PubSubMessage` oraz funkcję `publish`:

```verum
@derive(Eq, Clone, Debug)
public type PubSubMessage is
    | Message { public channel: Text, public payload: List<Byte> }
    | PMessage { public pattern: Text, public channel: Text, public payload: List<Byte> }
    | Subscribed { public channel: Text, public total_subscriptions: Int }
    | Unsubscribed { public channel: Text, public total_subscriptions: Int }
    | PSubscribed { public pattern: Text, public total_subscriptions: Int }
    | PUnsubscribed { public pattern: Text, public total_subscriptions: Int };

pub async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

`publish` wysyła bezpieczne binarnie polecenie `PUBLISH` i zwraca liczbę
subskrybentów, którzy otrzymali wiadomość.

:::warning{title="Wyłącznie publikujący — brak pętli subskrybenta"}
`core.redis.pubsub` udostępnia obecnie wyłącznie funkcję `publish` oraz typ
`PubSubMessage`. Dedykowana pętla połączeniowa `Subscriber` / `SUBSCRIBE` /
`PSUBSCRIBE` nie jest zaimplementowana, a pulowany `RedisClient` pomija
poza-pasmowe ramki `RespValue.Push(_)` podczas zwykłych odczytów żądanie/odpowiedź.
:::

## Transakcje (`core.redis.transaction`) {#transactions-core-redis-transaction}

`run_simple` — reeksportowane z `core.redis` jako **`transaction_run`** — wysyła
opcjonalne `WATCH`, `MULTI`, wszystkie zakolejkowane polecenia oraz `EXEC` jako
jedną partię potokową na pojedynczym połączeniu z puli:

```verum
@derive(Clone, Debug)
public type TxResult is
    | Committed(List<RespValue>)
    | Aborted;

pub async fn run_simple(
    client:      &RedisClient,
    watch_keys:  &[Text],
    queued_cmds: &List<List<Text>>,
) -> Result<TxResult, RedisError>;
```

`TxResult` implementuje `Clone`, `Debug`, `PartialEq` i `Eq`. Ponieważ `run_simple` przesyła potokowo `WATCH`, `MULTI`, polecenia i `EXEC`
razem, nie pozwala na odczyt wartości pośrednich między `WATCH` a `MULTI`.
Dla interaktywnych pętli porównania-i-zamiany użyj skryptów Lua (`eval` /
`evalsha`), aby uzyskać atomowość w jednej rundzie.

## Skrypty Lua (`core.redis.script`) {#lua-scripting-core-redis-script}

Wszystkie pięć funkcji pomocniczych ma charakter `async` i jest reeksportowanych
w `core.redis`:

| Funkcja | Dokładna sygnatura | Opis |
| --- | --- | --- |
| `script_load` | `async fn script_load(client: &RedisClient, source: &Text) -> Result<Text, RedisError>` | Ładuje skrypt Lua do pamięci podręcznej serwera i zwraca jego szesnastkowy skrót SHA-1. |
| `eval` | `async fn eval(client: &RedisClient, source: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Wykonuje `source` po stronie serwera z `KEYS` oraz bezpiecznym binarnie `ARGV`. |
| `evalsha` | `async fn evalsha(client: &RedisClient, sha: &Text, keys: &[Text], args: &[List<Byte>]) -> Result<RespValue, RedisError>` | Wykonuje wcześniej załadowany skrypt według skrótu SHA-1. |
| `script_exists` | `async fn script_exists(client: &RedisClient, sha: &Text) -> Result<Bool, RedisError>` | Sprawdza, czy `sha` jest zbuforowany na serwerze. |
| `script_flush` | `async fn script_flush(client: &RedisClient) -> Result<(), RedisError>` | Czyści pamięć podręczną skryptów po stronie serwera. |

## Kodek sieciowy RESP2 / RESP3 (`core.redis.protocol`) {#resp2-resp3-wire-codec-core-redis-protocol}

`core.redis.protocol` modeluje wszystkie 16 kształtów ramek RESP2/RESP3 jako
`RespValue` (`@derive(PartialEq, Clone, Debug)`): `SimpleString(Text)`,
`Error_(Text)`, `Integer(Int)`, `BulkString(List<Byte>)`, `NullBulk`,
`NullArray`, `Array(List<RespValue>)`, `Boolean(Bool)`, `Double(Float)`,
`BigNumber(Text)`, `BulkError { public code: Text, public message: Text }`,
`VerbatimString { public format: Text, public content: Text }`,
`MapValue(List<(RespValue, RespValue)>)`, `SetValue(List<RespValue>)`,
`Push(List<RespValue>)` oraz `Nil_`.

`Error_` i `Nil_` mają końcowe podkreślenia, aby uniknąć kolizji z preludium.
`NullBulk` (`$-1\r\n`), `NullArray` (`*-1\r\n`) i `Nil_` (`_\r\n`) pozostają
odrębne od pustych `BulkString` / `Array`.

- **Kodowanie:** `encode(&RespValue) -> List<Byte>`, `encode_command(&List<List<Byte>>) -> List<Byte>`, `encode_command_text(&[Text]) -> List<Byte>`.
- **Dekodowanie:** `cursor_new(bytes: List<Byte>) -> Cursor` (`Cursor` wyprowadza `Clone` i `Debug`), `decode(&Cursor) -> Result<(RespValue, Cursor), RespError>` oraz `Cursor.remaining_bytes(&self) -> List<Byte>`. Ogranicza głębokość zagnieżdżenia do 64, a napisy typu bulk do 512 MiB.
- **`RespError` (8 wariantów, `Display`, `Debug`, `Clone`, `PartialEq`, `Eq`):** `UnexpectedEof`, `InvalidPrefix(Byte)`, `InvalidUtf8(Text)`, `InvalidInteger(Text)`, `InvalidBulkLength(Int)`, `InvalidArrayLength(Int)`, `TooDeep { depth: Int, limit: Int }`, `TooLarge { size: Int, limit: Int }`.

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `protocol.vr` | **partial** | [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) oraz [core-tests/redis/codec](https://github.com/verum-lang/verum/tree/main/core-tests/redis/codec) — pełne 16-wariantowe przebiegi kodowania/dekodowania RESP2/RESP3 w obie strony, kodowanie poleceń, potokowy `Cursor` oraz pokrycie `RespError` w interpreterze. |
| `client.vr` | **undocumented** | Transport TCP, uzgadnianie RESP3/RESP2, pula połączeń LIFO ograniczona semaforem oraz potokowanie. |
| `commands.vr` | **undocumented** | 46 typowanych opakowań poleceń dla napisów, kluczy, list, map, zbiorów, zbiorów uporządkowanych oraz administracji serwerem. |
| `pubsub.vr` | **partial** | [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) — warianty `PubSubMessage` oraz powierzchnia `publish` pokryte w interpreterze. |
| `transaction.vr` | **partial** | [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) — `TxResult` oraz powierzchnia potokowego `run_simple` (`transaction_run`) pokryte w interpreterze. |
| `stream.vr` | **partial** | [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) — akcesory `StreamEntry` oraz powierzchnia poleceń strumieniowych pokryte w interpreterze. |
| `script.vr` | **undocumented** | `script_load`, `eval`, `evalsha`, `script_exists` oraz `script_flush`. |

## Zobacz także {#see-also}

- [`core.cache`](/pl/docs/stdlib/cache) — abstrakcja `CacheBackend` i `RedisCacheAdapter`.
- [`core.net`](/pl/docs/stdlib/net) — transport `TcpStream` leżący pod `RedisClient`.
- [`core.sync`](/pl/docs/stdlib/sync) — prymitywy `RwLock` i `Semaphore` stanowiące zaplecze puli połączeń.
- [`core.async`](/pl/docs/stdlib/async) — model asynchronicznego środowiska wykonawczego.
