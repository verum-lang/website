---
sidebar_position: 7
title: cache
description: "Sottosistema di cache indipendente dal backend — protocollo CacheBackend, modelli CacheValue e CacheTtl, helper asincroni tipizzati, adattatore in memoria LRU/TTL MemoryCache e RedisCacheAdapter su core.redis."
status: partial
status_detail: "core-tests/cache/types copre CacheValue, CacheTtl e CacheError, mentre core-tests/cache/memory esercita MemoryCache (tutte e otto le primitive di CacheBackend, rimozione LRU, scadenza TTL monotonica e helper asincroni tipizzati) sull'interprete; i round-trip di rete dal vivo di RedisCacheAdapter richiedono un server Redis esterno."
locale: "it"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/it/docs/stdlib/cache"
---

# `core.cache` — Sottosistema di cache astratto {#core-cache-abstract-cache-subsystem}

`core.cache` definisce un'interfaccia di cache indipendente dal backend, suddivisa nettamente su due ring:

- **`core.cache` e `core.cache.types`** risiedono al **Ring 3 (runtime)** — fornendo il protocollo `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError` e helper asincroni generici senza alcuna dipendenza da archivi di rete concreti.
- **`core.cache.adapters`** risiede al **Ring 5 (domain)** — collegando `CacheBackend` a backend di archiviazione concreti: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (cache in memoria thread-safe con LRU + TTL monotonico, riesportata anche da `core.cache`) e `RedisCacheAdapter` su [`core.redis`](/it/docs/stdlib/redis).

Il codice applicativo programma contro `C: CacheBackend`, scegliendo un adattatore concreto all'avvio. Gli adattatori non reimplementano mai il framing di rete né il pooling delle connessioni; delegano direttamente al sottosistema sottostante.

## Avvio rapido {#quick-start}

### Helper puri per valori e TTL (eseguibili senza un server) {#pure-value-and-ttl-helpers}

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

### Helper generico cache-aside su `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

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

    // Calcola o recupera dall'archivio primario, quindi salva in cache per 5 minuti.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Cache in memoria con `MemoryCache` (eseguibile senza un server) {#in-memory-cache-quick-start}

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

### Connessione di `RedisCacheAdapter` e accesso diretto a `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text scrive byte UTF-8; get_text decodifica sia TextValue sia Bytes UTF-8.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Incremento atomico del contatore tramite CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Prende in prestito il RedisClient sottostante per comandi esclusivi di Redis come SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Scegliere un pattern di caching {#choosing-a-caching-pattern}

| Esigenza | API | Note |
|---|---|---|
| Memorizzare in cache stringhe UTF-8 o payload JSON | `get_text` / `set_text` con `CacheTtl` | Accetta in lettura sia `TextValue` sia `Bytes` UTF-8 |
| Memorizzare in cache blob binari grezzi | `get_bytes` / `set_bytes` | Evita il sovraccarico della validazione UTF-8 |
| Contatori atomici per rate-limit o accessi | `cache.incr_by(&key, delta)` | Restituisce il contatore `Int` con segno aggiornato |
| Consumo ed espulsione in una singola lettura | `get_and_delete` | Utile per token monouso o cache di nonce |
| Comandi Redis specifici del backend (`SADD`, stream, pub/sub) | `cache.client()` + `core.redis.commands` | Accesso diretto pulito senza aggirare la gestione delle connessioni |

## Struttura dei moduli {#module-layout}

| Modulo | Ring | Esportazioni |
| --- | --- | --- |
| `core.cache` | 3 | Riesportazioni alla radice di `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Protocollo, definizioni di valori/TTL/errori e funzioni helper asincrone generiche. |
| `core.cache.adapters` | 5 | Riesporta `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | Implementazione di `CacheBackend` thread-safe in memoria con LRU + TTL monotonico di `MemoryCache`. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter` che implementa `CacheBackend` su `core.redis.RedisClient`. |

## Modello dei valori e dei TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` deriva `Eq`, `Clone` e `Debug`:

| Variante | Payload | Uso tipico |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Payload binario grezzo o byte a livello di rete restituiti da archivi orientati ai byte. |
| `TextValue` | `(Text)` | Testo UTF-8 (ad esempio JSON serializzato). |
| `Counter` | `(Int)` | Contatore intero con segno abbinato a `incr_by` atomico. |
| `StringSet` | `(List<Text>)` | Membri per etichettatura o gruppi di invalidazione. |

