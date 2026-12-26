---
sidebar_position: 10
title: "Tres ejes ortogonales — Capability, Property, Context"
description: "Por qué Verum mantiene tres dimensiones independientes de seguimiento estático, qué rastrea cada una y por qué fusionarlas es un error de categoría."
slug: "/es/docs/architecture-types/orthogonality"
locale: "es"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "640b4e8855328911"
---

# Tres ejes ortogonales — Capability, Property, Context {#three-orthogonal-axes-capability-property-context}

Una lectura errónea habitual de Verum: *«las capacidades, las
propiedades y el sistema de contextos describen lo que hace una función
— seguro que son lo mismo en tres sintaxis»*. No lo son. Los tres son
**ortogonales**: cada uno rastrea un aspecto distinto, se ejecuta en
una fase distinta, tiene un costo distinto y falla por un motivo
distinto. Confundirlos es un error de categoría que deja las bases de
código subespecificadas de formas sutiles.

Esta página explica, con ejemplos, por qué Verum mantiene los tres
separados, cómo cooperan y qué clase de fallo detecta cada uno que los
demás no pueden detectar.

## 1. Los tres ejes — de un vistazo {#1-the-three-axes-at-a-glance}

| Eje | Dónde vive | Qué rastrea | Fase | Costo | Modo de fallo |
|---|---|---|---|---|---|
| **Capability** | `@arch_module(exposes: [...], requires: [...])` | Lo que el cog tiene *permitido* hacer | arquitectónica en tiempo de compilación | 0 ns | `ATS-V-AP-001 CapabilityEscalation` — el cuerpo ejercita una capacidad más allá de su restricción `requires` explícita |
| **Property** | `PropertySet` portado en los tipos de función (comprobaciones de `pure fn`) | Lo que el *cuerpo* de la función hace realmente | tipo de función en tiempo de compilación | 0 ns | `E503` — una `pure fn` invoca una operación `IO`, `Async`, `Mutates`, `FFI` o `Spawns` |
| **Context** | cláusula `using [Database, Logger]` en `fn` | Qué proveedores debe inyectar el entorno de ejecución *ahora* | firma DI en tiempo de compilación; búsqueda en tiempo de ejecución | ~5–30 ns | `E600` / `E613` — falta `provide` en el sitio de llamada o contexto no declarado en `using [...]` |

Tres ejes, tres fases, tres superficies de fallo — elegidos porque
corresponden a tres *preguntas de ingeniería* diferentes que un revisor
formula sobre una función:

- *«¿Está esto permitido en esta parte del sistema?»* — capacidad.
- *«¿Qué calcula realmente esta función?»* — propiedad.
- *«¿Qué necesita esta función en el momento de la llamada?»* —
  contexto.

Un único mecanismo no puede responder a las tres sin perder precisión
en al menos dos de ellas.

## 2. La ortogonalidad, demostrada {#2-the-orthogonality-demonstrated}

Considere cuatro funciones, cada una portando diferentes combinaciones
de los tres ejes:

### 2.1 Aritmética pura — ninguno de los tres {#2-1-pure-arithmetic-none-of-the-three}

```verum
pure fn square(x: Int) -> Int { x * x }
```

- **Capability:** ninguna — cómputo puro.
- **Property:** `{Pure}` — sin E/S, asincronía, mutación ni
  lecturas/escrituras externas.
- **Context:** ninguno — no se necesitan proveedores.

La función más simple posible. Los tres ejes están en cero. El
comprobador de tipos confirma cada uno por separado; ninguno se deduce
de los demás.

### 2.2 Registro de eventos — propiedad + contexto, capacidad a nivel de cog {#2-2-logging-property-context-cog-level-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** el *cog* declara
  `Capability.Read(ResourceTag.Logger)` (o la capacidad personalizada
  canónica escrita `Capability.Custom("logger")` dentro de
  `@arch_module(...)`, correspondiente a la variante de Verum
  `Capability.CustomCapability("logger")` en
  `core.architecture.types.Capability`) en su `requires` al fijar su
  superficie arquitectónica de capacidades. La función en sí no
  introduce una nueva declaración arquitectónica.
- **Property:** `{IO}` — el cuerpo realiza E/S mediante `Logger`.
- **Context:** `using [Logger]` — el entorno de ejecución debe inyectar
  un proveedor `Logger`.

Una función que *usa* un contexto porta un requisito de DI en tiempo de
ejecución mientras el cog fija por separado las capacidades
arquitectónicas. Una función que tiene una propiedad computacional no
requiere necesariamente un contexto (p. ej., `{IO}` causado por
operaciones directas sobre archivos sin ningún proveedor de contexto).

