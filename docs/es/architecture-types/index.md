---
sidebar_position: 1
title: "Arquitectura como Tipos (ATS-V)"
description: "El Sistema de Tipos Arquitectónicos de Verum: convierte la arquitectura en un artefacto tipado y comprobado por el compilador. Ocho primitivas, cuarenta y seis antipatrones, superficie para doble audiencia."
slug: "/es/docs/architecture-types"
locale: "es"
canonicalId: "architecture-types/index"
canonicalSha256: "79839accb5f42ce9"
---

# Arquitectura como Tipos (ATS-V) {#architecture-as-types-ats-v}

El **Sistema de Tipos Arquitectónicos para Verum (ATS-V)** es el marco
que promueve la intención arquitectónica —*quién puede hacer qué, a
través de qué frontera y bajo qué disciplina*— desde la prosa hasta el
sistema de tipos. Un diagrama es una instantánea en el tiempo; un
`Shape` de ATS-V es una obligación comprobada por el compilador que
viaja con el código.

Esta página es el punto de entrada conceptual. Presenta las ocho
primitivas, su disciplina composicional, el catálogo canónico de 46
antipatrones y la superficie para doble audiencia (ergonomía orientada
al desarrollador + rigor orientado al auditor) que expone ATS-V.

## Inicio rápido {#quick-start}

Anote un módulo con `@arch_module(...)` y luego inspeccione y compruebe su forma arquitectónica desde la CLI:

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config"))],
    requires:   [Capability.Read(ResourceTag.Logger)],
    at_tier:    Tier.Aot,
)
module my_app.config_loader;
```

```bash
verum arch query --at src/config_loader.vr --json  # capacidades inferidas frente al pin @arch_module
verum arch check src/config_loader.vr              # ejecuta el catálogo de antipatrones contra @arch_module
verum arch explain [COG]                           # resumen de Shape legible por humanos (actualmente stub de Shape predeterminado)
verum arch catalog                                 # lista los códigos canónicos ATS-V-AP-NNN
```

## 1. El problema de la deriva {#1-the-drift-problem}

Todo sistema longevo mantiene dos artefactos arquitectónicos:

- Un **mapa** — diagramas (C4 / UML / ArchiMate), archivos README en
  prosa, dibujos en pizarra.
- Un **territorio** — el código en ejecución: firmas de funciones,
  fronteras de módulos, capacidades en tiempo de ejecución, binarios
  desplegados.

Ambos divergen en el instante en que el equipo realiza una entrega. Los
mapas quedan rezagados respecto a las refactorizaciones; las
refactorizaciones rompen invariantes que los mapas codificaban; la base
de código se convierte en la única fuente autoritativa, pero la base de
código no narra *por qué* tiene la forma que tiene. Los revisores
deben reconstruir la intención a partir de `grep`, `blame` y memoria
tribal.

ATS-V elimina la deriva **colapsando el mapa dentro del territorio**.
La intención arquitectónica se expresa en la misma sintaxis superficial
que los tipos ordinarios —variantes, registros, protocolos, atributos— y
la comprueba el mismo compilador que comprueba `Int + Int : Int`. Existe
exactamente una única fuente de verdad, y es el código.

## 2. Las ocho primitivas arquitectónicas {#2-the-eight-architectural-primitives}

Toda anotación de ATS-V se construye a partir de ocho primitivas
centrales por cog (emparejadas con las superficies de certificación CVE
y de nivel de corpus), cada una expresada mediante la sintaxis existente
de Verum. Ninguna introduce una nueva producción gramatical: las
variantes, los registros, los atributos y los protocolos ya presentes en
el lenguaje soportan toda la carga.

| Primitiva | Portador | Pregunta que responde |
|-----------|----------|-----------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (variante) | ¿Qué puede *hacer* este cog? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (registro) | ¿Qué cruza el borde del cog y bajo qué disciplina? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | ¿Qué otros cogs pueden componerse legalmente con este? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (variante) | ¿En qué etapa de maduración se encuentra este artefacto? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (variante) | ¿Qué perfil metateórico habita el corpus de pruebas? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (variante) | ¿Dónde se ejecuta este código? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (variante) | ¿Qué estrato de admisibilidad lógica (constructivo → clásico → +reflexión → absoluto) ocupa? |
| **[Shape](./primitives/shape.md)** | `type ModuleShape is { … }` (`Shape` del núcleo) | El portador agregado: un `Shape` *es* una huella dactilar arquitectónica tipada. |

Un cog (la unidad de compilación) declara su `Shape` mediante el
atributo `@arch_module(...)` en su sentencia `module …;`.

### Forma mínima {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Definition,
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
)
module my_app.fetcher;
```

