---
sidebar_position: 1
title: "Arquitectura como Tipos (ATS-V)"
description: "El Sistema de Tipos Arquitectónicos de Verum: convierte la arquitectura en un artefacto tipado y comprobado por el compilador. Ocho primitivas, cuarenta antipatrones, superficie para doble audiencia."
slug: "/es/docs/architecture-types"
locale: "es"
canonicalId: "architecture-types/index"
canonicalSha256: "93ecbf401ea0b9e9"
---

# Arquitectura como Tipos (ATS-V) {#architecture-as-types-ats-v}

El **Sistema de Tipos Arquitectónicos para Verum (ATS-V)** es el marco
que promueve la intención arquitectónica —*quién puede hacer qué, a
través de qué frontera y bajo qué disciplina*— desde la prosa hasta el
sistema de tipos. Un diagrama es una instantánea en el tiempo; un
`Shape` de ATS-V es una obligación comprobada por el compilador que
viaja con el código.

Esta página es el punto de entrada conceptual. Presenta las ocho
primitivas, su disciplina composicional, el catálogo canónico de
antipatrones y la superficie para doble audiencia (ergonomía orientada
al desarrollador + rigor orientado al auditor) que expone ATS-V.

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

Toda anotación de ATS-V se construye a partir de ocho primitivas, cada
una expresada mediante la sintaxis existente de Verum. Ninguna
introduce una nueva producción gramatical: las variantes, los registros,
los atributos y los protocolos ya presentes en el lenguaje soportan
toda la carga.

| Primitiva | Portador | Pregunta que responde |
|-----------|----------|-----------------------|
| **[Capability](./primitives/capability.md)** | `type Capability is …` (variante) | ¿Qué puede *hacer* este cog? |
| **[Boundary](./primitives/boundary.md)** | `type Boundary is { … }` (registro) | ¿Qué cruza el borde del cog y bajo qué disciplina? |
| **[Composition](./primitives/composition.md)** | `composes_with: List<Text>` | ¿Qué otros cogs pueden componerse legalmente con este? |
| **[Lifecycle](./primitives/lifecycle.md)** | `type Lifecycle is …` (variante) | ¿En qué etapa de maduración se encuentra este artefacto? |
| **[Foundation](./primitives/foundation.md)** | `type Foundation is …` (variante) | ¿Qué perfil metateórico habita el corpus de pruebas? |
| **[Tier](./primitives/tier.md)** | `type Tier is …` (variante) | ¿Dónde se ejecuta este código? |
| **[Stratum](./primitives/stratum.md)** | `type MsfsStratum is …` (variante) | ¿Qué estrato de admisibilidad lógica (constructivo → clásico → +reflexión → absoluto) ocupa? |
| **[Shape](./primitives/shape.md)** | `type Shape is { … }` (registro) | El portador agregado: un `Shape` *es* una huella dactilar arquitectónica tipada. |

Un cog (la unidad de compilación) declara su `Shape` mediante el
atributo `@arch_module(...)` en su sentencia `module …;`.

### Forma mínima {#minimal-form}

```verum
@arch_module(
    foundation: Foundation.ZfcTwoInacc,
    stratum:    MsfsStratum.LFnd,
    lifecycle:  Lifecycle.Theorem("v1.0"),
    exposes:    [Capability.Read(ResourceTag.File("./config")),
                 Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)],
    requires:   [Capability.Read(ResourceTag.Logger)],
    preserves:  [BoundaryInvariant.AllOrNothing,
                 BoundaryInvariant.AuthenticatedFirst],
    at_tier:    Tier.Aot,
    strict:     true,
)
module my_app.fetcher;
```

El compilador lee esto como una obligación. Cada afirmación —*expongo
esta capacidad, requiero aquella, preservo estos invariantes de
frontera, me ejecuto en este nivel, mi corpus de pruebas descansa sobre
esta fundamentación*— se comprueba frente al cuerpo real del código y
frente al grafo circundante de cogs.

### Forma de nivel de producción {#production-grade-form}

Los cogs de producción suelen incluir además las
[primitivas CVE](./primitives/cve.md) bajo un campo `declarations:`, así
como constructores ergonómicos de capacidades para las formas de alta
frecuencia:

