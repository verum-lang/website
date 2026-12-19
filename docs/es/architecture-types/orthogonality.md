---
sidebar_position: 10
title: "Tres ejes ortogonales — Capability, Property, Context"
description: "Por qué Verum mantiene tres dimensiones independientes de seguimiento estático, qué rastrea cada una y por qué fusionarlas es un error de categoría."
slug: "/es/docs/architecture-types/orthogonality"
locale: "es"
canonicalId: "architecture-types/orthogonality"
canonicalSha256: "4ae8917a2aee52c0"
---

# Tres ejes ortogonales — Capability, Property, Context {#three-orthogonal-axes-capability-property-context}

Una lectura errónea habitual de Verum: *«las capacidades, las propiedades y el
sistema de contextos describen lo que hace una función — seguro que son
lo mismo en tres sintaxis»*. No lo son. Los tres son
**ortogonales**: cada uno rastrea un aspecto distinto, se ejecuta en una
fase distinta, tiene un costo distinto y falla por un motivo distinto.
Confundirlos es un error de categoría que deja los códigos base
subespecificados de formas sutiles.

Esta página explica, con ejemplos, por qué Verum mantiene los tres
separados, cómo cooperan y qué clase de fallo detecta cada uno
que los demás no pueden detectar.

## 1. Los tres ejes — de un vistazo {#1-the-three-axes-at-a-glance}

| Eje | Dónde vive | Qué rastrea | Fase | Costo | Modo de fallo |
|---|---|---|---|---|---|
| **Capability** | `@arch_module(exposes: [...], requires: [...])` | Lo que el cog tiene *permitido* hacer | arquitectónica en tiempo de compilación | 0 ns | `AP-001 CapabilityEscalation` — el cuerpo requiere X más allá de su restricción explícita de requisitos |
| **Property** | `PropertySet` portado en los tipos de función | Lo que el *cuerpo* de la función hace realmente | tipo de función en tiempo de compilación | 0 ns | Discordancia del sistema de propiedades — función `{Pure}` llama a función `{IO}` |
| **Context** | cláusula `using [Database, Logger]` en `fn` | Qué proveedores debe inyectar el entorno de ejecución *ahora* | firma DI en tiempo de compilación; búsqueda en tiempo de ejecución | ~5–30 ns | `unresolved_provider` — el sitio de llamada carece de un bloque `provide` |

Tres ejes, tres fases, tres superficies de fallo — elegidos porque
corresponden a tres *preguntas de ingeniería* diferentes que un
revisor formula sobre una función:

- *«¿Está esto permitido en esta parte del sistema?»* — capacidad.
- *«¿Qué calcula realmente esta función?»* — propiedad.
- *«¿Qué necesita esta función en el momento de la llamada?»* —
  contexto.

Un único mecanismo no puede responder a las tres sin perder
precisión en al menos dos de ellas.

## 2. La ortogonalidad, demostrada {#2-the-orthogonality-demonstrated}

Considere cuatro funciones, cada una portando diferentes combinaciones de
los tres ejes:

### 2.1 Aritmética pura — ninguno de los tres {#2-1-pure-arithmetic-none-of-the-three}

```verum
fn square(x: Int) -> Int { x * x }
```

- **Capability:** ninguna — cómputo puro.
- **Property:** `{Pure}` — sin efectos secundarios.
- **Context:** ninguno — no se necesitan proveedores.

La función más simple posible. Los tres ejes están en cero. El
comprobador de tipos confirma cada uno por separado; ninguno se deduce de los
demás.

### 2.2 Registro de eventos — propiedad + contexto, sin capacidad {#2-2-logging-property-context-no-capability}

```verum
fn log_result(x: Int) -> Int
    using [Logger]
{
    Logger.info(f"got {x}");
    x
}
```

- **Capability:** el *cog* debe declarar
  `Capability.Read(ResourceTag.Logger)` en su `requires`. La
  función en sí no introduce una nueva capacidad.
- **Property:** `{IO}` — el cuerpo realiza E/S mediante Logger.
- **Context:** `using [Logger]` — el entorno de ejecución debe inyectar un
  proveedor Logger.

Una función que *usa* un contexto *requiere* implícitamente la
capacidad correspondiente a nivel de cog. Una función que tiene una
propiedad no requiere necesariamente un contexto (p. ej., `{IO}`
causado por llamadas al sistema directas a archivos sin ningún proveedor de contexto).

### 2.3 Escritura directa a archivo — capacidad + propiedad, sin contexto {#2-3-direct-file-write-capability-property-no-context}

```verum
mount core.io.file.write_bytes;
mount core.io.protocols.IoResult;

fn dump_to_disk(data: &[Byte]) -> IoResult<()> {
    write_bytes(&"/tmp/dump", data)
}
```