El compilador lee esto como una obligación. Cada afirmación redactada
—*requiero estas capacidades, expongo aquellas para composición, preservo
estos invariantes de frontera, me ejecuto en este nivel, mi corpus de
pruebas descansa sobre esta fundamentación*— se comprueba frente al
cuerpo real del código y frente al grafo circundante de cogs.

### Forma estricta de nivel de producción {#production-grade-strict-form}

Los cogs de producción en modo estricto proporcionan el cierre CVE
completo junto con las [primitivas CVE](./primitives/cve.md) bajo
`declarations:`, utilizando constructores canónicos
`Capability.<Variant>(...)` en los atributos `@arch_module(...)`:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        Capability.Network(NetProtocol.Http2, NetDirection.Inbound),
        Capability.Network(NetProtocol.Http, NetDirection.Outbound),
        Capability.Persist(PersistenceMedium.DatabaseMedium("postgres")),
        Capability.Persist(PersistenceMedium.Disk("s3://verum-registry-prod/")),
        Capability.Spawn(TaskLifetime.ScopedToParent),
        Capability.TimeBound(ExpirationPolicy.AfterDuration(3_600_000)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types",
        "core.architecture.anti_patterns",
    ],
    cve_closure_C:          "verum_registry.http.handlers.publish.handle",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E:          "verum build",
    declarations:  ShapeDeclarations {
        purpose: Maybe.Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway",
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.StructurallyReady,
        }),
        substrate:      Maybe.Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Maybe.Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Maybe.Some(ExecutabilitySense.StructuralReadiness),
        self_reference: Maybe.Some(SelfReferenceWitness {
            operator:       "registry.publish(registry-cog)",
            fixed_point:    "the registry republishing itself",
            fixpoint_class: fixpoint_class_banach(),
        }),
    },
    strict: true,
)
module verum_registry.http.handlers.publish;
```

**Resumen de campos clave** (véase [primitives/overview](./primitives/overview.md)
para un análisis detallado):

| Campo | Tipo | Dónde leer |
|---|---|---|
| `foundation` / `stratum` / `lifecycle` / `at_tier` | primitivas por cog | [foundation](./primitives/foundation.md), [stratum](./primitives/stratum.md), [lifecycle](./primitives/lifecycle.md), [tier](./primitives/tier.md) |
| `exposes` / `requires` / `preserves` / `consumes` | listas de capacidades + invariantes de frontera | [capability](./primitives/capability.md), [boundary](./primitives/boundary.md) |
| `composes_with` | aristas del grafo de composición | [composition](./primitives/composition.md) |
| `declarations: ShapeDeclarations` | superficie de certificación CVE | [cve](./primitives/cve.md) |
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` (o el registro `cve_closure`) | citas de descarga por eje (obligatorio en modo estricto) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | indica si el cog exige presencia completa del cierre CVE y de CVE-AH | [audit-protocol](./audit-protocol.md) |

## 3. Comprobación de tipos arquitectónicos — qué hace el compilador {#3-architectural-type-checking-what-the-compiler-does}

Un comprobador de tipos convencional pregunta: *¿tiene el valor que
fluye hacia esta ranura el tipo correcto?* El comprobador de tipos
arquitectónicos formula la misma pregunta un nivel más arriba: *¿tiene
el cog que fluye hacia esta ranura de composición el `Shape` correcto, y
se mantiene el cuerpo del cog dentro de su restricción de capacidades
declarada?*

La comprobación es estructural, no nominal:

- **Cuerpo frente a `requires`** — la inferencia transitiva de
  capacidades basada en filas extrae las capacidades ejercidas por
  llamadas reconocidas en el cuerpo del cog y las comprueba frente a
  una lista `requires` redactada explícitamente
  (`AP-001 CapabilityEscalation`). Omitir `requires` no impone ninguna
  restricción; `requires: []` fija el cuerpo a cero capacidades
  requeridas.
- **Composición (`B.requires ⊆ A.exposes`)** — si el `Shape.exposes`
  del cog A contiene `Capability.Read(ResourceTag.Database("ledger"))`
  y el `Shape.requires` del cog B la lista, la comprobación estructural
  de composición admite la entrega; de lo contrario, la composición la
  rechaza con un código RFC estable (`AP-018 MissingHandoff`,
  `AP-005 FoundationDrift`, …) señalando a ambos cogs por su nombre.

Inspeccione las superficies inferidas frente a las fijadas directamente
con `verum arch query --at FILE [--json]` o compruebe un archivo con
`verum arch check FILE [--strict]` (véase la
[arquitectura orientada a la inferencia ATS-V-2](./ats-v2-direction.md)).

Los diagnósticos arquitectónicos emergen bajo la misma infraestructura
de diagnósticos que los errores de tipos ordinarios: mismos punteros de
rango, misma integración con LSP, mismo flujo de trabajo `verum check`.
La arquitectura deja de ser una fase de revisión separada; forma parte
del compilador.

La fase ATS-V (`phase_ats_v`) se ejecuta en **todas las rutas que
analizan un módulo** —`verum check`, `verum build`, `verum run`, modo
de archivo único o modo de proyecto— en el instante en que existen las
declaraciones del módulo. Un `@arch_module(...)` mal formado es en sí
mismo un error de compilación, nunca silencio: un campo desconocido
(`UnknownField`, con sugerencia ortográfica), un valor de enumeración
desconocido (`UnknownVariant`, p. ej., un estrato fuera de
`{LFnd, LCls, LClsTop, LAbs}`) o un argumento obligatorio faltante
nombran exactamente aquello que el analizador no pudo aceptar. Un
módulo sin `@arch_module(...)` pasa de forma vacua: la anotación es
opcional, el juicio sobre lo que se anota no lo es.

## 4. El catálogo de cuarenta y seis antipatrones {#4-the-forty-six-anti-pattern-catalog}

La comprobación anterior es la base; sobre ella, ATS-V superpone un
catálogo canónico de **cuarenta y seis** defectos arquitectónicos, cada
uno registrado como predicado en `verum_kernel::arch_anti_pattern` y
reflejado en `core.architecture.anti_patterns`. El catálogo se divide
en cinco bandas:

- **Núcleo de capacidades / composición (`AP-001` .. `AP-010`)** —
  escalación de capacidades, fuga de capacidades, ciclo de
  dependencias, mezcla de niveles, deriva de fundamentación, mezcla de
  registros, cruce de fronteras de transacción / recursos, regresión de
  ciclo de vida, completitud del cierre CVE. Véase
  [antipatrones clásicos](./anti-patterns/classical.md).

- **Ontología de frontera / ciclo de vida / capacidad (`AP-011` .. `AP-026`)** —
  admisibilidad de estrato, invariantes de frontera, tipos de mensaje
  colgantes, cruces de red sin autenticar, disciplina `@deterministic`,
  variantes de capacidad lineales / relevantes, entregas faltantes,
  degradaciones de fundamentación, contratos de persistencia y límite
  temporal, blanqueo de capacidades, ciclo de vida transitivo, deriva
  entre declaración y cuerpo, alineación fundamentación-contenido. Véase
  [antipatrones de ontología de frontera / ciclo de vida / capacidad](./anti-patterns/articulation.md).

- **Modal-temporal (`AP-027` .. `AP-032`)** — inconsistencia temporal,
  fragilidad contrafactual, adjunto omitido, violación de propiedad
  universal, evolución fantasma, refactorización no equivalente bajo
  Yoneda. Véase
  [antipatrones modales-temporales](./anti-patterns/mtac.md) y el
  [conjunto de primitivas MTAC](./mtac.md).