```verum
@arch_module(
    foundation:    Foundation.ZfcTwoInacc,
    stratum:       MsfsStratum.LCls,
    lifecycle:     Lifecycle.Theorem("v3.0"),
    exposes: [
        capability_http2_inbound(),
        capability_http_outbound(),
        capability_persist_database("postgres".to_text()),
        capability_persist_disk("s3://verum-registry-prod/".to_text()),
        capability_spawn_structured(),
        capability_time_bounded(&Duration.from_hours(1)),
    ],
    requires:      [],
    composes_with: [
        "core.architecture.types".to_text(),
        "core.architecture.anti_patterns".to_text(),
    ],
    declarations:  ShapeDeclarations {
        purpose: Some(Purpose {
            role:   "Registry publish-flow handler — Sigstore keyless pathway".to_text(),
            k_min:  CveThresholdK.TypedSchema,
            v_min:  CveThresholdV.TypecheckPlusTests,
            e_min:  CveThresholdE.DeployedInOneEnv,
        }),
        substrate:      Some(CognitiveSubstrate.ActionCentric),
        anchoring:      Some(FormalAnchoring.DistributedProtocols),
        e_sense:        Some(ExecutabilitySense.CurrentExecution),
        self_reference: Some(SelfReferenceWitness {
            operator:    "registry.publish(registry-cog)".to_text(),
            fixed_point: "the registry republishing itself".to_text(),
            fixpoint_class: FixpointClass {
                category:           FixpointCategory.CompleteMetricSpace,
                endomorphism_class: EndomorphismClass.Contracting,
                theorem:            FixpointTheorem.Banach,
            },
        }),
    },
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
| `cve_closure_C` / `cve_closure_V_strategy` / `cve_closure_E` | citas de descarga por eje (obligatorio en modo estricto) | [cve](./primitives/cve.md), [audit-protocol](./audit-protocol.md) |
| `strict: Bool` | indica si el cog exige presencia completa del cierre CVE | [audit-protocol](./audit-protocol.md) §3 |

## 3. Comprobación de tipos arquitectónicos: qué hace el compilador {#3-architectural-type-checking-what-the-compiler-does}

Un comprobador de tipos convencional pregunta: *¿tiene el valor que
fluye hacia esta ranura el tipo correcto?* El comprobador de tipos
arquitectónicos formula la misma pregunta un nivel más arriba: *¿tiene
el cog que fluye hacia esta ranura de composición el `Shape` correcto?*

La comprobación es estructural, no nominal. Si el `Shape.exposes` del
cog A contiene `Read(ResourceTag.Database("ledger"))` y el
`Shape.requires` del cog B lista `Read(ResourceTag.Database("ledger"))`,
entonces B puede importar desde A. Si A solo expone
`Read(ResourceTag.Database("audit"))`, la importación se rechaza en
tiempo de compilación —*no* a nivel de tipos de valores (B aún podría
llamar legalmente a las funciones de A si los tipos de valores coinciden),
sino a nivel de forma arquitectónica. El diagnóstico lleva un código RFC
estable (`ATS-V-AP-001`, `ATS-V-AP-005`, …) y señala a ambos cogs por
su nombre.

Las discordancias arquitectónicas emergen bajo la misma infraestructura
de diagnósticos que los errores de tipos ordinarios: mismos punteros de
rango, misma integración con LSP, mismo flujo de trabajo `verum check`.
La arquitectura deja de ser una fase de revisión separada; forma parte
del compilador.

La fase se ejecuta en **todas las rutas que analizan un módulo** —`verum
check`, `verum build`, `verum run`, modo de archivo único o modo de
proyecto— en el instante en que existen las declaraciones del módulo. Un
`@arch_module(...)` mal formado es en sí mismo un error de compilación,
nunca silencio: un campo desconocido (`UnknownField`, con sugerencia
ortográfica), un valor de enumeración desconocido (`UnknownVariant`,
p. ej., un estrato fuera de `{LFnd, LCls, LClsTop, LAbs}`) o un argumento
obligatorio faltante nombran exactamente aquello que el analizador no
pudo aceptar. Un módulo sin `@arch_module(...)` pasa de forma vacua:
la anotación es opcional, el juicio sobre lo que se anota no lo es.

## 4. El catálogo de cuarenta antipatrones {#4-the-forty-anti-pattern-catalog}

La comprobación anterior es la base; sobre ella, ATS-V superpone un
catálogo canónico de defectos arquitectónicos, cada uno registrado como
un predicado a nivel de refinamiento. En la revisión actual, el catálogo
cuenta con cuarenta entradas divididas en cuatro bandas:

- **Núcleo de capacidades / composición (AP-001 .. AP-010)** —
  escalación de capacidades, fuga de capacidades, ciclo de
  dependencias, mezcla de niveles, deriva de fundamentación, mezcla de
  registros, cruce de fronteras de transacción / recursos, regresión de
  ciclo de vida, completitud del cierre CVE. Véase
  [antipatrones clásicos](./anti-patterns/classical.md).

- **Ontología de frontera / ciclo de vida / capacidad (AP-011 .. AP-026)** —
  admisibilidad de estrato, invariantes de frontera, codificación en
  cable, autenticación, disciplina de pruebas deterministas, variantes de
  capacidad lineales / afines / relevantes, contratos de persistencia y
  límite temporal, ciclo de vida transitivo, deriva entre declaración y
  cuerpo, alineación fundamentación-contenido. Véase
  [antipatrones de ontología de frontera / ciclo de vida / capacidad](./anti-patterns/articulation.md).

- **Modal-temporal (AP-027 .. AP-032)** — inconsistencia temporal,
  fragilidad contrafactual, adjunto omitido, violación de propiedad
  universal, evolución fantasma, refactorización no equivalente bajo
  Yoneda. Véase
  [antipatrones modales-temporales](./anti-patterns/mtac.md) y el
  [conjunto completo de primitivas MTAC](../verification/msfs-coord.md).

- **Higiene de articulación CVE (AP-033 .. AP-040)** — operacionaliza
  los conceptos que soportan carga de la
  [arquitectura CVE](./cve/overview.md): uso de citas retractadas,
  hipótesis sin plan de maduración, interpretación en corpus maduro,
  suplantación de observador, auditoría sin límites, sustrato implícito,
  sobreextensión de anclaje, autorreferencia sin operador+punto fijo.
  Véase
  [banda de higiene de articulación CVE](./anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040).

Cada antipatrón publica:

1. **Un código RFC estable** (`ATS-V-AP-NNN`) — el código nunca cambia
   incluso cuando se reescribe la explicación en prosa.
2. **Un predicado de refinamiento** — la condición formal bajo la cual
   se dispara el patrón.
3. **Un ejemplo canónico** — el `Shape` sintético más pequeño que
   reproduce el defecto, usado como pin de regresión.
4. **Una receta de remediación** — la transformación concreta de código
   que resuelve el defecto.

El catálogo completo es enumerable mediante `verum audit --arch-discharges`
y, por tanto, forma parte de la interfaz externa del corpus, no de un
detalle privado del compilador.

## 5. La alineación con CVE: Constructivo / Verificable / Ejecutable {#5-the-cve-alignment-constructive-verifiable-executable}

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

## 6. Tres ejes ortogonales: Capability, Property, Context {#6-three-orthogonal-axes-capability-property-context}

Verum porta tres dimensiones independientes que habitualmente se
confunden. ATS-V hace que la ortogonalidad sea explícita y comprobable.

| Eje | Portador | Fase | Costo | Qué rastrea |
|-----|----------|------|-------|-------------|
| **Capability** | `@arch_module(requires: …, exposes: …)`, enum `Capability` | arquitectónica en tiempo de compilación | 0 ns | Qué se le *permite* hacer al cog |
| **Property** | `PropertySet` (Pure / IO / Async / Fallible / Mutates / …) | tiempo de compilación en tipos de función | 0 ns | Qué hace realmente el *cuerpo* de la función |
| **Context** | `using [Database, Logger, Clock]` | DI en tiempo de ejecución | búsqueda ~5–30 ns | Qué proveedores necesita la función *ahora* |

Los tres se componen libremente. Una función puede simultáneamente:

- Estar tipada por capacidad `[Capability.Network(Tcp, Outbound)]`
  (arquitectónicamente *puede* abrir conexiones TCP).
- Portar las propiedades `{Async, Fallible, IO}` (su cuerpo realiza
  efectivamente E/S asíncrona que puede fallar).
- Requerir contexto `using [Logger, MetricsSink]` (el tiempo de
  ejecución debe inyectar estos proveedores).

Una capacidad *sin* la propiedad correspondiente es un
[`AP-001 CapabilityEscalation`](./anti-patterns/classical.md#ap-001).
Una propiedad *sin* el contexto correspondiente es una función
subespecificada y el comprobador de tipos rechaza el punto de llamada.
Un contexto *sin* la capacidad correspondiente es candidato a
[`AP-005 FoundationDrift`](./anti-patterns/classical.md#ap-005) en la
frontera arquitectónica.

Para la exposición completa, véase
[Tres ejes ortogonales](./orthogonality.md).

## 7. La superficie para doble audiencia {#7-the-dual-audience-surface}

ATS-V tiene dos audiencias simultáneas, y cada artefacto que produce se
renderiza para ambas:

**Superficie del desarrollador** — concisa, ergonómica, opcional.

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
module my_app.checkout;
```

