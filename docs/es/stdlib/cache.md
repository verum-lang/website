---
sidebar_position: 7
title: caché
description: "Subsistema abstracto de caché — protocolo CacheBackend + adaptadores concretos (Redis, futuros LRU/Memcached)."
status: regression-only
locale: "es"
canonicalId: "stdlib/cache"
canonicalSha256: "f38d7c00767db2f2"
slug: "/es/docs/stdlib/cache"
---

# `core.cache` — Subsistema abstracto de caché {#core-cache-abstract-cache-subsystem}

`core.cache` proporciona una interfaz de caché independiente del backend. Los consumidores
programan contra el protocolo `CacheBackend` y eligen un adaptador
concreto (Redis hoy; LRU en memoria, Memcached, etc. a medida que lleguen
los adaptadores) en el momento de la construcción.

Esto separa *qué* se almacena en caché (la superficie del protocolo) de *dónde*
reside (la implementación del backend). El mismo código invocador se ejecuta
sin modificaciones en todos los backends.

## Estructura {#layout}

| Archivo | Contenido |
|---|---|
| `mod.vr` | reexportaciones |
| `types.vr` | protocolo `CacheBackend` + modelo de valores y errores |
| `adapters/redis.vr` | adaptador sobre `core.redis` |

Disciplina de composición: los adaptadores NUNCA reimplementan aspectos propios
del protocolo. Delegan en el subsistema multipropósito subyacente
(p. ej. `core.redis` para Redis) y exponen únicamente la superficie con la forma de
`CacheBackend`. Los nuevos backends se incorporan en `core/cache/adapters/<name>.vr`
sin requerir cambios en el código superior.

## Modelo de valores {#value-model}

```verum
@derive(Eq, Clone, Debug)
public type CacheValue is
    | Bytes(List<Byte>)              // carga útil de bytes sin procesar
    | TextValue(Text)                // cadena UTF-8 (normalmente JSON)
    | Counter(Int)                   // contador monótono — INCR/DECR atómico
    | StringSet(List<Text>);         // conjunto de cadenas (etiquetado / grupos de invalidación)

@derive(Eq, Clone, Debug)
public type CacheTtl is
    | Persistent                     // sin expiración
    | Seconds(Int { >= 1 })          // expira tras N segundos
    | Millis(Int { >= 1 });          // precisión subsegundo
```

La discriminación por variante es el contrato: un backend que almacena un
`Counter` expone INCR/DECR atómico; un backend que almacena un
`StringSet` expone operaciones de pertenencia a conjuntos; los backends DEBEN
preservar la etiqueta de la variante en el viaje de ida y vuelta.

## Modelo de errores {#error-model}

```verum
public type CacheError is
    | NotFound(Text)                                         // clave ausente o expirada
    | Network(Text)                                          // accesibilidad del backend
    | Encoding(Text)                                         // serialización / deserialización
    | TypeMismatch { public expected: Text, public found: Text }
    | TooLarge { size: Int, limit: Int }                     // el valor superó el límite del backend
    | InvalidKey(Text)                                       // la clave infringe las restricciones del backend
    | Backend(Text);                                         // fallo genérico específico del backend
```

Un backend informa de los tipos solicitado y almacenado en los campos públicos `expected` y
`found` de `CacheError.TypeMismatch`. El adaptador de caché de Redis preserva
ambos nombres al convertir un `RedisError.TypeMismatch`.

`Display` y `Debug` formatean cada variante para el registro de eventos.

## Protocolo CacheBackend {#cachebackend-protocol}

Cada backend concreto implementa estas primitivas. Los auxiliares de nivel superior
(get/set tipados, ida y vuelta JSON, espacios de nombres con ámbito) se
proporcionan como métodos predeterminados que se componen sobre las primitivas:

| Primitiva | Propósito |
|---|---|
| `async get(&self, key)` | Obtener valor por clave; `None` si está ausente o expirado |
| `async set(&self, key, value, ttl)` | Almacenar valor con TTL; reemplaza el existente |
| `async set_if_absent(&self, key, value, ttl)` | Almacenamiento atómico si está ausente; `true` al almacenar |
| `async delete(&self, key)` | Eliminar; devuelve el número de claves eliminadas (0 o 1) |
| `async mget(&self, keys)` | Lectura múltiple atómica; una entrada por cada clave solicitada en orden |
| `async incr_by(&self, key, delta)` | Incremento atómico de contador; se crea en 0 si está ausente |
| `async expire(&self, key, ttl)` | Establecer TTL sobre una clave existente; `false` si está ausente |
| `async ping(&self)` | Ida y vuelta de comprobación de estado |

Todas las operaciones son `async fn`: el despacho al backend no es bloqueante. Los errores
se devuelven mediante `Result<T, CacheError>` para que los invocadores puedan hacer concordancia de patrones sobre
el modo de fallo.

## Estado {#status}

| Archivo | Estado | Notas |
|---|---|---|
| `mod.vr` | **sin documentar** | solo reexportaciones — sin suite de conformidad aún |
| `types.vr` | **solo regresión** | protocolo + modelo de valores/errores — [core-tests/cache/types](https://github.com/verum-lang/verum/tree/main/core-tests/cache/types) |
| `adapters/redis.vr` | **sin documentar** | se apoya en `core.redis`; depende de la estabilidad de ese módulo — sin suite de conformidad aún |

## Contrato de adaptador para nuevos backends {#adapter-contract-for-new-backends}

Para añadir un backend `XYZ`:

1. Añada `core/cache/adapters/xyz.vr`.
2. Implemente `CacheBackend` para `XyzAdapter`.
3. Delegue en `core.xyz` (el subsistema multipropósito) para los aspectos
   de nivel de protocolo: agrupación de conexiones, reintentos y ocultación de datos sensibles.
4. Exponga únicamente los métodos con la forma de `CacheBackend`.
5. Añada una prueba de regresión en `core-tests/cache/xyz/` que ejercite
   el conjunto completo de primitivas frente a un stub de backend.

El protocolo `CacheBackend` es el cortafuegos: a los invocadores no les importa qué
adaptador esté cargado; a `XyzAdapter` no le importa qué invocadores lo
consumen. Este es el patrón canónico para la composición de subsistemas de la biblioteca estándar.
