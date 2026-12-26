---
sidebar_position: 2
title: "CVE — tres ejes (C / V / E)"
description: "Constructivo / Verificable / Ejecutable: las tres dimensiones independientes cuyas combinaciones producen la taxonomía de siete símbolos de CVE."
slug: "/es/docs/architecture-types/cve/three-axes"
locale: "es"
canonicalId: "architecture-types/cve/three-axes"
canonicalSha256: "511a058c73c26184"
---

# CVE — tres ejes (C / V / E) {#cve-three-axes-c-v-e}

## Autoaplicación CVE del documento {#document-cve-declarations}

```verum
ShapeDeclarations {
    purpose: Maybe.Some(Purpose {
        role: "axis-by-axis specification of C, V, E with independence demonstration",
        k_min: CveThresholdK.FullWitness,
        v_min: CveThresholdV.NamedCertification,
        e_min: CveThresholdE.StructurallyReady,
    }),
    substrate: Maybe.Some(CognitiveSubstrate.AnalyticDecompositional),
    anchoring: Maybe.Some(FormalAnchoring.CurryHowardLawvere),
    e_sense:   Maybe.Some(ExecutabilitySense.StructuralReadiness),
    self_reference: Maybe.None,
}
```

`Lifecycle`: `[D]` Definición (define los tres ejes; no es un teorema
por demostrar). La demostración de independencia en §4 es `[T]`
Teorema (existe un testigo para cada celda de la tabla de verdad).

El marco Constructivo / Verificable / Ejecutable se sostiene o cae
según la **independencia** de sus tres ejes. Si cualquiera de los ejes
fuera derivable de otro, el marco colapsaría en una cuadrícula
bidimensional; los siete estados canónicos colapsarían
correspondientemente en cuatro. La independencia, por lo tanto, no es
estética: es la propiedad estructural que hace que el marco soporte
carga.

Esta página documenta cada eje con precisión, ofrece ejemplos a lo
largo de todo el rango presente/parcial/ausente y demuestra la
independencia exhibiendo artefactos en cada combinación significativa.

## 1. Eje 1 — Constructivo (C) {#1-axis-1-constructive-c}

Una afirmación es **constructiva** cuando existe un procedimiento que
produce un testigo —un valor, un término de prueba, un objeto
computacional— que el lenguaje puede manipular como entidad de primera
clase.

### 1.1 Rango de constructividad {#1-1-range-of-constructiveness}

| Modo | Significado | Superficie en Verum |
|------|-------------|---------------------|
| **Presente** | Constructor realizado; testigo computable. | `fn id<T>(x: T) -> T { x }` — la identidad polimórfica es un constructor. |
| **Parcial** | Constructor formulado; el tipo testigo existe pero no se exhibe ningún habitante. | `type Halts is (Program);` (sin constructor) |
| **Ausente** | Ningún constructor, ni siquiera parcial; la afirmación es puramente descriptiva. | «Este problema es difícil.» |

### 1.2 Por qué importa la constructividad {#1-2-why-constructiveness-matters}

Un teorema demostrado por reducción al absurdo clásica sin exhibir un
testigo es *verdadero* pero *no constructivo*. En un contexto de
verificación, la distinción tiene consecuencias reales:

- Una prueba constructiva de `∃ x. P(x)` permite que el programa
  *use* el testigo: extraerlo, distribuirlo, ejecutarlo.
- Una prueba no constructiva le indica al programa que el testigo
  existe, pero no ofrece forma alguna de obtenerlo.

El diseño de `verum extract` + extracción de programas de Verum se apoya en la
constructividad (`verum extract` actualmente emite esqueletos fuente por
objetivo —`.vr`, `.ml`, `.lean`, `.v`— a partir de atributos `@extract` /
`@extract_witness` / `@extract_contract` en lugar de realizar una extracción
completa de términos de prueba elaborados). Un Teorema `[T]` con contenido de
prueba únicamente clásico permanece en el nivel metateórico en lugar de
reducirse a código ejecutable.

### 1.3 Constructividad frente a relevancia de prueba {#1-3-constructiveness-vs-proof-relevance}

La constructividad *no* es lo mismo que la disciplina de
relevancia de prueba de proposiciones-como-tipos. Una prueba
proposicionalmente relevante puede seguir siendo clásica (usando LEM
internamente); una prueba constructiva puede ser proposicionalmente
irrelevante (construida en `Prop` en lugar de `Set`/`Type`).

