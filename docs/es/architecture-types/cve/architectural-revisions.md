---
sidebar_position: 7
title: "CVE — crónica de revisiones arquitectónicas"
description: "La crónica de autoaplicación de la §20.4 — cómo evoluciona la especificación de arquitectura CVE bajo crítica, cómo se registran los defectos y cómo aterrizan las revisiones en L4 o L2 según su alcance."
slug: "/es/docs/architecture-types/cve/architectural-revisions"
locale: "es"
canonicalId: "architecture-types/cve/architectural-revisions"
canonicalSha256: "8ee9a5f4f29d49f0"
---

# CVE — crónica de revisiones arquitectónicas {#cve-architectural-revisions-chronicle}

## Autoaplicación CVE del documento {#document-cve-declarations}

Esta página es autoaplicativa en L4 por construcción: documenta
el procedimiento mediante el cual evoluciona la ley arquitectónica
CVE-L4, y el procedimiento opera sobre este mismo documento.

```verum
ShapeDeclarations {
    purpose: Some(Purpose {
        role: "L4 chronicle of architectural revisions — record format + first/second entries + open invariants",
        k_min: CveThresholdK.FullWitness,        // cada registro de defecto lleva el esquema de la §3
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Some(SelfReferenceWitness {
        operator:       "verum_kernel::arch::ArchitecturalDefect application",
        fixed_point:    "the CVE-L4 architectural law surviving repeated chronicle entries",
        fixpoint_class: fixpoint_class_custom_fixpoint(
            "CVE §20 self-application — the law's stable core under the revision operator"
        ),
    }),
}
```

`Lifecycle`: `[T]` Teorema (la propia §1 de la crónica demuestra
el cierre CVE del artefacto de crónica — véase la §1 más abajo).
La declaración `self_reference` es distinta de `None` porque este
documento **es** el punto fijo del operador bajo sí mismo.

Una ley arquitectónica CVE-L4 sin un mecanismo explícito de
revisión se convierte en dogma al ritmo en que evoluciona su
sistema de conocimiento anfitrión. Para evitar la osificación, la
arquitectura CVE incorpora un **procedimiento explícito de
revisión** en CVE-L4, simétrico a la crónica de auditoría en CVE-L5
(según [siete capas](./seven-layers.md)), pero operando sobre la
propia ley arquitectónica.
Los defectos se registran contra la arquitectura, se clasifican
por tipo y se resuelven en el estrato apropiado:

- **Revisión L4** — modificar la propia ley arquitectónica
  (reescribir una sección, añadir una primitiva aclaratoria,
  reformular los ejes).
- **Refinamiento L2** — refinar la capa metodológica de aplicación
  sin tocar la ley arquitectónica (añadir una comprobación de
  antipatrón, una descarga del núcleo, un anclaje entre lados o
  refinar criterios específicos de dominio para un eje).