La anotación se lee en segundos. El compilador emite cero diagnósticos
cuando el cuerpo coincide; no se pide al desarrollador que repita
ninguna información ya inferible de las importaciones y exportaciones.

**Superficie del auditor** — exhaustiva, legible por máquina, obligatoria.

```bash
$ verum audit --arch-discharges     # 40 antipatrones × todos los cogs anotados
$ verum audit --counterfactual      # ¿qué cambia si eliminamos una primitiva?
$ verum audit --adjunctions         # Inline ⊣ Extract / Specialise ⊣ Generalise / …
$ verum audit --differential-kernel # dos núcleos independientes coinciden
$ verum audit --reflection-tower    # metasolidez indexada por ordinales
$ verum audit --bundle              # diagnósticos actuales de ejecución de puertas; sin afirmación agregada de prueba
```

El auditor ve códigos RFC estables, citas, dependencias transitivas del
grafo de pruebas e inventarios de axiomas del marco, nada de lo cual
tuvo que mantener manualmente el desarrollador. La misma fuente produce
ambas vistas.

La disposición detallada se encuentra en
[Superficie para doble audiencia](./dual-audience.md); las puertas de
auditoría están catalogadas en
[Protocolo de auditoría](./audit-protocol.md).

## 8. Más allá de las comprobaciones estáticas: razonamiento modal y contrafactual {#8-beyond-the-static-checks-modal-counterfactual-reasoning}

