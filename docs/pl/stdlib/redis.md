---
sidebar_position: 22
title: redis
description: "Wielozadaniowy podsystem Redis — klient RESP3 + polecenia + pub/sub + strumienie + transakcje + skrypty."
status: regression-only
locale: "pl"
canonicalId: "stdlib/redis"
canonicalSha256: "d35cd1e5e28c14c7"
slug: "/pl/docs/stdlib/redis"
---

# `core.redis` — Wielozadaniowy podsystem Redis {#core-redis-multi-purpose-redis-subsystem}

Klient Redis wysyła polecenia RESP2 i RESP3 przez protokół TCP. Biblioteka
standardowa udostępnia funkcje pomocnicze dla pamięci podręcznej (cache), pub/sub,
strumieni, transakcji oraz skryptów.

## Kompozycja architektoniczna {#architectural-composition}

Moduł protokołu koduje polecenia i dekoduje odpowiedzi. Klient wykorzystuje
semafor do ograniczania współbieżnych żądań oraz pulę bezczynnych połączeń TCP.
Każde polecenie lub potok (pipeline) utrzymuje jedno zezwolenie aż do otrzymania
końcowej odpowiedzi. Błąd odczytu z gniazda, zapisu do niego lub dekodowania powoduje
odrzucenie połączenia i zwolnienie zezwolenia. Kolejne żądanie może otworzyć nowe
połączenie.

**Komponuje się z** niższymi podsystemami biblioteki standardowej:

| Zależność | Co dostarcza |
|---|---|
| `core.net.tcp` | Transport |
| `core.async` | Współbieżność |
| `core.sync.{rwlock, semaphore}` | Prymitywy puli |

Zero nowych prymitywów niskiego poziomu — każda kwestia protokołu jest
delegowana do kanonicznego podsystemu.

## Struktura modułu {#layout}

| Plik | Zawartość |
|---|---|
| `protocol.vr` | Ramkowanie RESP2 / RESP3 (`RespValue`, `RespError`, `encode`, `decode`) |
| `client.vr` | `RedisClient`, `RedisConfig`, `RedisError`, `connect`, `connect_url`, `exec`, `exec_bytes`, `exec_pipeline` |
| `commands.vr` | Typowane nakładki na standardowy zestaw poleceń |
| `pubsub.vr` | `PubSubMessage`, `publish` + pętle subskrybenta |
| `transaction.vr` | `TxResult`, skrypty MULTI/EXEC |
| `stream.vr` | `StreamEntry`, `xadd` / `xrange` / `xread` / `xreadgroup` / `xack` / `xgroup_create` |
| `script.vr` | `script_load`, `eval`, `evalsha`, `script_exists`, `script_flush` |

## Model protokołu RESP {#resp-protocol-model}

```verum
// RESP3, a nie RESP2: szesnaście gałęzi, a wartość pusta (null) jest osobnym
// wariantem zamiast wartości `Maybe` wewnątrz ładunku.
public type RespValue is
    | SimpleString(Text)                  // "+OK"
    | Error_(Text)                        // "-ERR msg"  (końcowy _)
    | Integer(Int)                        // ":42"
    | BulkString(List<Byte>)              // "$N\r\n..."
    | NullBulk                            // "$-1"
    | NullArray                           // "*-1"
    | Array(List<RespValue>)              // "*N\r\n..."
    | Boolean(Bool)                       // "#t" / "#f"
    | Double(Float)                       // ","
    | BigNumber(Text)                     // "("
    | BulkError { code: Text, message: Text }
    | VerbatimString { format: Text, content: Text }
    | MapValue(List<(RespValue, RespValue)>)
    | SetValue(List<RespValue>)
    | Push(List<RespValue>)               // pozapasmowe, pub/sub
    | Nil_;

public type RespError is
    | UnexpectedEof
    | InvalidPrefix(Byte)                 // niesie błędny bajt
    | InvalidUtf8(Text)
    | InvalidInteger(Text)
    | InvalidBulkLength(Int)
    | InvalidArrayLength(Int)
    | TooDeep  { depth: Int, limit: Int }
    | TooLarge { size: Int, limit: Int };
```

`RespValue` implementuje `PartialEq`. Dwie odpowiedzi są równe wtedy, gdy ich
warianty pasują do siebie, a ich ładunki są sobie równe. Tablice, zbiory i mapy
porównują przechowywane wpisy w kolejności. Wartość `Double` z ładunkiem NaN
jest nierówna samej sobie, w tym także wewnątrz zagnieżdżonych odpowiedzi.

Dwie nazwy mają końcowe podkreślenie — `Error_` i `Nil_` — ponieważ
formy bez podkreślenia kolidują z preludium (prelude).

