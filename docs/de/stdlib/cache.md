---
sidebar_position: 7
locale: "de"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/de/docs/stdlib/cache"
title: "cache"
description: "Backend-unabhängiges Cache-Subsystem — CacheBackend-Protokoll, CacheValue- und CacheTtl-Modelle, typisierte asynchrone Hilfsfunktionen, MemoryCache-In-Memory-LRU/TTL-Adapter und RedisCacheAdapter über core.redis."
status: partial
status_detail: "core-tests/cache/types deckt CacheValue, CacheTtl und CacheError ab, und core-tests/cache/memory prüft MemoryCache (alle acht CacheBackend-Primitive, LRU-Verdrängung, monotonen TTL-Ablauf und typisierte asynchrone Hilfsfunktionen) im Interpreter; Live-Netzwerk-Roundtrips für RedisCacheAdapter erfordern einen externen Redis-Server."
---

# `core.cache` — Abstraktes Cache-Subsystem {#core-cache-abstract-cache-subsystem}

`core.cache` definiert eine backend-unabhängige Cache-Schnittstelle, die sauber
auf zwei Ringe aufgeteilt ist:

- **`core.cache` und `core.cache.types`** liegen auf **Ring 3 (runtime)** — sie
  stellen das `CacheBackend`-Protokoll, `CacheValue`, `CacheTtl`, `CacheError`
  und generische asynchrone Hilfsfunktionen ohne Abhängigkeit von einem
  konkreten Netzwerkspeicher bereit.
- **`core.cache.adapters`** liegt auf **Ring 5 (domain)** — es bindet
  `CacheBackend` an konkrete Speicher-Backends: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory)
  (threadsicherer In-Memory-LRU- + monotoner TTL-Cache, ebenfalls aus
  `core.cache` re-exportiert) und `RedisCacheAdapter` über
  [`core.redis`](/de/docs/stdlib/redis).

Anwendungscode programmiert gegen `C: CacheBackend` und wählt beim Start einen
konkreten Adapter aus. Adapter re-implementieren niemals Wire-Framing oder
Verbindungspooling; sie delegieren direkt an das zugrundeliegende Subsystem.

## Schnellstart {#quick-start}

### Reine Werte- und TTL-Hilfsfunktionen (ohne Server ausführbar) {#pure-value-and-ttl-helpers}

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

### Generische Cache-Aside-Hilfsfunktion über `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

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

    // Aus dem Primärspeicher berechnen oder abrufen, dann 5 Minuten cachen.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### In-Memory-Cache mit `MemoryCache` (ohne Server ausführbar) {#in-memory-cache-quick-start}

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

### `RedisCacheAdapter` verbinden und auf `core.redis` hinabsteigen {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text schreibt UTF-8-Bytes; get_text dekodiert sowohl TextValue als auch UTF-8-Bytes.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Atomares Zähler-Inkrement über CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Den zugrundeliegenden RedisClient für Redis-spezifische Befehle wie SADD ausleihen.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Das passende Caching-Muster wählen {#choosing-a-caching-pattern}

| Bedarf | API | Hinweise |
|---|---|---|
| UTF-8-Strings oder JSON-Nutzlasten cachen | `get_text` / `set_text` mit `CacheTtl` | Akzeptiert beim Lesen sowohl `TextValue` als auch UTF-8-`Bytes` |
| Rohe binäre Blobs cachen | `get_bytes` / `set_bytes` | Vermeidet den Overhead der UTF-8-Validierung |
| Atomare Rate-Limit- oder Trefferzähler | `cache.incr_by(&key, delta)` | Gibt den aktualisierten vorzeichenbehafteten `Int`-Zähler zurück |
| Einmaliges Lesen mit sofortiger Verdrängung | `get_and_delete` | Nützlich für Einmal-Tokens oder Nonce-Caches |
| Backend-spezifische Redis-Befehle (`SADD`, Streams, Pub/Sub) | `cache.client()` + `core.redis.commands` | Sauberer Abstieg ohne Umgehung der Verbindungsverwaltung |

## Modullayout {#module-layout}