Verum mantiene ambas distinciones de manera independiente:

- La constructividad reside en el eje C.
- La relevancia de prueba reside en la disciplina de niveles de
  universo (`Type` frente a `Prop`).

Los dos ejes interactúan en el momento de la extracción: las pruebas
constructivas + relevantes se extraen limpiamente; las pruebas no
constructivas + irrelevantes no se extraen en absoluto. Consulte
[verificación → extracción de programas](../../verification/program-extraction.md)
para ver la matriz de extracción completa.

## 2. Eje 2 — Verificable (V) {#2-axis-2-verifiable-v}

Una afirmación es **verificable** cuando existe un procedimiento
efectivo —un comprobador de tipos, un núcleo, una reproducción de
certificados de prueba, un procedimiento de decisión— que, dado un
testigo candidato, decide si satisface la afirmación.

### 2.1 Rango de verificabilidad {#2-1-range-of-verifiability}

| Modo | Significado | Superficie en Verum |
|------|-------------|---------------------|
| **Presente** | Comprobación algorítmica, tiempo acotado. | `Int { self > 0 }` — el motor de verificación automatizada decide las instancias. |
| **Condicional** | Efectiva únicamente bajo suposiciones declaradas. | «Terminación sobre entradas que terminan» — comprobación condicional. |
| **Externa** | Comprobación delegada a una base externa confiable. | `[P]` Postulado que cita un teorema publicado. |
| **Ausente** | Ninguna comprobación, ni siquiera parcial. | Una afirmación aseverada sin procedimiento. |

### 2.2 La verificabilidad es el sustrato de auditoría {#2-2-verifiability-is-the-audit-substrate}

La verificabilidad importa porque la *auditoría* de una afirmación
depende de volver a ejecutar el verificador. Una afirmación constructiva
pero no verificable es *útil* (el testigo existe), pero *no auditable*:
ningún tercero puede confirmarla sin volver a derivar el testigo.

Esta es la razón por la que el estado `[T]` Teorema de Verum exige
tanto C como V: el teorema debe ser constructivamente demostrable *y*
la prueba debe ser recomprobable por un procedimiento —típicamente el
núcleo confiable reproduciendo un certificado de prueba.

### 2.3 La jerarquía de verificadores {#2-3-the-verifier-hierarchy}

La escalera `VerifyStrategy` de Verum en `core.architecture.types`
(nueve estrategias estrictamente ordenadas; véase
[verificación → verificación gradual](../../verification/gradual-verification.md)
para la escalera gramatical completa de `@verify(...)`) es precisamente
una jerarquía de V:

- `runtime` — la verificabilidad consiste en «la aserción se ejecuta en
  tiempo de ejecución»; el V más débil.
- `static` — comprobaciones a nivel de flujo de datos; únicamente a
  nivel de tipos.
- `fast` — descarga automatizada acotada.
- `formal` — descarga automatizada completa; el V habitual para código
  distribuido.
- `proof` — prueba por tácticas comprobada por el núcleo.
- `thorough` / `reliable` / `certified` / `synthesize` — V
  progresivamente más fuerte (añadiendo `certified` la materialización
  de certificados y la recomprobación por el núcleo).

El *V más fuerte* de una afirmación es la estrategia más fuerte que la
admite. Verum informa la estrategia más fuerte registrada para cada
artefacto: una afirmación que admite `formal` se registra como tal y no
se degrada silenciosamente a `runtime`.

## 3. Eje 3 — Ejecutable (E) {#3-axis-3-executable-e}

Una afirmación es **ejecutable** cuando el constructor se reduce a
código máquina ejecutable —bytecode, nativo, kernel de GPU— sin perder
la propiedad que afirma la declaración.

### 3.0 Los tres sentidos de ejecutabilidad {#three-senses}

El término «ejecutable» en el uso cotidiano conlleva varios sentidos
operacionalmente distintos. Confundirlos es una fuente habitual de
juicios poco claros que ocultan el estado real de un artefacto. El eje
CVE-E descansa en **uno** de estos sentidos y debe distinguirlo de sus
vecinos. La enumeración `ExecutabilitySense` de Verum
(`core.architecture.types.ExecutabilitySense`) expone los tres; el
anclaje de solidez `executability_sense_canonical_unique`
(`core/architecture/types.vr`) exige que exactamente uno de ellos
(`StructuralReadiness`) ancle CVE-E.

