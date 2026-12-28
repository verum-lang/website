---
sidebar_position: 7
locale: "es"
title: "caché"
description: "Subsistema de caché independiente del backend — protocolo CacheBackend, modelos CacheValue y CacheTtl, utilidades asíncronas tipadas, adaptador en memoria LRU/TTL MemoryCache y RedisCacheAdapter sobre core.redis."
status: partial
status_detail: "core-tests/cache/types cubre CacheValue, CacheTtl y CacheError, y core-tests/cache/memory ejercita MemoryCache (las ocho primitivas de CacheBackend, expulsión LRU, expiración TTL monótona y funciones auxiliares asíncronas tipadas) en el intérprete; los viajes de ida y vuelta en red en vivo de RedisCacheAdapter requieren un servidor Redis externo."
canonicalId: "stdlib/cache"
canonicalSha256: "a203147ff03fd49e"
slug: "/es/docs/stdlib/cache"
---

# `core.cache` — Subsistema de caché abstracto {#core-cache-abstract-cache-subsystem}

`core.cache` define una interfaz de caché independiente del backend dividida limpiamente en dos anillos:

- **`core.cache` y `core.cache.types`** residen en el **Anillo 3 (runtime)** — proporcionan el protocolo `CacheBackend`, `CacheValue`, `CacheTtl`, `CacheError` y funciones auxiliares asíncronas genéricas sin dependencia de ningún almacén de red concreto.
- **`core.cache.adapters`** reside en el **Anillo 5 (domain)** — vincula `CacheBackend` a backends de almacenamiento concretos: [`MemoryCache`](#in-memory-adapter-corecacheadaptersmemory) (caché LRU en memoria segura para hilos + TTL monótono, también reexportada desde `core.cache`) y `RedisCacheAdapter` sobre [`core.redis`](/es/docs/stdlib/redis).

El código de aplicación programa contra `C: CacheBackend`, eligiendo un adaptador concreto al arranque. Los adaptadores nunca reimplementan el entramado de red ni el agrupamiento de conexiones; delegan directamente en el subsistema subyacente.

## Inicio rápido {#quick-start}

### Funciones auxiliares puras de valor y TTL (ejecutables sin servidor) {#pure-value-and-ttl-helpers}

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

### Auxiliar genérico cache-aside sobre `CacheBackend` {#generic-cache-aside-helper-over-cachebackend}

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

    // Calcular u obtener del almacenamiento primario, luego cachear durante 5 minutos.
    let fresh = f"{{\"id\":\"{user_id}\"}}";
    set_text(cache, &key, fresh.clone(), &CacheTtl.Seconds(300)).await?;
    Result.Ok(fresh)
}
```

### Caché en memoria con `MemoryCache` (ejecutable sin servidor) {#in-memory-cache-quick-start}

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

### Conectar `RedisCacheAdapter` y descender a `core.redis` {#connecting-rediscacheadapter-and-dropping-down-to-core-redis}

```verum
mount core.cache.{CacheBackend, CacheError, CacheTtl, get_text, set_text};
mount core.cache.adapters.redis.{RedisCacheAdapter, connect_url};
mount core.redis.commands as redis_cmd;

async fn session_flow() -> Result<(), CacheError> {
    let cache: RedisCacheAdapter = connect_url(&"redis://127.0.0.1:6379/0").await?;
    cache.ping().await?;

    // set_text escribe bytes UTF-8; get_text decodifica tanto TextValue como Bytes UTF-8.
    set_text(&cache, &"session:42", "active", &CacheTtl.Seconds(60)).await?;
    let state = get_text(&cache, &"session:42").await?;
    assert_eq(state, Maybe.Some("active"));

    // Incremento atómico de contador mediante CacheBackend.
    let hits = cache.incr_by(&"session:42:hits", 1).await?;
    assert_eq(hits, 1);

    // Tomar prestado el RedisClient subyacente para comandos exclusivos de Redis como SADD.
    let members: List<List<Byte>> = ["tag:v1".as_bytes().to_list()];
    let _ = redis_cmd.sadd(cache.client(), &"session:42:tags", members.as_slice()).await;
    Result.Ok(())
}
```

## Elección de un patrón de caché {#choosing-a-caching-pattern}

| Necesidad | API | Notas |
|---|---|---|
| Almacenar en caché cadenas UTF-8 o cargas JSON | `get_text` / `set_text` con `CacheTtl` | Acepta tanto `TextValue` como `Bytes` UTF-8 al leer |
| Almacenar en caché bloques binarios sin procesar | `get_bytes` / `set_bytes` | Evita la sobrecarga de validación UTF-8 |
| Contadores atómicos de límite de tasa o aciertos | `cache.incr_by(&key, delta)` | Devuelve el contador `Int` con signo actualizado |
| Consumo y desalojo en una única lectura | `get_and_delete` | Útil para tokens de un solo uso o cachés de nonce |
| Comandos de Redis específicos del backend (`SADD`, flujos, pub/sub) | `cache.client()` + `core.redis.commands` | Descienda limpiamente sin eludir la gestión de conexiones |

## Estructura de módulos {#module-layout}

| Módulo | Anillo | Exportaciones |
| --- | --- | --- |
| `core.cache` | 3 | Reexportaciones raíz de `CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, `MemoryCache`, `get_text`, `get_bytes`, `set_text`, `set_bytes`, `get_and_delete`, `cache_value_kind`, `ttl_to_seconds`, `ttl_to_millis`. |
| `core.cache.types` | 3 | Protocolo, definiciones de valor/TTL/error y funciones auxiliares asíncronas genéricas. |
| `core.cache.adapters` | 5 | Reexporta `MemoryCache`, `RedisCacheAdapter`, `from_client`, `connect_url`. |
| `core.cache.adapters.memory` | 5 | Implementación de `CacheBackend` de `MemoryCache` en memoria segura para hilos con LRU + TTL monótono. |
| `core.cache.adapters.redis` | 5 | `RedisCacheAdapter` que implementa `CacheBackend` sobre `core.redis.RedisClient`. |