| Modul | Ring | Exporte |
| --- | --- | --- |
| `core.cache` | 3 | Wurzel-Re-Exporte von `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Protokoll, Werte-/TTL-/Fehlerdefinitionen und generische asynchrone Hilfsfunktionen. |
| `core.cache.adapters` | 5 | Re-exportiert `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | Thread-sichere In-Memory-LRU- + monotone TTL-`CacheBackend`-Implementierung `MemoryCache`. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter`, der `CacheBackend` über `core.redis.RedisClient` implementiert. |

## Werte- und TTL-Modell {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` leitet `Eq`, `Clone` und `Debug` ab:

| Variante | Nutzlast | Typischer Einsatz |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Rohe binäre Nutzlast oder Wire-Level-Bytes, die von byteorientierten Speichern zurückgegeben werden. |
| `TextValue` | `(Text)` | UTF-8-Text (z. B. serialisiertes JSON). |
| `Counter` | `(Int)` | Vorzeichenbehafteter Ganzzahlzähler, gepaart mit atomarem `incr_by`. |
| `StringSet` | `(List<Text>)` | Mitglieder einer Markierungs- oder Invalidierungsgruppe. |

`cache_value_kind(v: &CacheValue) -> Text` gibt `"Bytes"`, `"TextValue"`,
`"Counter"` oder `"StringSet"` zurück.

### `CacheTtl` {#cachettl}

`CacheTtl` leitet `Eq` und `Debug` ab und implementiert `Clone`. Verfeinerte
Ganzzahl-Nutzlasten weisen nichtpositive Ablaufzeiten zurück:

| Variante | Nutzlast | Bedeutung |
| --- | --- | --- |
| `Persistent` | *(keine)* | Kein Ablauf; bleibt bestehen, bis überschrieben oder verdrängt. |
| `Seconds` | `(Int { >= 1 })` | Läuft nach mindestens 1 Sekunde ab. |
| `Millis` | `(Int { >= 1 })` | Läuft nach mindestens 1 Millisekunde ab. |

| Hilfsfunktion | Signatur | Verhalten |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` für `Persistent`; rundet `Millis(ms)` über `(ms + 999) / 1000` auf. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` für `Persistent`; multipliziert `Seconds(s)` mit `1000`. |

## Fehlertaxonomie {#error-taxonomy}

`CacheError` implementiert `Display`, `Debug`, `Clone`, `PartialEq` und `Eq`
(strukturelle Gleichheit über Varianten und Nutzlasten hinweg):

| Variante | Felder / Nutzlast | Bedeutung |
| --- | --- | --- |
| `NotFound` | `(Text)` | Schlüssel fehlt oder ist abgelaufen. |
| `Network` | `(Text)` | Backend nicht erreichbar oder Transportfehler. |
| `Encoding` | `(Text)` | Wert kann für das Backend nicht kodiert werden oder gecachte Bytes sind kein gültiges UTF-8. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Gespeicherte Werteart stimmt nicht mit der angeforderten typisierten Hilfsfunktion oder dem Redis-Schlüsseltyp überein. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Wert hat die Größenobergrenze des Backends überschritten. |
| `InvalidKey` | `(Text)` | Schlüssel verletzt Namensregeln des Backends. |
| `Backend` | `(Text)` | Generischer oder nicht abgebildeter Backend-Fehler (Auth-Fehler, fehlerhafte Antwort, Weiterleitungsschleife). |

## `CacheBackend`-Protokoll {#cachebackend-protocol}

Jedes konkrete Backend implementiert acht `async`-Primitive:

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

| Primitiv | Rückgabe bei Erfolg | Semantik |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None`, wenn der Schlüssel fehlt oder abgelaufen ist. |
| `set` | `()` | Speichert oder überschreibt den Eintrag mit `ttl`. |
| `set_if_absent` | `Bool` | Speichert nur, falls der Schlüssel fehlt; `true` genau dann, wenn neu gespeichert. |
| `delete` | `Int` | Anzahl der entfernten Schlüssel (`0` oder `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Ein Eintrag pro angefordertem Schlüssel in Eingabereihenfolge. |
| `incr_by` | `Int` | Addiert `delta` atomar (initialisiert fehlende Schlüssel mit `0`); gibt den neuen Zählerstand zurück. |
| `expire` | `Bool` | Aktualisiert TTL (`Persistent` entfernt den Ablauf); `false`, falls der Schlüssel nicht existiert. |
| `ping` | `()` | Health-Check-Roundtrip zum Backend. |

