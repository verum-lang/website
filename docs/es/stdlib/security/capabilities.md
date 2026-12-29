---
sidebar_position: 14
title: capabilities — control de permisos y límites
description: "Control de permisos en tiempo de ejecución mediante core.security.permission, restricciones de capacidad a nivel de valor, límites de las anotaciones de clasificación del compilador y separación respecto a las etiquetas en tiempo de ejecución."
status: partial
status_detail: "Anillo 5 (dominio). core-tests/security/permission pasa bajo el intérprete; las restricciones de capacidad a nivel de valor y las anotaciones de clasificación del compilador operan como mecanismos distintos, y la paridad con AOT nativo se sigue por separado."
locale: "es"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/es/docs/stdlib/security/capabilities"
---

# Capacidades, control de permisos y límites de clasificación {#capabilities-permission-gating-and-classification-boundaries}

**Anillo 5 (`domain`) — Control en tiempo de ejecución con `core.security.permission` y límites de capacidades a nivel de lenguaje**

Verum separa cuatro mecanismos que suelen confundirse en las revisiones de
seguridad. Saber qué mecanismo aplica cada regla evita depender falsamente de
anotaciones no soportadas:

| Mecanismo | Módulo / Sintaxis | Qué hace realmente |
|---|---|---|
| **Enrutador de permisos en tiempo de ejecución** | `core.security.permission` | Enruta comprobaciones explícitas en tiempo de ejecución `(PermissionScope, target_id)` a través del `PermissionRouter` del anfitrión o intérprete, con decisiones en caché y contadores de telemetría |
| **Restricciones de capacidad a nivel de valor** | `T with [Read, Write]` | Atenúa las operaciones permitidas sobre un valor a nivel de tipos (nunca concede nueva autoridad) |
| **Etiquetas de clasificación en tiempo de ejecución** | `core.security.labels` | Transporta valores `Label` en tiempo de ejecución y comparaciones explícitas `flows_to` / `join` |
| **Anotaciones de clasificación del compilador** | `@classification`, `@declassify` | Comprobaciones estáticas de declaración y frontera de contexto bajo un `mls_level` elevado; independientes de las etiquetas en tiempo de ejecución |

:::warning{title="No existe un módulo core.security.capabilities ni un contrato @cap(...)"}
`core.security.capabilities` **no** es un módulo de la biblioteca estándar y
`@cap(...)` **no** es un atributo de autorización integrado. Un atributo no
reconocido puede compilarse con una advertencia sin hacer cumplir ninguna
política. Consulte el [registro de atributos](/es/docs/reference/attribute-registry)
para ver los atributos reconocidos y utilice `core.security.permission` para
comprobaciones de permisos en tiempo de ejecución.
:::

---

## `core.security.permission` — enrutador de permisos en tiempo de ejecución {#core-security-permission-runtime-permission-router}

`core.security.permission` expone el puente de la biblioteca estándar hacia el
`PermissionRouter` del entorno de ejecución. Las operaciones del sistema
controladas —llamadas al sistema en crudo, accesos al sistema de archivos,
enlaces y conexiones de red, control de procesos, operaciones de memoria en
crudo, llamadas criptográficas al RNG/HSM del anfitrión y relojes
privilegiados— enrutan pares `(scope, target_id)` a través de este enrutador
antes de ejecutarse. Una decisión `Deny` cortocircuita la operación produciendo
un error estructurado `PermissionDenied`.

### Inicio rápido — control de operaciones de sistema de archivos y red {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Envolver una operación concreta detrás de un auxiliar que devuelve `Result`:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Los ámbitos particionan los espacios de nombres de identificadores de destino
para que una decisión en un espacio de nombres no pueda solaparse ni contaminar
otro (por ejemplo, `(PermissionScope.Syscall, 99)` y
`(PermissionScope.FileSystem, 99)` ocupan claves de caché distintas).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Variante | Etiqueta de cable | Convención habitual de `target_id` |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Número de llamada al sistema de la plataforma |
| `PermissionScope.FileSystem` | `1_u32` | Hash estable de la ruta resuelta (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Hash estable de `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Tipo de operación de proceso o señal |
| `PermissionScope.Memory` | `4_u32` | Tipo o clase de tamaño de región de memoria en crudo |
| `PermissionScope.Cryptography` | `5_u32` | Algoritmo criptográfico o etiqueta RNG/HSM del anfitrión |
| `PermissionScope.Time` | `6_u32` | Identificador de reloj privilegiado (p. ej., `clock_settime`) |

Métodos de `PermissionScope`:

- `name(self) -> Text` — devuelve el nombre estable de la variante (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — asigna el ámbito a su etiqueta de cable `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — correspondencia inversa; devuelve `Maybe.None` para etiquetas no reconocidas.

### `PermissionDecision` y `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` mantiene privados sus campos `scope`, `target_id` y `policy`; quienes llaman formatean las denegaciones mediante `.message(self) -> Text`.

| Tipo | Método | Firma | Comportamiento |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` para `Allow`, `false` para `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` para `Deny`, `false` para `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Construye una denegación con `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Construye una denegación atribuyéndola a una regla de política con nombre |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Formatea `"permission denied: <Scope>(<target_id>)"` más la atribución de regla si está presente |

### Comprobaciones de enrutamiento y ayudantes de identificador de destino {#routing-checks-and-target-id-helpers}

| Función | Firma | Propósito |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Puerta de permisos idiomática compatible con `?` |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Resultado tipado `Allow` / `Deny` sin construir `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Comprobación booleana rápida cuando no se necesita contexto de error |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | `@intrinsic("permission_check_wire")` de bajo nivel que devuelve `0_u32` (Allow) o `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Hash FNV-1a de 64 bits no criptográfico determinista de una cadena de ruta |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Hash FNV-1a de 64 bits sin asignaciones de `"host:port"` |

### Observabilidad del enrutador — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` lee cinco contadores del entorno de ejecución desde el
enrutador sin asignar memoria, permitiendo a pruebas y auditorías de producción
verificar el comportamiento de la caché y confirmar si se ejerció una política
del anfitrión.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 puntos básicos
    stats.observed_active_policy()
}
```

`PermissionStats` mantiene privados sus cinco campos de contador; quienes llaman desde el exterior los inspeccionan mediante `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` o `permission_stats_read_wire(0..=4)` sin procesar:

| Elemento | Firma | Notas |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Toma una instantánea de los cinco contadores del enrutador (`total`, `last_entry_hits`, `map_hits`, `policy_invocations` y `denials`) en un `PermissionStats` opaco |
| `permission_clear_stats` | `fn()` | Reinicia los cinco contadores a cero preservando la caché de decisiones `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Devuelve `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Tasa de aciertos de caché en puntos básicos (`0..=10000`; devuelve `0` cuando `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true` cuando `policy_invocations > 0` o `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Selector de contador `@intrinsic` de bajo nivel (`0..=4`; fuera de rango devuelve `0`) y reinicio |

