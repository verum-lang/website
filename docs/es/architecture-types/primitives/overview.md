---
sidebar_position: 1
title: "Las ocho primitivas arquitectónicas"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum y Shape: las ocho primitivas nativas de Verum sobre las que se construye ATS-V."
slug: "/es/docs/architecture-types/primitives"
locale: "es"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "c24da45f2987ce5d"
---

# Las primitivas arquitectónicas {#the-architectural-primitives}

El Sistema de Tipos Arquitectónicos para Verum (ATS-V) no importa conceptos
ajenos. Toda afirmación arquitectónica —capacidad, frontera, ciclo de vida,
disciplina de composición— se expresa en *sintaxis existente de Verum*:
variantes, registros, atributos y protocolos. Las primitivas enumeradas a
continuación constituyen el vocabulario canónico.

Las primeras ocho (primitivas por cog) describen la intención arquitectónica
de un único cog. La novena (CVE) describe cómo un cog certifica su propio
descargo Constructivo / Verificable / Ejecutable. La décima (Corpus) cubre
propiedades entre cogs que ningún cog puede certificar por sí solo.

Esta página es un recorrido general. Cada primitiva tiene su propio documento
en profundidad enlazado desde la tabla; quienes se acercan por primera vez a
ATS-V deberían leer esta página en orden y luego consultar los análisis en
profundidad según vayan apareciendo en su propio trabajo.

## 1. Vista general de las primitivas {#1-the-primitives-at-a-glance}

### Primitivas por cog {#per-cog-primitives}