`cache_value_kind(v: &CacheValue) -> Text` restituisce `"Bytes"`, `"TextValue"`, `"Counter"` o `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` deriva `Eq` e `Debug` e implementa `Clone`. I payload interi raffinati rifiutano durate di scadenza non positive:

| Variante | Payload | Significato |
| --- | --- | --- |
| `Persistent` | *(nessuno)* | Nessuna scadenza; persiste finché non viene sovrascritto o espulso. |
| `Seconds` | `(Int { >= 1 })` | Scade dopo almeno 1 secondo. |
| `Millis` | `(Int { >= 1 })` | Scade dopo almeno 1 millisecondo. |

| Helper | Firma | Comportamento |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` per `Persistent`; arrotonda `Millis(ms)` per eccesso tramite `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` per `Persistent`; moltiplica `Seconds(s)` per `1000`. |

## Tassonomia degli errori {#error-taxonomy}

`CacheError` implementa `Display`, `Debug`, `Clone`, `PartialEq` ed `Eq` (uguaglianza strutturale tra varianti e payload):

| Variante | Campi / Payload | Significato |
| --- | --- | --- |
| `NotFound` | `(Text)` | Chiave assente o scaduta. |
| `Network` | `(Text)` | Backend irraggiungibile o errore di trasporto. |
| `Encoding` | `(Text)` | Il valore non può essere codificato per il backend oppure i byte nella cache non sono UTF-8 valido. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Il tipo del valore memorizzato non corrisponde all'helper tipizzato richiesto o al tipo della chiave Redis. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Il valore ha superato il limite di dimensione del backend. |
| `InvalidKey` | `(Text)` | La chiave ha violato i vincoli di denominazione del backend. |
| `Backend` | `(Text)` | Errore generico o non mappato del backend (errore di autenticazione, risposta malformata, ciclo di reindirizzamenti). |

## Protocollo `CacheBackend` {#cachebackend-protocol}

Ogni backend concreto implementa otto primitive `async`:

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

| Primitiva | Valore restituito in caso di successo | Semantica |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None` quando la chiave è assente o scaduta. |
| `set` | `()` | Memorizza o sovrascrive la voce con `ttl`. |
| `set_if_absent` | `Bool` | Memorizza solo se la chiave è assente; `true` se e solo se appena memorizzata. |
| `delete` | `Int` | Numero di chiavi rimosse (`0` o `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Una voce per ciascuna chiave richiesta nell'ordine di ingresso. |
| `incr_by` | `Int` | Somma atomicamente `delta` (inizializzando le chiavi assenti a `0`); restituisce il nuovo conteggio. |
| `expire` | `Bool` | Aggiorna il TTL (`Persistent` rimuove la scadenza); `false` se la chiave non esiste. |
| `ping` | `()` | Round-trip di controllo dello stato del backend. |

## Funzioni helper asincrone tipizzate {#typed-async-helper-functions}

`core.cache` esporta cinque funzioni `async` autonome generiche costruite su `CacheBackend`:

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Accetta sia `CacheValue.TextValue` sia `CacheValue.Bytes` UTF-8 valido (così i valori salvati tramite `RedisCacheAdapter` eseguono il round-trip direttamente). Restituisce `CacheError.Encoding` su UTF-8 non valido e `CacheError.TypeMismatch` su `Counter` o `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Restituisce il payload di `CacheValue.Bytes` oppure `CacheError.TypeMismatch` per qualsiasi altra variante. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Avvolge `value` in `CacheValue.TextValue` e delega a `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Avvolge `value` in `CacheValue.Bytes` e delega a `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Chiama `c.get(key).await?` seguito da `c.delete(key).await?` quando presente (due operazioni, non un `GETDEL` atomico lato server). |

## Adattatore in memoria (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (riesportato anche direttamente da `core.cache`) fornisce un `CacheBackend` senza rete e thread-safe (`Send` + `Sync`), supportato da un `Mutex` con scadenza TTL basata su orologio monotonico (`Instant`) e rimozione LRU opzionale a capacità limitata.

| Elemento | Firma | Comportamento |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Crea una cache in memoria illimitata (`Default` delega qui). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Limita le voci attive a `max_entries` (va in panic se `< 1`); elimina prima le voci scadute, quindi rimuove la voce usata meno di recente. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Recupera le voci scadute e restituisce il conteggio attivo corrente. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Restituisce `Maybe.Some(cap)` se limitata oppure `Maybe.None` se illimitata. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Rimuove immediatamente tutte le voci scadute e restituisce quante ne sono state recuperate. |
| `clear` | `fn clear(&self)` | Rimuove tutte le voci memorizzate. |

`MemoryCache` preserva le varianti esatte di `CacheValue` (`Bytes`, `TextValue`, `Counter`, `StringSet`). Chiamare `incr_by` su una voce attiva diversa da `Counter` restituisce `CacheError.TypeMismatch { expected: "Counter", found }`, mentre chiamare `set_if_absent` su una chiave scaduta la tratta come assente e ha successo.

## Adattatore Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Elemento | Firma | Descrizione |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(campo privato `inner: RedisClient`)* | Implementazione di `CacheBackend` che delega a `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Avvolge un `RedisClient` già connesso. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Si connette tramite `core.redis.connect_url(url).await` e avvolge in `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Prende in prestito il `RedisClient` sottostante per comandi esterni a `CacheBackend` (insiemi, hash, sorted set, stream, pub/sub, script Lua). |

### Fedeltà dei valori Redis e avvertenze {#redis-value-fidelity-and-caveats}

- **Codifica dei valori:** `set` e `set_if_absent` memorizzano `Bytes`, `TextValue` (UTF-8) e `Counter` (testo decimale) come valori stringa Redis. `get` e `mget` restituiscono sempre `CacheValue.Bytes`; usare `get_text` per decodificare in modo trasparente le stringhe UTF-8.
- **Rifiuto di `StringSet`:** passare `CacheValue.StringSet` a `RedisCacheAdapter.set` o `set_if_absent` restituisce `CacheError.Encoding`. Usare `adapter.client()` con `core.redis.commands.sadd` / `smembers` per gli insiemi nativi Redis.
- **TTL non atomico su `set_if_absent`:** `RedisCacheAdapter.set_if_absent` emette `SET ... NX` seguito da `PEXPIRE` quando `ttl` è finito (due comandi Redis anziché un singolo `SET ... NX PX` atomico). Se la connessione cade tra i due comandi, la chiave può persistere senza TTL.
- **Mappatura degli errori:** `RedisError.NotFound`, `Network` e `TypeMismatch { expected, found }` si mappano 1-a-1; `Auth`, `InvalidReply`, `RedirectLoop` e `Backend` si mappano in `CacheError.Backend`.

### Acquisizione distribuita di lease e letture in batch {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` ed `mget` supportano una semplice acquisizione di lease e letture in batch contro qualsiasi `CacheBackend`:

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

## Semantica di concorrenza e memoria {#concurrency-and-memory-semantics}

- **Accesso condiviso:** `RedisCacheAdapter` delega a `RedisClient`, che protegge il proprio pool di connessioni TCP inattive dietro un `RwLock` e limita le richieste concorrenti in volo con un `Semaphore`. Tutti i metodi di `CacheBackend` accettano `&self`, consentendo l'uso condiviso concorrente tra task asincroni.
- **Input in prestito:** chiavi (`&Text`), valori (`&CacheValue`) e scadenze (`&CacheTtl`) sono passati tramite riferimento controllato da CBGR, in modo che chiamate fallite o ricerche in sola lettura evitino trasferimenti di ownership non necessari.

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Sole riesportazioni alla radice. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — copertura per `CacheValue`, `CacheTtl`, `CacheError` e `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — copertura nell'interprete di tutti e otto i metodi di `CacheBackend`, rimozione LRU, scadenza TTL, helper asincroni tipizzati, `Send`/`Sync` e `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Adattatore sottile che delega a `core.redis`. |

## Contratto dell'adattatore per nuovi backend {#adapter-contract-for-new-backends}

1. Aggiungere `core/cache/adapters/<name>.vr` e implementare `CacheBackend`.
2. Delegare protocollo di rete, pooling e retry al modulo dell'archivio sottostante invece di duplicare la logica di trasporto dentro l'adattatore.
3. Mappare gli errori dell'archivio in `CacheError` senza perdere i nomi dei campi di `TypeMismatch` né sopprimere i fallimenti.
4. Aggiungere una suite di regressione sotto `core-tests/cache/<name>/` che eserciti tutti gli otto metodi del protocollo contro uno stub di backend.

## Vedere anche {#see-also}

- [`core.redis`](/it/docs/stdlib/redis) — client Redis completo, comandi tipizzati, stream, transazioni e scripting Lua.
- [`core.storage`](/it/docs/stdlib/storage) — protocollo astratto di object storage.
- [`core.search`](/it/docs/stdlib/search) — protocollo astratto di indice di ricerca.
- [`core.async`](/it/docs/stdlib/async) — modello di esecuzione asincrona usato da `CacheBackend`.
