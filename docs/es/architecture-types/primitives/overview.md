---
sidebar_position: 1
title: "Las ocho primitivas arquitectónicas"
description: "Capability, Boundary, Composition, Lifecycle, Foundation, Tier, Stratum y Shape: las ocho primitivas nativas de Verum sobre las que se construye ATS-V."
slug: "/es/docs/architecture-types/primitives"
locale: "es"
canonicalId: "architecture-types/primitives/overview"
canonicalSha256: "879facd600e53d30"
---

# Las primitivas arquitectónicas {#the-architectural-primitives}

El Sistema de Tipos Arquitectónicos para Verum (ATS-V) no importa
conceptos ajenos. Toda afirmación arquitectónica —capacidad, frontera,
ciclo de vida, disciplina de composición— se expresa en *sintaxis
existente de Verum*: variantes, registros, atributos y protocolos. Las
primitivas enumeradas a continuación constituyen el vocabulario
canónico.

Las primeras ocho (primitivas por cog) describen la intención
arquitectónica de un único cog. La novena (CVE) describe cómo un cog
certifica su propio descargo Constructivo / Verificable / Ejecutable.
La décima (Corpus) cubre propiedades entre cogs que ningún cog puede
certificar por sí solo.

Esta página es un recorrido general. Cada primitiva tiene su propio
documento en profundidad enlazado desde la tabla; quienes se acercan
por primera vez a ATS-V deberían leer esta página en orden y luego
seguir los análisis en profundidad en el orden en que aparezcan en su
propio trabajo.

## 1. Vista general de las primitivas {#1-the-primitives-at-a-glance}

### Primitivas por cog {#per-cog-primitives}

| # | Primitiva | Superficie en Verum | Pregunta que responde | Análisis detallado |
|---|-----------|---------------------|-----------------------|--------------------|
| 1 | **Capability** | `type Capability is …` (variante) | ¿Qué puede *hacer* este cog? | [detalles](./capability.md) |
| 2 | **Boundary** | `type Boundary is { … }` (registro) | ¿Qué cruza el borde del cog y cómo? | [detalles](./boundary.md) |
| 3 | **Composition** | `composes_with: List<Text>` | ¿Con qué cogs pares se compone este cog? | [detalles](./composition.md) |
| 4 | **Lifecycle** | `type Lifecycle is …` (variante) | ¿En qué etapa CVE se encuentra este artefacto? | [detalles](./lifecycle.md) |
| 5 | **Foundation** | `type Foundation is …` (variante) | ¿Qué perfil metateórico sustenta el corpus de pruebas? | [detalles](./foundation.md) |
| 6 | **Tier** | `type Tier is …` (variante) | ¿Dónde se ejecuta este código? | [detalles](./tier.md) |
| 7 | **Stratum** | `type MsfsStratum is …` (variante) | ¿Qué estrato de admisibilidad lógica ocupa? | [detalles](./stratum.md) |
| 8 | **Shape** | `type ModuleShape is { … }` (`Shape` del núcleo) | El portador agregado: un `ModuleShape` *es* la huella arquitectónica. | [detalles](./shape.md) |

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
`@arch_module(...)`. El compilador lee el atributo en el portador del
núcleo `verum_kernel::arch::Shape`, reflejado en la biblioteca estándar
como `core.architecture.types.ModuleShape`: un registro de 13 campos que
combina las primitivas por cog, los indicadores de presencia de campos
de capacidad redactados, la terna de clausura CVE, las declaraciones
CVE opcionales y un indicador de modo estricto:

```verum
public type CapabilityFieldPresence is {
    requires: Bool,
    exposes:  Bool,
};

public type ModuleShape is {
    exposes:           List<Capability>,
    requires:          List<Capability>,
    capability_fields: CapabilityFieldPresence,
    preserves:         List<BoundaryInvariant>,
    consumes:          List<Text>,
    at_tier:           Tier,
    foundation:        Foundation,
    stratum:           MsfsStratum,
    cve_closure:       CveClosure,
    lifecycle:         Lifecycle,
    composes_with:     List<Text>,
    strict:            Bool,
    declarations:      Maybe<ShapeDeclarations>,
};
```