| # | Primitiva | Superficie en Verum | Pregunta que responde | Análisis detallado |
|---|-----------|---------------------|-----------------------|--------------------|
| 1 | **Capability** | `type Capability is …` (variante) | ¿Qué puede *hacer* este cog? | [detalles](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (registro) | ¿Qué cruza el borde del cog y cómo? | [detalles](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | ¿Qué otros cogs pueden componerse legalmente con este? | [detalles](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (variante) | ¿En qué etapa CVE se encuentra este artefacto? | [detalles](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (variante) | ¿Qué perfil metateórico sustenta el corpus de pruebas? | [detalles](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (variante) | ¿Dónde se ejecuta este código? | [detalles](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (variante) | ¿Qué nivel Modular-Stratified-Foundation corresponde? | [detalles](./stratum.md) |
| 8 | **Shape** | `type Shape is { … }` (registro) | El portador agregado: un `Shape` *es* la huella arquitectónica. | [detalles](./shape.md) |

### Primitiva de certificación de descargo {#discharge-attestation-primitive}

| # | Primitiva | Superficie en Verum | Pregunta que responde | Análisis detallado |
|---|-----------|---------------------|-----------------------|--------------------|
| 9 | **CVE** | `type ShapeDeclarations is { … }` + `Purpose` / `CognitiveSubstrate` / `FormalAnchoring` / `ExecutabilitySense` / `SelfReferenceWitness` | ¿Cómo certifica el cog su descargo Constructivo / Verificable / Ejecutable? | [detalles](./cve.md) |

### Primitiva entre cogs {#cross-cog-primitive}

| # | Primitiva | Superficie en Verum | Pregunta que responde | Análisis detallado |
|---|-----------|---------------------|-----------------------|--------------------|
| 10 | **Corpus** | `type CorpusInvariant is …` + `@arch_corpus(...)` | ¿Qué aspecto tiene en conjunto *todo el grafo de cogs*? | [detalles](./corpus.md) |

## 2. El agregado — `Shape` {#2-the-aggregate-shape}

Todo cog declara su intención arquitectónica mediante el atributo
`@arch_module(...)`. El compilador lee el atributo como un valor `Shape`:
un registro cuyos campos son siete de las ocho primitivas más un indicador de
rigor (`strict`) y una terna de cierre CVE:

```verum
public type Shape is {
    exposes:        List<Capability>,
    requires:       List<Capability>,
    preserves:      List<BoundaryInvariant>,
    consumes:       List<Text>,                  // lista de etiquetas de recursos
    at_tier:        Tier,
    foundation:     Foundation,
    stratum:        MsfsStratum,
    cve_closure:    CveClosure,
    lifecycle:      Lifecycle,
    composes_with:  List<Text>,
    strict:         Bool,
};
```

`Shape` es el tipo arquitectónico del cog. Dos cogs con el mismo `Shape` son
arquitectónicamente intercambiables; dos cogs con distintos `Shape` requieren un
puente funtorial explícito para componerse (véase [composition](./composition.md)).

## 3. Cómo se traduce `@arch_module` en `Shape` {#3-how-archmodule-reads-onto-shape}

La anotación admite un orden flexible de campos: cada campo es opcional y toma
por defecto un valor neutro sensato. Una anotación mínima es:

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
module my_app.checkout;
```

…que se expande a un `Shape` con `exposes` / `requires` vacíos, `Tier.Aot`,
`Foundation.ZfcTwoInacc` (el valor por defecto), `MsfsStratum.LFnd` y
`strict: false`. La forma completa y explícita es:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Some("explicit_constructor"),
        verifiable_strategy: Some(VerifyStrategy.Certified),
        executable:          Some("verum extract --target=rust"),
    },
    strict:        true,
)
module my_app.fetcher;
```

El compilador valida cada campo por separado y luego valida la *combinación*
frente al cuerpo del cog. Declarar `Capability.Network(Tcp, Outbound)` sin que
el cuerpo llegue a ejercerlo está permitido (la sobredeclaración es
conservadora); lo contrario —que el cuerpo realice una llamada de red pero una
lista explícita de `requires` la omita— constituye
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. La disciplina de «sin nueva gramática» {#4-the-discipline-of-no-new-grammar}

Cada primitiva utiliza una de tres formas gramaticales preexistentes de Verum:

- **Tipos variante** (`type X is A | B(T) | …`) portan enumeraciones:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding`, etc.
- **Tipos registro** (`type X is { … }`) portan agregados: `Boundary`,
  `Shape`, `CveClosure`.
- **Atributos** (`@arch_module(...)`, `@framework(...)`, `@verify(...)`)
  portan anotaciones adjuntas a declaraciones.

No existe la palabra clave `architecture`. No existe la palabra clave
`capability`. No existe ninguna forma especial de declaración `module …` para
cogs arquitectónicos. La disciplina es *estricta*: una extensión que requiriera
una nueva producción gramatical sería prueba de que la primitiva no pertenece al
conjunto canónico.

Esto aporta beneficios en tres frentes:

1. **Reutilización de herramientas.** El LSP, el formateador, el analizador
   sintáctico, el verificador de tipos y el expansor de macros funcionan sobre
   código ATS-V sin ninguna lógica especial.
2. **Ergonomía de migración.** Una base de código puede adoptar ATS-V de forma
   incremental —anotando un cog cada vez— sin jornadas de corte abrupto, sin
   bifurcaciones de versión del analizador sintáctico ni actualizaciones del
   servidor de lenguaje.
3. **Autoaplicación.** El propio cog `core.architecture.types` de ATS-V está
   anotado con `@arch_module(...)`. El verificador de tipos que valida el código
   de aplicación también valida las propias primitivas de ATS-V. No existe
   ninguna vía de escape privilegiada.

## 5. Leer las primitivas sin contexto previo {#5-reading-primitives-without-context}

Cada página de análisis detallado de una primitiva es autocontenida. Puede leer
[capability](./capability.md) sin haber leído primero
[boundary](./boundary.md). Todas las referencias cruzadas dentro de los análisis
detallados apuntan a otros documentos de esta categoría y a tipos relacionados
de la biblioteca estándar `core/`, nunca a especificaciones internas.

Quien entre en el sistema sin experiencia previa en tipado arquitectónico
obtendrá el máximo provecho leyendo en este orden:

1. **[Lifecycle](./lifecycle.md)** — la taxonomía de 7 símbolos CVE.
   Lifecycle es la primitiva más sencilla y la que más aflora en las revisiones
   de código.
2. **[Capability](./capability.md)** — el tipo de «permiso» de primera clase.
   Las capacidades son la unidad de autoridad arquitectónica y se conservan a lo
   largo de la composición.
3. **[Shape](./shape.md)** — el agregado. Una vez que Lifecycle y Capability
   resultan familiares, el resto de los campos de `Shape` se leen con facilidad.
4. **[Foundation](./foundation.md)** — el perfil metateórico. Especialmente
   importante para equipos que mezclan corpus de pruebas.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — ubicación de ejecución
   y posicionamiento MSFS. La mayoría de los cogs usan los valores por defecto
   (`Aot`, `LFnd`); resultan relevantes sobre todo para FFI entre niveles y
   para la migración de corpus de pruebas.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** — la
   disciplina del tráfico entre cogs. La mayoría de los cogs usan valores por
   defecto sensatos; se vuelven fundamentales en proyectos con múltiples cogs.

## 6. La disciplina mediante un ejemplo {#6-the-discipline-by-example}

Un breve ejemplo práctico muestra cómo se ensamblan las ocho primitivas.
Tenemos un cog de procesamiento de pagos cuya intención arquitectónica es:

- Artefacto de clase *Theorem* (fundamental, completamente demostrado).
- Lee el estado del libro mayor y escribe registros de liquidación.
- Se comunica por gRPC saliente con un detector de fraude.
- Se compone únicamente con cogs de la misma frontera de seguridad.
- Se ejecuta en AOT nivel 1 bajo un fundamento ZFC + 2-inacc, estrato MSFS
  `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    exposes:       [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
    ],
    requires:      [
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Clock),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    strict:        true,
)
module payment.settlement;
```

La fase ATS-V interpreta esto como ocho obligaciones:

1. **Lifecycle** — el cuerpo está completamente demostrado; se espera
   `@verify(certified)` en cada función pública.
2. **Foundation** — el corpus de pruebas utiliza ZFC + 2-inacc; las citas
   externas a HoTT o Cubical requieren un puente funtorial.
3. **Stratum** — se asienta en `LFnd`; el cog *no puede* mencionar objetos de
   tipo `LAbs` sin una verificación de admisibilidad de estrato.
4. **Tier** — el cuerpo emite código apto para AOT; los puntos de llamada que
   mezclan niveles quedan señalados.
5. **Capability exposes** — lee el libro mayor, escribe liquidaciones y habla
   gRPC saliente. *Cualquier otra cosa* que haga el cuerpo es una violación
   AP-001.
6. **Capability requires** — necesita proveedores Logger y Clock en el contexto
   de ejecución.
7. **Invariantes de Boundary** — toda función pública debe preservar la semántica
   todo-o-nada, debe autenticar antes del primer byte y debe respetar las
   señales de contrapresión.
8. **Composition** — solo `payment.fraud` y `payment.audit` pueden importar
   desde este cog. Las importaciones desde otros cogs son errores arquitectónicos
   *incluso si los tipos de valores coinciden*.

Estas ocho obligaciones viven en el sistema de tipos. El verificador de tipos
emite diagnósticos estables con código RFC para cada violación. No hay ningún
paso separado de «revisión arquitectónica».

## 7. Dónde conecta cada primitiva con el resto del sistema {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitiva | Conecta con … |
|-----------|---------------|
| **Capability** | el sistema de propiedades (`PropertySet`), el sistema de contextos (`using [...]`) y el documento de [ortogonalidad](../orthogonality.md). |
| **Boundary** | codificación de transporte (`stdlib/encoding`), contrapresión (`stdlib/runtime`) y autenticación (`stdlib/security`). |
| **Composition** | el sistema de módulos (montaje) y el registro de paquetes de cogs (`tooling/cog-packages`). |
| **Lifecycle** | CVE (los [siete símbolos](../cve/seven-symbols.md)), informes de auditoría y migración de corpus de pruebas. |
| **Foundation** | el inventario de axiomas de marco (`verum audit --framework-axioms`) y la exportación de pruebas. |
| **Tier** | la canalización de bytecode VBC + LLVM AOT; `verum run --interp` frente a `--aot`. |
| **Stratum** | la disciplina de [coordenadas MSFS](../../verification/msfs-coord.md). |
| **Shape** | el portador agregado, referenciado por cada puerta de auditoría. |

Cada conexión está documentada dentro del análisis en profundidad
correspondiente.

## 8. Qué *no* es una anotación ATS-V {#8-what-ats-v-annotation-is-not}

Un par de aclaraciones que evitan malas interpretaciones frecuentes:

- **`@arch_module(...)` no es un sistema de permisos.** Es un *tipo*: una
  descripción estática de lo que el cog afirma sobre sí mismo. La aplicación de
  permisos en tiempo de ejecución es tarea del
  [sistema de contextos](../../language/context-system.md).
- **Un `Shape` no es un objeto en tiempo de ejecución.** El compilador borra
  `Shape` tras la verificación de tipos arquitectónicos. Los binarios de
  producción no transportan metadatos arquitectónicos salvo que se active
  explícitamente mediante `@embed_shape(...)`.
- **Una capacidad sobredeclarada no es un error.** El conservadurismo siempre
  está permitido; la *infradeclaración* (el cuerpo hace X pero el `Shape` no
  incluye X) es el error. Esta asimetría refleja cómo funcionan `unsafe` y la
  propiedad en las referencias de Nivel 0.
- **`composes_with: []` no es lo mismo que `composes_with` ausente.** Una
  lista vacía explícita es la declaración de composición más estricta posible:
  *ningún otro cog puede importar este*. La omisión de `composes_with` es el
  valor por defecto *permisivo*: se permiten importaciones sujetas a las
  comprobaciones de capacidad y frontera.

## 9. Referencias cruzadas {#9-cross-references}

- [Capability — posibilidad de primera clase](./capability.md)
- [Boundary — tráfico tipado entre cogs](./boundary.md)
- [Composition — el álgebra de composición de cogs](./composition.md)
- [Lifecycle — taxonomía de 7 símbolos CVE](./lifecycle.md)
- [Foundation — perfil metateórico](./foundation.md)
- [Tier — ubicación de ejecución](./tier.md)
- [Stratum — estrato de módulos MSFS](./stratum.md)
- [Shape — portador agregado](./shape.md)
- [Tres ejes ortogonales](../orthogonality.md) — capacidad frente a propiedad
  frente a contexto.
- [Vista general de antipatrones](../anti-patterns/overview.md) — los cuarenta
  defectos canónicos que detecta ATS-V (32 de base + 8 de la banda de higiene
  de articulación CVE).
- [Protocolo de auditoría](../audit-protocol.md) — cómo ejecutar las puertas de
  auditoría que consumen Shapes.