- **Capability:** el cog debe exponer
  `Capability.Write(ResourceTag.File("/tmp/dump"))`.
- **Property:** `{IO, Fallible}` — el cuerpo realiza E/S de archivo
  que puede fallar.
- **Context:** ninguno — `write_bytes` es una función libre en
  `core.io.file`, no una capacidad obtenida de un proveedor.

Las capacidades y las propiedades avanzan juntas aquí, pero los contextos no.
La función llega al archivo a través de una capa sin estado que
termina en una llamada al sistema; el contexto en tiempo de ejecución está vacío.

### 2.4 La terna completa — gRPC saliente + DI + propiedad {#2-4-the-full-triple-grpc-outbound-di-property}

```verum
fn fetch_score(user: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Tracer]
{
    let span = Tracer.start_span("fetch_score");
    Logger.info(f"checking user {user}");
    let result = FraudClient.score(user);
    Tracer.end_span(span);
    result
}
```

- **Capability:** el cog expone
  `Capability.Network(NetProtocol.Grpc, NetDirection.Outbound)`
  (el FraudClient habla gRPC saliente) y requiere
  `Capability.Read(ResourceTag.Logger)` y `Read(Tracer)`.
- **Property:** `{Async, Fallible, IO}`.
- **Context:** `using [FraudClient, Logger, Tracer]`.

Los tres ejes son no triviales. Cada uno detecta una clase
distinta de error:

- *Capability* detectaría: el cog afirma que *no* habla
  gRPC saliente, pero el cuerpo llama a FraudClient — `AP-001`.
- *Property* detectaría: un llamador declarado como función `{Pure}`
  invoca a `fetch_score` — error del sistema de propiedades.
- *Context* detectaría: el sitio de llamada no hace `provide` de un
  FraudClient — error de DI en tiempo de ejecución.

Eliminar cualquiera de los ejes permitiría silenciosamente que una de estas clases
de error pasara desapercibida.

## 3. ¿Por qué no unificarlos? {#3-why-not-unify-them}

Un instinto de diseño natural es «esto parece redundante; colapsemos
los tres en un solo mecanismo». Las razones en contra:

### 3.1 Diferentes niveles de abstracción {#3-1-different-abstraction-levels}

- **Capability** vive a nivel de *cog* — un hecho arquitectónico
  estático sobre la unidad de compilación.
- **Property** vive a nivel de *función* — un hecho estático
  sobre el cuerpo de una función particular.
- **Context** vive a nivel de *llamada* — una dependencia dinámica
  resuelta en cada llamada.

Cada uno tiene sentido en un ámbito diferente. Un único eje en cualquiera
de estos ámbitos pierde información en los demás.

### 3.2 Diferentes audiencias {#3-2-different-audiences}

- Capability habla al **arquitecto/auditor**: «¿qué puede
  hacer este cog?».
- Property habla al **llamador**: «¿qué debo esperar cuando
  invoco esto?».
- Context habla al **entorno de ejecución/operador**: «¿qué proveedores
  debo conectar?».

Un mecanismo unificado obligaría a cada audiencia a filtrar
información dirigida a las demás.

### 3.3 Diferentes perfiles de costo {#3-3-different-cost-profiles}

- Las comprobaciones de Capability y Property son puramente en tiempo de compilación;
  costo cero.
- La resolución de Context es en tiempo de ejecución — la búsqueda de proveedor cuesta ~5–30 ns
  por llamada.

Elevar el contexto al nivel arquitectónico (capacidad) pierde
su despacho dinámico; degradar la capacidad a tiempo de ejecución pierde
la aplicación en tiempo de compilación. La asimetría de costos impone la separación.

### 3.4 Diferentes recuperaciones ante fallos {#3-4-different-failure-recoveries}

- Un fallo de capacidad es un error *arquitectónico* — el código
  no pasa la revisión y no compila.
- Una discordancia de propiedades es un error de *tipos* — las
  expectativas del llamador son incorrectas.
- Un fallo de resolución de contexto es un error de *despliegue* — el
  binario es correcto, pero el entorno de ejecución está mal configurado.

Cada categoría de error exige una disciplina de remediación distinta.

## 4. Cómo cooperan — la cadena de implicaciones {#4-how-they-cooperate-the-implication-chain}

Los tres ejes son independientes al fallar, pero están relacionados en
suficiencia:

```text
context     →  capability   :  using [Database] implica que el cog requiere Read(Database)
property    →  capability   :  la propiedad {IO} del cuerpo implica que el cog toca algún recurso de E/S
capability  ↛  property     :  exponer una capacidad NO implica que el cuerpo la use
property    ↛  context      :  {IO} del cuerpo NO implica E/S impulsada por contexto
```