Wartość pusta (null) jest wariantem, a nie typem `Maybe` w ładunku: `NullBulk`
i `NullArray` różnią się od pustego `BulkString` lub `Array`, co jest
rozróżnieniem dokonywanym przez Redisa, które typ `Maybe<List<Byte>>` by spłaszczył.

Każdy błąd parsowania nazywa to, co napotkał. `InvalidPrefix` niesie bajt,
`TooDeep` i `TooLarge` niosą zarówno wartość, jak i limit — dzięki czemu
wywołujący zgłasza niepowodzenie bez ponownego odczytywania ramki. Nie ma
ogólnego błędu `InvalidFrame` ani `IntegerOverflow`.

Dekoder jest bezpieczny binarnie (binary-safe): `BulkString` przechowuje `List<Byte>`
i zachowuje ładunki niebędące UTF-8 bajt po bajcie. Konwersja UTF-8 następuje na
granicy poleceń wyższej warstwy.

## RedisClient {#redisclient}

```verum
public type RedisConfig is {
    address:            Text,               // "host:port", jedno pole
    username:           Maybe<Text>,
    password:           Maybe<Text>,
    db:                 Int { >= 0, <= 15 },
    pool_size:          Int { >= 1, <= 1024 },
    command_timeout_ms: Int { >= 1 },
    connect_timeout_ms: Int { >= 1 },
    tls:                Bool,
    cluster_mode:       Bool,
    max_redirects:      Int { >= 1, <= 32 },
    client_name:        Maybe<Text>,
};

public async fn connect(config: RedisConfig) -> Result<RedisClient, RedisError>;
public async fn connect_url(url: &Text) -> Result<RedisClient, RedisError>;
public fn redis_config_default() -> RedisConfig;
```

`connect_timeout_ms` określa jeden budżet połączenia dla wszystkich rozwiązanych
punktów końcowych. `command_timeout_ms` ustawia osobno limity czasu odczytu i zapisu
blokującego gniazda. Potok (pipeline) może obejmować kilka odczytów.

Dla transportu TCP użyj schematu `redis://`. Adres URL `rediss://` lub `tls = true`
zwraca błąd sieciowy, zanim klient otworzy gniazdo lub prześle poświadczenia.
Klient negocjuje protokół RESP3 za pomocą `HELLO 3`. Serwer zgłaszający, że `HELLO`
jest nieznanym poleceniem, uruchamia uwierzytelnianie RESP2. Odrzucenie
uwierzytelnienia jest zwracane wywołującemu.

Gdy włączone jest `cluster_mode`, `exec` zgłasza odpowiedź serwera `MOVED` lub `ASK`
jako `RedisError.Backend`. Wywołujący decyduje, czy za nią podążyć.
`RedisError.RedirectLoop` niesie publiczny licznik `hops`.
`RedisError.TypeMismatch` niesie publiczne nazwy typów `expected` i `found`.
Domyślna konfiguracja łączy się z `127.0.0.1:6379`, wybiera bazę danych 0 i
zezwala na 16 współbieżnych poleceń. Oba ustawienia limitów czasu wynoszą
domyślnie 5000 milisekund.

## Powierzchnia wykonywania poleceń {#command-execution-surface}

| Funkcja | Przeznaczenie |
|---|---|
| `exec(client, args)` | Argumenty tekstowe i zdekodowana odpowiedź `RespValue` |
| `exec_bytes(client, args)` | Argumenty binarne jako `List<List<Byte>>` i zdekodowana odpowiedź `RespValue` |
| `exec_pipeline(client, batches)` | Uporządkowane odpowiedzi `List<RespValue>` na jednym połączeniu z puli |

Typowane nakładki w `commands.vr` stanowią zalecany punkt wejścia —
enkapsulują formatowanie argumentów i parsowanie odpowiedzi dla typowego zestawu
poleceń (`GET`, `SET`, `INCR`, `LPUSH`, `ZADD` itp.). Sięgaj po surowe `exec`
tylko wtedy, gdy potrzebujesz polecenia bez nakładki lub niestandardowego kształtu
odpowiedzi.

## Strumienie (kolejka zdarzeń) {#streams-event-queue}

```verum
public type StreamEntry is { id: Text, fields: List<(Text, List<Byte>)> };
```

| funkcja | parametry | zwraca |
|---|---|---|
| `xadd` | `client, key, entry` | `Result<Text, RedisError>` |
| `xrange` | `client, key, start, end` | `Result<List<StreamEntry>, RedisError>` |
| `xread` | `client, keys, last_ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xreadgroup` | `client, group, consumer, keys, ids, count, block_ms` | `Result<Map<Text, List<StreamEntry>>, RedisError>` |
| `xack` | `client, key, group, ids` | `Result<Int, RedisError>` |
| `xgroup_create` | `client, key, group, start_id, mkstream` | `Result<(), RedisError>` |


