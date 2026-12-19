---
sidebar_position: 2
title: "Capability — posibilidad de primera clase"
description: "La primitiva Capability: cada permiso arquitectónico es un valor, conservado a través de la composición y ortogonal al sistema de contextos."
slug: "/es/docs/architecture-types/primitives/capability"
locale: "es"
canonicalId: "architecture-types/primitives/capability"
canonicalSha256: "9e782772b3736f23"
---

# Capability — posibilidad de primera clase {#capability-first-class-possibility}

Una **capacidad** (*capability*) es un permiso arquitectónico de primera clase: un valor
de tipo `Capability`, declarado explícitamente, conservado a través de la
composición de cogs y comprobado en tiempo de compilación. Las capacidades responden a la
pregunta *«¿qué puede hacer este cog?»* — no *«¿qué tiene permitido hacer
este cog en tiempo de ejecución?»* (ese es el [sistema de
contextos](../../language/context-system.md)) ni *«qué efectos secundarios
porta realmente el cuerpo»* (ese es el [sistema de
propiedades](../../language/type-properties.md)).

La ortogonalidad de estos tres ejes está documentada en
[Tres ejes ortogonales](../orthogonality.md). Esta página se centra en
la primitiva Capability en sí misma.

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
Cada variante porta suficiente carga útil para que los auditores puedan distinguir dos
capacidades del mismo tipo — `Read(File("./config"))` es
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
    | Deadlined(Int);          // fecha límite en tiempo unix

public type ExpirationPolicy is
    | AtUnixTime(Int)
    | AfterDuration(Int)       // segundos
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

Las 12 variantes de NetProtocol cubren el conjunto canónico de protocolos de red
que ATS-V rastrea en la capa arquitectónica. La familia HTTP
distingue `Http` (HTTP/1.1) de `Http2` y `Http3` porque
las comprobaciones de protocolo de auditoría contra la configuración desplegada difieren —
`Http2` conlleva la superficie Rapid-Reset CVE-2023-44487, `Http3`
introduce consideraciones de transporte QUIC y `Http` (1.1) tiene
su propia banda histórica de CVE. Las variantes `WebSocket` / `Mqtt` /
`Amqp` cubren protocolos de estilo cola de mensajes bidireccionales
donde la semántica de dirección es `Bidirectional`.

## 2. Las dos ranuras — `exposes` frente a `requires` {#2-the-two-slots-exposes-vs-requires}

El `Shape` de un cog porta dos restricciones redactadas de forma independiente:

- **`requires`** limita las capacidades que requiere el componente. El compilador
  compara el uso inferido del cuerpo con esta restricción. Un uso reconocido fuera
  de un requisito explícito es un `AP-001 CapabilityEscalation`.
- **`exposes`** describe las capacidades ofrecidas a otros componentes para
  su composición. No otorga al cuerpo permisos adicionales, y la inferencia de
  uso del cuerpo por sí sola no verifica esta superficie ofrecida.

Un campo omitido no impone ninguna restricción sobre esa superficie. Una lista vacía
explícita la restringe a ser vacía. Metadatos como `foundation` o `lifecycle` no
implican `requires: []`. Las declaraciones de capacidades no instalan proveedores de
contexto en tiempo de ejecución; esa es la función de `provide` y `using` en el
[sistema de contextos](../../language/context-system.md).

## 3. Conservación de capacidades en la composición {#3-capability-conservation-across-composition}

La comprobación de composición estructural compara los requisitos de un consumidor con las
capacidades expuestas de un proveedor. Esto comprueba los valores arquitectónicos suministrados;
no demuestra por sí solo que la implementación entregue esas capacidades,
que un proveedor en tiempo de ejecución esté instalado o que reemplazar un componente preserve
el comportamiento y la propiedad de los recursos.

La inferencia de capacidades del compilador propaga por separado los hechos a través de llamadas resueltas.
Hacer privado un auxiliar no elimina sus capacidades requeridas. Las llamadas no
resueltas y las filas abiertas permanecen visibles en la consulta, y su ausencia no puede
inferirse de un grafo incompleto. Una afirmación sólida de correspondencia de implementación
también necesita evidencia para el código seleccionado, la configuración y el contrato de frontera.

## 4. Constructores ergonómicos {#4-ergonomic-constructors}

