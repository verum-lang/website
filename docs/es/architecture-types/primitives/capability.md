---
sidebar_position: 2
title: "Capability — posibilidad de primera clase"
description: "La primitiva Capability: cada permiso arquitectónico es un valor, conservado a través de la composición y ortogonal al sistema de contextos."
slug: "/es/docs/architecture-types/primitives/capability"
locale: "es"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "1291fcbbf6bd40f0"
---

# Capability — posibilidad de primera clase {#capability-first-class-possibility}

Una **capacidad** (*capability*) es un permiso arquitectónico de primera
clase: un valor de tipo `Capability`, declarado explícitamente,
conservado a través de la composición de cogs y comprobado en tiempo de
compilación. Las capacidades responden a la pregunta *«¿qué puede hacer
este cog?»* — no *«¿qué proveedores deben conectarse en tiempo de
ejecución?»* (ese es el
[sistema de contextos](../../language/context-system.md)) ni *«¿qué
propiedades computacionales porta el cuerpo?»* (esas son las
[propiedades computacionales](../../language/functions.md#purity-and-computational-properties)).

La ortogonalidad de estos tres ejes está documentada en
[Tres ejes ortogonales](../orthogonality.md). Esta página se centra en
la primitiva `Capability` en sí misma.

## 1. El tipo Capability {#1-the-capability-type}

```verum
public type Capability is
    | Read(ResourceTag)
    | Write(ResourceTag)
    | Exec(ExecTarget)
    | Escalate(PrivilegeRealm)
    | Spawn(TaskLifetime)
    | TimeBound(ExpirationPolicy)
    | Persist(PersistenceMedium)
    | Network(NetProtocol, NetDirection)
    | CustomCapability(Text);
```

Nueve variantes cubren toda la superficie de permisos arquitectónicos.
Cada variante porta suficiente carga útil para que los auditores puedan
distinguir dos capacidades del mismo tipo: `Read(File("./config"))` es
distinta de `Read(File("./users"))`.

Los tipos de variantes de soporte describen los *objetivos* de cada
capacidad:

```verum
public type ResourceTag is
    | Database(Text)
    | File(Text)
    | Memory(Text)
    | Config(Text)
    | Logger
    | Random
    | CustomResource(Text);

public type ExecTarget is
    | Ffi(Text, Text)        // (library_name, symbol)
    | Syscall(Int)
    | Program(Text)
    | CustomTarget(Text);

public type PrivilegeRealm is
    | Admin
    | Root
    | Audit
    | CustomRealm(Text);

public type TaskLifetime is
    | ScopedToParent
    | Detached
    | Deadlined(Int);        // duración límite en milisegundos

public type ExpirationPolicy is
    | AtUnixTime(Int)        // segundos de época Unix
    | AfterDuration(Int)     // duración en milisegundos
    | OnEvent(Text);

public type PersistenceMedium is
    | Disk(Text)
    | DatabaseMedium(Text)
    | DistributedLog(Text);

public type NetProtocol is
    | Tcp
    | Udp
    | Unix
    | Tls
    | Quic
    | Http
    | Http2
    | Http3
    | Grpc
    | WebSocket
    | Mqtt
    | Amqp;

public type NetDirection is
    | Inbound | Outbound | Bidirectional;
```

Las 12 variantes de `NetProtocol` cubren el conjunto canónico de
protocolos de red que ATS-V rastrea en la capa arquitectónica. La
familia HTTP distingue `Http` (HTTP/1.x) de `Http2` y `Http3` porque
las comprobaciones de auditoría frente a la configuración desplegada
difieren: `Http2` conlleva la superficie Rapid-Reset CVE-2023-44487,
`Http3` introduce consideraciones de transporte QUIC y `Http` (1.x)
tiene su propio perfil operacional. Las variantes `WebSocket`, `Mqtt` y
`Amqp` cubren protocolos de estilo cola de mensajes bidireccionales
donde la semántica de dirección es típicamente `Bidirectional`.

## 2. Las dos ranuras — `exposes` frente a `requires` {#2-the-two-slots-exposes-vs-requires}

El `Shape` de un cog porta dos restricciones redactadas de forma
independiente:

- **`requires`** limita las capacidades que requiere el componente. El
  compilador compara el uso inferido del cuerpo con esta restricción.
  Un uso reconocido fuera de un requisito explícito es un
  `AP-001 CapabilityEscalation`.
- **`exposes`** describe las capacidades ofrecidas a otros componentes
  para su composición. No otorga al cuerpo permisos adicionales, y la
  inferencia de uso del cuerpo por sí sola no verifica esta superficie
  ofrecida.

Un campo omitido no impone ninguna restricción sobre esa superficie.
Una lista vacía explícita la restringe a ser vacía. Metadatos como
`foundation` o `lifecycle` no implican `requires: []`. Las
declaraciones de capacidades no instalan proveedores de contexto en
tiempo de ejecución; esa es la función de `provide` y `using` en el
[sistema de contextos](../../language/context-system.md).

## 3. Conservación de capacidades en la composición {#3-capability-conservation-across-composition}

La comprobación de composición estructural compara los requisitos de un
consumidor con las capacidades expuestas de un proveedor. Esto
comprueba los valores arquitectónicos suministrados; no demuestra por
sí solo que la implementación entregue esas capacidades, que un
proveedor en tiempo de ejecución esté instalado o que reemplazar un
componente preserve el comportamiento y la propiedad de los recursos.

La inferencia de capacidades del compilador propaga por separado los
hechos a través de llamadas resueltas. Hacer privado un auxiliar no
elimina sus capacidades requeridas. Las llamadas no resueltas y las
filas abiertas permanecen visibles en la consulta, y su ausencia no
puede inferirse de un grafo incompleto. Una afirmación sólida de
correspondencia de implementación también necesita evidencia para el
código seleccionado, la configuración y el contrato de frontera.

## 4. Constructores ergonómicos {#4-ergonomic-constructors}

En el código Verum que construye valores `Capability`, `Boundary` o
`ModuleShape` de forma programática (por ejemplo, auxiliares de
auditoría del lado de Verum, accesorios de prueba o constructores de
formas), escribir
`Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`
repetidamente resulta verboso. La biblioteca estándar incluye trece
**constructores ergonómicos de capacidades** y dos **constructores de
`ExpirationPolicy`** en
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
que devuelven directamente las variantes canónicas de `Capability`.

:::note{title="Sintaxis de atributos frente a constructores de biblioteca"}
En los atributos `@arch_module(requires: [...], exposes: [...])`, el
analizador sintáctico del núcleo
(`verum_kernel::arch_parse::parse_capability`) analiza **formas
constructoras canónicas `Capability.<Variant>(...)`** directamente
desde el AST. Use los constructores canónicos dentro de las anotaciones
`@arch_module(...)`, y use las funciones `capability_*` en código Verum
que construya valores `Capability` a nivel de biblioteca.
:::

### 4.1 Constructores de capacidad de red {#4-1-network-capability-builders}

| Constructor | Forma canónica equivalente | Uso |
|---|---|---|
| `capability_http_inbound()`       | `Capability.Network(NetProtocol.Http, NetDirection.Inbound)`        | HTTP/1.1 entrante (clientes heredados) |
| `capability_http2_inbound()`      | `Capability.Network(NetProtocol.Http2, NetDirection.Inbound)`       | HTTP/2 entrante (navegador + CLI moderno) |
| `capability_http3_inbound()`      | `Capability.Network(NetProtocol.Http3, NetDirection.Inbound)`       | HTTP/3 entrante (QUIC) |
| `capability_http_outbound()`      | `Capability.Network(NetProtocol.Http, NetDirection.Outbound)`       | HTTP saliente (cualquier versión, abstracto) |
| `capability_grpc_inbound()`       | `Capability.Network(NetProtocol.Grpc, NetDirection.Inbound)`        | Servidor gRPC |
| `capability_websocket_inbound()`  | `Capability.Network(NetProtocol.WebSocket, NetDirection.Inbound)`   | Servidor WebSocket |

### 4.2 Constructores de capacidad de persistencia {#4-2-persistence-capability-builders}

| Constructor | Forma canónica equivalente | Uso |
|---|---|---|
| `capability_persist_database(connection_tag: Text)` | `Capability.Persist(PersistenceMedium.DatabaseMedium(connection_tag))` | Conexión SQL (p. ej. `"postgres"`, `"mysql/main"`) |
| `capability_persist_disk(path: Text)`               | `Capability.Persist(PersistenceMedium.Disk(path))`                     | URI de sistema de archivos / almacén de objetos (p. ej. `"s3://bucket/prefix/"`) |
| `capability_persist_log(topic: Text)`               | `Capability.Persist(PersistenceMedium.DistributedLog(topic))`          | Tema de Kafka / NATS / Redis-Streams |

### 4.3 Constructores de capacidad de creación de tareas {#4-3-spawn-capability-builders}

| Constructor | Forma canónica equivalente | Uso |
|---|---|---|
| `capability_spawn_structured()`                                  | `Capability.Spawn(TaskLifetime.ScopedToParent)`                  | Creación de tarea con concurrencia estructurada (valor predeterminado canónico) |
| `capability_spawn_detached()`                                    | `Capability.Spawn(TaskLifetime.Detached)`                        | Demonio de larga duración con apagado controlado por el operador |
| `capability_spawn_deadlined(d: &Duration)`                       | `Capability.Spawn(TaskLifetime.Deadlined(d.as_millis()))`         | Trabajador con fecha límite explícita |

### 4.4 Constructores de capacidad acotada en el tiempo {#4-4-time-bound-capability-builders}

| Constructor | Forma canónica equivalente | Uso |
|---|---|---|
| `capability_time_bounded(d: &Duration)` | `Capability.TimeBound(expiration_after_duration(d))` | Capacidad que expira tras una duración tipada (sesiones, concesiones de URL firmadas) |
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | La forma subyacente `ExpirationPolicy` para usar directamente con `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | La forma subyacente `ExpirationPolicy` para fechas límite absolutas |

### 4.5 Declaración en atributo frente a construcción en biblioteca {#4-5-attribute-declaration-vs-library-construction}

Una declaración de módulo usando constructores de variantes **canónicos**
en `@arch_module(...)` (analizada directamente por `arch_parse`):

```verum
@arch_module(
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http,  NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
)
module verum_registry.root;
```

Construcción exactamente de la misma lista de capacidades en **código
de biblioteca de Verum** usando los constructores ergonómicos de
`core.architecture.types`:

```verum
mount core.architecture.types.{
    Capability,
    capability_http2_inbound,
    capability_http_outbound,
    capability_persist_database,
    capability_persist_disk,
    capability_spawn_structured,
    capability_time_bounded,
};
mount core.time.duration.Duration;

public fn registry_capabilities() -> List<Capability> {
    [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres"),
        capability_persist_disk("s3://verum-registry-prod/"),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ]
}
```

Ambos producen exactamente los mismos valores de variantes canónicas de
`Capability`. La suite de anclaje cruzado
([cross-side-pin](../cross-side-pin.md), mediante
`pin_capability_variants_aligned`) fija las nueve variantes de
`Capability`, `capability_tag` y `CapabilitySchema` entre
`core/architecture/types.vr` y `verum_kernel`; los trece constructores
auxiliares `capability_*` y los dos constructores auxiliares
`expiration_*` son constructores de conveniencia en Verum puro
construidos directamente sobre esas variantes.

### 4.6 Cuándo usar variantes canónicas directamente {#4-6-when-to-use-canonical-variants-directly}

Tres situaciones requieren o prefieren los constructores canónicos:

1. **Atributos `@arch_module(...)`**: el analizador de atributos del
   núcleo coincide directamente con las formas constructoras canónicas
   `Capability.<Variant>(...)`.
2. **Coincidencia de patrones**: un consumidor de auditoría que recorre
   `exposes` o `requires` hace `match` contra `Capability.Read(...)`,
   `Capability.Network(...)`, etc.
3. **Formas poco comunes**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` no tiene constructor — los
   constructores canónicos cubren todo el espacio
   `NetProtocol × NetDirection`.

## 5. Inferencia de capacidades basada en filas {#5-row-based-capability-inference}

El compilador infiere las capacidades requeridas a partir de los
cuerpos de las funciones mediante análisis transitivo basado en filas
(`verum_kernel::arch_capability_inference` y `phase_ats_v`):

- Las llamadas directas a rutas registradas en `canonical_ontology()`
  (por ejemplo, `core.io.fs.read_file`, `core.net.tcp.connect`,
  `core.shell.exec`, `core.security.random.bytes`, `core.io.fs.fsync`)
  producen átomos de capacidad `computed`.
- Las aristas de llamada propagan resúmenes transitivamente a través de
  auxiliares locales (incluidas componentes fuertemente conexas
  mutuamente recursivas) y módulos compilados previamente en la sesión.
- Las llamadas a través de parámetros de protocolo aportan la cota
  `@max_shape(...)` del protocolo como un hecho `cited`; las funciones
  llamadas sin resolver y las filas abiertas de callbacks se exponen
  explícitamente en lugar de conjeturarse.

Cuando un módulo redacta `@arch_module(requires: [...])`, cualquier
capacidad inferida fuera de esa restricción dispara
`ATS-V-AP-001 CapabilityEscalation`. Inspeccione la superficie inferida,
las restricciones redactadas, las escalaciones, los derechos muertos y
las llamadas sin resolver directamente mediante:

```bash
verum arch query --at src/avatar_store.vr --json
```

Véase [arquitectura orientada a la inferencia ATS-V-2](../ats-v2-direction.md#what-ships-today)
para el contrato de consulta completo.

## 6. El campo `consumes` {#6-the-consumes-field}

Junto a `exposes` y `requires` en `ModuleShape` se encuentra
`consumes: List<Text>`, que declara recursos acotados consumidos por el
cog (como presupuestos de entropía o cómputo):

```verum
@arch_module(
    consumes: ["randomness/16384 bytes", "compute/1000000 ops"],
)
module my_app.keygen;
```

Donde `requires` lista las capacidades permitidas para el cuerpo del
cog, `consumes` rastrea entradas explícitas de consumo. Para evitar la
inyección de cadenas de formato libre en la contabilidad descendente
(cierre `AT-5` `kernel_arch_consumes_format_check`), cada entrada DEBE
ajustarse a la gramática canónica:

```text
<resource_kind>/<positive_int> <unit>
```

donde `<unit>` es una de `{bytes, ops, ms, ns}`. Las entradas mal
formadas disparan
[`AP-025 DeclarationDrift`](../anti-patterns/articulation.md#ap-025)
con severidad `Error`.

| Entrada de ejemplo | Significado |
|---------------|---------|
| `"randomness/16384 bytes"` | 16 384 bytes de aleatoriedad criptográfica |
| `"compute/1000000 ops"` | 1 000 000 operaciones de cómputo acotadas |
| `"deadline/50 ms"` | 50 milisegundos de presupuesto de plazo |
| `"timer/500 ns"` | 500 nanosegundos de presupuesto de temporizador |

## 7. Capacidad — propiedad — contexto: la ortogonalidad {#7-capability-property-context-the-orthogonality}

Una lectura errónea habitual: «capacidad es lo mismo que efecto
secundario, solo que escrito arquitectónicamente». No lo es. Los tres
conceptos son *ortogonales* y desempeñan roles diferentes.

| Eje | Dónde vive | Cuándo se comprueba | Costo |
|------|----------------|-------------------|------|
| **Capability** | `@arch_module(requires: [...], exposes: [...])` | arquitectónica en tiempo de compilación | 0 ns |
| **Property** | `fn f(...) -> T {...}` porta `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | tipo de función en tiempo de compilación | 0 ns |
| **Context** | cláusula `using [Database, Logger]` en `fn` | firma DI en tiempo de compilación, búsqueda en tiempo de ejecución | búsqueda ~5–30 ns |

Una función puede simultáneamente:

- Pertenecer a un cog cuyo `requires` permite
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`.
- Portar las propiedades computacionales `{Async, Fallible, IO}` (su
  cuerpo realmente realiza E/S asíncrona que puede fallar).
- Requerir el contexto `using [Logger, MetricsSink]` (el entorno de
  ejecución debe suministrar estos proveedores).

Cada uno de los tres ejes cubre un aspecto distinto:

- Una función cuyo cuerpo ejercita E/S de red fuera de la restricción
  `requires` redactada de su cog es un `ATS-V-AP-001 CapabilityEscalation`.
- Una `pure fn` cuyo cuerpo realiza E/S es un error de propiedades
  computacionales (`E503`, detectado por la comprobación de tipos, no
  por ATS-V).
- Una función `using [Logger]` cuyo sitio de llamada no suministra
  mediante `provide` un `Logger` es un error de resolución de contexto
  (`E600`, detectado por el sistema de contextos, no por ATS-V).

Para la discusión completa consulte
[Tres ejes ortogonales](../orthogonality.md).

## 8. Cantidad subestructural {#8-substructural-quantity}

La multiplicidad de una capacidad —si una vinculación se borra, se usa
exactamente una vez o se usa libremente— *no* se expresa dentro de la
variante `Capability`. Verum incorpora una disciplina de Teoría de
Tipos Cuantitativa (QTT) en las vinculaciones mediante
`@quantity(0 | 1 | omega)`:

| Cantidad | Significado |
|----------|---------|
| `0` | borrada — vinculación solo de tiempo de compilación / prueba, cero usos en tiempo de ejecución |
| `1` | lineal — la vinculación debe usarse exactamente una vez |
| `omega` | sin restricciones — la vinculación puede usarse libremente (valor predeterminado) |

Una *vinculación* de capacidad hereda la disciplina de cantidad de su
sitio de vinculación. Una capacidad lineal —una que puede ejercitarse
exactamente una vez— se vincula bajo `@quantity(1)` (las violaciones
corresponden a `AP-002 CapabilityLeak` y `AP-016 CapabilityDuplication`
en `verum_kernel::arch_anti_pattern`, que se ejercitan mediante pruebas
y sondas del núcleo y aún no están conectadas en `PhaseInputs` ni en
`verum audit --arch-corpus`). El *tipo* `Capability` en sí permanece
pequeño (nueve variantes) y delega la multiplicidad a la superficie
subestructural existente.

## 9. Capacidad y sistema de contextos — el puente entre ambos {#9-capability-and-the-context-system-bridging-the-two}

El sistema de contextos (`using [Database, Logger]`) es el mecanismo de
DI en tiempo de ejecución de Verum; la primitiva de capacidad es el
mecanismo arquitectónico en tiempo de compilación de Verum. Cooperan de
manera asimétrica:

```text
context    →  capability  : using [Database, Logger] motiva fijar esos recursos en requires
capability ↛  context     : declarar una capacidad NO instala ni implica un proveedor en tiempo de ejecución
```

Un cog cuyas funciones dependen de `Database` y `Logger` registra las
restricciones arquitectónicas correspondientes en
`@arch_module(requires: [...])` —como
`Capability.Read(ResourceTag.Database("main"))` y
`Capability.Read(ResourceTag.Logger)`—, mientras que los sitios de
llamada suministran implementaciones en tiempo de ejecución con
`provide`. Las declaraciones de capacidades nunca sintetizan
proveedores en tiempo de ejecución, y los bloques `provide` en tiempo
de ejecución nunca amplían la restricción `@arch_module(requires: [...])`
redactada de un cog.

## 10. Capacidades personalizadas {#10-custom-capabilities}

Las bases de código que necesitan etiquetas de capacidad más allá de
las ocho variantes integradas usan `Capability.CustomCapability(Text)`
en el lado de Verum (y `Capability.Custom("tag")` dentro de
`@arch_module(...)`).

Para cerrar el vector de ataque `AT-1`
(`kernel_arch_capability_ontology_check` en
`core.architecture.anti_patterns`), las etiquetas de capacidades
personalizadas **no** son cadenas arbitrarias sin validar: cada
etiqueta personalizada utilizada en una declaración `@arch_module(...)`
debe estar registrada en la ontología canónica de capacidades
(`core.architecture.capability_ontology.ATS_V_CANONICAL_CAPABILITIES`)
o en un registro extendido del corpus. Las siete etiquetas
personalizadas registradas de base son:

- `"logger"`, `"metrics"`, `"tracing"` (observabilidad)
- `"config_read"`, `"config_admin"` (configuración; `config_admin`
  establece `transfers_privilege: true`)
- `"supervisor_spawn"` (supervisión de concurrencia estructurada)
- `"kernel_intrinsic"` (invocación de descarga en el núcleo;
  `transfers_privilege: true`)

Las etiquetas personalizadas no registradas se rechazan en la fase
ATS-V en lugar de pasar silenciosamente como privilegios no comprobados.

## 11. Ejemplo desarrollado — flujo de capacidades {#11-worked-example-capability-flow}

Considere una pila de tres cogs:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (Frontera HTTP)         (Lógica de Avatar)        (Llamadas S3 en red)
```

Las formas arquitectónicas (*Shapes*):

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    exposes:  [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    requires:      [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // NOTA: NO expone Network — encapsula s3_client
)
module app.avatar_store;

@arch_module(
    requires:      [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Lo que confirman las comprobaciones arquitectónicas:

1. `storage.s3_client` fija TCP saliente en `requires` y lo ofrece en
   `exposes`.
2. `app.avatar_store` se compone con `storage.s3_client` (cuyo
   `exposes` satisface el requisito de TCP saliente) y expone
   únicamente lectura/escritura de base de datos a los llamadores aguas
   arriba sin volver a exponer `Network`.
3. `app.web_handler` se compone con `app.avatar_store` (cuyo `exposes`
   satisface los requisitos de base de datos de `web_handler`) y expone
   HTTP entrante.

Un auditor lee los tres `Shape` y ve el encapsulamiento de capacidades
previsto a lo largo de la pila; `verum arch query` verifica el cuerpo
de cada cog frente a su restricción `requires` redactada.

## 12. Capacidades y fronteras de seguridad {#12-capability-and-security-boundaries}

Las capacidades de ATS-V son una disciplina *arquitectónica*, no un
entorno aislado (*sandbox*). Indican a los auditores *qué puede hacer
el programa*; no impiden, por sí solas, que un cog malicioso alcance la
capa de llamadas al sistema. Para aislamiento en tiempo de ejecución
consulte [security/regions](../../stdlib/security/regions.md) y
[security/labels](../../stdlib/security/labels.md), que implementan
control de flujo de etiquetas en tiempo de ejecución bajo el mismo
vocabulario de capacidades.

Las capacidades arquitectónicas y las regiones en tiempo de ejecución
cooperan: un cog que declara
`Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)` y se
ejecuta dentro de una región que retira el acceso de red en tiempo de
ejecución está bien tipado arquitectónicamente, pero *activará* la
comprobación en tiempo de ejecución. Las dos capas son puertas de
calidad independientes.

## 13. Referencias cruzadas {#13-cross-references}

- [Tres ejes ortogonales](../orthogonality.md) — Capability / Property
  / Context.
- [Boundary](./boundary.md) — qué cruza el borde del cog.
- [Shape](./shape.md) — el portador agregado.
- [Arquitectura orientada a la inferencia ATS-V-2](../ats-v2-direction.md) —
  inferencia de capacidades basada en filas y `verum arch query`.
- [Antipatrón AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Antipatrón AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Sistema de contextos](../../language/context-system.md) — el
  mecanismo de DI en tiempo de ejecución que expone dependencias como
  proveedores.
- [Funciones — pureza y propiedades computacionales](../../language/functions.md#purity-and-computational-properties) —
  el sistema de propiedades computacionales a nivel de función.
- [Capacidades de seguridad](../../stdlib/security/capabilities.md) —
  la aplicación del flujo de etiquetas en tiempo de ejecución.