`ModuleShape` es el tipo arquitectónico del cog. Dos cogs con shapes
compatibles se componen directamente bajo `A ⊗ B`; los cogs cuyos
fundamentos o niveles de ejecución discrepan requieren un puente
explícito (véase [composición](./composition.md)).

## 3. Cómo se proyecta `@arch_module` sobre `Shape` {#3-how-archmodule-reads-onto-shape}

La anotación acepta argumentos nombrados en cualquier orden: todos los
campos son opcionales en modo suave y toman por defecto
`shape_default_for_unannotated()`. Una anotación mínima es:

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

…lo cual produce un shape con restricciones `exposes` / `requires`
omitidas
(`capability_fields: CapabilityFieldPresence { requires: false, exposes: false }`),
`Tier.MultiTier([Tier.Interp, Tier.Aot])`, `Foundation.ZfcTwoInacc` (el
valor predeterminado), `MsfsStratum.LFnd`, `strict: false` y
`declarations: Maybe.None`.

Una declaración `Theorem` completa en modo estricto proporciona la
clausura CVE y `ShapeDeclarations`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    lifecycle:     Lifecycle.Theorem("v1.0"),
    exposes:       [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:      [Capability.Read(ResourceTag.File("./config")),
                    Capability.Network(NetProtocol.Tcp, NetDirection.Outbound),
                    Capability.Read(ResourceTag.Logger),
                    Capability.Read(ResourceTag.Random)],
    preserves:     [BoundaryInvariant.AllOrNothing,
                    BoundaryInvariant.AuthenticatedFirst],
    composes_with: ["my_app.crypto", "my_app.config"],
    at_tier:       Tier.Aot,
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("my_app.fetcher.fetch"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Authenticated outbound configuration fetcher",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module my_app.fetcher;
```

El compilador valida cada campo individualmente durante el análisis
sintáctico y luego comprueba el shape frente al cuerpo del cog y al
registro de pares. Declarar en `requires` una capacidad que el cuerpo no
ejercita es conservador (aparece como `dead_rights` en `verum arch query`
cuando el grafo de llamadas está cerrado, o genera una advertencia
mediante `AP-017 OrphanCapability` para las capacidades pertinentes); lo
contrario —que el cuerpo ejercite una capacidad reconocida fuera de una
lista `requires` redactada— es
[`AP-001 CapabilityEscalation`](../anti-patterns/classical.md#ap-001).

## 4. La disciplina de «sin gramática nueva» {#4-the-discipline-of-no-new-grammar}

Cada primitiva utiliza una de tres formas gramaticales preexistentes de
Verum:

- **Tipos variante** (`type X is A | B(T) | …`) portan enumeraciones:
  `Capability`, `Lifecycle`, `Foundation`, `Tier`, `MsfsStratum`,
  `BoundaryInvariant`, `WireEncoding`, etc.
- **Tipos registro** (`type X is { … }`) portan agregados: `Boundary`,
  `ModuleShape`, `CveClosure`, `ShapeDeclarations`, `Purpose`.
- **Atributos** (`@arch_module(...)`, `@arch_corpus(...)`,
  `@bridge_tier(...)`, `@deterministic`, `@mtac_decision(...)`,
  `@framework(...)`, `@verify(...)`) portan anotaciones adjuntas a las
  declaraciones.

No existe la palabra clave `architecture`. No existe la palabra clave
`capability`. No existe una forma especial de declaración `module …`
para cogs arquitectónicos. La disciplina es *estricta*: una extensión
que requiriese una nueva producción gramatical sería evidencia de que la
primitiva no pertenece al conjunto canónico.

Esto rinde frutos en tres sentidos:

1. **Reutilización de herramientas.** El LSP, el formateador, el
   analizador sintáctico, el verificador de tipos y el expansor de
   macros funcionan todos sobre código ATS-V sin reglas gramaticales
   especiales.
2. **Ergonomía de migración.** Una base de código puede adoptar ATS-V de
   forma incremental —anotando un cog cada vez— sin jornadas de
   migración masiva, sin bifurcaciones de versión del analizador ni
   actualizaciones del servidor de lenguaje.
3. **Autoaplicación.** El propio cog `core.architecture.types` de ATS-V
   está anotado con `@arch_module(...)`. El verificador de tipos que
   valida el código de aplicación también valida las propias primitivas
   de ATS-V. No existe ninguna vía de escape privilegiada.

## 5. Leer primitivas sin contexto {#5-reading-primitives-without-context}

Cada página en profundidad de una primitiva es autocontenida. Puede leer
[capability](./capability.md) sin haber leído antes
[boundary](./boundary.md). Todas las referencias cruzadas dentro de los
análisis en profundidad apuntan a otros documentos de esta categoría y a
tipos relacionados de la biblioteca estándar `core/`, nunca a
especificaciones internas.

Quien entre en el sistema sin experiencia previa con tipado
arquitectónico obtendrá el mayor provecho leyendo en este orden:

1. **[Lifecycle](./lifecycle.md)** — la taxonomía CVE de 7 símbolos.
   Lifecycle es la primitiva más sencilla y la que más aparece en la
   revisión de código.
2. **[Capability](./capability.md)** — el tipo «permiso» de primera
   clase. Las capacidades son la unidad de autoridad arquitectónica y se
   conservan a través de la composición.
3. **[Shape](./shape.md)** — el agregado. Una vez que Lifecycle y
   Capability resultan familiares, el resto de los campos de
   `ModuleShape` se leen con facilidad.
4. **[Foundation](./foundation.md)** — el perfil metateórico.
   Especialmente importante para equipos que combinan corpus de pruebas.
5. **[Tier](./tier.md)** + **[Stratum](./stratum.md)** — ubicación de
   ejecución y posicionamiento de admisibilidad lógica. La mayoría de
   los cogs usan valores predeterminados (`MultiTier([Interp, Aot])` o
   `Aot`, `LFnd`); importan sobre todo para puentes entre niveles y
   estratificación de corpus de pruebas.
6. **[Boundary](./boundary.md)** + **[Composition](./composition.md)** —
   la disciplina del tráfico entre cogs. La mayoría de los cogs usan
   valores predeterminados razonables; se vuelven portantes en proyectos
   con múltiples cogs.

## 6. La disciplina mediante un ejemplo {#6-the-discipline-by-example}

Un pequeño ejemplo desarrollado muestra cómo encajan las primitivas
entre sí. Tenemos un cog de liquidación de pagos cuya intención
arquitectónica es:

- Artefacto de clase *Theorem* (portante, con clausura CVE completa y
  `Purpose` / `CognitiveSubstrate` declarados).
- Requiere lecturas de la base de datos del libro mayor, escrituras de
  liquidación, gRPC saliente hacia un detector de fraude y lecturas de
  registro/configuración, a la vez que ofrece persistencia de
  liquidación a los llamadores aguas arriba.
- Se compone con `payment.fraud` y `payment.audit`.
- Se ejecuta en nivel AOT 1 en un fundamento ZFC + 2-inacc, estrato
  `LFnd`.

```verum
@arch_module(
    lifecycle:     Lifecycle.Theorem("v3.2"),
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LFnd,
    at_tier:       Tier.Aot,
    requires:      [
        Capability.Read(ResourceTag.Database("ledger")),
        Capability.Write(ResourceTag.Database("settlement")),
        Capability.Network(NetProtocol.Grpc, NetDirection.Outbound),
        Capability.Read(ResourceTag.Logger),
        Capability.Read(ResourceTag.Config("settlement")),
    ],
    exposes:       [
        Capability.Write(ResourceTag.Database("settlement")),
    ],
    preserves:     [
        BoundaryInvariant.AllOrNothing,
        BoundaryInvariant.AuthenticatedFirst,
        BoundaryInvariant.BackpressureHonoured,
    ],
    composes_with: ["payment.fraud", "payment.audit"],
    cve_closure:   CveClosure {
        constructive:        Maybe.Some("payment.settlement.settle"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum build"),
    },
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:  "Payment settlement ledger commit and fraud-check coordinator",
            k_min: CveThresholdK.FullWitness,
            v_min: CveThresholdV.FullFormalProof,
            e_min: CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
        anchoring:      Maybe.Some(FormalAnchoring.CurryHowardLawvere),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.None,
    },
    strict:        true,
)
module payment.settlement;
```

La fase ATS-V lee esto como ocho obligaciones entrelazadas:

1. **Lifecycle** — declara `[T]` Theorem; la clausura CVE completa es
   obligatoria (`AP-010`), y en modo estricto son obligatorios `Purpose`
   (`AP-037`) y `CognitiveSubstrate` (`AP-038`).
2. **Foundation** — el corpus de pruebas utiliza `ZfcTwoInacc`; las
   citas externas a HoTT o Cubical requieren un puente-funtor (`AP-005`,
   `AP-026`).
3. **Stratum** — se asienta en `LFnd`; declarar `LAbs` se rechaza
   incondicionalmente (`AP-011 AbsoluteBoundaryAttempt`).
4. **Tier** — el cuerpo apunta al nivel AOT 1; los niveles de pares
   incompatibles disparan `AP-004 TierMixing` (el analizador de
   `@bridge_tier(...)` existe en `verum_kernel::arch_parse`, aunque
   `check_tier_mixing` aún no consulta `@bridge_tier` para suprimir
   discrepancias).
5. **Capability `requires`** — fija lo que el cuerpo puede ejercitar
   (lecturas del libro mayor, escrituras de liquidación, gRPC saliente,
   registrador, configuración). Toda capacidad reconocida del cuerpo
   fuera de `requires` dispara `AP-001 CapabilityEscalation`.
6. **Capability `exposes`** — declara la superficie ofrecida a los pares
   con los que se compone (`B.requires ⊆ A.exposes`, exigido por
   `AP-018 MissingHandoff` en `verum_kernel::arch_composition` y las
   sondas del núcleo; aún no está conectado en `phase_ats_v`); no amplía
   los permisos del propio cuerpo.
7. **Invariantes de frontera** — declara semántica todo-o-nada, manejo
   autenticado primero y respeto de la contrapresión
   (`AP-012 InvariantViolation` y `AP-014 UnauthenticatedCrossing`
   residen en `verum_kernel::arch_anti_pattern` y actualmente se ejercitan
   mediante `arch_probe` / pruebas unitarias en lugar de poblarse desde
   recorridos del cuerpo en `phase_ats_v`).
8. **Composition** — declara aristas salientes de pares hacia
   `payment.fraud` y `payment.audit` para ordenamiento de ciclo de vida
   de pares (`AP-009` / `AP-024`) y compatibilidad de fundamentos de
   pares (`AP-005` / `AP-019`); la detección de ciclos (`AP-003`) se
   ejecuta en `verum audit --arch-corpus` sobre aristas `mount`
   resueltas (aún no está conectada desde `composes_with` en
   `phase_ats_v`).

Estas obligaciones viven en el sistema de tipos. La fase ATS-V emite
diagnósticos estables `ATS-V-AP-NNN` para cada infracción junto con los
errores de tipos ordinarios.

## 7. Dónde se conecta cada primitiva con el resto del sistema {#7-where-each-primitive-plumbs-into-the-rest-of-the-system}

| Primitiva | Se conecta con … |
|-----------|------------------|
| **Capability** | el sistema de propiedades (`PropertySet`), el sistema de contextos (`using [...]`), la inferencia de capacidades basada en filas (`verum arch query`) y [Tres ejes ortogonales](../orthogonality.md). |
| **Boundary** | la codificación de transmisión (`core.encoding`), la contrapresión (`core.runtime`) y la autenticación (`core.security`). |
| **Composition** | el sistema de módulos (`mount`), `core.architecture.composition` y las dependencias de paquetes de cogs (`verum package`). |
| **Lifecycle** | CVE (los [siete símbolos](../cve/seven-symbols.md)), informes de auditoría y maduración del corpus de pruebas. |
| **Foundation** | el inventario de axiomas de marco (`verum audit --framework-axioms`), la clasificación de fundamentos (`verum audit --foundation-profiles`) y la exportación de pruebas. |
| **Tier** | el bytecode VBC + LLVM AOT + flujo GPU; `verum run --interp` frente a `--aot`. |
| **Stratum** | la admisibilidad lógica (`AP-011`) y la disciplina de la [Coordenada MSFS](../../verification/msfs-coord.md). |
| **Shape** | el portador agregado — consumido por `verum arch check`, `verum arch query`, `verum inspect` y cada puerta de auditoría de ATS-V. |

Cada conexión está documentada dentro del análisis en profundidad
correspondiente.

## 8. Qué *no* es la anotación ATS-V {#8-what-ats-v-annotation-is-not}

Un puñado de aclaraciones que evitan malas interpretaciones habituales.

- **`@arch_module(...)` no es un sistema de permisos en tiempo de ejecución.**
  Es un *tipo*: una especificación arquitectónica estática comprobada
  frente al cuerpo y al grafo de pares. El cableado de dependencias en
  tiempo de ejecución es tarea del
  [sistema de contextos](../../language/context-system.md).
- **Un `ModuleShape` no tiene representación por llamada en tiempo de ejecución.**
  El compilador comprueba `Shape` estáticamente en tiempo de compilación
  con sobrecarga cero de despacho en tiempo de ejecución. Para auditoría
  de cadena de suministro sin código fuente, los binarios AOT incrustan
  un manifiesto JSON de solo lectura `VERUM_SHAPE_MANIFEST_v1` legible
  mediante `verum inspect <binary> [--json]`.
- **Sobredeclarar `requires` es conservador, no un error de escalada.**
  La *subdeclaración* (el cuerpo usa X fuera de una lista `requires`
  redactada) dispara `AP-001`. Las entradas sobredeclaradas sin usar
  aparecen como `dead_rights` en `verum arch query` una vez cerrado el
  grafo de llamadas (y las capacidades pertinentes sin usar emiten una
  advertencia mediante `AP-017`).
- **`requires: []` no equivale a omitir `requires`.** Una lista vacía
  explícita restringe el cuerpo a cero capacidades requeridas
  (`capability_fields.requires == true`); omitir `requires` deja el
  cuerpo sin restricción (`capability_fields.requires == false`). En
  cambio, `composes_with: []` simplemente declara que no hay pares de
  composición salientes.

## 9. Referencias cruzadas {#9-cross-references}

- [Capability — posibilidad de primera clase](./capability.md)
- [Boundary — tráfico tipado entre cogs](./boundary.md)
- [Composition — álgebra de composición de cogs](./composition.md)
- [Lifecycle — taxonomía de 7 símbolos CVE](./lifecycle.md)
- [Foundation — perfil metateórico](./foundation.md)
- [Tier — ubicación de ejecución](./tier.md)
- [Stratum — estrato de admisibilidad lógica](./stratum.md)
- [Shape — portador agregado](./shape.md)
- [CVE — primitivas Constructivo / Verificable / Ejecutable](./cve.md)
- [Corpus — primitivas entre cogs](./corpus.md)
- [Tres ejes ortogonales](../orthogonality.md) — capacidad frente a
  propiedad frente a contexto.
- [Vista general de antipatrones](../anti-patterns/overview.md) — los
  cuarenta y seis defectos canónicos que detecta ATS-V en cinco bandas
  (`AP-001`..`AP-046`).
- [Protocolo de auditoría](../audit-protocol.md) — cómo ejecutar las
  puertas de auditoría que consumen Shapes.