## Modelo de valores y TTL {#value-and-ttl-model}

### `CacheValue` {#cachevalue}

`CacheValue` deriva `Eq`, `Clone` y `Debug`:

| Variante | Carga útil | Uso típico |
| --- | --- | --- |
| `Bytes` | `(List<Byte>)` | Carga útil binaria sin procesar o bytes de red devueltos por almacenes orientados a bytes. |
| `TextValue` | `(Text)` | Texto UTF-8 (por ejemplo, JSON serializado). |
| `Counter` | `(Int)` | Contador entero con signo emparejado con `incr_by` atómico. |
| `StringSet` | `(List<Text>)` | Etiquetado o miembros de grupo de invalidación. |

`cache_value_kind(v: &CacheValue) -> Text` devuelve `"Bytes"`, `"TextValue"`, `"Counter"` o `"StringSet"`.

### `CacheTtl` {#cachettl}

`CacheTtl` deriva `Eq` y `Debug` e implementa `Clone`. Las cargas útiles enteras refinadas rechazan duraciones de expiración no positivas:

| Variante | Carga útil | Significado |
| --- | --- | --- |
| `Persistent` | *(ninguna)* | Sin expiración; persiste hasta ser sobrescrito o desalojado. |
| `Seconds` | `(Int { >= 1 })` | Expira tras al menos 1 segundo. |
| `Millis` | `(Int { >= 1 })` | Expira tras al menos 1 milisegundo. |

| Auxiliar | Firma | Comportamiento |
| --- | --- | --- |
| `ttl_to_seconds` | `fn ttl_to_seconds(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` para `Persistent`; redondea `Millis(ms)` hacia arriba mediante `(ms + 999) / 1000`. |
| `ttl_to_millis` | `fn ttl_to_millis(t: &CacheTtl) -> Maybe<Int>` | `Maybe.None` para `Persistent`; multiplica `Seconds(s)` por `1000`. |

## Taxonomía de errores {#error-taxonomy}

`CacheError` implementa `Display`, `Debug`, `Clone`, `PartialEq` y `Eq` (igualdad estructural entre variantes y cargas útiles):

| Variante | Campos / Carga útil | Significado |
| --- | --- | --- |
| `NotFound` | `(Text)` | Clave ausente o expirada. |
| `Network` | `(Text)` | Backend inalcanzable o fallo de transporte. |
| `Encoding` | `(Text)` | El valor no puede codificarse para el backend o los bytes en caché no son UTF-8 válido. |
| `TypeMismatch` | `{ public expected: Text, public found: Text }` | El tipo del valor almacenado no coincide con el auxiliar tipado solicitado o el tipo de clave de Redis. |
| `TooLarge` | `{ public size: Int, public limit: Int }` | El valor superó el límite de tamaño del backend. |
| `InvalidKey` | `(Text)` | La clave incumplió las restricciones de nomenclatura del backend. |
| `Backend` | `(Text)` | Error genérico o sin mapear del backend (fallo de autenticación, respuesta mal formada, bucle de redirección). |

## Protocolo `CacheBackend` {#cachebackend-protocol}

Cada backend concreto implementa ocho primitivas `async`:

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

