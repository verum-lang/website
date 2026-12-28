---
sidebar_position: 7
title: Cache
description: "Niezależny od backendu podsystem pamięci podręcznej — protokół CacheBackend, modele CacheValue i CacheTtl, typowane asynchroniczne funkcje pomocnicze, adapter pamięciowy LRU/TTL MemoryCache oraz RedisCacheAdapter nad core.redis."
status: partial
status_detail: "core-tests/cache/types obejmuje CacheValue, CacheTtl i CacheError, a core-tests/cache/memory testuje MemoryCache (wszystkie osiem prymitywów CacheBackend, eksmisję LRU, wygasanie TTL oparte na zegarze monotonicznym oraz typowane asynchroniczne funkcje pomocnicze) w interpreterze; pełne testy sieciowe RedisCacheAdapter wymagają zewnętrznego serwera Redis."
locale: "pl"
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/pl/docs/stdlib/cache"
---

# `core.cache` — abstrakcyjny podsystem pamięci podręcznej {#core-cache-abstract-cache-subsystem}

`core.cache` definiuje niezależny od backendu interfejs pamięci podręcznej
rozdzielony wyraźnie pomiędzy dwa pierścienie:

- **`core.cache` i `core.cache.types`** znajdują się w **Pierścieniu 3 (runtime)** — dostarczają protokół `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError` oraz generyczne asynchroniczne funkcje pomocnicze bez zależności od żadnego konkretnego magazynu sieciowego.
- **`core.cache.adapters`** znajduje się w **Pierścieniu 5 (domain)** — wiąże `CacheBackend` z konkretnymi backendami przechowywania: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (bezpieczna wątkowo pamięć podręczna w pamięci z LRU i monotonicznym TTL, re-eksportowana również z `core.cache`) oraz `RedisCacheAdapter` nad [`core.redis`](/pl/docs/stdlib/redis).

Kod aplikacji programuje względem `C: CacheBackend`, wybierając konkretny
adapter przy uruchomieniu. Adaptery nigdy nie implementują ponownie ramkowania
sieciowego ani puli połączeń; delegują bezpośrednio do leżącego pod spodem
podsystemu.

## Szybki start {#quick-start}

### Czyste funkcje pomocnicze wartości i TTL (uruchamialne bez serwera) {#pure-value-and-ttl-helpers}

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

### Generyczna funkcja pomocnicza cache-aside nad `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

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

    // Oblicz lub pobierz z magazynu głównego, a następnie zapisz w cache na 5 minut.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Pamięć podręczna w pamięci z `MemoryCache` (uruchamialna bez serwera) {#in-memory-cache-quick-start}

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

### Łączenie `RedisCacheAdapter` i zejście do `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text zapisuje bajty UTF-8; get_text dekoduje zarówno TextValue, jak i UTF-8 Bytes.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Atomowa inkrementacja licznika przez CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Zapożycz bazowy RedisClient dla poleceń dostępnych tylko w Redis, takich jak SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Wybór wzorca pamięci podręcznej {#choosing-a-caching-pattern}

| Potrzeba | API | Uwagi |
|---|---|---|
| Zapisywanie napisów UTF-8 lub ładunków JSON | `get_text` / `set_text` z `CacheTtl` | Przy odczycie akceptuje zarówno `TextValue`, jak i UTF-8 `Bytes` |
| Zapisywanie surowych bloków binarnych | `get_bytes` / `set_bytes` | Unika narzutu walidacji UTF-8 |
| Atomowe liczniki limitowania żądań lub trafień | `cache.incr_by(&key, delta)` | Zwraca zaktualizowany licznik `Int` ze znakiem |
| Jednorazowy odczyt z usunięciem | `get_and_delete` | Przydatne dla jednorazowych tokenów lub pamięci podręcznej wartości nonce |
| Polecenia specyficzne dla Redis (`SADD`, strumienie, pub/sub) | `cache.client()` + `core.redis.commands` | Bezpośredni dostęp bez omijania zarządzania połączeniami |