ATS-V no es únicamente un comprobador estático de formas. Incorpora dos
motores de razonamiento que operan sobre el grafo arquitectónico:

- **[Cálculo Arquitectónico Modal-Temporal (MTAC)](./mtac.md)** —
  primitivas para expresar *cuándo* se tomó una decisión arquitectónica,
  *quién* la observó y *bajo qué modalidad* se cumple. Seis operadores
  modales (□ / ◇ / before / after / counterfactually / intentionally) se
  componen con cinco roles canónicos de observador (`Architect`,
  `Auditor`, `Developer`, `Operator`, `Adversary`) para expresar
  obligaciones como «esta capacidad está disponible *únicamente* durante
  la fase de arranque, *únicamente* para el rol `Operator`».

- **[Motor de razonamiento contrafactual](./counterfactual.md)** — un
  evaluador no destructivo que responde preguntas de *¿qué pasaría si?*
  sobre el grafo arquitectónico. Eliminar una primitiva, cambiar una
  `Foundation`, promover un `[H]` a `[T]`: el motor informa qué
  invariantes se cumplen en ambos escenarios (`HoldsBoth` — estable),
  solo en la base (`HoldsBaseOnly` — regresión), solo en la variante
  (`HoldsVarOnly` — mejora) o en ninguno (`HoldsNeither` —
  fundamentalmente inestable). Un informe contrafactual es un artefacto
  de primera clase; porta una forma JSON con versión de esquema y es
  apto para almacenamiento a largo plazo en crónicas de auditoría.

