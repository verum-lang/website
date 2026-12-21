---
sidebar_position: 7
locale: "es"
title: "caché"
description: "Subsistema de caché abstracto — protocolo CacheBackend, modelos de valores y errores, utilidades tipadas y el adaptador de Redis."
status: regression-only
canonicalId: "stdlib/cache"
canonicalSha256: "e0dadf8c3aa8f95e"
slug: "/es/docs/stdlib/cache"
---

# `core.cache` — Subsistema de caché abstracto {#core-cache-abstract-cache-subsystem}

`core.cache` proporciona una interfaz de caché independiente del backend. Los
consumidores programan contra el protocolo `CacheBackend` y eligen un adaptador
concreto (actualmente `RedisCacheAdapter` sobre `core.redis`) en el momento de
construcción.

Esto separa *qué* se almacena en caché (la superficie del protocolo) de *dónde*
reside (la implementación del backend), permitiendo que el código llamador
permanezca desacoplado de un almacén concreto.

## Estructura {#layout}

| Archivo | Contenido |
|---|---|
| `mod.vr` | Reexportaciones públicas (`CacheBackend`, `CacheError`, `CacheValue`, `CacheTtl`, utilidades tipadas) |
| `types.vr` | Protocolo `CacheBackend`, modelos de valor/TTL/error y funciones auxiliares genéricas |
| `adapters/mod.vr` | Módulo paraguas de adaptadores |
| `adapters/redis.vr` | `RedisCacheAdapter` sobre `core.redis` |

Disciplina de composición: los adaptadores no reimplementan detalles de
protocolo. Delegan en el subsistema multipropósito subyacente (como `core.redis`
para Redis) y exponen únicamente la superficie con la forma de `CacheBackend`.
Los backends adicionales van en `core/cache/adapters/<name>.vr` sin exigir
cambios en los llamadores.

## Modelo de valores {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // carga útil de bytes sin procesar
    | TextValue(Text)                // cadena UTF-8 (normalmente JSON)
    | Counter(Int)                   // contador monótono — INCR/DECR atómico
    | StringSet(List<Text>);         // conjunto de cadenas (etiquetado / grupos de invalidación)

@derive(Eq, Debug)
public type CacheTtl is
    | Persistent                     // sin caducidad
    | Seconds(Int { >= 1 })          // caduca tras N segundos
    | Millis(Int { >= 1 });          // precisión de subsegundos

implement Clone for CacheTtl {
    fn clone(&self) -> Self { *self }
}
```

`core.cache` también exporta tres utilidades de inspección de valores y TTL:

- `cache_value_kind(&CacheValue) -> Text` — devuelve `"Bytes"`, `"TextValue"`,
  `"Counter"` o `"StringSet"`.
- `ttl_to_seconds(&CacheTtl) -> Maybe<Int>` — devuelve `Maybe.None` para
  `Persistent` y redondea `Millis` hacia arriba a segundos enteros mediante
  `(ms + 999) / 1000`.
- `ttl_to_millis(&CacheTtl) -> Maybe<Int>` — devuelve `Maybe.None` para
  `Persistent` o la duración en milisegundos en caso contrario.

Nota de fidelidad del backend: en `RedisCacheAdapter`, `set` codifica `Bytes`,
`TextValue` (UTF-8) y `Counter` (texto decimal) en valores de cadena de Redis, y
`get` / `mget` devuelven los valores almacenados como `CacheValue.Bytes`. Pasar
`CacheValue.StringSet` a `RedisCacheAdapter.set` o `set_if_absent` devuelve
`CacheError.Encoding`; usa `core.redis.commands.sadd` directamente para
conjuntos de Redis.

## Modelo de errores {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // clave ausente o caducada
    | Network(Text)                                          // accesibilidad del backend
    | Encoding(Text)                                         // serialización / deserialización
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // el valor superó el límite del backend
    | InvalidKey(Text)                                       // la clave infringe las restricciones del backend
    | Backend(Text);                                         // fallo genérico específico del backend
```