Semantyka strumieni odpowiada Redis 5+: dziennik tylko do dopisywania (append-only)
kluczowany per strumień, potwierdzenia grup konsumentów, opcjonalne `MKSTREAM` przy
pierwszym utworzeniu grupy. Typowane `xread` / `xreadgroup` blokują na bazowym
gnieździe do czasu odpowiedzi lub przekroczenia limitu czasu gniazda. Wywołujący
oczekują wyniku przez `await`.

## Pub/Sub {#pub-sub}

```verum
// Typ sumaryczny, a nie rekordowy: strumień przesyła potwierdzenia subskrypcji
// i rezygnacji obok ładunków, a odbiorca musi dopasować wzorzec do tego, co otrzymał.
public type PubSubMessage is
    | Message  { channel: Text, payload: List<Byte> }
    | PMessage { pattern: Text, channel: Text, payload: List<Byte> }
    | Subscribed    { channel: Text, total_subscriptions: Int }
    | Unsubscribed  { channel: Text, total_subscriptions: Int }
    | PSubscribed   { pattern: Text, total_subscriptions: Int }
    | PUnsubscribed { pattern: Text, total_subscriptions: Int };

public async fn publish(
    client:  &RedisClient,
    channel: &Text,
    payload: &[Byte],
) -> Result<Int, RedisError>;
```

Subskrypcja pobiera dane z `RedisClient` przez dedykowane połączenie
(oddzielne od puli poleceń — semantyka pub/sub Redisa wymaga, aby połączenie
pozostawało w trybie subskrypcji aż do `UNSUBSCRIBE`).

## Transakcje {#transactions}

`MULTI` / `EXEC` poprzez `transaction.run_simple`, reeksportowane z
`core.redis` pod nazwą **`transaction_run`** — właśnie ten alias widzi
`mount core.redis.{...}`. Zwraca ono `TxResult`. W celu uzyskania optymistycznej
współbieżności (CAS oparty na `WATCH`), przejdź do surowego `exec` i zarządzaj nią
ręcznie — nie istnieje typowana nakładka.

## Skrypty (Lua) {#scripting-lua}

```verum
// Wszystkie pięć funkcji to `async`.
public async fn script_load(client, source) -> Result<Text, RedisError>;
public async fn eval(client, source, keys, args) -> Result<RespValue, RedisError>;
public async fn evalsha(client, sha1, keys, args) -> Result<RespValue, RedisError>;
public async fn script_exists(client, sha: &Text) -> Result<Bool, RedisError>;
public async fn script_flush(client) -> Result<(), RedisError>;
```

Standardowy cykl `SCRIPT LOAD` / `EVALSHA`; skrót SHA skryptu jest
zwracany przez `script_load` i używany przez `evalsha` w celu uzyskania
zoptymalizowanej szybkiej ścieżki.

## Status {#status}

| Plik | Status |
|---|---|
| `protocol.vr` | **regression-only** — kompletne ramkowanie RESP2 + RESP3 — [core-tests/redis/protocol](https://github.com/verum-lang/verum/tree/main/core-tests/redis/protocol) |
| `client.vr` | Transport TCP, pulowane polecenia i potoki |
| `commands.vr` | **undocumented** — typowe polecenia opakowane; długi ogon TBD — brak jeszcze zestawu testów zgodności |
| `pubsub.vr` | **unverified** — publikacja + pętle subskrybenta — [core-tests/redis/pubsub](https://github.com/verum-lang/verum/tree/main/core-tests/redis/pubsub) |
| `transaction.vr` | **unverified** — opakowane MULTI/EXEC; CAS oparty na WATCH TBD — [core-tests/redis/transaction](https://github.com/verum-lang/verum/tree/main/core-tests/redis/transaction) |
| `stream.vr` | **unverified** — pełna powierzchnia XADD/XREAD/XREADGROUP/XACK — [core-tests/redis/stream](https://github.com/verum-lang/verum/tree/main/core-tests/redis/stream) |
| `script.vr` | **undocumented** — pełna powierzchnia SCRIPT LOAD/EVAL/EVALSHA — brak jeszcze zestawu testów zgodności |

## Integracja z `core.cache` {#integration-with-core-cache}

`core.cache.adapters.redis` to adapter abstrakcyjnej pamięci podręcznej, który
ponownie udostępnia podzbiór `core.redis` poprzez protokół `CacheBackend`.
Obowiązuje tu ta sama dyscyplina kompozycji co w każdym innym adapterze —
deleguje kwestie poziomu protokołu do `core.redis`, a w górę udostępnia
wyłącznie metody o kształcie `CacheBackend`.