## Typisierte asynchrone Hilfsfunktionen {#typed-async-helper-functions}

`core.cache` exportiert fünf generische eigenständige `async`-Funktionen auf
Basis von `CacheBackend`:

| Funktion | Signatur | Verhalten |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Akzeptiert sowohl `CacheValue.TextValue` als auch gültiges UTF-8-`CacheValue.Bytes` (sodass über `RedisCacheAdapter` gespeicherte Werte direkt hin und zurück funktionieren). Gibt bei ungültigem UTF-8 `CacheError.Encoding` und bei `Counter` oder `StringSet` `CacheError.TypeMismatch` zurück. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Gibt die `CacheValue.Bytes`-Nutzlast oder bei jeder anderen Variante `CacheError.TypeMismatch` zurück. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Verpackt `value` in `CacheValue.TextValue` und delegiert an `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Verpackt `value` in `CacheValue.Bytes` und delegiert an `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Ruft `c.get(key).await?` auf, gefolgt von `c.delete(key).await?`, falls vorhanden (zwei Operationen, kein atomares serverseitiges `GETDEL`). |

## In-Memory-Adapter (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (ebenfalls direkt aus `core.cache` re-exportiert) stellt ein
netzwerkfreies, threadsicheres (`Send` + `Sync`) `CacheBackend` bereit, das von
einem `Mutex` mit monotoner Uhr (`Instant`) für den TTL-Ablauf und optionaler
LRU-Verdrängung bei begrenzter Kapazität gestützt wird.

| Element | Signatur | Verhalten |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Erstellt einen unbegrenzten In-Memory-Cache (`Default` delegiert hierher). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Begrenzt aktive Einträge auf `max_entries` (löst bei `< 1` eine Panic aus); bereinigt zuerst abgelaufene Einträge und verdrängt dann den am längsten nicht abgerufenen Eintrag. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Gibt abgelaufene Einträge frei und liefert die aktuelle Anzahl aktiver Einträge. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Gibt `Maybe.Some(cap)` bei begrenzter Kapazität oder `Maybe.None` bei unbegrenzter Kapazität zurück. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Entfernt sofort alle abgelaufenen Einträge und gibt zurück, wie viele freigegeben wurden. |
| `clear` | `fn clear(&self)` | Entfernt alle gespeicherten Einträge. |

`MemoryCache` bewahrt exakte `CacheValue`-Varianten (`Bytes`, `TextValue`,
`Counter`, `StringSet`). Der Aufruf von `incr_by` auf einem aktiven Eintrag,
der kein `Counter` ist, liefert
`CacheError.TypeMismatch { expected: "Counter", found }`, während `set_if_absent`
auf einem abgelaufenen Schlüssel diesen als nicht vorhanden behandelt und
erfolgreich ist.

## Redis-Adapter (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Element | Signatur | Beschreibung |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(privates `inner: RedisClient`)* | `CacheBackend`-Implementierung, die an `core.redis.commands` delegiert. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Umhüllt einen bereits verbundenen `RedisClient`. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Verbindet über `core.redis.connect_url(url).await` und umhüllt in `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Leiht den zugrundeliegenden `RedisClient` für Befehle außerhalb von `CacheBackend` (Sets, Hashes, Sorted Sets, Streams, Pub/Sub, Lua-Skripte) aus. |

### Redis-Werttreue und Vorbehalte {#redis-value-fidelity-and-caveats}

- **Wertekodierung:** `set` und `set_if_absent` speichern `Bytes`,
  `TextValue` (UTF-8) und `Counter` (Dezimaltext) als Redis-String-Werte. `get`
  und `mget` geben immer `CacheValue.Bytes` zurück; verwenden Sie `get_text`, um
  UTF-8-Zeichenketten transparent zu dekodieren.
