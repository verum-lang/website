---
sidebar_position: 12
title: "Cálculo Arquitectónico Modal-Temporal (MTAC)"
description: "Razonamiento sobre CUÁNDO se toman las decisiones arquitectónicas, QUIÉN las observa y bajo QUÉ modalidad se cumplen. Seis operadores modales, cinco roles de observador, seis antipatrones."
slug: "/es/docs/architecture-types/mtac"
locale: "es"
canonicalId: "architecture-types/mtac"
canonicalSha256: "25f5111d951d49d6"
---

# Cálculo Arquitectónico Modal-Temporal (MTAC) {#modal-temporal-architectural-calculus-mtac}

El tipado arquitectónico estático responde *qué está permitido en este
momento*. Los sistemas reales también necesitan respuestas a *¿cuándo se
decidió esto?*, *¿quién lo vio?* y *¿bajo qué modalidad se cumple?*. El
**Cálculo Arquitectónico Modal-Temporal (MTAC)** es la extensión de
ATS-V hacia el tiempo, los roles de observador y la calificación modal.

MTAC añade primitivas que el comprobador estático utiliza para hacer
cumplir una *nueva clase* de antipatrones: defectos que involucran
*cuándo* y *por quién* en lugar de *qué*. Los seis antipatrones de
MTAC (AP-027 .. AP-032) residen en esta capa.

Esta página cubre las primitivas, los operadores modales, los cinco
roles canónicos de observador y cómo los consumen las puertas de
auditoría.

## 1. ¿Por qué una capa temporal/modal? {#1-why-a-temporal-modal-layer}

Tres clases concretas de errores que el tipado estático puro no puede
capturar:

### 1.1 Inconsistencia temporal {#1-1-temporal-inconsistency}

Un invariante arquitectónico deja de cumplirse entre dos puntos de
tiempo muestreados. Las propiedades declaradas del cog no son estables
en el tiempo; lo que era verdadero en `t₀` ya no se cumple en `t₁`.

Ejemplo: el conjunto `requires` de un cog al inicio de una sesión
incluye `Read(Session)`, pero al final de la sesión el mismo cog lee
`Persist(Session)`: el invariante «este cog solo lee estado efímero»
era verdadero en `t₀` y falso en `t₁`.