### Semántica y errores comunes {#semantics-and-pitfalls}

- **El enrutador predeterminado lo permite todo.** Salvo que el entorno
  integrador o el tiempo de ejecución anfitrión instalen una política explícita,
  `check_permission` devuelve `Result.Ok(())`. No asuma que `check_permission`
  deniega operaciones sin haber configurado una política en el anfitrión.
- **Caché en ruta caliente.** Las comprobaciones repetidas para el mismo
  `(scope, target_id)` aciertan en la caché rápida de una entrada o en el mapa
  de respaldo. Llamar a `permission_clear_stats()` solo reinicia contadores; las
  decisiones en caché permanecen activas.
- **Hashes de destino no criptográficos.** `stable_path_id` y
  `stable_address_id` utilizan FNV-1a de 64 bits para obtener claves de caché
  deterministas y rápidas. Normalice las rutas (resolviendo `.`, `..` y enlaces
  simbólicos) antes de calcular el hash para que rutas equivalentes produzcan el
  mismo `target_id`.

---

## Restricciones de capacidad sobre valores {#capability-restrictions-on-values}

El lenguaje proporciona una forma de tipo separada restringida por capacidades,
`T with [Read, Write]`, que describe restricciones sobre un valor existente en
lugar de conceder autoridad a una función. Consulte
[atenuación de capacidades](/es/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
y [tipos con restricción de capacidades](/es/docs/language/types#capability-restricted-types).

Las restricciones de capacidad a nivel de valor no autentican usuarios ni
derivan permisos a partir de etiquetas de seguridad en tiempo de ejecución. El
código de aplicación debe validar credenciales y aplicar las políticas de
autorización explícitamente antes de ejecutar operaciones privilegiadas.

## Etiquetas en tiempo de ejecución y desclasificación {#runtime-labels-and-declassification}

[`core.security.labels`](/es/docs/stdlib/security/labels) proporciona etiquetas
de clasificación en tiempo de ejecución. Un `Labeled<T>` contiene un campo
`Label` en tiempo de ejecución en lugar de un parámetro de etiqueta a nivel de
tipos, y no exporta ningún extractor `declassify` ni gancho automático de
auditoría. Su retrollamada `combine` recibe valores sin envolver y no tiene
restricciones que le impidan registrarlos o exportarlos; revise directamente los
efectos secundarios de las retrollamadas.

## Anotaciones de clasificación del compilador {#compiler-classification-annotations}

El manejo por parte del compilador de `@classification` y `@declassify` es
independiente tanto de `core.security.permission` como de las etiquetas
`Labeled<T>` en tiempo de ejecución. En el recorrido descendente de
clasificación, `@declassify` sobre una función hace que se omita el cuerpo de
esa función; no desenvuelve un `Labeled<T>`, no exige una comprobación de
permisos en tiempo de ejecución ni demuestra que liberar datos sea seguro.

La canalización de compilación ordinaria aplica comprobaciones de declaración y
frontera de contexto bajo un `mls_level` elevado. El recorrido de clasificación
de llamadas no está integrado en esa canalización, y su estructura auxiliar de
clasificación no proporciona seguimiento léxico ni de firmas importadas. Por
tanto, superar las comprobaciones de declaración no establece no interferencia
ni previene toda divulgación interprocedimental.

El lector de anotaciones y el recorrido residen en
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
e
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Trate el enrutamiento de permisos en tiempo de ejecución
(`core.security.permission`), los tipos con restricción de capacidades a nivel
de valor, las comparaciones `Label` en tiempo de ejecución y las anotaciones de
clasificación del compilador como mecanismos separados durante cualquier revisión
de seguridad.

## Véase también {#see-also}

- [`core.security.labels`](/es/docs/stdlib/security/labels) — etiquetas de clasificación en tiempo de ejecución, `flows_to` y `join`
- [`core.security.regions`](/es/docs/stdlib/security/regions) — modelo del cálculo de regiones de Tofte-Talpin
- [Guía de seguridad](/es/docs/guides/security) — prácticas de seguridad de aplicaciones
- [Tipos con restricción de capacidades](/es/docs/language/types#capability-restricted-types) — sintaxis de tipos `T with [...]` a nivel de valor
- [Registro de atributos](/es/docs/reference/attribute-registry) — atributos reconocidos por el compilador