| Primitiva | Retorno en éxito | Semántica |
| --- | --- | --- |
| `get` | `Maybe<CacheValue>` | `Maybe.None` cuando la clave está ausente o expirada. |
| `set` | `()` | Almacena o sobrescribe la entrada con `ttl`. |
| `set_if_absent` | `Bool` | Almacena solo si la clave está ausente; `true` si y solo si se almacenó por primera vez. |
| `delete` | `Int` | Número de claves eliminadas (`0` o `1`). |
| `mget` | `List<Maybe<CacheValue>>` | Una entrada por clave solicitada en orden de entrada. |
| `incr_by` | `Int` | Suma atómicamente `delta` (inicializando claves ausentes en `0`); devuelve el nuevo recuento. |
| `expire` | `Bool` | Actualiza el TTL (`Persistent` elimina la expiración); `false` si la clave no existe. |
| `ping` | `()` | Comprobación de estado de ida y vuelta del backend. |

## Funciones auxiliares asíncronas tipadas {#typed-async-helper-functions}

`core.cache` exporta cinco funciones `async` independientes genéricas construidas sobre `CacheBackend`:

| Función | Firma | Comportamiento |
| --- | --- | --- |
| `get_text` | `async fn get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>` | Acepta tanto `CacheValue.TextValue` como `CacheValue.Bytes` UTF-8 válido (de modo que los valores almacenados mediante `RedisCacheAdapter` realizan el recorrido de ida y vuelta directamente). Devuelve `CacheError.Encoding` en UTF-8 inválido y `CacheError.TypeMismatch` en `Counter` o `StringSet`. |
| `get_bytes` | `async fn get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>` | Devuelve la carga útil de `CacheValue.Bytes` o `CacheError.TypeMismatch` para cualquier otra variante. |
| `set_text` | `async fn set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>` | Envuelve `value` en `CacheValue.TextValue` y delega en `c.set`. |
| `set_bytes` | `async fn set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>` | Envuelve `value` en `CacheValue.Bytes` y delega en `c.set`. |
| `get_and_delete` | `async fn get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` | Llama a `c.get(key).await?` seguido de `c.delete(key).await?` cuando está presente (dos operaciones, no un `GETDEL` atómico en el servidor). |

## Adaptador en memoria (`core.cache.adapters.memory`) {#in-memory-adapter-corecacheadaptersmemory}

`MemoryCache` (también reexportado directamente desde `core.cache`) proporciona un `CacheBackend` sin red y seguro para hilos (`Send` + `Sync`), respaldado por un `Mutex` con expiración TTL de reloj monótono (`Instant`) y expulsión LRU de capacidad acotada opcional.

| Elemento | Firma | Comportamiento |
| --- | --- | --- |
| `MemoryCache.new` | `fn new() -> MemoryCache` | Crea una caché en memoria no acotada (`Default` delega aquí). |
| `MemoryCache.with_capacity` | `fn with_capacity(max_entries: Int) -> MemoryCache` | Acota las entradas activas a `max_entries` (entra en pánico si `< 1`); purga primero las entradas expiradas y luego expulsa la entrada accedida menos recientemente. |
| `len` / `is_empty` | `fn len(&self) -> Int` / `fn is_empty(&self) -> Bool` | Reclama las entradas expiradas y devuelve el recuento activo actual. |
| `capacity` | `fn capacity(&self) -> Maybe<Int>` | Devuelve `Maybe.Some(cap)` cuando está acotada o `Maybe.None` cuando no está acotada. |
| `purge_expired` | `fn purge_expired(&self) -> Int` | Elimina todas las entradas expiradas de inmediato y devuelve cuántas fueron reclamadas. |
| `clear` | `fn clear(&self)` | Elimina todas las entradas almacenadas. |

`MemoryCache` conserva las variantes exactas de `CacheValue` (`Bytes`, `TextValue`, `Counter`, `StringSet`). Llamar a `incr_by` sobre una entrada activa distinta de `Counter` devuelve `CacheError.TypeMismatch { expected: "Counter", found }`, mientras que llamar a `set_if_absent` sobre una clave expirada la trata como ausente y tiene éxito.

## Adaptador de Redis (`core.cache.adapters.redis`) {#redis-adapter-core-cache-adapters-redis}