### 2.3 Escritura directa a archivo — capacidad + propiedad, sin contexto {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** la fijación arquitectónica del cog contempla
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Property:** `{IO, Fallible}` — el cuerpo realiza E/S de archivo que
  puede fallar.
- **Context:** ninguno — `write_bytes` es una función libre en
  `core.io.file`, no un proveedor extraído de `using [...]`.

Las capacidades y las propiedades avanzan juntas aquí, mientras que los
contextos no. La función llega al archivo a través de una capa de
biblioteca sin estado; la lista de contextos en tiempo de ejecución
está vacía.

### 2.4 La terna completa — gRPC saliente + DI + propiedad {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
async fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user).await;
    Tracer.end_span(span);
    result
}
```

- **Capability:** el cog fija
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)` (para
  gRPC saliente), `Capability.Read(ResourceTag.Logger)` y
  `Capability.Custom("tracing")` en `@arch_module(...)`
  (representada como `Capability.CustomCapability("tracing")` en el
  enumerado `Capability` de Verum y registrada en
  `core.architecture.capability_ontology`).
- **Property:** `{Async, Fallible, IO}`.
- **Context:** `using [FraudClient, Logger, Tracer]`.

Los tres ejes son no triviales. Cada uno detecta una clase distinta de
error:

- *Capability* detecta: el cog fija `requires` sin permitir gRPC
  saliente, pero el cuerpo lo ejercita — `ATS-V-AP-001`.
- *Property* detecta: una `pure fn` invoca a `fetch_score` — error de
  propiedades computacionales (`E503`).
- *Context* detecta: el sitio de llamada no suministra mediante
  `provide` un `FraudClient` — error de comprobación de contexto
  (`E600`).

Eliminar cualquiera de los ejes permitiría silenciosamente que una de
estas clases de error pasara desapercibida.

## 3. ¿Por qué no unificarlos? {#3-why-not-unify-them}

Un instinto de diseño natural es «esto parece redundante; colapsemos
los tres en un solo mecanismo». Las razones en contra:

### 3.1 Diferentes niveles de abstracción {#3-1-different-abstraction-levels}

- **Capability** vive a nivel de *cog* — un hecho arquitectónico
  estático sobre la unidad de compilación.
- **Property** vive a nivel de *función* — un hecho estático sobre el
  cuerpo de una función particular y las funciones que llama.
- **Context** vive a nivel de *llamada* — una dependencia dinámica
  resuelta en cada llamada mediante ámbitos `provide`.

Cada uno tiene sentido en un ámbito diferente. Un único eje en
cualquiera de estos ámbitos pierde información en los demás.

### 3.2 Diferentes audiencias {#3-2-different-audiences}

- Capability habla al **arquitecto/auditor**: «¿qué puede hacer este
  cog?».
- Property habla al **llamador**: «¿qué debo esperar cuando invoco
  esto?».
- Context habla al **entorno de ejecución/operador**: «¿qué proveedores
  debo conectar?».

Un mecanismo unificado obligaría a cada audiencia a filtrar información
dirigida a las demás.

### 3.3 Diferentes perfiles de costo {#3-3-different-cost-profiles}

- Las comprobaciones de Capability y Property son puramente en tiempo
  de compilación; costo cero.
- La resolución de Context es en tiempo de ejecución — la búsqueda de
  proveedor cuesta ~5–30 ns por llamada.

Elevar el contexto al nivel arquitectónico (capacidad) pierde su
despacho dinámico; degradar la capacidad a tiempo de ejecución pierde
la aplicación en tiempo de compilación. La asimetría de costos impone
la separación.

### 3.4 Diferentes recuperaciones ante fallos {#3-4-different-failure-recoveries}

- Un fallo de capacidad es un defecto *arquitectónico* — las llamadas
  reales del cog exceden su restricción `requires` declarada.
- Una discordancia de propiedades es un error de *contrato de función*
  — una `pure fn` viola su cota de pureza.
- Un fallo de resolución de contexto es un error de *cableado* — el
  ámbito envolvente no suministró mediante `provide` la dependencia
  requerida.

Cada categoría de error exige una disciplina de remediación distinta.

## 4. Cómo cooperan — la cadena de implicaciones {#4-how-they-cooperate-the-implication-chain}

Los tres ejes son independientes al fallar, pero están relacionados en
suficiencia:

```text
context     →  capability   :  using [Database] motiva fijar Read(Database) en requires
property    →  capability   :  {IO} / Reads(Network) / Writes(FileSystem) del cuerpo refleja E/S del cog
capability  ↛  property     :  declarar una capacidad NO implica que cada cuerpo de función la use
property    ↛  context      :  {IO} del cuerpo NO implica DI impulsada por contexto
```

Cómo comprueba hoy la frontera el compilador:

- La inferencia de capacidades basada en filas (`phase_ats_v` y
  `verum arch query`) extrae átomos de capacidad de las llamadas a
  primitivas reconocidas en los cuerpos de las funciones, los propaga
  transitivamente a través de llamadas resueltas y cotas `@max_shape`
  de protocolos, y los juzga frente a una restricción redactada
  `@arch_module(requires: [...])`.
- `exposes` declara de forma independiente la superficie ofrecida a los
  cogs pares durante la composición (`B.requires ⊆ A.exposes`); no
  amplía lo que el cuerpo tiene permitido ejercitar.
- La sobredeclaración aparece por separado como `dead_rights` cuando la
  superficie inferida está cerrada; la subdeclaración frente a una
  restricción `requires` explícita es el error de escalación `AP-001`.

## 5. La división entre tiempo de compilación y tiempo de ejecución {#5-the-compile-time-runtime-split}

El trabajo en tiempo de compilación ocurre en fases secuenciales:

```text
   ┌──────────────────────────────────────────┐
   │  Fase 1: comprobación de tipos de valor  │
   │  (Hindley-Milner + refinamientos)        │
   │                                          │
   │  → comprueba propiedades computacionales │
   │  → comprueba firmas de contexto (E6xx)   │
   └────────────┬─────────────────────────────┘
                │
                ▼
   ┌──────────────────────────────────────────┐
   │  Fase 2: comprobación arquitect. ATS-V   │
   │  (phase_ats_v: Shape + infer. de filas)  │
   │                                          │
   │  → comprueba disciplina de capacidades   │
   │  → comprueba frontera y ciclo de vida    │
   │  → comprueba entradas de honest. prueba  │
   └────────────┬─────────────────────────────┘
                │
                ▼
   ┌──────────────────────────────────────────┐
   │  Fase 3: catálogo de antipatrones        │
   │  (46 comprobaciones con código RFC)      │
   │                                          │
   │  → AP-001 .. AP-046                      │
   └──────────────────────────────────────────┘
```

La comprobación de tipos de valor y la comprobación arquitectónica de
ATS-V son capas independientes; el catálogo de 46 patrones consume el
`Shape` analizado, la superficie de capacidades inferida, el registro
entre cogs y las entradas de honestidad de prueba.

En tiempo de ejecución, *solo* persiste la DI del sistema de contextos.
Las capacidades y las propiedades computacionales se borran; existen
únicamente en tiempo de compilación.

## 6. Superficies de diagnóstico concretas {#6-concrete-diagnostic-surfaces}

Cada eje tiene su propia familia de diagnósticos con códigos de error
estables:

### 6.1 Diagnósticos de capacidad — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error: [ATS-V ATS-V-AP-001] CapabilityEscalation (in `payment.settlement`): Capability/ies not declared in @arch_module(requires): network
  --> src/payment.vr:42:5
   |
42 |     core.net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                          does not declare Network in `requires`.
   |
note: cog `payment.settlement` declares
        @arch_module(requires: [Capability.Read(ResourceTag.Database("ledger"))])
note: Suggested fix: Add to @arch_module(requires: [..., Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])
```

### 6.2 Diagnósticos de propiedades computacionales — `E503` / `E504` {#6-2-computational-property-diagnostics-e503-e504}

```text
error<E503>: a pure function has side effects
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ calls a function with computational
   |                                 properties {Async, IO}, excluded by `pure fn`.
```

### 6.3 Diagnósticos de contexto — `E600` / `E613` {#6-3-context-diagnostics-e600-e613}

```text
error<E600>: context not provided
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider in scope.
   |
help: add `provide FraudClient = …;` in an enclosing scope, or
      declare `using [FraudClient]` on the enclosing function.
```

Véase el [Glosario](/es/docs/reference/glossary) y la
[Descripción general de antipatrones](./anti-patterns/overview.md) para
la terminología canónica y el registro `ATS-V-AP-NNN`.

## 7. Ejemplo desarrollado — el mismo código, tres perspectivas {#7-worked-example-the-same-code-three-perspectives}

Una única función vista desde cada eje:

```verum
@arch_module(
    requires: [Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
               Capability.Read(ResourceTag.Database("users")),
               Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Config("fraud"))],
    exposes:  [Capability.Read(ResourceTag.Database("users"))],
)
module payment.score;