Esta página documenta la estructura de la crónica, el registro
`ArchitecturalDefect` del lado de Verum que la operacionaliza, la
autoaplicación en la primera revisión (siete defectos de la
arquitectura previa, todos resueltos en L4 — véase la §4 más
abajo) y la segunda revisión (operacionalización de la higiene de
articulación de la §16 como una propiedad declarada tipada, cerrando
el [invariante abierto 4](#open-invariant-4) — véase la §7 más
abajo).

## 1. La crónica como artefacto cerrado bajo CVE {#1-the-chronicle-as-a-cve-closed-artefact}

La crónica de revisiones arquitectónicas está sujeta a su vez al
cierre CVE:

- **K (Constructivo)** — el formato del registro está
  completamente especificado (véase la §3 más abajo) y reflejado en
  el registro `ArchitecturalDefect` del lado de Verum.
- **V (Verificable)** — cada revisión registrada se valida frente a
  tres criterios portantes de la autoauditoría de la ley
  arquitectónica:
  1. **Productividad.** ¿Produce la aplicación del principio
     artefactos que superan la auditoría CVE? Si los corpus
     construidos según CVE entregan sistemáticamente artefactos
     maduros `[T]`, el principio demuestra productividad. Si los
     sistemas que juran fidelidad a CVE se llenan de infractores
     `[I]`, el principio no se está aplicando realmente o está mal
     especificado.
  2. **Antifragilidad bajo crítica.** Una serie de auditorías
     independientes e intentos de refutación, registrados en esta
     crónica, debe dejar la arquitectura intacta o refinada sin
     destrucción del núcleo portante. Si cada crítica destruye una
     parte sustancial, el principio es inestable.
  3. **Minimalidad de estratificación.** Siete capas y tres ejes
     deben proporcionar una separación limpia de los artefactos
     sin fugas entre capas. Si los defectos no logran localizarse
     sistemáticamente en una sola capa, el principio arrastra
     categorías redundantes o faltantes.
- **E (Ejecutable)** — el procedimiento de resolución es ejecutable
  mediante el despacho metametodológico L3: los defectos
  clasificados como revisión L4 modifican la ley arquitectónica;
  los defectos clasificados como refinamiento L2 modifican la capa
  metodológica sin tocar L4. La
  [nómina `AntiPatternCode`](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  del lado de Verum (`core/architecture/anti_patterns.vr:133`) + el
  [registro `ArchitecturalDefect`](#defect-record)
  (`core/architecture/types.vr:836`) hacen el procedimiento tratable
  por máquina.

Esto cierra la recursión de la ley arquitectónica: su evolución
está gobernada por sí misma, sin apelar a una autoridad externa.

La verificación de la ley arquitectónica pertenece a un estrato
distinto del de la verificación de teoremas a nivel de objeto. Las
afirmaciones a nivel de objeto (teoremas, programas, estatutos)
están sujetas a un cierre CVE⁺ completo. Las leyes arquitectónicas
— las leyes **con respecto a las cuales** se mide el cierre de
otros artefactos — están sujetas a **verificación operacional**, no
a verificación formal: los criterios 1–3 anteriores. Esto no es una
exención ni una escapatoria; es una **autolocalización** correcta
de la arquitectura en su propia capa (L4). Dentro de L4 aplican
criterios de madurez distintos: productividad operacional,
invariancia respecto a herramientas y capacidad de generar sistemas
maduros. La arquitectura CVE cumple estos criterios.

Tal verificación operacional es típica de las leyes
arquitectónicas (por ejemplo, ISO/IEC/IEEE 15288 se verifica
mediante la práctica industrial, no mediante un teorema). Una
formalización futura de CVE como teorema L0 en una metacategoría
suficientemente rica es posible (un enunciado de teoría de
categorías sobre morfismos entre categorías de artefactos de
conocimiento). Tal formalización elevaría CVE de L4 a L0 en un
sistema más rico sin revocar su papel L4 en el sistema original. Es
el patrón habitual: las metaafirmaciones de un sistema se
convierten en objetos en un sistema más rico.

## 2. Clasificación de tipos de defecto {#defect-kinds}

Cada defecto registrado porta uno de cuatro tipos canónicos:

| Tipo | Variante | Semántica |
|------|----------|-----------|
| **Falso rechazo** | `DefectKind::FalseRejection` | El principio rechaza sistemáticamente artefactos que la práctica ha demostrado maduros y duraderos. Evidencia de que los predicados del principio son excesivamente estrictos. |
| **Falsa aceptación** | `DefectKind::FalseAcceptance` | El principio admite sistemáticamente en estado maduro artefactos que posteriormente demostraron ser inestables. Evidencia de que los predicados del principio son insuficientemente estrictos. |
| **Fuga entre capas** | `DefectKind::InterLayerLeak` | Un defecto no localizable en una única capa de la estratificación de siete capas — evidencia de que la estratificación actual es demasiado gruesa, demasiado fina o está mal particionada. |
| **Otro** | `DefectKind::OtherDefect(reason)` | Defectos fuera de los tres tipos canónicos; porta una descripción de texto libre para triaje. |

El tipo determina la ruta de resolución. Los defectos de falso
rechazo y falsa aceptación suelen resolverse en L4 (el predicado es
erróneo); los defectos de fuga entre capas suelen resolverse en L2
(la lectura de los límites de capa por parte de la capa
metodológica es errónea), pero pueden escalar a L4 si la propia
estratificación requiere revisión.

## 3. El registro `ArchitecturalDefect` {#defect-record}

```verum
type ArchitecturalDefect is {
    short_name: Text,            // identificador breve
    arch_version: Text,          // versión de la arquitectura contra la que se presenta
    submitted_on: Text,          // fecha absoluta (formato ISO)
    submitter: Text,             // identificador del remitente
    kind: DefectKind,            // FalseRejection | FalseAcceptance |
                                 // InterLayerLeak | OtherDefect(Text)
    witness_artefact: Text,      // puntero a un artefacto concreto que
                                 // demuestra el defecto
    application_context: Text,   // dominio y tarea en los que se manifestó
                                 // el defecto
    observed_result: Text,       // qué ocurrió
    expected_result: Text,       // qué habría sido correcto
    proposed_resolution: Resolution, // L4Revision | L2Refinement |
                                     // OtherResolution(Text)
};
```

El espejo en el lado de Rust es
`verum_kernel::arch::ArchitecturalDefect`, anclado por la prueba
entre lados `pin_architectural_defect_format`.

## 4. La primera entrada de la crónica — autoaplicación {#first-entry}

El propio procedimiento de revisión de la arquitectura se aplicó
por primera vez a la arquitectura misma. Se registraron siete
defectos contra la revisión anterior (v0.3) y se resolvieron
mediante esta crónica, produciendo la v0.4. El primer defecto se
presenta en formato completo de registro para ilustrar la
disciplina; los seis restantes se presentan en forma abreviada
(todos los campos completos del registro según la §3 anterior son
recuperables a partir de la narrativa abreviada en cada caso).

### Defecto 1 — Difuminación semántica en el eje E {#defect-1-semantic-blur-on-the-e-axis}

**Registro (CVE-L4).**

| Campo | Valor |
|-------|-------|
| **Nombre breve** | Difuminación semántica en el eje E |
| **Versión de arquitectura** | v0.3 |
| **Tipo** | `OtherDefect("conflation across three senses of executability")` |
| **Artefacto testigo** | §2.3 de la revisión anterior; la expresión escueta «representación funcional» sin desambiguar los sentidos |
| **Contexto de aplicación** | Auditoría CVE de programas con historial de ejecución pero sin preparación estructural actual para redespliegue |
| **Resultado observado** | El artefacto obtenía el estado «cerrado en E» en virtud de una ejecución pasada, mientras que en su forma actual no era desplegable — el eje E formal no reflejaba el estado operacional real |
| **Resultado esperado** | El eje E exige **preparación estructural para el despliegue**, distinta del hecho de la ejecución presente y de la crónica del uso pasado |
| **Resolución propuesta** | `L4Revision` — introducir desambiguación explícita en tres sentidos y fijar `StructuralReadiness` como lectura canónica de E |
| **Resolución aterrizada** | Nueva sección que desambigua `StructuralReadiness` / `CurrentExecution` / `PostFactumChronicle`; propagación por el enunciado del principio, la regla de decisión, el formato de registro de auditoría y el resultado principal; nuevo tipo `ExecutabilitySense` en ambos lados; el anclaje de solidez `executability_sense_canonical_unique` exige la única lectura canónica; garantiza que los tres sentidos no puedan confundirse silenciosamente en tiempo de auditoría |

**Operacionalización (CVE-L0).**

- enumerado [`ExecutabilitySense`](./three-axes.md#three-senses) con
  tres variantes — `core/architecture/types.vr:532`;
- anclaje de solidez `executability_sense_canonical_unique` —
  `core/architecture/types.vr:1364`;
- campo `ShapeDeclarations.e_sense: Maybe<ExecutabilitySense>` —
  `core/architecture/types.vr:945`;
- el formato de registro de auditoría porta `e_sense` explícitamente.

### Defecto 2 — Falta de terminación de auditoría {#defect-2-audit-termination-missing}

**Registro (CVE-L4).**

**Tipo.** `OtherDefect("no halting criterion for the audit procedure")`
— un elemento operacional faltante.

**Testigo.** La regla de decisión de la §3.3 de la revisión
anterior fijaba las acciones a tomar ante un artefacto defectuoso
(reponer, degradar, eliminar), pero ningún criterio para cerrar el
propio procedimiento de auditoría.

**Observado.** La auditoría CVE derivaba hacia un pulido perpetuo
sin punto de parada — el antipatrón *auditoría sin límite*.

**Resolución.** `L4Revision` — introducir un
[criterio explícito de terminación de auditoría mediante propósito declarado](./overview.md#purpose-disclosure):
la auditoría cierra cuando la configuración del artefacto cumple
los umbrales declarados en su `Purpose`. El formato de registro de
auditoría incorporó los campos `Purpose` y `audit_complete?`; la
regla de decisión aclara que ninguna de las tres acciones aplica
cuando el propósito se satisface (la
[cuarta resolución](./seven-configurations.md#deciding-rule):
preservación sin cambios).

**Operacionalización (CVE-L0).**

- nuevos tipos
  `Purpose` (`core/architecture/types.vr:768`),
  `CveThresholdK` (`types.vr:698`),
  `CveThresholdV` (`types.vr:712`),
  `CveThresholdE` (`types.vr:727`)
  en ambos lados;
- campo `ShapeDeclarations.purpose: Maybe<Purpose>` —
  `core/architecture/types.vr:945`;
- [`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037)
  se dispara sobre un cog `[T]` en modo estricto sin propósito
  declarado — predicado `check_boundless_audit`;
- la función de terminación del despachador de auditoría consulta
  los umbrales declarados antes de emitir un `verdict`.

### Defecto 3 — Universalismo cognitivo-metodológico implícito {#defect-3-implicit-cognitive-methodological-universalism}

**Registro (CVE-L4).**

**Tipo.** `FalseRejection` — el principio rechazaba
sistemáticamente artefactos maduros en zonas más allá de la
articulabilidad analítica (la experiencia viva de un maestro, el
estilo idiosincrásico, las prácticas holístico-relacionales).

**Testigo.** La §1 de la revisión anterior no declaraba su propio
sustrato; se presentaba como el aparato universal-neutral sin zona
acotada.

**Observado.** Los artefactos en zonas de maestría no articulables
eran clasificados formalmente como infractores `[I]`, a pesar de
ser maduros en su propio sustrato (un modo de juicio de madurez
distinto del analítico-descomposicional de CVE).

**Resolución.** `L4Revision` — declarar explícitamente el
[sustrato analítico-descomposicional](./overview.md#substrate-disclosure);
afirmar la coigualdad de sustratos alternativos; acotar la zona CVE
al *contorno articulable* de cada artefacto; explicitar el límite
entre [zona CVE y fuera de la zona CVE](./overview.md#cve-zone).

**Operacionalización (CVE-L0).**

- nuevo tipo `CognitiveSubstrate` con cuatro variantes
  (`AnalyticDecompositional`, `HolisticRelational`,
  `ActionCentric`, `TraditionTransmitting`) —
  `core/architecture/types.vr:589`;
- campo `ShapeDeclarations.substrate: Maybe<CognitiveSubstrate>` —
  `core/architecture/types.vr:945`;
- [`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
  se dispara sobre un cog `[T]` en modo estricto sin sustrato
  declarado — predicado `check_implicit_substrate`.

### Defecto 4 — Sobreextrapolación de Curry-Howard-Lawvere {#defect-4-curry-howard-lawvere-over-extrapolation}

**Registro (CVE-L4).**

**Tipo.** `OtherDefect("the eponymous formal anchoring extrapolated beyond its current state of development")`.

**Testigo.** La §4 de la revisión anterior se titulaba «Base formal»
(no «anclaje»); implicaba que CHL es el anclaje universal de CVE en
lugar del más desarrollado entre varios anclajes paralelos.

**Observado.** Dominios sin formalización CHL (teoría de control,
protocolos distribuidos, diseño institucional) heredaban
silenciosamente una semántica CHL que no satisfacían; sus anclajes
específicos de dominio permanecían sin reconocimiento.

**Resolución.** `L4Revision` — renombrar la §4 a «Anclaje formal»;
añadir la §4.5 con anclajes paralelos de dominio (teoría de
autómatas, teoría de control, protocolos distribuidos, sistemas
funcionales, diseño institucional); distinguir el *CVE metodológico*
(antes del anclaje formal) del *CVE formal-anclado* (después).

**Operacionalización (CVE-L0).**

- nuevo tipo `FormalAnchoring` con siete variantes en ambos lados —
  `core/architecture/types.vr:652`;
- campo `ShapeDeclarations.anchoring: Maybe<FormalAnchoring>` —
  `core/architecture/types.vr:945`;
- [`AP-039 AnchoringOverextension`](../anti-patterns/articulation.md#ap-039)
  se dispara sobre un cog `[T]` en modo estricto bajo un fundamento
  no CHL sin anclaje declarado — predicado
  `check_anchoring_overextension`.

### Defecto 5 — Linaje culturalmente particular {#defect-5-culturally-particular-lineage}

**Registro (CVE-L4).**

**Tipo.** `FalseRejection` — omisión de cita de tradiciones
paralelas maduras de trabajo estricto del conocimiento.

**Testigo.** La §19 de la revisión anterior enumeraba cinco líneas
fundacionales occidentales sin declarar su localización cultural.

**Observado.** Tradiciones paralelas (Nyāya indio clásico,
kalām/uṣūl al-fiqh islámico medieval, codificación china del
derecho, análisis conceptual budista mediante Mādhyamika /
Dignāga–Dharmakīrti, silogística helenística) quedaban
silenciosamente omitidas del linaje como si estuvieran ausentes o
fueran menores.

**Resolución.** `L4Revision` — fijar la elección como constatación de
*preparación formal actual* (la línea matemático-ingenieril
occidental en la que CHL ha cristalizado), no como preferencia;
registrar [tradiciones paralelas](./overview.md#lineage-boundary)
como dirección abierta de investigación; **no** afirmar unicidad
occidental; dar la bienvenida a anclajes paralelos conforme madure
su formalización.

**Operacionalización (CVE-L0).**

- la [sección de límite de linaje](./overview.md#lineage-boundary)
  documenta la elección y las direcciones abiertas;
- la variante `FormalAnchoring::CustomAnchoring(name)`
  (`core/architecture/types.vr:652`) admite anclajes registrados por
  el usuario desde cualquier tradición.

### Defecto 6 — Dogma de estratificación {#defect-6-stratification-dogma}

**Registro (CVE-L4).**

**Tipo.** `OtherDefect("operational choice presented as necessity")`.

**Testigo.** La §6 de la revisión anterior denominaba a las siete
capas «el conjunto mínimo», sugiriendo que esta es la única
estratificación correcta.

**Observado.** Estratificaciones más gruesas o más finas se
rechazaban sin examen; revisar el número de capas no se
consideraba admisible.

**Resolución.** `L4Revision` — reformular las siete capas como un
**conjunto de trabajo** con posibilidad explícita de revisión
mediante esta misma crónica cuando observaciones sistemáticas
muestren fugas entre capas o duplicación de herramientas.
Explicitar que la elección es operacional, no dogmática.

**Operacionalización (CVE-L0).**

- la [introducción a las siete capas](./seven-layers.md) plantea la
  estratificación como un conjunto de trabajo;
- la crónica es el mecanismo canónico para revisar el número de
  capas cuando esté justificado.

### Defecto 7 — Sobreinversión predictiva en la especificación de prácticas futuras {#defect-7-predictive-over-investment-in-future-practices-specification}

**Registro (CVE-L4).**

**Tipo.** `OtherDefect("scenario-bound validity claim — methodological L3 specification confused with prediction of future practices")`.

**Testigo.** La §21 de la revisión anterior empleaba el modo
indicativo («la AGI X requerirá cierre CVE Y»), lo que vinculaba la
validez de CVE a la realización de escenarios específicos.

**Observado.** La discusión de prácticas futuras se leía como
predicción; si un escenario no llegaba a materializarse, la
aplicabilidad de CVE parecía quedar socavada.

**Resolución.** `L4Revision` — reformular la §21 en **modo
condicional**: «si surge el dominio X, su cierre CVE requiere Y».
La especificación se mantiene como enunciado metodológico L3 sobre
lo que *sería requerido* para una disciplina aún inexistente, no como
predicción de que la disciplina vaya a existir.

**Operacionalización (CVE-L0).** Ninguna a nivel del sistema de
tipos — la disciplina de modo condicional es una convención de
redacción para la especificación, no un predicado comprobable sobre
código de usuario. Seguida como
[invariante abierto 6](#finding-r6) en la §7 más abajo.

### Veredicto resumido de la primera revisión {#summary-verdict-of-the-first-revision}

Los siete defectos se resolvieron en **L4 (revisión
arquitectónica)** — concernían a la propia ley arquitectónica, no a
la metodología de su aplicación en ningún dominio particular. El
**núcleo portante** — el cierre triple K/V/E, la estratificación en
siete capas, el protocolo de auditoría, la taxonomía de estados —
se preservó sin cambios. La revisión **expandió la autoconciencia
explícita** del documento:

- sustrato cognitivo propio (analítico-descomposicional);
- límite del anclaje formal (CHL epónimo, anclajes paralelos
  reconocidos);
- localización cultural del linaje (línea matemático-ingenieril
  occidental como constatación, no preferencia);
- operacionalidad de la estratificación (siete capas como conjunto
  de trabajo);
- criterio de terminación de auditoría (propósito declarado);
- estatus de modo condicional de las especificaciones
  anticipatorias.

El núcleo no fue reensamblado. Esta es la **primera demostración
pública** de la crónica de revisiones arquitectónicas en
funcionamiento sobre el propio material de la arquitectura — la
transición de la autoaplicación L4 como descripción a la
autoaplicación L4 como acción observable.

La operacionalización en el lado de Verum de las correcciones a
estos siete defectos aterrizó en dos capas:

- **Capa del sistema de tipos** — nuevos tipos en
  `core/architecture/types.vr`:
  `ExecutabilitySense` (`types.vr:532`),
  `CognitiveSubstrate` (`types.vr:589`),
  `FormalAnchoring` (`types.vr:652`),
  `Purpose` (`types.vr:768`),
  `ArchitecturalDefect` (`types.vr:836`),
  `DefectKind` (`types.vr:795`),
  `Resolution` (`types.vr:805`).
- **Capa de antipatrones** — entradas 037, 038 y 039 de la nómina
  canónica de AP para la declaración de propósito, sustrato y
  anclaje (AP-033..AP-036 ya existían para la higiene de citas /
  hipótesis / interpretación / suplantación de observador). AP-040 se
  añadió en la **segunda** entrada de la crónica — véase la §7 más
  abajo.

## 5. Cómo se registra un nuevo defecto {#5-how-a-new-defect-gets-registered}

El procedimiento refleja la §20.4 de la especificación:

1. **Observar.** Un revisor o investigador externo demuestra un caso
   en el que el principio de la arquitectura (a) rechaza
   sistemáticamente un artefacto que la práctica ha demostrado
   maduro, (b) admite en estado maduro un artefacto que
   posteriormente demostró ser inestable, o (c) genera una fuga
   entre capas no resuelta por la estratificación actual.
2. **Documentar.** Rellenar el registro `ArchitecturalDefect` con el
   artefacto testigo, el contexto de aplicación y los resultados
   observado y esperado.
3. **Clasificar en triaje.** La revisión metametodológica L3
   clasifica el defecto: ¿reside en la propia ley arquitectónica
   (requiere revisión L4) o en la metodología de su aplicación (basta
   refinamiento L2)? El campo `proposed_resolution` captura el
   veredicto.
4. **Resolver.** Las revisiones L4 aterrizan en una nueva versión
   pública del documento de arquitectura. Los refinamientos L2
   aterrizan en la capa metodológica (la documentación
   `architecture-types/*.md` de este sitio, los predicados
   `check_*` de `verum_kernel`, etc.) sin tocar el texto de la
   especificación.
5. **Anclar.** Cada resolución queda anclada mediante una prueba de
   anclaje entre lados (núcleo ↔ Verum) que impide la deriva
   silenciosa entre el texto de la arquitectura y la implementación
   operacional.

## 6. Autoaplicación — la crónica de la crónica {#6-self-application-the-chronicle-s-chronicle}

La crónica de revisiones arquitectónicas es a su vez un artefacto
arquitectónico sujeto a evolución. La prueba entre lados
[`pin_architectural_defect_format`](../cross-side-pin.md)
verifica que el formato canónico permanezca estable entre
versiones; el formato en sí es revisable en L4, pero solo mediante
una entrada documentada de la crónica.

Esto cierra la recursión: el mecanismo de evolución de la
arquitectura evoluciona a través de sí mismo, con un procedimiento
documentado y sin autoridad externa. La propiedad emergente es la
**antifragilidad bajo crítica** — cada auditoría publicada, cada
análisis de ataque adversarial y cada revisión externa se
retroalimenta en la crónica y fortalece la arquitectura en lugar de
desplazarla.

## 7. Invariantes abiertos y limitaciones reconocidas {#7-open-invariants}

El procedimiento de revisión arquitectónica opera sobre un conjunto
no vacío de **invariantes abiertos** — limitaciones explícitas de
la formulación actual, registradas para su resolución futura. Cada
invariante surgió durante la revisión L4 que aterrizó las siete
correcciones de los Defectos 1–7 (§4 anterior); cada uno es
candidato a futuras revisiones pero se considera aceptable en la
formulación actual, con resolución explícita.

### Invariante abierto 1 — Redacción del eje V de `[P]` Postulado {#open-invariant-1}

La §3.5 de la especificación describe `[P]` como «C aceptado, V
ausente, E aceptado», pero la lectura operacional (reflejada en
nuestro `Lifecycle::Postulate(citation)` y presentada en
[seven-symbols.md](./seven-symbols.md#3-4-p-postulate-accepted-via-citation))
trata el eje V como **delegado a una base confiable externa**, no
ausente. Ambas lecturas coinciden operacionalmente — la cita ES el
V externo — pero el texto de la especificación dice «ausente»
mientras la implementación dice «externo». **Resolución:** la
documentación del sitio web usa «V externo» de manera coherente;
una futura revisión de la especificación PUEDE aclarar la redacción.
No se ha registrado defecto; la semántica operacional es inequívoca.

### Invariante abierto 2 — Eje E de Definición «trivialmente ejecutable» {#open-invariant-2}

La §3.5 de la especificación describe `[D]` como «E есть»; nuestro
`seven-symbols.md` lo expresa como «E.trivial — las definiciones se
reducen a sí mismas». Ambos son equivalentes: el testigo E de una
definición es el propio tipo en el sentido de funtor de conjuntos.
**Resolución:** coherente entre especificación e implementación; sin
defecto.

### Invariante abierto 3 — Redacción de alcance universal frente a zona acotada por sustrato {#open-invariant-3}

La §22 de la especificación declara a CVE «la ley arquitectónica
universal de la ingeniería del conocimiento»; la §1.5 de la
especificación acota la zona CVE al sustrato
analítico-descomposicional. **Resolución:** «universal» en la §22 de
la especificación se lee como «aplicable a todo artefacto que admita
articulación explícita»; la maestría no articulable queda fuera de
la zona CVE por construcción. El límite se operacionaliza mediante
[`AP-038 ImplicitSubstrate`](../anti-patterns/articulation.md#ap-038)
y se divulga mediante la
[declaración de sustrato](./overview.md#substrate-disclosure). Sin
defecto; el acotamiento es explícito.

### Invariante abierto 4 — Disciplina de autorreferencia de higiene de articulación (CERRADO en v0.4) {#open-invariant-4}

**Estado original (v0.3):** La §16 de la especificación formaliza
«nunca auto-X, siempre operador + punto fijo» como protocolo
metodológico L2. El catálogo canónico de antipatrones tenía
[`AP-006 RegisterMixing`](../anti-patterns/classical.md#ap-006)
(colisiones de registro) y
[`AP-036 ObserverImpersonation`](../anti-patterns/articulation.md#ap-036)
(discordancias de rol/registro), ambos capturando infracciones
operacionales del principio de la §16, pero ningún AP se disparaba
específicamente ante «auto-X sin operador + punto fijo». El defecto
se aplazó con la justificación de que la §16 vive en L2 (protocolo
metodológico) y los dos AP existentes cubren las manifestaciones
operacionales.

**Resolución (v0.4).** El invariante abierto 4 se cierra
introduciendo dos nuevos tipos de primera clase y un nuevo
antipatrón:

1. **`FixpointClass`** — clasificador de propiedad universal de un
   teorema de punto fijo, el registro
   $(\mathrm{category}, \mathrm{endomorphism\_class}, \mathrm{theorem})$
   con tres enumerados componentes (`FixpointCategory`,
   `EndomorphismClass`, `FixpointTheorem`) y cuatro constructores
   inteligentes (`fixpoint_class_banach`, `fixpoint_class_tarski`,
   `fixpoint_class_adamek`, `fixpoint_class_custom_fixpoint`). Véase
   [articulation-hygiene §8.1.fixpoint-class-universal](./articulation-hygiene.md#fixpoint-class-universal).
2. **`SelfReferenceWitness`** — registro `{operator, fixed_point,
   fixpoint_class}` que empaqueta el par operador + punto fijo como
   propiedad declarada de primera clase.
3. **`ShapeDeclarations.self_reference: Maybe<SelfReferenceWitness>`**
   — empaqueta el testigo junto con `purpose` / `substrate` /
   `anchoring` / `e_sense`.
4. **AP-040 `SelfReferenceWithoutOperator`** — se dispara cuando la
   `Shape` del cog exhibe un patrón auto-X (referencia propia en
   `composes_with`, capacidad dirigida a la propia ruta del cog,
   etiqueta personalizada que se menciona a sí misma) pero
   `declarations.self_reference` es `None`.
5. **`@kernel_discharge("kernel_arch_self_reference_check")`** —
   puente de descarga del núcleo en
   `core/architecture/anti_patterns.vr`.

El cierre operacionaliza la §16 como L4 (ley arquitectónica) en
lugar de solo L2: la autorreferencia legítima es una **propiedad
declarada tipada**, no solo un protocolo metodológico; la mera
afirmación auto-X se rechaza en tiempo de despliegue, no solo se
señala por disciplina de revisión. Véase:

- [entrada `AP-040`](../anti-patterns/articulation.md#ap-040) para
  el predicado, el alcance de detección y la receta de remediación.
- [Higiene de articulación §8](./articulation-hygiene.md#self-reference-spec)
  para la disciplina de operador + punto fijo y ejemplos
  desarrollados.
- Lado del núcleo: `verum_kernel::arch::{FixpointClass,
  SelfReferenceWitness}` y
  `verum_kernel::arch_anti_pattern::check_self_reference_without_operator`.
- Anclaje entre lados: `pin_fixpoint_class_four_canonical` y
  `pin_self_reference_witness_format`.

La promoción de la §16 de «aplazada en L2» a «primera clase en L4»
queda registrada como la **segunda** entrada de la crónica de
revisiones arquitectónicas (tras aterrizar los siete defectos de la
§20.5 de v0.3 → v0.4 en la entrada previa de la crónica).

### Invariante abierto 5 — Regenerabilidad L5 sin predicado explícito {#open-invariant-5}

La §6.6 de la especificación enumera la «regenerabilidad» (corpus
restaurable a partir de primitivas + reglas de inferencia) como
propiedad L5 portante. Nuestra puerta de auditoría `--bundle` agrega
veredictos por cog, pero no predica sobre la **regenerabilidad del
corpus completo**. **Resolución:** aplazada. La regenerabilidad es
actualmente una aspiración documental en la biblioteca estándar
canónica de Verum; convertirla en un predicado requiere especificar
sin ambigüedad el conjunto de primitivas + las reglas de
inferencia. Registrado como
`ArchitecturalDefect { kind: OtherDefect("regenerability predicate not yet operational"), proposed_resolution: L2Refinement }`
para el próximo ciclo de revisión.

### Invariante abierto 6 — Convención de escenarios en modo condicional {#finding-r6}

La §21 de la especificación se reescribió en modo condicional según
el defecto 7 de la §20.5 («si surge el dominio X, su cierre CVE
requiere Y»). Nuestra implementación no exige este registro en la
documentación del lado del usuario; un desarrollador que escriba en
prosa «la AGI X requerirá cierre CVE Y» infringe la regla de modo
condicional pero no dispara ningún AP. **Resolución:** deliberada. La
disciplina de modo condicional de la §21 es una convención de
redacción para la propia especificación, no un predicado
arquitectónico sobre código de usuario. Operacionalizarla requeriría
análisis de lenguaje natural, que el pipeline de auditoría no
proporciona.

Estos seis hallazgos, tomados en conjunto, forman la **superficie
de invariantes abiertos** de la arquitectura posterior a la
revisión. La arquitectura es sólida para su propósito declarado; los
hallazgos documentan el trabajo residual que futuras revisiones
pueden absorber. Esta es la disciplina de la **antifragilidad bajo
crítica**: cada auditoría, cada análisis de ataque adversarial y
cada revisión externa alimenta la crónica y fortalece la
arquitectura en lugar de desplazarla. Un sistema de conocimiento
maduro mantiene una crónica de ataques y respuestas (códigos
versionados en corpus jurídicos, estudios de replicación en ciencia,
análisis post-mortem en ingeniería de software, registros de
regresión conductual en modelos entrenados) — uniformemente una
instancia del mismo principio: **fijar la historia de los ataques
al artefacto y las respuestas a ellos**.

## 8. Referencias cruzadas {#8-cross-references}

Marcadores de relación según la convención introducida en
[three-axes §5](./three-axes.md#5-cross-references):

- *marco:* [Resumen de CVE](./overview.md) — ley arquitectónica
  universal CVE (esta página recoge la crónica de su evolución).
- *refinamiento:*
  [Higiene de articulación](./articulation-hygiene.md) — disciplina
  L6 de prohibición de registros que operacionaliza la banda CVE-AH.
- *operacionalización:*
  [Catálogo de antipatrones — banda de higiene de articulación CVE](../anti-patterns/articulation.md#cve-articulation-hygiene-band-ap-033--ap-040)
  — ocho antipatrones concretos que implementan las primitivas
  portantes de la arquitectura (higiene de citas, maduración de
  hipótesis, interpretación en corpus maduro, suplantación de
  observador, auditoría sin límite, sustrato implícito,
  sobreextensión de anclaje, autorreferencia sin operador + punto
  fijo).
- *operacionalización:*
  [Modelado adversarial de amenazas — AT-6..AT-10](../red-team.md#attack-vector-at-6-retracted-citation-laundering)
  — cierres de vectores de ataque contra las primitivas CVE-AH.
- *anclaje:* [Disciplina de anclaje entre lados](../cross-side-pin.md)
  — invariante que mantiene alineados la especificación, la
  superficie de Verum y la implementación del núcleo.