## Układ modułu {#module-layout}

| Moduł | Pierścień | Eksporty |
| --- | --- | --- |
| `core.cache` | 3 | Główne re-eksporty `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Protokół, definicje wartości/TTL/błędów oraz generyczne asynchroniczne funkcje pomocnicze. |
| `core.cache.adapters` | 5 | Re-eksportuje `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | Implementacja bezpiecznej wątkowo pamięci podręcznej w pamięci `MemoryCache` z LRU + monotonicznym TTL dla `CacheBackend`. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter` implementujący `CacheBackend` nad `core.redis.RedisClient`. |

## Model wartości i TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` wyprowadza `Eq`, `Clone` oraz `Debug`:

| Wariant | Ładunek | Typowe użycie |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Surowy ładunek binarny lub bajty sieciowe zwracane przez magazyny zorientowane na bajty. |
| `TextValue` | `(Text)` | Tekst UTF-8 (na przykład zserializowany JSON). |
| `Counter` | `(Int)` | Licznik całkowitoliczbowy ze znakiem powiązany z atomowym `incr_by`. |
| `StringSet` | `(List<Text>)` | Elementy grup znakowania lub unieważniania. |

`cache_value_kind(v: &CacheValue) -> Text` zwraca `"Bytes"`, `"TextValue"`,
`"Counter"` lub `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` wyprowadza `Eq` i `Debug` oraz implementuje `Clone`. Uściślone
ładunki całkowitoliczbowe odrzucają niedodatnie czasy wygaśnięcia:

| Wariant | Ładunek | Znaczenie |
| --- | --- | --- |
| `Persistent` | *(brak)* | Brak wygaśnięcia; trwa do momentu nadpisania lub eksmisji. |
| `Seconds` | `(Int { >= 1 })` | Wygasa po co najmniej 1 sekundzie. |
| `Millis` | `(Int { >= 1 })` | Wygasa po co najmniej 1 milisekundzie. |