La mayoría de los cogs de producción ensamblan sus listas `exposes` / `requires`
a mano, y escribir `Capability.Network(NetProtocol.Http2,
NetDirection.Inbound)` repetidamente es lo bastante verboso como para oscurecer la
intención. La biblioteca estándar incluye un conjunto de **funciones constructoras
ergonómicas** en
[`core.architecture.types`](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)
que producen directamente los valores canónicos de Capability. Son
azúcar sintáctico — los constructores de variantes canónicas anteriores siguen
estando disponibles para construcción programática y coincidencia de patrones.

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
| `expiration_after_duration(d: &Duration)` | `ExpirationPolicy.AfterDuration(d.as_millis())` | La forma subyacente ExpirationPolicy para usar directamente con `Capability.TimeBound(...)` |
| `expiration_at_seconds(unix_seconds: Int)` | `ExpirationPolicy.AtUnixTime(unix_seconds)` | La forma subyacente ExpirationPolicy para fechas límite absolutas |

### 4.5 Comparación idiomática frente a canónica {#4-5-idiomatic-vs-canonical-comparison}

Una declaración de manejador de registro usando constructores de variantes **canónicos**:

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

La misma declaración usando **constructores ergonómicos** (idiomática):

```verum
@arch_module(
    exposes: [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres".to_text()),
        capability_persist_disk("s3://verum-registry-prod/".to_text()),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ],
)
module verum_registry.root;
```

Dos superficies equivalentes, mismo `Shape` compilado. La puerta de
auditoría, el analizador sintáctico del núcleo y las pruebas de anclaje no distinguen
ambas formas — ambas descienden a los mismos valores de variantes de
Capability. Se anima a los autores de cogs a usar los constructores ergonómicos
para los casos de alta frecuencia (HTTP, base de datos, spawn,
acotado en el tiempo) y reservar los constructores de variantes canónicas para
combinaciones inusuales de protocolo/dirección o generación
programática.

### 4.6 Cuándo usar variantes canónicas directamente {#4-6-when-to-use-canonical-variants-directly}

Los constructores ergonómicos cubren los casos de alta frecuencia. Tres
situaciones requieren la forma canónica:

1. **Coincidencia de patrones**: un consumidor de paquete de auditoría que recorre
   ramas `exposes` debe hacer `match` contra `Capability.Read(...)` /
   `Capability.Network(...)`, etc. — sin constructores involucrados.
2. **Construcción programática**: el código que sintetiza
   capacidades en tiempo de ejecución (accesorios de prueba, reproducción de paquete de auditoría)
   puede preferir el constructor explícito por claridad.
3. **Formas poco comunes**: `Capability.Network(NetProtocol.Mqtt,
   NetDirection.Bidirectional)` no tiene constructor — los protocolos de
   cola de mensajes son lo bastante infrecuentes como para que la forma canónica sea
   la única vía.

La disciplina de anclaje ([cross-side-pin](../cross-side-pin.md))
verifica que cada constructor exista con una firma estable y
devuelva la forma canónica documentada. Añadir un nuevo constructor
requiere actualizar el anclaje al unísono.


## 5. Inferencia de capacidades a partir de `mount` {#5-capability-inference-from-mounts}

El compilador de Verum puede *inferir* capacidades requeridas a partir del grafo de
importaciones. Un cog que monta `core.io.fs` adquiere automáticamente
`Capability.Read(ResourceTag.File("**"))` como requisito, porque
las capacidades expuestas de `core.io.fs` fluyen hacia cualquiera que lo
importe.

La inferencia es conservadora — las capacidades inferidas se
añaden a la lista `requires` efectiva del cog, pero los
`requires` y `exposes` *declarados* del cog siguen siendo la autoridad. Si
los requisitos inferidos superan lo que el cog declara, el
motor de inferencia emite una sugerencia:

```text
hint[ATS-V-INFER-CAP-001]: cog `app.avatar_store` mounts
  `core.io.fs` which exposes `Read(File("**"))`. Consider
  declaring this in `requires` to make the dependency
  explicit.
```

La sugerencia es informativa; suprímala ya sea (a) listando
la capacidad explícitamente, o (b) confinando el `mount` dentro de un
sub-cog privado cuyo Shape encapsule la capacidad.

## 6. El campo `consumes` {#6-the-consumes-field}

Junto a `exposes` y `requires` se encuentra el campo `Shape.consumes`:

```verum
public consumes: List<Text>,    // etiquetas de recursos que se CONSUMEN
```

Donde `requires` lista las capacidades que el entorno de ejecución debe proveer —
típicamente *renovables* (un Logger persiste entre llamadas) — `consumes`
lista capacidades que se *agotan*. Un cog que consume
`"randomness/4 bytes"` realiza una extracción única del
fondo de entropía del entorno de ejecución; el sistema de tipos arquitectónicos rastrea la
extracción para que un auditor pueda calcular el presupuesto total de
aleatoriedad del programa recorriendo el grafo de importaciones.