- **[Analizador de adjunciones](./adjunctions.md)** — reconoce cuatro
  adjunciones canónicas en el grafo de diseño (Inline ⊣ Extract,
  Specialise ⊣ Generalise, Decompose ⊣ Compose, Strengthen ⊣ Weaken).
  Cada instancia viene acompañada de un manifiesto de
  preservación/ganancia que describe qué invariantes se conservan a lo
  largo de la transformación y qué obligaciones se levantan.

## 9. Autoaplicación: ATS-V se tipa a sí mismo {#9-self-application-ats-v-types-itself}

Conforme a la disciplina de *ausencia de conceptos ajenos*, ATS-V es en
sí mismo un cog de Verum: `core.architecture.types` declara su propia
anotación `@arch_module(...)`. Las definiciones de tipos para
`Capability`, `Boundary`, `Lifecycle`, `Shape`, etc. residen en archivos
`.vr` que el mismo comprobador de tipos valida. No existe una vía de
escape privilegiada. Si el sistema de tipos de ATS-V rechaza un `Shape`,
eso incluye los `Shape` pertenecientes a su propia implementación.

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
│   ├── overview.md                  · resumen de las ocho primitivas
│   ├── capability.md                · posibilidad de primera clase
│   ├── boundary.md                  · disciplina de tráfico tipado entre cogs
│   ├── composition.md               · álgebra de composición de cogs
│   ├── lifecycle.md                 · taxonomía CVE de 7 símbolos
│   ├── foundation.md                · perfil metateórico
│   ├── tier.md                      · ubicación de ejecución
│   ├── stratum.md                   · estrato de admisibilidad lógica
│   └── shape.md                     · portador agregado
│
├── cve/
│   ├── overview.md                  · el marco universal de corrección
│   ├── three-axes.md                · dimensiones C / V / E
│   ├── seven-configurations.md      · semántica de tabla de verdad
│   ├── seven-symbols.md             · taxonomía canónica de glifos
│   ├── seven-layers.md              · estratificación L0 .. L6
│   └── articulation-hygiene.md      · disciplina de autoaplicación CVE-L6
│
├── anti-patterns/
│   ├── overview.md                  · el catálogo de un vistazo
│   ├── classical.md                 · AP-001 .. AP-009
│   ├── articulation.md              · AP-010 .. AP-018
│   ├── coherence.md                 · AP-019 .. AP-026
│   └── mtac.md                      · AP-027 .. AP-032
│
├── orthogonality.md                 · Capability / Property / Context — tres ejes
├── mtac.md                          · cálculo arquitectónico modal-temporal
├── counterfactual.md                · motor de razonamiento contrafactual
├── adjunctions.md                   · adjunciones arquitectónicas canónicas
├── audit-protocol.md                · el flujo de trabajo de auditoría del corpus
├── dual-audience.md                 · superficie del desarrollador frente a superficie del auditor
├── self-application.md              · ATS-V anotado por ATS-V
├── operationalisation.md            · auxiliares de datos puros y pines de solidez
├── red-team.md                      · modelado adversarial de amenazas — diez vectores de ataque y sus cierres
└── cross-side-pin.md                · disciplina de alineación núcleo ↔ Verum
```

La biblioteca `core/architecture/` del lado de Verum cuenta con once
archivos cog que exponen la capa operacional de ATS-V: `types.vr`,
`capability_ontology.vr`, `anti_patterns.vr`, `mtac.vr`,
`counterfactual.vr`, `adjunction.vr`, `yoneda.vr`, `composition.vr`,
`corpus.vr`, `phase.vr` y `parse.vr`. Cada uno incluye sus tipos,
funciones auxiliares y puentes axiomáticos `@kernel_discharge(...)` hacia
su contraparte del lado del núcleo en `crates/verum_kernel/src/arch*.rs`.
Véase [operationalisation](./operationalisation.md) para el catálogo
completo y [cross-side-pin](./cross-side-pin.md) para la garantía de
alineación que mantiene ambos lados sincronizados.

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
  [Lenguaje → Sistema de tipos](/es/docs/architecture-types).
- La **escalera de verificación** — nueve estrategias semánticas desde
  `runtime` hasta `certified`, con generadores de obligaciones de prueba
  por estrategia. Documentada en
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