| Funkcja pomocnicza | Sygnatura | Zachowanie |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` dla `Persistent`; zaokrągla `Millis(ms)` w górę przez `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` dla `Persistent`; mnoży `Seconds(s)` przez `1000`. |

## Taksonomia błędów {#error-taxonomy}

`CacheError` implementuje `Display`, `Debug`, `Clone`, `PartialEq` i `Eq` (równość strukturalna dla wariantów i ładunków):

| Wariant | Pola / Ładunek | Znaczenie |
| --- | --- | --- |
| `NotFound` | `(Text)` | Klucz nieobecny lub wygasły. |
| `Network` | `(Text)` | Backend nieosiągalny lub błąd transportu. |
| `Encoding` | `(Text)` | Wartość nie może zostać zakodowana dla backendu lub buforowane bajty nie są poprawnym UTF-8. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | Rodzaj zapisanej wartości nie pasuje do żądanej typowanej funkcji pomocniczej lub typu klucza Redis. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | Wartość przekroczyła limit rozmiaru backendu. |
| `InvalidKey` | `(Text)` | Klucz naruszył ograniczenia nazewnictwa backendu. |
| `Backend` | `(Text)` | Ogólny lub niezmapowany błąd backendu (błąd uwierzytelniania, zniekształcona odpowiedź, pętla przekierowań). |

## Protokół `CacheBackend` {#cachebackend-protocol}

Każdy konkretny backend implementuje osiem prymitywów `async`:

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

| Prymityw | Zwrot przy powodzeniu | Semantyka |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None`, gdy klucz jest nieobecny lub wygasł. |
| `set` | `()` | Zapisuje lub nadpisuje wpis z zadanym `ttl`. |
| `set_if_absent` | `Bool` | Zapisuje tylko wtedy, gdy klucz jest nieobecny; `true` wtedy i tylko wtedy, gdy nowo zapisano. |
| `delete` | `Int` | Liczba usuniętych kluczy (`0` lub `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Jeden wpis na każdy żądany klucz w kolejności wejściowej. |
| `incr_by` | `Int` | Atomowo dodaje `delta` (inicjalizując nieobecne klucze wartością `0`); zwraca nową wartość. |
| `expire` | `Bool` | Aktualizuje TTL (`Persistent` usuwa wygaśnięcie); `false`, jeśli klucz nie istnieje. |
| `ping` | `()` | Sprawdzenie stanu (health-check) backendu. |

## Typowane asynchroniczne funkcje pomocnicze {#typed-async-helper-functions}

`core.cache` eksportuje pięć generycznych samodzielnych funkcji `async`
zbudowanych na `CacheBackend`:

| Funkcja | Sygnatura | Zachowanie |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Akceptuje zarówno `CacheValue.TextValue`, jak i poprawne UTF-8 `CacheValue.Bytes` (dzięki czemu wartości zapisane przez `RedisCacheAdapter` działają w obie strony bezpośrednio). Zwraca `CacheError.Encoding` przy niepoprawnym UTF-8 oraz `CacheError.TypeMismatch` dla `Counter` lub `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Zwraca ładunek `CacheValue.Bytes` lub `CacheError.TypeMismatch` dla każdego innego wariantu. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Opakowuje `value` w `CacheValue.TextValue` i deleguje do `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Opakowuje `value` w `CacheValue.Bytes` i deleguje do `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Wywołuje `c.get(key).await?`, a następnie `c.delete(key).await?`, gdy klucz istnieje (dwie operacje, a nie atomowe serwerowe `GETDEL`). |

## Adapter pamięciowy (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (re-eksportowany także bezpośrednio z `core.cache`) dostarcza bezsieciową, bezpieczną wątkowo (`Send` + `Sync`) implementację `CacheBackend` wspieraną przez `Mutex` z wygasaniem TTL według zegara monotonicznego (`Instant`) oraz opcjonalną eksmisją LRU przy ograniczonej pojemności.

| Element | Sygnatura | Zachowanie |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Tworzy nieograniczoną pamięć podręczną w pamięci (`Default` deleguje tutaj). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Ogranicza żywe wpisy do `max_entries` (panikuje, jeśli `< 1`); najpierw usuwa wygasłe wpisy, a następnie usuwa najdawniej używany wpis (LRU). |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Odzyskuje wygasłe wpisy i zwraca bieżącą liczbę żywych wpisów. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Zwraca `Maybe.Some(cap)`, gdy pamięć jest ograniczona, lub `Maybe.None`, gdy jest nieograniczona. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Natychmiast usuwa wszystkie wygasłe wpisy i zwraca liczbę odzyskanych wpisów. |
| `clear` | `fn clear(&self)` | Usuwa wszystkie przechowywane wpisy. |

`MemoryCache` zachowuje dokładne warianty `CacheValue` (`Bytes`, `TextValue`, `Counter`, `StringSet`). Wywołanie `incr_by` dla żywego wpisu innego niż `Counter` zwraca `CacheError.TypeMismatch { expected: "Counter", found }`, natomiast wywołanie `set_if_absent` dla wygasłego klucza traktuje go jako nieobecny i kończy się powodzeniem.

## Adapter Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Element | Sygnatura | Opis |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(prywatne `inner: RedisClient`)* | Implementacja `CacheBackend` delegująca do `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Opakowuje już połączonego klienta `RedisClient`. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Łączy się przez `core.redis.connect_url(url).await` i opakowuje w `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Zapożycza bazowego `RedisClient` dla poleceń spoza `CacheBackend` (zbiory, hasze, zbiory posortowane, strumienie, pub/sub, skrypty Lua). |

### Wierność wartości w Redis i zastrzeżenia {#redis-value-fidelity-and-caveats}

- **Kodowanie wartości:** `set` i `set_if_absent` zapisują `Bytes`, `TextValue` (UTF-8) oraz `Counter` (tekst dziesiętny) jako wartości łańcuchowe Redis. `get` i `mget` zawsze zwracają `CacheValue.Bytes`; użyj `get_text`, aby przezroczysto zdekodować ciągi UTF-8.
- **Odrzucanie `StringSet`:** przekazanie `CacheValue.StringSet` do `RedisCacheAdapter.set` lub `set_if_absent` zwraca `CacheError.Encoding`. Dla natywnych zbiorów Redis użyj `adapter.client()` z `core.redis.commands.sadd` / `smembers`.
- **Nieatomowe TTL w `set_if_absent`:** `RedisCacheAdapter.set_if_absent` wysyła `SET ... NX`, a następnie `PEXPIRE`, gdy `ttl` jest skończone (dwa polecenia Redis zamiast jednego atomowego `SET ... NX PX`). Jeśli połączenie zostanie przerwane pomiędzy poleceniami, klucz może pozostać bez TTL.
- **Mapowanie błędów:** `RedisError.NotFound`, `Network` oraz `TypeMismatch { expected, found }` mapują się 1-do-1; `Auth`, `InvalidReply`, `RedirectLoop` i `Backend` mapują się na `CacheError.Backend`.

### Rozproszone pozyskiwanie dzierżawy i odczyty wsadowe {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` i `mget` obsługują proste pozyskiwanie dzierżawy i odczyty
wsadowe względem dowolnego `CacheBackend`:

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

## Semantyka współbieżności i pamięci {#concurrency-and-memory-semantics}

- **Dostęp współdzielony:** `RedisCacheAdapter` deleguje do `RedisClient`, który chroni swoją pulę bezczynnych połączeń TCP za pomocą `RwLock` i ogranicza równoczesne żądania w locie za pomocą `Semaphore`. Wszystkie metody `CacheBackend` przyjmują `&self`, pozwalając na współdzielone współbieżne użycie między zadaniami asynchronicznymi.
- **Zapożyczane wejścia:** klucze (`&Text`), wartości (`&CacheValue`) oraz czasy wygaśnięcia (`&CacheTtl`) są przekazywane przez referencję sprawdzaną przez CBGR, dzięki czemu nieudane wywołania lub odczyty tylko do odczytu unikają zbędnych transferów własności.

## Status {#status}

| Plik | Status | Uwagi |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Wyłącznie główne re-eksporty. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — pokrycie `CacheValue`, `CacheTtl`, `CacheError` oraz `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — pokrycie w interpreterze wszystkich ośmiu metod `CacheBackend`, eksmisji LRU, wygasania TTL, typowanych asynchronicznych funkcji pomocniczych, `Send`/`Sync` oraz `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Cienki adapter delegujący do `core.redis`. |

## Kontrakt adaptera dla nowych backendów {#adapter-contract-for-new-backends}

1. Dodaj `core/cache/adapters/<name>.vr` i zaimplementuj `CacheBackend`.
2. Deleguj protokół sieciowy, pulę połączeń oraz ponowienia do bazowego modułu magazynu zamiast powielać logikę transportu wewnątrz adaptera.
3. Mapuj błędy magazynu na `CacheError` bez utraty nazw pól `TypeMismatch` ani ukrywania awarii.
4. Dodaj zestaw regresji w `core-tests/cache/<name>/` sprawdzający wszystkie osiem metod protokołu względem zaślepki (stub) backendu.

## Zobacz także {#see-also}

- [`core.redis`](/pl/docs/stdlib/redis) — pełny klient Redis, typowane polecenia, strumienie, transakcje i skrypty Lua.
- [`core.storage`](/pl/docs/stdlib/storage) — abstrakcyjny protokół magazynu obiektów.
- [`core.search`](/pl/docs/stdlib/search) — abstrakcyjny protokół indeksu wyszukiwania.
- [`core.async`](/pl/docs/stdlib/async) — asynchroniczny model wykonania używany przez `CacheBackend`.