Esto es [`AP-027 TemporalInconsistency`](./anti-patterns/mtac.md#ap-027).

### 1.2 Fragilidad contrafactual {#1-2-counterfactual-brittleness}

Un veredicto es frágil ante un intercambio contrafactual de decisión.
El mismo escenario con una decisión distinta invierte el veredicto; la
arquitectura no es robusta frente a pequeñas variaciones en la toma de
decisiones.

Ejemplo: «la auditoría pasa si elegimos AES-256, pero falla si elegimos
AES-128 con el mismo modelo de amenazas»: el veredicto es frágil con
respecto a un parámetro que el modelo de amenazas trata como libre.

Esto es [`AP-028 CounterfactualBrittleness`](./anti-patterns/mtac.md#ap-028).

### 1.3 Violación de propiedad universal {#1-3-universal-property-violation}

Se formula una afirmación de unicidad de propiedad universal sin un
testigo de unicidad. «Existe un único X que satisface P»: sin exhibir
el testigo, la afirmación es inverificable.

Ejemplo: un cog afirma que «la adjunción de Frobenius tiene testigos
únicos de unidad y counidad para nuestra categoría» sin exhibir las
transformaciones naturales.

Esto es [`AP-030 UniversalPropertyViolation`](./anti-patterns/mtac.md#ap-030).

## 2. El conjunto de primitivas de MTAC {#2-the-mtac-primitive-set}

El núcleo de Verum incluye siete primitivas MTAC:

```verum
public type TimePoint is { value: Int };

public type Decision is {
    point:           TimePoint,
    by_observer:     Observer,
    proposition:     ArchProposition,
    modality:        ModalAssertion,
};

public type Observer is
    | Architect
    | Auditor
    | Developer
    | Operator
    | Adversary;

public type ModalAssertion is
    | Necessarily(prop: ArchProposition)        // □ P
    | Possibly(prop: ArchProposition)           // ◇ P
    | Before(point: TimePoint, prop: ArchProposition)
    | After(point: TimePoint, prop: ArchProposition)
    | Counterfactually(prop: ArchProposition)
    | Intentionally(prop: ArchProposition);

public type ArchProposition is
    | InvariantHolds(name: Text)
    | CapabilityGranted(cap: Capability)
    | LifecycleAt(stage: Lifecycle)
    | Composes(a: Text, b: Text);

public type ArchEvolution is {
    decisions: List<Decision>,
};

public type CounterfactualPair is {
    base:           ArchEvolution,
    counterfactual: ArchEvolution,
};

public type AdjunctionWitness is {
    left:  Text,
    right: Text,
    proof: Text,
};
```

Siete primitivas: juntas forman el vocabulario para expresar *cuándo,
por quién y bajo qué modalidad*.

## 3. El conjunto de cinco roles de observador {#3-the-five-roster-observer-set}

Los cinco roles canónicos de observador de MTAC son exhaustivos. Toda
decisión arquitectónica es atribuible exactamente a uno de ellos:

| Observador | Qué hace |
|------------|----------|
| **Architect** | Toma decisiones arquitectónicas de alto nivel; establece la política canónica de `Shape`. |
| **Auditor** | Verifica las decisiones frente al protocolo de auditoría; produce crónicas de aprobación. |
| **Developer** | Implementa código bajo la arquitectura; refina invariantes en el ámbito de trabajo. |
| **Operator** | Opera el sistema desplegado; observa el estado en tiempo de ejecución. |
| **Adversary** | Intenta violar invariantes; la persona del modelo de amenazas. |

Los roles *no* son un sistema de permisos: son una disciplina
*narrativa*. Una decisión etiquetada «por Operator» es distinguible de
una decisión etiquetada «por Architect» incluso cuando afirman la misma
proposición; la crónica de auditoría registra *quién* tomó cada
decisión para que los revisores puedan atribuir responsabilidades.

Las discordancias de rol de observador son capturadas por
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
de la banda CVE-AH, que se dispara cuando el rol A realiza una
aserción en el registro del rol B —por ejemplo, cuando una decisión de
nivel `Developer` reclama autoridad de nivel `Architect` sin una
promoción explícita. Distinto de
[`AP-029 MissedAdjoint`](./anti-patterns/mtac.md#ap-029): AP-029 se
dispara sobre decisiones arquitectónicas (refactorización reclamada sin
su adjunto inverso), mientras que AP-036 se dispara sobre prosa de
crónicas de auditoría donde el registro del observador y el contenido
de la aserción discrepan.

## 4. Los seis operadores modales {#4-the-six-modal-operators}

Los seis operadores modales corresponden a un pequeño fragmento de
lógica modal más dos operadores específicos del dominio arquitectónico:

| Operador | Lectura | Significado operacional |
|----------|---------|-------------------------|
| `Necessarily(P)` (□P) | «P debe cumplirse en todo mundo» | Invariante fuerte; soporta carga estructural en todas las rutas de ejecución. |
| `Possibly(P)` (◇P) | «P se cumple en algún mundo» | Alcanzabilidad; útil para «este diseño da cabida a X». |
| `Before(t, P)` | «P se cumple antes del instante t» | Precedencia temporal. |
| `After(t, P)` | «P se cumple después del instante t» | Sucesor temporal. |
| `Counterfactually(P)` | «P se cumpliría bajo el contrafactual» | Tiende un puente hacia el [motor contrafactual](./counterfactual.md). |
| `Intentionally(P)` | «P se cumple por diseño» | Distingue propiedades intencionales de propiedades incidentales. |

Los cuatro primeros pertenecen a la lógica modal estándar. Los dos
últimos son específicos del dominio: `Counterfactually` integra MTAC
con el motor contrafactual, e `Intentionally` distingue el «diseño
deliberado» de la «observación accidental».

## 5. El contexto de diagnóstico {#5-the-diagnostic-context}

El `DiagnosticContext` de Verum porta siete campos específicos de MTAC
junto al estado de diagnóstico existente:

| Campo | Qué rastrea |
|-------|-------------|
| `current_observer` | Qué observador está impulsando actualmente el diagnóstico. |
| `time_point_lower_bound` | Instante más temprano al que se aplica el diagnóstico. |
| `time_point_upper_bound` | Instante más tardío al que se aplica el diagnóstico. |
| `modal_assertion` | La calificación modal activa en este punto. |
| `proposition` | La proposición a la que concierne el diagnóstico. |
| `arch_evolution` | La secuencia de decisiones que se está comprobando. |
| `counterfactual_pair` | El par `(base, counterfactual)` si lo hubiera. |

Estos campos son consumidos por las seis comprobaciones de
antipatrones de MTAC:

| Antipatrón | Campos consumidos |
|------------|-------------------|
| AP-027 TemporalInconsistency | `current_observer`, `time_point_*`, `proposition` |
| AP-028 CounterfactualBrittleness | `counterfactual_pair`, `modal_assertion` |
| AP-029 MissedAdjoint | `arch_evolution` |
| AP-030 UniversalPropertyViolation | `modal_assertion`, `proposition` |
| AP-031 PhantomEvolution | `arch_evolution`, `time_point_*` |
| AP-032 YonedaInequivalentRefactor | `counterfactual_pair`, `proposition`, `current_observer` |
| AP-036 ObserverImpersonation (CVE-AH) | `current_observer` |

## 6. Adjunciones: `Counterfactually` hecho sistemático {#6-adjunctions-counterfactually-made-systematic}

El operador modal `Counterfactually(P)` es el punto de entrada al
[analizador de adjunciones](./adjunctions.md), que reconoce **cuatro
adjunciones arquitectónicas canónicas** e informa sus manifiestos de
preservación y ganancia:

- **Inline ⊣ Extract** — plegar una función en línea (adjunto
  izquierdo) frente a extraer un método a su propio módulo (adjunto
  derecho).
- **Specialise ⊣ Generalise** — concretar una interfaz genérica
  (izquierdo) frente a elevar una concreta a genérica (derecho).
- **Decompose ⊣ Compose** — dividir un cog en sub-cogs (izquierdo)
  frente a fusionar sub-cogs en uno solo (derecho).
- **Strengthen ⊣ Weaken** — endurecer una precondición (izquierdo)
  frente a relajar una (derecho).

Para cada par reconocido, el analizador produce un **manifiesto de
preservación y ganancia**: qué invariantes se conservan a través del
movimiento, qué obligaciones se levantan y cuáles se adquieren. Las
crónicas de auditoría archivan estos manifiestos para que la propia
historia de evolución arquitectónica del proyecto sea auditable.

## 7. La banda de antipatrones de MTAC {#7-the-mtac-anti-pattern-band}

Los seis antipatrones de MTAC (AP-027 .. AP-032) se disparan todos en
la **fase de paquete (bundle)**: requieren el grafo completo del
proyecto como entrada, incluido el orden temporal de las decisiones en
la crónica de auditoría. No pueden dispararse durante la compilación
incremental.

Un resumen:

- **AP-027 TemporalInconsistency** — un invariante arquitectónico deja
  de cumplirse entre dos puntos de tiempo muestreados; las propiedades
  declaradas del cog no son estables en el tiempo.
- **AP-028 CounterfactualBrittleness** — un veredicto es frágil bajo
  un intercambio contrafactual de decisión (el mismo escenario con una
  decisión distinta invierte el veredicto).
- **AP-029 MissedAdjoint** — se reclama una refactorización sin
  documentar su par adjunto inverso; el movimiento es irreversible.
- **AP-030 UniversalPropertyViolation** — se formula una afirmación de
  unicidad de propiedad universal sin un testigo de unicidad.
- **AP-031 PhantomEvolution** — la ruta de evolución declarada pasa por
  un disparador insatisfacible (un paso depende de condiciones que no
  pueden alcanzarse).
- **AP-032 YonedaInequivalentRefactor** — una refactorización declarada
  equivalente respecto al observador bajo Yoneda cambia en realidad el
  funtor de observador; las formas parecen iguales, pero los
  observadores discrepan.

Las discordancias de registro de rol de observador (`Developer`
aserando en registro `Architect`, etc.) son capturadas por
[`AP-036 ObserverImpersonation`](./anti-patterns/articulation.md#ap-036)
de la banda CVE-AH, no por un antipatrón de MTAC: la distinción importa
porque AP-036 se dispara ante colisiones de registro a nivel de prosa,
mientras que la banda MTAC se dispara sobre decisiones arquitectónicas.

Cada uno está completamente especificado en
[Antipatrones modales-temporales](./anti-patterns/mtac.md).

## 8. Ejemplo práctico: un contrato temporal {#8-worked-example-a-temporal-contract}

Un ejemplo real: un sistema de rotación de claves declara que *cada
clave debe rotarse en un plazo de 90 días desde su creación*. La
codificación MTAC:

```verum
@arch_module(lifecycle: Lifecycle.Theorem("v1.0"))
@mtac(
    decision: Decision {
        point:       TimePoint { value: 0 },           // instante de creación
        by_observer: Observer.Operator,
        proposition: ArchProposition.InvariantHolds("key_rotated"),
        modality:    ModalAssertion.Before(
            point: TimePoint { value: 90 * 86400 },    // 90 días después
            prop:  ArchProposition.InvariantHolds("key_rotated"),
        ),
    }
)
module my_app.crypto.key_rotation;
```

La anotación se lee así: *el `Operator` es responsable de garantizar
que el invariante `key_rotated` se cumpla antes del plazo de 90 días*.
La puerta de auditoría comprueba:

- La `Decision` tiene un `by_observer` (lo tiene: `Operator`). ✓
  AP-028 no se dispara.
- El modal es `Before(90d, P)` — temporalmente bien fundado. ✓
  AP-031 no se dispara.
- La proposición es consistente en todo el proyecto. ✓
  AP-030 no se dispara.

Si el `Operator` no rota la clave dentro de los 90 días, la
observación en tiempo de ejecución mostrará el invariante violado
*después* del plazo, pero el sistema de tipos arquitectónicos ya habrá
documentado la obligación. El contrato temporal forma parte de la
crónica de auditoría.

## 9. Por qué MTAC forma parte de ATS-V y no del sistema de propiedades {#9-why-mtac-is-part-of-ats-v-not-the-property-system}

Una pregunta natural: *¿por qué MTAC es arquitectónico en lugar de por
función?* Dos razones:

1. **Granularidad.** MTAC rastrea decisiones a lo largo del *ciclo de
   vida del proyecto*: una decisión tomada en la v1.0 puede seguir
   soportando carga estructural en la v3.5. Las anotaciones modales por
   función multiplicarían la carga de anotación sin aportar precisión.
2. **Atribución de observador.** El conjunto de cinco roles de
   observador es un concepto narrativo que se aplica a nivel de *cog*
   (o de proyecto), no a nivel de función. El rol `Architect` no varía
   por función.

Por lo tanto, MTAC reside en la superficie arquitectónica, donde las
decisiones se *declaran una vez por cog* y se *atribuyen una vez por
decisión*. La disciplina narrativa escala.

## 10. Referencias cruzadas {#10-cross-references}

- [Antipatrones de MTAC (AP-027 .. AP-032)](./anti-patterns/mtac.md)
- [Razonamiento contrafactual](./counterfactual.md) — el motor al que
  alimenta el operador modal `Counterfactually`.
- [Adjunciones](./adjunctions.md) — las cuatro adjunciones
  arquitectónicas canónicas.
- [Protocolo de auditoría](./audit-protocol.md) — la puerta que
  consume las primitivas de MTAC.
- [Tres ejes ortogonales](./orthogonality.md) — por qué MTAC es
  arquitectónico y no por función.