public async fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Config]
{
    let threshold = Config.get("fraud_threshold");
    Logger.info(f"scoring user {uid} against {threshold}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw).await
}
```

La misma función desde cada ángulo:

| Ángulo | Qué nos indica |
|---|---|
| **Arquitecto** (eje de capacidad) | La restricción `requires` de este cog permite gRPC saliente, lectura de la base de datos `users`, registro de eventos y lectura de la configuración `fraud`; su superficie `exposes` ofrece lectura de base de datos a los pares. |
| **Llamador** (eje de propiedad) | Esta función porta `{Async, Fallible, IO}` — se suspende, puede devolver `Err` y realiza E/S. |
| **Operador** (eje de contexto) | En tiempo de ejecución, el sitio de llamada debe suministrar mediante `provide` un `FraudClient`, un `Logger` y un proveedor `Config`. |

Tres audiencias, tres especificaciones independientes, todas portadas
por el mismo código. Ninguna de las tres es derivable de las otras sin
pérdida de información.

## 8. La ortogonalidad aplicada — cómo elegir el eje adecuado {#8-the-orthogonality-applied-choosing-the-right-axis}

Una guía para revisores de código:

- *«Este cog nunca debería escribir en disco.»* → Restricción de
  **Capability**. Exprésela mediante `@arch_module(requires: [...])` y
  confíe en `AP-001` (y en `verum arch query`) para hacerla cumplir.
- *«Esta función no debe realizar E/S ni mutar el estado del
  llamador.»* → Restricción de **Property**. Marque la función como
  `pure fn` para que el compilador rechace `IO`, `Async`, `Mutates`,
  `ReadsExternal`, `WritesExternal`, `FFI` y `Spawns`.
- *«Esta llamada necesita un logger ahora mismo.»* → Restricción de
  **Context**. Exprésela mediante `using [Logger]` en la función.

Elija el eje que corresponda al nivel de granularidad. Una restricción
de capacidad aplica a *todo* el código del cog; una restricción de
propiedad aplica a *una* función; una restricción de contexto aplica a
*una llamada*.

## 9. Confusiones frecuentes resueltas {#9-common-confusions-resolved}

### «¿No es `using [Logger]` ya una capacidad?» {#isn-t-using-logger-already-a-capability}

No. `using [Logger]` es una *vinculación de DI en tiempo de ejecución*:
se debe suministrar un proveedor `Logger` mediante `provide` en el
sitio de llamada. La capacidad arquitectónica correspondiente es
`Capability.Read(ResourceTag.Logger)` (o la grafía en
`@arch_module(...)` `Capability.Custom("logger")`, representada como
`Capability.CustomCapability("logger")` en
`core.architecture.types.Capability`), que es un permiso arquitectónico
en tiempo de compilación dentro de `@arch_module(...)`. Ambos viven en
capas diferentes y responden a preguntas diferentes.

### «¿No son los efectos algebraicos exactamente esto?» {#aren-t-algebraic-effects-exactly-this}

Verum *no* tiene efectos algebraicos. El sistema de propiedades
computacionales rastrea `PropertySet` (`Pure`, `IO`, `Async`,
`Fallible`, `Mutates`, `Divergent`, `Allocates`, `Deallocates`,
`ReadsExternal`, `WritesExternal`, `FFI`, `Spawns`, además de las
etiquetadas por recurso `Reads` / `Writes` / `SpawnsKind`) en tiempo de
compilación sin ninguna maquinaria de manejadores. El sistema de
contextos es inyección de dependencias con comprobación estática de
requisitos, no manejadores de efectos algebraicos. Llamar «efectos
algebraicos» a las propiedades computacionales describe erróneamente
ambos mecanismos.

### «¿Por qué no poner capacidades en funciones en lugar de cogs?» {#why-not-put-capabilities-on-functions-instead-of-cogs}

Las filas de capacidades por función existen como vista *inferida*
(`verum arch query` emite `functions[].atoms` por función y variables
de fila `open_over`, y las juntas de protocolos acotan las
implementaciones mediante `@max_shape(...)`). La restricción principal
*declarada* de capacidades vive a nivel de cog porque la revisión
arquitectónica tiene granularidad de cog: los auditores inspeccionan
módulos y juntas de composición en lugar de mantener anotaciones
duplicadas en cada auxiliar privado.

## 10. Referencias cruzadas {#10-cross-references}

- [Primitiva Capability](./primitives/capability.md) — el tipo de
  permiso arquitectónico.
- [Funciones — pureza y propiedades computacionales](../language/functions.md#purity-and-computational-properties) —
  comprobación de `pure fn` y `PropertySet` a nivel de función.
- [Sistema de contextos](../language/context-system.md) — el mecanismo
  de DI en tiempo de ejecución (`context`, `provide`, `using`).
- [Arquitectura orientada a la inferencia ATS-V-2](./ats-v2-direction.md) —
  inferencia de capacidades basada en filas y `verum arch query`.
- [Antipatrón AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Antipatrón AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — escalación de capacidades multisalto a través de cadenas de
  composición.
- [Verificación → puertas de solidez](../verification/soundness-gates.md)
  — puertas de verificación a nivel de auditoría entre versiones.