| Elemento | Firma | Descripción |
| --- | --- | --- |
| `RedisCacheAdapter` | `@derive(Debug)` *(campo privado `inner: RedisClient`)* | Implementación de `CacheBackend` que delega en `core.redis.commands`. |
| `from_client` | `fn from_client(client: RedisClient) -> RedisCacheAdapter` | Envuelve un `RedisClient` ya conectado. |
| `connect_url` | `async fn connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError>` | Conecta mediante `core.redis.connect_url(url).await` y envuelve en `RedisCacheAdapter`. |
| `RedisCacheAdapter.client` | `fn client(&self) -> &RedisClient` | Toma prestado el `RedisClient` subyacente para comandos fuera de `CacheBackend` (conjuntos, hashes, conjuntos ordenados, flujos, pub/sub, scripts Lua). |

### Fidelidad de valores de Redis y salvedades {#redis-value-fidelity-and-caveats}

- **Codificación de valores:** `set` y `set_if_absent` almacenan `Bytes`, `TextValue` (UTF-8) y `Counter` (texto decimal) como valores de cadena de Redis. `get` y `mget` siempre devuelven `CacheValue.Bytes`; utilice `get_text` para decodificar cadenas UTF-8 de forma transparente.
- **Rechazo de `StringSet`:** pasar `CacheValue.StringSet` a `RedisCacheAdapter.set` o `set_if_absent` devuelve `CacheError.Encoding`. Utilice `adapter.client()` con `core.redis.commands.sadd` / `smembers` para conjuntos nativos de Redis.
- **TTL no atómico en `set_if_absent`:** `RedisCacheAdapter.set_if_absent` emite `SET ... NX` seguido de `PEXPIRE` cuando `ttl` es finito (dos comandos de Redis en lugar de un único `SET ... NX PX` atómico). Si la conexión cae entre comandos, la clave puede persistir sin TTL.
- **Mapeo de errores:** `RedisError.NotFound`, `Network` y `TypeMismatch { expected, found }` se mapean 1 a 1; `Auth`, `InvalidReply`, `RedirectLoop` y `Backend` se mapean a `CacheError.Backend`.

### Adquisición distribuida de arrendamientos y búsquedas por lotes {#distributed-lease-acquisition-and-batch-lookups}

`set_if_absent` y `mget` permiten adquirir arrendamientos simples y realizar lecturas por lotes contra cualquier `CacheBackend`:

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

## Semántica de concurrencia y memoria {#concurrency-and-memory-semantics}

- **Acceso compartido:** `RedisCacheAdapter` delega en `RedisClient`, que protege su grupo de conexiones TCP inactivas detrás de un `RwLock` y acota las peticiones concurrentes en vuelo con un `Semaphore`. Todos los métodos de `CacheBackend` toman `&self`, permitiendo su uso compartido concurrente entre tareas asíncronas.
- **Entradas prestadas:** las claves (`&Text`), los valores (`&CacheValue`) y las expiraciones (`&CacheTtl`) se pasan por referencia comprobada por CBGR para que las llamadas fallidas o las búsquedas de solo lectura eviten transferencias de propiedad innecesarias.

## Estado {#status}

| Archivo | Estado | Notas |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Solo reexportaciones raíz. |
| `types.vr` | **regression-only** | [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) — cobertura de `CacheValue`, `CacheTtl`, `CacheError` y `Display`. |
| `adapters/memory.vr` | **partial** | [core-tests/cache/memory](https://github.com/verum-lang/verum/tree/main/core-tests/cache/memory) — cobertura en intérprete de los ocho métodos de `CacheBackend`, expulsión LRU, expiración TTL, funciones auxiliares asíncronas tipadas, `Send`/`Sync` y `CacheError: Clone`. |
| `adapters/redis.vr` | **undocumented** | Adaptador delgado que delega en `core.redis`. |

## Contrato de adaptadores para nuevos backends {#adapter-contract-for-new-backends}

1. Añada `core/cache/adapters/<name>.vr` e implemente `CacheBackend`.
2. Delegue el protocolo de red, el agrupamiento de conexiones y los reintentos en el módulo del almacén subyacente en lugar de duplicar la lógica de transporte dentro del adaptador.
3. Mapee los errores del almacén a `CacheError` sin perder los nombres de campo de `TypeMismatch` ni ocultar fallos.
4. Añada una suite de regresión bajo `core-tests/cache/<name>/` que ejercite los ocho métodos del protocolo contra un simulacro del backend.

## Véase también {#see-also}

- [`core.redis`](/es/docs/stdlib/redis) — cliente completo de Redis, comandos tipados, flujos, transacciones y scripting en Lua.
- [`core.storage`](/es/docs/stdlib/storage) — protocolo abstracto de almacenamiento de objetos.
- [`core.search`](/es/docs/stdlib/search) — protocolo abstracto de índices de búsqueda.
- [`core.async`](/es/docs/stdlib/async) — modelo de ejecución asíncrona usado por `CacheBackend`.