El backend informa los tipos esperado y almacenado en los campos públicos
`expected` y `found` de `CacheError.TypeMismatch`. `RedisCacheAdapter` convierte
`RedisError.TypeMismatch` conservando ambos campos, mapea `NotFound` y `Network`
directamente y envuelve los fallos `Auth`, `InvalidReply`, `RedirectLoop` y
`Backend` en `CacheError.Backend`.

`Display` y `Debug` formatean cada variante para el registro de eventos.

## Protocolo CacheBackend {#cachebackend-protocol}

Todo backend concreto implementa estas ocho primitivas `async`:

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

| Primitiva | Propósito |
|---|---|
| `get(&self, key)` | Obtiene el valor por clave; `Maybe.None` si está ausente o caducada |
| `set(&self, key, value, ttl)` | Almacena un valor con TTL; reemplaza la entrada existente |
| `set_if_absent(&self, key, value, ttl)` | Almacena solo si la clave no existe; devuelve `true` cuando se guarda |
| `delete(&self, key)` | Elimina la clave; devuelve el número de claves borradas (`0` o `1`) |
| `mget(&self, keys)` | Obtiene múltiples claves; devuelve una entrada por clave en el orden solicitado |
| `incr_by(&self, key, delta)` | Incremento atómico de contador; se crea en `0` si no existe |
| `expire(&self, key, ttl)` | Actualiza el TTL (`Persistent` elimina la caducidad); `false` si la clave no existe |
| `ping(&self)` | Comprobación de estado de ida y vuelta |

Las operaciones de más alto nivel se ofrecen como funciones `async` genéricas
independientes en `core.cache` (en lugar de métodos predeterminados del
protocolo):

- `get_text<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<Text>, CacheError>`
- `get_bytes<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<List<Byte>>, CacheError>`
- `set_text<C: CacheBackend>(c: &C, key: &Text, value: Text, ttl: &CacheTtl) -> Result<(), CacheError>`
- `set_bytes<C: CacheBackend>(c: &C, key: &Text, value: List<Byte>, ttl: &CacheTtl) -> Result<(), CacheError>`
- `get_and_delete<C: CacheBackend>(c: &C, key: &Text) -> Result<Maybe<CacheValue>, CacheError>` (ejecuta `get` seguido de `delete` cuando la clave existe)

Construye `RedisCacheAdapter` (`core.cache.adapters.redis`) con
`from_client(client: RedisClient)` o
`connect_url(url: &Text) -> Result<RedisCacheAdapter, CacheError> using [Logger]`.
Ten en cuenta que `RedisCacheAdapter.set_if_absent` llama a `set_nx` seguido de
`pexpire` cuando se solicita un TTL finito (dos comandos de Redis en lugar de un
único `SET ... NX PX`).

## Estado {#status}

| Archivo | Estado | Notas |
|---|---|---|
| `mod.vr` | **sin documentar** | Solo reexportaciones |
| `types.vr` | **solo regresión** | Protocolo, modelo de valores/errores y utilidades — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **sin documentar** | Delega en `core.redis` |

## Contrato de adaptadores para nuevos backends {#adapter-contract-for-new-backends}

Para añadir un backend `XYZ`:

1. Añade `core/cache/adapters/xyz.vr`.
2. Implementa `CacheBackend` para `XyzAdapter`.
3. Delega en `core.xyz` (el subsistema multipropósito) las responsabilidades a
   nivel de protocolo — agrupación de conexiones, reintentos y ocultación de
   datos sensibles.
4. Expón únicamente los métodos con la forma de `CacheBackend`.
5. Añade una prueba de regresión en `core-tests/cache/xyz/` que ejercite todo el
   conjunto de primitivas contra un backend simulado.

El protocolo `CacheBackend` marca la frontera: los llamadores permanecen
desacoplados del adaptador elegido, y cada adaptador se limita a traducir las
llamadas de `CacheBackend` a su cliente subyacente.