Las cadenas de `consumes` son de formato libre para extensibilidad futura. El
vocabulario canónico es:

| Etiqueta | Significado |
|---|---|
| `"randomness/N"` | N bytes de aleatoriedad criptográfica |
| `"clock/monotonic"` | una lectura del reloj monotónico |
| `"deadline/N seconds"` | N segundos del presupuesto de fecha límite de la tarea padre |
| `"file_descriptor/N"` | N asignaciones de descriptores de archivo |
| `"network_socket/N"` | N sockets de red |

## 7. Capacidad — propiedad — contexto: la ortogonalidad {#7-capability-property-context-the-orthogonality}

Una lectura errónea habitual: «capacidad es lo mismo que efecto secundario, solo que
escrito arquitectónicamente». No lo es. Los tres conceptos son
*ortogonales* y desempeñan roles diferentes.

| Eje | Dónde vive | Cuándo se comprueba | Costo |
|---|---|---|---|
| **Capability** | `@arch_module(exposes: [...])` | arquitectónica en tiempo de compilación | 0 ns |
| **Property** | `fn f(...) -> T {...}` porta `PropertySet` (Pure / IO / Async / Fallible / Mutates) | tipo de función en tiempo de compilación | 0 ns |
| **Context** | cláusula `using [Database, Logger]` en `fn` | firma DI en tiempo de compilación, búsqueda en tiempo de ejecución | búsqueda ~5–30 ns |

Una función puede simultáneamente:

- *Exponer* arquitectónicamente `Capability.Network(Grpc, Outbound)`
  (el cog tiene derecho a realizar llamadas gRPC salientes).
- Portar la propiedad `{Async, Fallible, IO}` (su cuerpo realmente
  realiza E/S asíncrona que puede fallar).
- Requerir el contexto `using [Logger, MetricsSink]` (el entorno de ejecución
  debe proveer estos proveedores).

Cada uno de los tres ejes cubre un aspecto distinto:

- Una función cuyo cuerpo *realiza* E/S de red pero cuyo cog NO
  expone `Network` es un `AP-001 CapabilityEscalation`.
- Una función con `{Pure}` cuyo cuerpo realmente realiza E/S es un
  error de tipo de propiedad (detectado por el comprobador de tipos de valor, no por
  ATS-V).
- Una función `using [Logger]` cuyo sitio de llamada no hace `provide` de
  un Logger es un error de resolución de contexto (detectado por el sistema de
  contextos, no por ATS-V).

Para la discusión completa consulte [Tres ejes ortogonales](../orthogonality.md).

## 8. Cantidad subestructural {#8-substructural-quantity}

La «linealidad» de una capacidad — si puede usarse una vez, varias veces
o nunca duplicarse — *no* se expresa dentro de la variante
`Capability`. Verum ya incorpora una disciplina de lógica subestructural
en las vinculaciones mediante `@quantity(0|1|omega)`:

| Cantidad | Significado |
|---|---|
| `0` | la vinculación puede quedar sin usar (lógica relevante) |
| `1` | la vinculación debe usarse exactamente una vez (lineal) |
| `omega` | la vinculación puede usarse libremente (sin restricciones) |

Una *vinculación* de capacidad (el valor que contiene la capacidad en
tiempo de ejecución) hereda la disciplina de cantidad de la forma de
vinculación circundante. Una capacidad lineal — una que puede ejercitarse
exactamente una vez — se vincula bajo `@quantity(1)`. El *tipo* de
capacidad en sí no cambia.

Esta descomposición mantiene `Capability` pequeño (nueve variantes) y
delega la linealidad a la superficie subestructural existente. ATS-V
introduce cero maquinaria nueva de cantidades.

## 9. Capacidad y sistema de contextos — el puente entre ambos {#9-capability-and-the-context-system-bridging-the-two}

El sistema de contextos (`using [Database, Logger]`) es el mecanismo de
DI en tiempo de ejecución de Verum; la primitiva capacidad es el mecanismo
arquitectónico en tiempo de compilación de Verum. Cooperan mediante una regla de
traducción unidireccional:

```text
context  →  capability    : toda entrada de contexto implica una capacidad Read(<recurso>)
capability ↛ context       : una capacidad NO implica un contexto (la sobredeclaración es válida)
```

Una función declarada `using [Database, Logger]` debe, en su
cog envolvente, listar al menos:

- `Capability.Read(ResourceTag.Database(name))` para Database
- `Capability.Read(ResourceTag.Logger)` para Logger

Si la lista `exposes` del cog omite alguno de estos, el comprobador
de tipos emite un diagnóstico CapabilityEscalation *en el sitio de llamada
que usa el contexto*, no solo en la declaración del cog. Esto
garantiza que el diagnóstico localice el código infractor.