- **Higiene de articulación CVE (`AP-033` .. `AP-040`)** — operacionaliza
  los conceptos que soportan carga de la
  [arquitectura CVE](./cve/overview.md): uso de citas retractadas,
  hipótesis sin plan de maduración, interpretación en corpus maduro,
  suplantación de observador, auditoría sin límites, sustrato implícito,
  sobreextensión de anclaje, autorreferencia sin operador+punto fijo.
  Véase
  [banda de higiene de articulación CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

- **Honestidad de prueba y antimanipulación de recompensas (`AP-041` .. `AP-046`)** —
  contratos vacuos (`ensures true`, `requires == ensures`, premisas
  insatisfacibles), fugas silenciosas de `admit`/`sorry`, campos
  testigo de tipo `Bool` desnudo, testigos de no vacuidad faltantes,
  primitivas integradas o axiomas sin certificar y controles negativos
  semánticos faltantes. Véase
  [banda de honestidad de prueba](./anti-patterns/overview.md#proof-honesty-band-ap-041--ap-046).

Cada antipatrón publica:

1. **Un código RFC estable** (`ATS-V-AP-NNN`) — el código nunca cambia
   incluso cuando se reescribe la explicación en prosa.
2. **Un predicado de comprobación** — la condición formal bajo la cual
   se dispara el patrón.
3. **Una sonda ejecutable** — el contraejemplo sintético más pequeño de
   `Shape` + `DiagnosticContext` emparejado con la línea base limpia en
   `verum_kernel::arch_probe`.
4. **Una receta de remediación** — la transformación concreta de código
   que resuelve el defecto.

El catálogo completo es enumerable mediante `verum audit --arch-discharges`
y `verum arch catalog`, por lo que forma parte de la interfaz externa
del corpus y no de un detalle privado del compilador.

## 5. La alineación con CVE — Constructivo / Verificable / Ejecutable {#5-the-cve-alignment-constructive-verifiable-executable}

La primitiva `Lifecycle` de ATS-V porta la **taxonomía canónica de
siete símbolos de CVE**:

| Glifo | Variante | Constructivo | Verificable | Ejecutable |
|-------|----------|--------------|-------------|------------|
| `[T]` | `Theorem(since)` | sí | sí | sí |
| `[D]` | `Definition` | sí | trivial | sí |
| `[C]` | `Conditional(conds)` | condicional | condicional | condicional |
| `[P]` | `Postulate(citation)` | sí | externa | sí |
| `[H]` | `Hypothesis(confidence)` | parcial | ausente | ausente |
| `[I]` | `Interpretation(reason)` | ausente | ausente | ausente |
| `[✗]` | `Retracted(reason, repl)` | n/a (retirado) | — | — |

CVE es el *marco universal de corrección* que Verum aplica a toda
proposición, no solo a la arquitectura. El cuerpo de una función está
tipado por CVE: *¿porta un constructor (C), admite una comprobación
(V), se reduce a código ejecutable (E)?* El enunciado de un teorema
está tipado por CVE. Un `Shape` arquitectónico está tipado por CVE. Los
siete símbolos constituyen la taxonomía transversal que permite al
auditor enumerar, por glifo, exactamente qué ranuras están maduras
(`[T]`/`[D]`) y cuáles aún deben una descarga (`[H]`/`[I]`).

El marco CVE completo —tres ejes, siete configuraciones, siete capas
L0..L6— está documentado en:

- [CVE — tres ejes](./cve/three-axes.md) — Constructivo, Verificable y
  Ejecutable como dimensiones ortogonales.
- [CVE — siete configuraciones](./cve/seven-configurations.md) — la
  semántica de tabla de verdad sobre los tres ejes y qué significa cada
  celda.
- [CVE — siete símbolos](./cve/seven-symbols.md) — la taxonomía
  canónica de glifos usada en `Lifecycle`, informes de auditoría y la
  superficie para doble audiencia.
- [CVE — siete capas](./cve/seven-layers.md) — L0 (objeto) hasta L6
  (antifilosófica), y por qué las subcapas internas L0..L7 de ATS-V
  habitan únicamente CVE-L4.
- [Higiene de articulación](./cve/articulation-hygiene.md) — la
  disciplina de prohibición de registros de CVE-L6.

## 6. Tres ejes ortogonales — Capability, Property, Context {#6-three-orthogonal-axes-capability-property-context}

Verum porta tres dimensiones independientes que habitualmente se
confunden. ATS-V hace que la ortogonalidad sea explícita y comprobable.

| Eje | Portador | Fase | Costo | Qué rastrea |
|-----|----------|------|-------|-------------|
| **Capability** | `@arch_module(requires: …, exposes: …)`, enum `Capability` | arquitectónica en tiempo de compilación | 0 ns | Qué se le *permite* hacer al cog |
| **Property** | `PropertySet` (`Pure` / `IO` / `Async` / `Fallible` / `Mutates` / …) | tiempo de compilación en tipos de función | 0 ns | Qué hace realmente el *cuerpo* de la función |
| **Context** | `using [Database, Logger, Clock]` | DI en tiempo de ejecución | búsqueda ~5–30 ns | Qué proveedores necesita la función *ahora* |

Los tres se componen libremente. Una función puede simultáneamente:

- Pertenecer a un cog restringido por
  `requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)]`
  (arquitectónicamente se le permite abrir conexiones TCP salientes).
- Portar las propiedades computacionales `{Async, Fallible, IO}` (su
  cuerpo realiza efectivamente E/S asíncrona que puede fallar).
- Requerir contexto en tiempo de ejecución `using [Logger, MetricsSink]`
  (el llamador debe suministrar estas dependencias mediante `provide`).

Cada fallo pertenece a su propia capa:

- Un cuerpo que ejercita una capacidad reconocida fuera de la lista
  `requires` redactada en su cog dispara
  [`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
- Una `pure fn` que invoca una operación `{IO}` o `{Mutates}` falla la
  comprobación de propiedades computacionales (`E503`).
- Un sitio de llamada que invoca una función `using [...]` sin un
  `provide` envolvente falla la comprobación de contextos (`E600`).

Para la exposición completa, véase
[Tres ejes ortogonales](./orthogonality.md).

## 7. La superficie para doble audiencia {#7-the-dual-audience-surface}

ATS-V tiene dos audiencias simultáneas, y cada artefacto que produce se
renderiza para ambas:

**Superficie del desarrollador** — concisa, ergonómica, opcional.

```verum
@arch_module(lifecycle: Lifecycle.Definition)
module my_app.checkout;
```

La anotación se lee en segundos. El compilador emite cero diagnósticos
cuando el cuerpo coincide; no se pide al desarrollador que repita
ninguna información ya inferible del código.

**Superficie del auditor** — exhaustiva, legible por máquina, obligatoria.

```bash
$ verum arch query --at src/checkout.vr --json # filas de capacidades inferidas frente a fijadas
$ verum audit --arch-discharges                # 46 antipatrones + intrínsecas arquitectónicas del núcleo
$ verum audit --counterfactual                 # ¿qué cambia si intercambiamos una decisión?
$ verum audit --adjunctions                    # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel            # comprobación de 3 ranuras: sustitución + NbE + envoltorio de política kernel_v0
$ verum audit --reflection-tower               # diagnósticos estructurales de reflexión (structural_only; sin reproducción de teoremas)
$ verum audit --bundle                         # diagnósticos actuales de ejecución de puertas; sin afirmación agregada de prueba
```

El auditor ve códigos RFC estables, citas, dependencias transitivas del
grafo de pruebas e inventarios de axiomas del marco, nada de lo cual
tuvo que mantener manualmente el desarrollador. La misma fuente produce
ambas vistas.

La disposición detallada se encuentra en
[Superficie para doble audiencia](./dual-audience.md); las puertas de
auditoría están catalogadas en
[Protocolo de auditoría](./audit-protocol.md).

## 8. Más allá de las comprobaciones estáticas — razonamiento modal y contrafactual {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V no es únicamente un comprobador estático de formas. Incorpora tres
motores de razonamiento que operan sobre el grafo arquitectónico:

- **[Cálculo Arquitectónico Modal-Temporal (MTAC)](./mtac.md)** —
  primitivas para expresar *cuándo* se tomó una decisión arquitectónica
  (`TimePoint`: `Past`, `Now`, `Future`, `Counterfactual`), *quién* la
  observa y *bajo qué modalidad* se cumple. Seis operadores de Lógica
  Arquitectónica Modal (`Necessity` □, `Possibility` ◇, `Eventually`
  ◇F, `Always` □G, `Until` U, `CounterfactualImpl` ⇨) se componen con
  cinco observadores canónicos de Yoneda (`EndUser`, `PeerCog`,
  `Stakeholder`, `Auditor`, `Adversary`).

- **[Motor de razonamiento contrafactual](./counterfactual.md)** — un
  evaluador no destructivo que responde preguntas de *¿qué pasaría si?*
  sobre el grafo arquitectónico. Intercambiar una decisión, cambiar una
  `Foundation` o alterar un conjunto de capacidades: el motor informa
  qué invariantes se cumplen en ambos escenarios (`HoldsBoth` — estable),
  solo en la base (`HoldsBaseOnly` — regresión), solo en la alternativa
  (`HoldsAltOnly` — mejora) o en ninguno (`HoldsNeither` — inestable).
  Un informe contrafactual es un artefacto de primera clase; porta una
  forma JSON con versión de esquema y es apto para almacenamiento a
  largo plazo en crónicas de auditoría.

- **[Analizador de adjunciones](./adjunctions.md)** — reconoce cuatro
  adjunciones canónicas en el grafo de diseño (`Inline ⊣ Extract`,
  `Specialise ⊣ Generalise`, `Decompose ⊣ Compose`,
  `Strengthen ⊣ Weaken`, además de `CustomAdjunction`). Cada instancia
  viene acompañada de un manifiesto de preservación/ganancia que
  describe qué invariantes se conservan a lo largo del movimiento y qué
  obligaciones se adquieren.

## 9. Autoaplicación — ATS-V se tipa a sí mismo {#9-self-application-ats-v-types-itself}

Conforme a la disciplina de *ausencia de conceptos ajenos*, ATS-V es en
sí mismo un cog de Verum: `core.architecture.types` declara su propia
anotación `@arch_module(...)`. Las definiciones de tipos para
`Capability`, `Boundary`, `Lifecycle`, `ModuleShape`, etc. residen en
archivos `.vr` que el mismo comprobador de tipos valida. No existe una
vía de escape privilegiada. Si el sistema de tipos de ATS-V rechaza un
`Shape`, eso incluye los `Shape` pertenecientes a su propia
implementación.

Esto es más que estética. La autoaplicación es la *prueba* de que las
primitivas de ATS-V son suficientes. Una primitiva que el propio ATS-V
necesita pero no puede expresar en su propia superficie es, por
construcción, una primitiva que no pertenece al conjunto canónico.

Para la autocertificación formal, véase
[Autoaplicación](./self-application.md).

## 10. Qué contiene esta sección {#10-what-this-section-contains}

Esta categoría se despliega desde esta descripción general hacia los
siguientes documentos sustantivos. Cada uno es autocontenido: puede leer
cualquiera de ellos como punto de partida y seguir las referencias
cruzadas internas hacia los demás.

```text
architecture-types/
├── index.md                         (esta página)
│
├── primitives/
│   ├── overview.md                  · resumen de las primitivas
│   ├── capability.md                · posibilidad de primera clase
│   ├── boundary.md                  · disciplina de tráfico tipado entre cogs
│   ├── composition.md               · álgebra de composición de cogs
│   ├── lifecycle.md                 · taxonomía CVE de 7 símbolos
│   ├── foundation.md                · perfil metateórico
│   ├── tier.md                      · ubicación de ejecución
│   ├── stratum.md                   · estrato de admisibilidad lógica
│   ├── shape.md                     · portador agregado
│   ├── cve.md                       · declaraciones de certificación CVE
│   └── corpus.md                    · invariantes de corpus entre cogs
│
├── cve/
│   ├── overview.md                  · el marco universal de corrección
│   ├── three-axes.md                · dimensiones C / V / E
│   ├── seven-configurations.md      · semántica de tabla de verdad
│   ├── seven-symbols.md             · taxonomía canónica de glifos
│   ├── seven-layers.md              · estratificación L0 .. L6
│   ├── articulation-hygiene.md      · disciplina de autoaplicación CVE-L6
│   └── architectural-revisions.md   · crónica de revisiones L4
│
├── anti-patterns/
│   ├── overview.md                  · el catálogo de 46 patrones + AP-041 .. AP-046
│   ├── classical.md                 · AP-001 .. AP-010
│   ├── articulation.md              · AP-011 .. AP-026 + AP-033 .. AP-040
│   ├── coherence.md                 · índice completo de patrones AP-001 .. AP-046
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — tres ejes
├── mtac.md                          · cálculo arquitectónico modal-temporal
├── counterfactual.md                · motor de razonamiento contrafactual
├── adjunctions.md                   · adjunciones arquitectónicas canónicas
├── audit-protocol.md                · el flujo de trabajo de auditoría del corpus
├── dual-audience.md                 · superficie del desarrollador frente a superficie del auditor
├── self-application.md              · ATS-V anotado por ATS-V
├── operationalisation.md            · auxiliares de datos puros y anclajes de solidez
├── ats-v2-direction.md              · arquitectura orientada a la inferencia y verum arch query
├── red-team.md                      · modelado adversarial de amenazas — vectores de ataque y cierres
└── cross-side-pin.md                · disciplina de alineación núcleo ↔ Verum
```

La biblioteca `core/architecture/` del lado de Verum cuenta con once
archivos submódulo reexportados por `mod.vr` que exponen la capa
operacional de ATS-V: `types.vr`, `capability_ontology.vr`,
`anti_patterns.vr`, `mtac.vr`, `counterfactual.vr`, `adjunction.vr`,
`yoneda.vr`, `composition.vr`, `corpus.vr`, `phase.vr` y `parse.vr`.
Cada uno incluye sus tipos, funciones auxiliares y puentes axiomáticos
`@kernel_discharge(...)` hacia su contraparte del lado del núcleo en
`crates/verum_kernel/src/arch*.rs`. Véase
[operationalisation](./operationalisation.md) para el catálogo completo
y [cross-side-pin](./cross-side-pin.md) para la garantía de alineación
que mantiene ambos lados sincronizados.

Un lector nuevo en el tipado arquitectónico debería seguir la ruta
**[primitives/overview](./primitives/overview.md) →
[lifecycle](./primitives/lifecycle.md) →
[anti-patterns/overview](./anti-patterns/overview.md) →
[orthogonality](./orthogonality.md) → [audit-protocol](./audit-protocol.md)**.
Un lector proveniente de la ingeniería de verificación puede preferir
**[CVE/overview](./cve/overview.md) →
[primitives/foundation](./primitives/foundation.md) →
[mtac](./mtac.md) → [counterfactual](./counterfactual.md)**.

## 11. Dónde encaja ATS-V en el panorama general de Verum {#11-where-ats-v-fits-in-the-wider-verum-picture}

ATS-V es una de las tres dimensiones de sistema de tipos que se
intersecan en Verum:

- El **sistema de tipos de valores** — Hindley-Milner con refinamientos,
  tipos dependientes, linealidad y polimorfismo de filas. Documentado en
  [Lenguaje → Tipos](/es/docs/language/types).
- La **escalera de verificación** — estrategias semánticas ordenadas
  desde `runtime` hasta `certified` y `synthesize` (con nueve niveles
  ordenados de `VerifyStrategy` en `core.architecture.types` y trece
  palabras clave gramaticales `@verify(...)`). Documentada en
  [Verificación](/es/docs/category/verification).
- El **sistema de tipos arquitectónicos** — lo que cubre *esta*
  categoría.

Las tres dimensiones comparten el mismo compilador, la misma
infraestructura de diagnósticos y la misma frontera de confianza. Un
error en la maquinaria de verificación no puede hacer que ATS-V sea
insólido; un error en el comprobador arquitectónico no puede inyectar
teoremas falsos en el corpus de pruebas. La ortogonalidad es
estructural, no meramente estilística.

Para la visión de alto nivel que unifica las tres dimensiones, véase
[Filosofía → Principios](/es/docs/foundations/principles).