| Sentido | Significado operacional | ¿Canónico para CVE-E? |
|---------|-------------------------|-----------------------|
| **`StructuralReadiness`** | El artefacto admite una representación funcional desplegable en cualquier entorno de la clase declarada. Disposición como **propiedad del artefacto**, no el hecho de la ejecución presente. | Sí — ESTE ES el contenido del eje E. |
| **`CurrentExecution`** | El artefacto está, en este momento, ejecutándose en producción: el programa se ejecuta en producción, la ley se aplica en los tribunales, el modelo atiende peticiones. | Más fuerte; caracteriza la madurez L0 completa (`[T]` Teorema en el sentido de [siete símbolos](./seven-symbols.md)), pero NO es el eje E. |
| **`PostFactumChronicle`** | Historial acumulado de ejecuciones pasadas: registros de ejecución, la trayectoria histórica del artefacto. | Material para la crónica de antifragilidad (véase [descripción general §1.2 erosiones](./overview.md#three-erosions) y [crónica de revisiones arquitectónicas](./architectural-revisions.md)), NO el eje E. |

**Confusiones típicas.** *«El artefacto es ejecutable porque alguna vez
se ejecutó»* (el tercer sentido usurpa al primero); *«el artefacto es
ejecutable porque ahora mismo está en ejecución»* (el segundo usurpa al
primero, aunque la operación actual puede no implicar disposición
estructural para un nuevo despliegue); *«el artefacto es ejecutable
porque en principio podría ejecutarse»* —sin confirmación de
disposición estructural— es retórica sin contenido.

La auditoría CVE del eje E siempre comprueba el **primer** sentido: a
partir de la descripción del artefacto es posible construir o desplegar
una representación funcional en un entorno adecuado sin recurrir a
recursos externos no verificables. Eso es «representación funcional» en
la formulación canónica.

La canonicidad soporta carga estructural: un `[T]` Teorema requiere
**disposición estructural**, no «en ejecución actualmente» ni «se
ejecutó en el pasado». Citar ejecuciones pasadas como evidencia de E es
el punto de entrada típico para la colisión de registros
[`AP-037 BoundlessAudit`](../anti-patterns/articulation.md#ap-037): una
auditoría que lee «ejecutable» cuando el artefacto no es redesplegable.

El auxiliar de Verum `executability_sense_is_canonical_e` (espejo del
método del núcleo `verum_kernel::arch::ExecutabilitySense::is_canonical_e`) confirma que,
entre sus tres constructores, únicamente `StructuralReadiness` es
canónico-E:

| Constructor              | `is_canonical_e()` |
|--------------------------|:-----------------:|
| `StructuralReadiness`    | `true`            |
| `CurrentExecution`       | `false`           |
| `PostFactumChronicle`    | `false`           |

```verum
// Lado de Verum — declarar el sentido explícitamente cuando importe
@arch_module(
    lifecycle: Lifecycle.Theorem("v1.0"),
    cve_closure_C: "my_app.cog.build",
    cve_closure_V_strategy: VerifyStrategy.Formal,
    cve_closure_E: "verum build",
    declarations: ShapeDeclarations {
        e_sense: Maybe.Some(ExecutabilitySense.StructuralReadiness),
    },
)
module my_app.cog;
```

### 3.1 Rango de ejecutabilidad {#3-1-range-of-executability}

| Modo | Significado | Superficie en Verum |
|------|-------------|---------------------|
| **Presente** | El constructor se extrae a un artefacto ejecutable a velocidad nativa (la barra de paridad). | Una función `@verify(formal)` con `@extract(verum)`. |
| **Trivial** | La ejecutabilidad no está en cuestión; la afirmación es una definición o frontera. | Declaración `type X is …;`. |
| **Ausente** | El constructor existe en la metateoría pero no se reduce a código ejecutable. | Muchos teoremas de matemática clásica cuyas pruebas usan AC. |

### 3.2 La ejecutabilidad lleva la verificación a producción {#3-2-executability-lands-verification}

La ejecutabilidad es lo que hace que la verificación *llegue a
producción*. Un certificado de prueba que no se reduce a código
ejecutable vive para siempre en el corpus de pruebas, pero nunca afecta
al programa en ejecución. Verum prefiere decididamente las pruebas con
C, V y E positivos porque son las que se distribuyen.

Esta es también la razón por la que la [canalización de extracción de
programas](../../verification/program-extraction.md) de Verum es un
subsistema de primera clase en lugar de una característica secundaria: la
extracción está diseñada para hacer operacional el eje E (con `verum extract`
emitiendo actualmente esqueletos fuente por objetivo `.vr`, `.ml`, `.lean` y
`.v` a partir de atributos `@extract`, mientras que la reducción completa de
términos de prueba elaborados sigue siendo independiente).

### 3.3 Ejecutabilidad frente a eficiencia {#3-3-executability-vs-efficiency}

La ejecutabilidad es binaria (¿se ejecuta el programa? sí/no). La
eficiencia es ortogonal: un programa lento sigue siendo E-positivo.
Verum rastrea el rendimiento como una preocupación separada mediante
las puertas de [verificación → rendimiento](../../verification/performance.md).

## 4. Demostración de la independencia {#4-demonstrating-the-independence}

La independencia de los tres ejes es demostrable exhibiendo artefactos
en cada combinación interesante.

| C | V | E | Glifo | Ejemplo del mundo real |
|---|---|---|-------|------------------------|
| presente | presente | presente | `[T]` Teorema | Una función `@verify(certified)` con extracción. |
| presente | trivial | presente | `[D]` Definición | `type DatabaseUrl is Text { … };`. |
| cond. | cond. | cond. | `[C]` Condicional | Un resultado del núcleo que solo se cumple en hosts POSIX. |
| presente | externa | presente | `[P]` Postulado | Cota inferior de Joux 2009, citada pero no internalizada. |
| parcial | ausente | ausente | `[H]` Hipótesis | Una idea de diseño no demostrada con un atributo `@plan(...)`. |
| ausente | ausente | ausente | `[I]` Interpretación | Esbozo puramente en prosa pendiente de realización. |
| presente | presente | ausente | (raro) | Prueba en papel y lápiz expuesta en el corpus sin extracción. |
| ausente | presente | presente | (raro) | Una comprobación computable sin testigo; p. ej., una aserción en tiempo de ejecución. |
| presente | ausente | presente | (raro) | Código que se ejecuta pero carece de especificación — típico «TODO: demostrar después». |

Las filas «raro» son reales pero poco frecuentes. Los siete glifos
canónicos cubren las combinaciones productivas *comunes*; las
combinaciones raras existen en la práctica, pero típicamente migran a
uno de los siete canónicos durante el ciclo de vida del proyecto.

La prueba simple de independencia: *exhibir dos artefactos que
coincidan en dos ejes y discrepen en el tercero.* Los tres ejes admiten
esto, por lo que los tres son independientes.

## 5. Referencias cruzadas {#5-cross-references}

Cada referencia cruzada lleva un **marcador de relación** en cursiva:
*marco* (la formulación canónica que esta página especializa),
*especialización* (un caso más específico del contenido de esta página),
*refinamiento* (añade detalle sin cambiar el alcance),
*instanciación* (aplicación concreta del contenido de esta página),
*operacionalización* (mecaniza el contenido de esta página), o
*anclaje* (prueba de invariante entre lados).

- *marco:* [Descripción general de CVE](./overview.md) — la ley
  arquitectónica universal de CVE, incluidas la
  [divulgación del sustrato cognitivo](./overview.md#substrate-disclosure)
  y la [frontera de anclaje formal](./overview.md#anchoring-disclosure).
- *especialización:* [Siete configuraciones](./seven-configurations.md)
  — tabla de verdad sobre C/V/E que produce siete celdas productivas.
- *especialización:* [Siete símbolos canónicos](./seven-symbols.md)
  — taxonomía de glifos a partir de los ejes C/V/E.
- *refinamiento:* [Siete capas](./seven-layers.md) — la aplicación en
  capas de los mismos tres ejes.
- *refinamiento:* [Higiene de articulación](./articulation-hygiene.md)
  — autoaplicación CVE-L6 + banda de antipatrones CVE-AH.
- *marco:* [Crónica de revisiones arquitectónicas](./architectural-revisions.md)
  — crónica L4 que gobierna la evolución de los propios ejes.
- *operacionalización:* [Primitiva Lifecycle](../primitives/lifecycle.md)
  — la primitiva de ATS-V que porta los siete glifos.
- *operacionalización:* [Protocolo de auditoría](../audit-protocol.md)
  — terminación mediante el `Purpose` declarado
  (véase [descripción general §4.3](./overview.md#purpose-disclosure)).