El compilador aprovecha estas implicaciones:

- Una función declarada `using [Database]` contribuye automáticamente
  a la lista `requires` efectiva de su cog. Si los `requires` *declarados*
  del cog omiten `Read(Database)`, se emite una sugerencia.
- Una función cuyo cuerpo tiene la propiedad `{Network}` (detectada por el
  comprobador de tipos de propiedades) contribuye automáticamente al
  `exposes` del cog si la operación de red es saliente.

Las implicaciones son conservadoras — la sobredeclaración está permitida,
la subdeclaración es el error.


## 5. La división entre tiempo de compilación y tiempo de ejecución {#5-the-compile-time-runtime-split}

El trabajo en tiempo de compilación ocurre en tres fases secuenciales:

```text
   ┌──────────────────────────────────────────┐
   │  Fase 1: comprobación de tipos de valor  │
   │  (Hindley-Milner + refinamientos)        │
   │                                          │
   │  → comprueba discordancias de propiedad  │
   │  → comprueba firmas de resolución ctx    │
   └────────────┬─────────────────────────────┘
                │
                ▼
   ┌──────────────────────────────────────────┐
   │  Fase 2: comprobación arquitect. ATS-V   │
   │  (Shape frente al cuerpo)                │
   │                                          │
   │  → comprueba disciplina de capacidades   │
   │  → comprueba preservación de fronteras   │
   │  → comprueba orden de ciclo de vida      │
   └────────────┬─────────────────────────────┘
                │
                ▼
   ┌──────────────────────────────────────────┐
   │  Fase 3: catálogo de antipatrones        │
   │  (32 comprobaciones con código RFC)      │
   │                                          │
   │  → AP-001 .. AP-032                      │
   └──────────────────────────────────────────┘
```

La Fase 1 y la Fase 2 son independientes — la comprobación de propiedades/contexto
no consulta la comprobación arquitectónica, y viceversa. La Fase 3
consume las salidas de ambas.

En tiempo de ejecución, *solo* persiste la DI del sistema de contextos. Las
capacidades y las propiedades se borran; existen únicamente en tiempo de compilación.

## 6. Superficies de diagnóstico concretas {#6-concrete-diagnostic-surfaces}

Cada eje tiene su propia familia de diagnósticos, con códigos de error estables
y URL de enlace de retorno.

### 6.1 Diagnósticos de capacidad — `ATS-V-AP-NNN` {#6-1-capability-diagnostics-ats-v-ap-nnn}

```text
error[ATS-V-AP-001]: capability escalation
  --> src/payment.vr:42:5
   |
42 |     net.tcp.connect("fraud.svc:443")
   |     ^^^^^^^^^^^^^^^ body opens outbound TCP, but cog
   |                     does not expose Network capability.
   |
note: cog `payment.settlement` declares
        @arch_module(exposes: [Capability.Read(Database("ledger"))])
note: this body requires Capability.Network(Tcp, Outbound)
help: add `Capability.Network(Tcp, Outbound)` to `exposes`,
      or move the network call into a child cog whose Shape
      encapsulates the capability.
```

### 6.2 Diagnósticos de propiedad — `VERUM-TYPE-PROP-NNN` {#6-2-property-diagnostics-verum-type-prop-nnn}

```text
error[VERUM-TYPE-PROP-002]: property mismatch
  --> src/lib.vr:11:12
   |
11 |     pure_calc(fetch_score(user))
   |               ^^^^^^^^^^^^^^^^^ this expression has
   |                                 properties {Async, IO},
   |                                 but `pure_calc` requires
   |                                 properties {Pure}.
```

### 6.3 Diagnósticos de contexto — `VERUM-CTX-NNN` {#6-3-context-diagnostics-verum-ctx-nnn}

```text
error[VERUM-CTX-003]: unresolved provider
  --> src/main.vr:7:5
   |
7  |     fetch_score(user_id)
   |     ^^^^^^^^^^^^^^^^^^^ requires `FraudClient` provider.
   |
help: add a `provide { FraudClient = …; }` block at the
      enclosing scope, or wire FraudClient into the
      application's root context.
```

Las tres familias de diagnósticos son estables entre versiones y están
indexadas en [Referencia → registro de diagnósticos](/es/docs/reference/glossary).

## 7. Ejemplo desarrollado — el mismo código, tres perspectivas {#7-worked-example-the-same-code-three-perspectives}

Una única función vista desde cada eje:

```verum
@arch_module(
    exposes:  [Capability.Network(Grpc, Outbound),
               Capability.Read(ResourceTag.Database("users"))],
    requires: [Capability.Read(ResourceTag.Logger),
               Capability.Read(ResourceTag.Clock)],
)
module payment.score;

public fn score_user(uid: UserId) -> Result<FraudScore, Error>
    using [FraudClient, Logger, Clock]
{
    let now = Clock.now();
    Logger.info(f"scoring user {uid} at {now}");
    let raw = users_db.lookup(uid)?;
    FraudClient.score(raw)
}
```

La misma función desde cada ángulo:

| Ángulo | Qué nos indica |
|---|---|
| **Arquitecto** (eje de capacidad) | Este cog habla gRPC saliente y lee la base de datos `users`. Necesita un Logger y un Clock del sistema circundante. |
| **Llamador** (eje de propiedad) | Esta función es `{Async, Fallible, IO}` — suspende, puede fallar y realiza E/S. |
| **Operador** (eje de contexto) | En tiempo de ejecución, el sitio de llamada debe hacer `provide` de un FraudClient, un Logger y un Clock. |

Tres audiencias, tres especificaciones independientes, todas portadas por
el mismo código. Ninguna de las tres es derivable de las otras
sin pérdida de información.

## 8. La ortogonalidad aplicada — cómo elegir el eje adecuado {#8-the-orthogonality-applied-choosing-the-right-axis}

Una guía para revisores de código:

- *«Este cog nunca debería escribir en disco.»* → Restricción de **Capability**.
  Exprésela mediante `@arch_module(exposes: [...])` y confíe
  en AP-001 para hacerla cumplir.
- *«Esta función no debe bloquear.»* → Restricción de **Property**.
  Exprésela mediante el `PropertySet` de la función (p. ej., rechace `{IO}`
  en un bucle crítico).
- *«Esta llamada necesita un logger ahora mismo.»* → Restricción de **Context**.
  Exprésela mediante `using [Logger]` en la función.

Elija el eje que corresponda al nivel de granularidad. Una
restricción de capacidad aplica a *todo* el código del cog; una restricción de
propiedad aplica a *una* función; una restricción de contexto aplica
a *una llamada*.

## 9. Confusiones frecuentes resueltas {#9-common-confusions-resolved}

### «¿No es `using [Logger]` ya una capacidad?» {#isn-t-using-logger-already-a-capability}

No. `using [Logger]` es una *vinculación de DI en tiempo de ejecución* — el valor del logger
debe estar disponible en el sitio de llamada. La capacidad correspondiente
es `Capability.Read(ResourceTag.Logger)`, que es un
permiso arquitectónico. La función `using [Logger]` *implica* que
el cog debe requerir la capacidad (el compilador hace cumplir esto),
pero ambos viven en capas diferentes.

### «¿No son los efectos algebraicos exactamente esto?» {#aren-t-algebraic-effects-exactly-this}

Verum *no* tiene efectos algebraicos en el sentido de Koka. El
sistema de propiedades es un rastreador de efectos *no algebraico* — etiqueta
los tipos de función con un `PropertySet`, pero no proporciona maquinaria de
manejadores (*handlers*). El sistema de contextos *no* es un sistema de efectos en absoluto —
es inyección de dependencias con tipado de capacidades. Confundir
«propiedades» con «efectos» es un error de categoría específico de
Verum.

### «¿Por qué no poner capacidades en funciones en lugar de cogs?» {#why-not-put-capabilities-on-functions-instead-of-cogs}

Las capacidades por función existen como una vista inferida (el sistema de
propiedades rastrea lo que hace el cuerpo de una función). La capacidad *declarada*
vive a nivel de cog porque la revisión arquitectónica tiene
granularidad de cog — los auditores se ocupan de *módulos*, no de *funciones*.
Declarar capacidades por función multiplicaría la carga de
anotaciones por 100× sin añadir precisión.

## 10. Referencias cruzadas {#10-cross-references}

- [Primitiva Capability](./primitives/capability.md) — el tipo de
  permiso arquitectónico.
- [Propiedades de tipos](../language/type-properties.md) — el rastreador de
  efectos a nivel de función.
- [Sistema de contextos](../language/context-system.md) — el mecanismo de
  DI en tiempo de ejecución.
- [Antipatrón AP-001 CapabilityEscalation](./anti-patterns/classical.md#ap-001).
- [Antipatrón AP-022 CapabilityLaundering](./anti-patterns/articulation.md#ap-022)
  — el mismo eje abusado en la frontera.
- [Verificación → puertas de solidez](../verification/soundness-gates.md)
  — la confirmación a nivel de auditoría de que los tres ejes permanecen
  independientes entre versiones.