## 10. Capacidades personalizadas {#10-custom-capabilities}

Los códigos base que necesitan etiquetas de capacidad más allá del conjunto canónico usan
`Capability.CustomCapability(Text)`. El texto es de formato libre y
participa en la conservación de capacidades igual que las variantes canónicas.
Convención: prefijar las etiquetas personalizadas con el espacio de nombres del cog,
p. ej., `"my_app/admin_console"`.

Las capacidades personalizadas son de segunda clase en el sentido de que las puertas de
auditoría no saben cómo interpretarlas. Una capacidad personalizada
aparece literalmente en los informes de `verum audit --arch-discharges`;
los auditores son responsables de comprender qué significa.

## 11. Ejemplo desarrollado — flujo de capacidades {#11-worked-example-capability-flow}

Considere una pila de tres cogs:

```text
   app.web_handler  ─────► app.avatar_store  ─────►  storage.s3_client
   (Frontera HTTP)         (Lógica de Avatar)        (Llamadas S3 en red)
```

Las formas arquitectónicas (*Shapes*):

```verum
@arch_module(
    exposes: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
)
module storage.s3_client;

@arch_module(
    exposes:       [Capability.Read(ResourceTag.Database("user_avatars")),
                    Capability.Write(ResourceTag.Database("user_avatars"))],
    composes_with: ["storage.s3_client"],
    // NOTA: NO expone Network — encapsula s3_client
)
module app.avatar_store;

@arch_module(
    exposes:       [Capability.Network(NetProtocol.Http, NetDirection.Inbound)],
    composes_with: ["app.avatar_store"],
)
module app.web_handler;
```

Lo que confirma el comprobador de tipos:

1. `storage.s3_client` expone TCP saliente. ✓
2. `app.avatar_store` importa `s3_client`, que transitivamente
   aporta TCP saliente — pero `avatar_store` *no*
   expone Network saliente. Por lo tanto, el cuerpo debe *encapsular*
   las llamadas de red detrás de funciones cuya superficie solo trate con
   valores `Avatar`. El compilador recorre el cuerpo del cog; si cualquier función
   pública devuelve o acepta un tipo de red (TcpStream,
   GrpcChannel, etc.), se dispara `AP-001 CapabilityEscalation`.
3. `app.web_handler` expone HTTP entrante y se compone con
   `avatar_store`. La superficie pública de web_handler es HTTP;
   *no* ve las llamadas S3 subyacentes. ✓

La composición está bien tipada en la capa arquitectónica. Un
auditor lee los tres Shapes y ve la intención arquitectónica
sin leer ningún cuerpo de función.

## 12. Capacidades y fronteras de seguridad {#12-capability-and-security-boundaries}

Las capacidades de ATS-V son una disciplina *arquitectónica*, no un
entorno aislado (*sandbox*). Indican a los auditores *qué puede hacer el programa*;
no impiden, por sí solas, que un cog malicioso alcance la
capa de llamadas al sistema. Para aislamiento en tiempo de ejecución consulte
[security/regions](../../stdlib/security/regions.md) y
[security/labels](../../stdlib/security/labels.md), que
implementan control de flujo de etiquetas en tiempo de ejecución bajo el mismo vocabulario
de capacidades.

Las capacidades arquitectónicas y las regiones en tiempo de ejecución cooperan: un cog
que declara `Capability.Network(Tcp, Outbound)` y se ejecuta dentro de una
región que retira el acceso de red en tiempo de ejecución está bien tipado
arquitectónicamente, pero *activará* la comprobación en tiempo de ejecución. Las dos capas
son puertas de calidad independientes.

## 13. Referencias cruzadas {#13-cross-references}

- [Tres ejes ortogonales](../orthogonality.md) — Capability /
  Property / Context.
- [Boundary](./boundary.md) — qué cruza el borde del cog.
- [Shape](./shape.md) — el portador agregado.
- [Antipatrón AP-001 CapabilityEscalation](../anti-patterns/classical.md#ap-001)
- [Antipatrón AP-022 CapabilityLaundering](../anti-patterns/articulation.md#ap-022)
- [Sistema de contextos](../../language/context-system.md) — el mecanismo de
  DI en tiempo de ejecución que expone capacidades como proveedores.
- [Propiedades de tipos](../../language/type-properties.md) — el
  sistema de propiedades computacionales a nivel de función.
- [Capacidades de seguridad](../../stdlib/security/capabilities.md) —
  la aplicación del flujo de etiquetas en tiempo de ejecución.