- **Zurückweisung von `StringSet`:** Die Übergabe von `CacheValue.StringSet`
  an `RedisCacheAdapter.set` oder `set_if_absent` gibt `CacheError.Encoding`
  zurück. Verwenden Sie `adapter.client()` mit
  `core.redis.commands.sadd` / `smembers` für native Redis-Sets.
- **Nicht-atomare TTL bei `set_if_absent`:** `RedisCacheAdapter.set_if_absent`
  sendet bei endlicher `ttl` ein `SET ... NX` gefolgt von `PEXPIRE` (zwei
  Redis-Befehle statt eines einzelnen atomaren `SET ... NX PX`). Bricht die
  Verbindung zwischen den Befehlen ab, kann der Schlüssel ohne TTL bestehen
  bleiben.
- **Fehlerabbildung:** `RedisError.NotFound`, `Network` und
  `TypeMismatch { expected, found }` werden 1-zu-1 abgebildet; `Auth`,
  `InvalidReply`, `RedirectLoop` und `Backend` werden auf `CacheError.Backend`
  abgebildet.

### Verteilter Lease-Erwerb und Batch-Abfragen {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` und `mget` unterstützen einfachen Lease-Erwerb und gebündelte
Lesezugriffe gegen jedes `CacheBackend`:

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

## Nebenläufigkeits- und Speichersemantik {#concurrency-and-memory-semantics}

- **Geteilter Zugriff:** `RedisCacheAdapter` delegiert an `RedisClient`, der
  seinen Pool inaktiver TCP-Verbindungen hinter einem `RwLock` schützt und
  gleichzeitig laufende Anfragen mit einem `Semaphore` begrenzt. Alle
  `CacheBackend`-Methoden übernehmen `&self`, was eine gemeinsame nebenläufige
  Nutzung über asynchrone Tasks hinweg ermöglicht.
- **Ausgeliehene Eingaben:** Schlüssel (`&Text`), Werte (`&CacheValue`) und
  Ablaufzeiten (`&CacheTtl`) werden per CBGR-geprüfter Referenz übergeben,
  sodass fehlgeschlagene Aufrufe oder nur-lesende Abfragen unnötige
  Eigentumsübertragungen vermeiden.

## Status {#status}

| Datei | Status | Hinweise |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Nur Wurzel-Re-Exporte. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — Abdeckung für `CacheValue`, `CacheTtl`, `CacheError` und `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — Interpreter-Abdeckung aller acht `CacheBackend`-Methoden, LRU-Verdrängung, TTL-Ablauf, typisierte asynchrone Hilfsfunktionen, `Send`/`Sync` und `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Dünner Adapter, der an `core.redis` delegiert. |

## Adapter-Vertrag für neue Backends {#adapter-contract-for-new-backends}

1. Fügen Sie `core/cache/adapters/<name>.vr` hinzu und implementieren Sie `CacheBackend`.
2. Delegieren Sie Wire-Protokoll, Pooling und Wiederholungsversuche an das zugrundeliegende Speichermodul, statt Transportlogik im Adapter zu duplizieren.
3. Bilden Sie Speicherfehler auf `CacheError` ab, ohne `TypeMismatch`-Feldnamen zu verlieren oder Fehlschläge zu verschlucken.
4. Fügen Sie eine Regressionssuite unter `core-tests/cache/<name>/` hinzu, die alle acht Protokollmethoden gegen einen Backend-Stub prüft.

## Siehe auch {#see-also}

- [`core.redis`](/de/docs/stdlib/redis) — vollständiger Redis-Client, typisierte Befehle, Streams, Transaktionen und Lua-Scripting.
- [`core.storage`](/de/docs/stdlib/storage) — abstraktes Objektspeicher-Protokoll.
- [`core.search`](/de/docs/stdlib/search) — abstraktes Suchindex-Protokoll.
- [`core.async`](/de/docs/stdlib/async) — von `CacheBackend` genutztes asynchrones Ausführungsmodell.
