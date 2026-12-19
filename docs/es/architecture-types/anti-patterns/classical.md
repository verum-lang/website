---
sidebar_position: 2
title: "Núcleo de capacidades y composición (AP-001 .. AP-010)"
description: "Los diez primeros antipatrones de ATS-V: disciplina de capacidades, álgebra de composición, ordenamiento de ciclo de vida, deriva de fundamentos, mezcla de registros, cruce de transacciones y recursos, completitud del cierre CVE."
slug: "/es/docs/architecture-types/anti-patterns/classical"
locale: "es"
canonicalId: "architecture-types/anti-patterns/classical"
canonicalSha256: "0d81ed9a9e7166f5"
---

# Núcleo de capacidades y composición (AP-001 .. AP-010) {#capability-composition-core-ap-001-ap-010}

La banda 1 cubre los defectos arquitectónicos que se derivan
directamente de las ocho [primitivas de ATS-V](../primitives/overview.md) y
de la disciplina de [cierre CVE](../cve/overview.md). Todos los patrones
de esta banda se disparan durante la fase **arch-check** (cog por cog,
antes de considerar la composición), y todos tienen una remediación que
no exige rediseñar la arquitectura circundante.

Esta página es la referencia operativa: cada entrada incluye un
predicado preciso parafraseado del catálogo canónico de antipatrones y sus
predicados por patrón, un ejemplo desarrollado, el diagnóstico que emite
el compilador y la remediación canónica.

Para la estructura general del catálogo véase [Resumen de
antipatrones](./overview.md). Para la formalización a nivel de predicado
véase [verificación → puertas de solidez](../../verification/soundness-gates.md).

---

## AP-001 — CapabilityEscalation {#ap-001}

**Severidad:** error en modo estricto, advertencia en modo suave · **Fase:** arch-check · **Estable desde:** v0.1

**Predicado.** `forall c ∈ inferred_used_capabilities(cog).
c ∈ Shape.requires`. El cuerpo del cog no debe invocar ninguna capacidad
que no esté declarada en `@arch_module(requires: [...])`.

**Por qué importa.** Las declaraciones de capacidades son el rastro de
auditoría de la arquitectura: un cog que *usa* algo que no *declaró* es
una superficie no auditada. El auditor que lea el atributo `@arch_module`
concluiría que el cog es inofensivo; el tiempo de ejecución discreparía.

**Diagnóstico.**
```text
ATS-V-AP-001 [error] in cog `my_app.checkout`:
  Capability/ies not declared in @arch_module(requires): network, persist
  Cog uses 2 capability/ies that are not declared in its
  @arch_module(requires). Add them to the requires list, or remove the usage.
```

**Remediación.** Añade las capacidades inferidas a la lista `requires` o
elimina su uso en el cuerpo.

```verum
// Antes — el cuerpo usa Database, el atributo no lo declara.
@arch_module(requires: [Logger])
module my_app.checkout;
fn process() -> Bool using [Database, Logger] { ... }

// Después — la declaración coincide con la superficie inferida.
@arch_module(requires: [Database, Logger])
module my_app.checkout;
```

---

## AP-002 — CapabilityLeak {#ap-002}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.1

**Predicado.** `forall c : Linear ∈ uses(cog). c.scope ⊆ cog.scope`.
Las capacidades lineales o afines (bajo `@quantity(1)`) deben consumirse
exactamente una vez dentro del ámbito emisor.

**Por qué importa.** Las capacidades lineales codifican recursos que no
deben duplicarse (un token de un solo uso, un descriptor de archivo que
debe cerrarse, una autorización que debe ejercerse). Permitir que una
escape de su ámbito emisor rompe el contrato de multiplicidad: el
invocador podría gastarla por duplicado inadvertidamente.

**Diagnóstico.**
```text
ATS-V-AP-002 [error] in cog `my_app.payment`:
  3 linear/affine capability/ies escape their scope
  A capability marked linear or affine via @quantity(1) was passed beyond
  its declared scope. Linear capabilities must be consumed exactly once
  within their issuing scope.
```

**Remediación.** Consume la capacidad dentro del ámbito o cambia
`@quantity(1)` a `@quantity(omega)` si la duplicación es aceptable.

---

## AP-003 — DependencyCycle {#ap-003}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.1

**Predicado.** `acyclic(composes_with_graph)`. El cog no debe participar
en ningún ciclo de declaraciones `@arch_module(composes_with: [...])`.

**Por qué importa.** La composición arquitectónica es un bosque, no un
grafo. Un ciclo significa que la arquitectura carece de un orden de
construcción bien fundamentado: los cogs dependen mutuamente sin caso
base. Esto suele indicar que falta una frontera de protocolo que rompa
el ciclo.

**Detección.** Estilo Tarjan: cualquier ciclo que involucre al cog
(auto-bucle, o dos o más cogs formando una componente fuertemente
conexa) dispara la regla. La mera alcanzabilidad hacia *alguna*
componente cíclica aguas abajo **no** dispara la regla: la pregunta es
«¿participa este cog en un ciclo?», no «¿observa uno aguas abajo?».

**Diagnóstico.**
```text
ATS-V-AP-003 [error] in cog `my_app.alpha`:
  Cog my_app.alpha participates in a dependency cycle
  Cog my_app.alpha appears in a cycle of @arch_module(composes_with)
  declarations. Architectural composition graphs must be acyclic.
```

**Remediación.** Rompe el ciclo introduciendo una frontera de protocolo
(un `type ... is protocol { ... }` que ambos cogs utilicen) o
extrayendo la responsabilidad compartida a un tercer cog.

---

## AP-004 — TierMixing {#ap-004}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.1

**Predicado.** `forall callee_tier. caller.at_tier.compatible_with(callee_tier)`.
Compatibilidad de niveles (según `Tier::compatible_with`):

- Las composiciones del mismo nivel siempre son compatibles.
- Un `MultiTier { allowed }` es compatible con cada nivel incluido en
  `allowed`.
- El nivel `Check` es incompatible con cualquier nivel real de tiempo de
  ejecución (es solo para comprobación de tipos: no ejecuta nada).
- Niveles distintos sin un `@arch_tier_bridge` son incompatibles.

**Por qué importa.** El Nivel 0 (intérprete), el Nivel 1 (AOT) y el
Nivel 2 (GPU) tienen semánticas de ejecución, convenciones de llamada e
invariantes en tiempo de ejecución distintos. Cruzar niveles sin un
puente produce silenciosamente comportamiento indefinido.

**Remediación.** Cambia `at_tier` a `MultiTier` incluyendo los niveles
invocados, o introduce una anotación `@arch_tier_bridge` explícita que
describa el contrato de preservación del puente.

---

## AP-005 — FoundationDrift {#ap-005}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.1

**Predicado.**
`forall (A, B) ∈ composes. A.foundation = B.foundation ∨ A.foundation ⊑ B.foundation ∨ B.foundation ⊑ A.foundation`.
Dos cogs solo pueden componerse cuando sus fundamentos son el mismo, o
cuando uno queda *directamente subsumido* por el otro (únicamente
inclusiones canónicas: CIC ⊃ MLTT, Cubical ⊃ HoTT). La composición entre
paradigmas requiere un puente functorial explícito citado mediante
`@framework(bridge_corpus, ...)`.

**Por qué importa.** Los fundamentos conllevan supuestos de fuerza
metateórica. Componer un cog HoTT con un cog exclusivo de ZFC mezcla
disciplinas de ascenso de universos / acumulatividad que son
demostrablemente distintas; sin un puente, los teoremas demostrados en un
fundamento no pueden citarse en el otro.

**Remediación.** Alinea los fundamentos (mueve el cog que compone al
mismo fundamento) o añade una declaración de puente functorial que
traduzca los predicados fielmente.

---

## AP-006 — RegisterMixing {#ap-006}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall citation ∈ proof_body(cog). citation.register ∉ Forbidden`.
Según CVE §6.7 (invariante antifilosófico L6), los teoremas formales no
deben citar fuentes de apelación a la autoridad, fenomenológicas,
tradicionales, interpretativas ni de declaración ontológica como
justificación de carga portante. La taxonomía de registros prohibidos es
[`ForbiddenRegisterKind`](../../reference/glossary).

**Por qué importa.** La justificación de carga portante de una prueba
formal debe ser estructural / descargada por el núcleo / formalmente
citada. Una apelación a la autoridad («X lo dijo») es un defecto
arquitectónico a nivel de prueba: no compone bajo la disciplina de
citación transitiva.

**Remediación.** Sustituye la cita de registro prohibido por una
referencia estructural / descargada por el núcleo / formalmente citada.
El informe `verum audit --arch-discharges` del auditor incluye la
ubicación exacta de la cita.

---

## AP-007 — TxStraddling {#ap-007}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall tx : Affine. !crosses_async(tx)`. Una transacción
afín (mantenida bajo `@quantity(1)`) no debe sobrevivir a su ámbito
asíncrono.

**Por qué importa.** Una transacción mantenida a través de un punto
`await` se vuelve ambigua: ¿sigue la tarea suspendida reteniendo el
bloqueo de la transacción? Distintos entornos de ejecución asíncronos
responden de forma distinta; la regla arquitectónica elimina la
ambigüedad mediante prohibición estructural.

**Remediación.** Confirma o revierte (`commit` / `rollback`) antes del
punto `await`, o reestructura el bloque portador de la transacción
dentro de un `nursery { ... }` para que la concurrencia estructurada
imponga el ámbito.

---

## AP-008 — ResourceStraddling {#ap-008}

**Severidad:** error · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `forall h : LinearResource. !escapes_scope(h)`.
Descriptores de archivo, conexiones a bases de datos, mutexes — todo
recurso lineal debe liberarse dentro de su ámbito emisor (cerrado
explícitamente o descartado al salir del ámbito).

**Por qué importa.** Los recursos lineales tienen invariantes que el
sistema de tipos rastrea: un descriptor de archivo cerrado no debería
poder leerse, un mutex liberado no debería poder retenerse dos veces.
Permitir que un recurso escape de su ámbito hace que esos invariantes se
filtren hacia un contexto que no puede hacerlos cumplir.

**Remediación.** Envuelve el recurso en `using { ... }` (la forma RAII
de Verum), o reestructura el código para que toda ruta exitosa lo
libere.

---

## AP-009 — LifecycleRegression {#ap-009}

**Severidad:** error · **Fase:** post-arch · **Estable desde:** v0.1

**Predicado.** `forall (citing, cited) ∈ citations. citing.lifecycle.rank() ≥ cited.lifecycle.rank()`.
Un artefacto más maduro no debe citar a uno menos maduro. La jerarquía
es fija (según `Lifecycle::rank`):
`[T] > [D] = [C] > [P] > [H] > [I] > [✗] > Obsolete`.

**Por qué importa.** La citación transporta fuerza de carga portante: un
Teorema `[T]` que cita una Hipótesis `[H]` hace que el teorema sea solo
tan sólido como la hipótesis. Los documentos que pretenden formar parte
del corpus maduro no deben debilitarse silenciosamente mediante citación
regresiva.

**Diagnóstico.**
```text
ATS-V-AP-009 [error] in cog `my_app.checkout`:
  Lifecycle regression: Theorem("v1.0") cites Hypothesis(Medium)
  cited cog `my_app.experimental.zk_proof` lifecycle is below citing.
  Maturity rank diff = 4 (Theorem ranks 6, Hypothesis ranks 2).
```

**Remediación.** Madura el artefacto citado hasta al menos el rango del
artefacto citante, o degrada explícitamente el artefacto citante. La
crónica de auditoría registra cada degradación consciente.

---

## AP-010 — CveIncomplete {#ap-010}

**Severidad:** error en modo estricto y para `Lifecycle.Theorem`, advertencia en modo suave · **Fase:** arch-check · **Estable desde:** v0.2

**Predicado.** `Shape.strict ⇒ Shape.cve_closure.is_fully_closed()`,
e incondicionalmente
`Shape.lifecycle = Theorem(…) ⇒ Shape.cve_closure.is_fully_closed()`.
Un cog bajo cualquiera de las dos premisas debe declarar los tres ejes
del cierre CVE:

- **C** — Testigo constructivo (ruta de función o constructor).
- **V** — Estrategia de verificación (uno de los nueve peldaños de la
  escalera `@verify(...)`).
- **E** — Artefacto ejecutable (punto de entrada o comando de auditoría).

Los cogs en modo suave pueden tener ejes faltantes (advertencia) — **a
menos** que declaren `Lifecycle.Theorem(…)`. El estado `[T]` es por
definición un compromiso CVE⁺ (véase
[Lifecycle §4.1](../primitives/lifecycle.md)), de modo que un Teorema al
que le falte cualquier eje constituye un **error independientemente de la
bandera `strict`** (el [cierre de equipo rojo AT-2](../red-team.md)).
Una afirmación de carga portante apoyada en fundamentos ausentes es
precisamente lo que la comprobación existe para rechazar; un cog que aún
no ha llegado allí lo expresa con `Definition`, `Conditional(…)` o
`Postulate(…)`.

**Por qué importa.** El cierre CVE es el contrato operativo de
ingeniería: toda afirmación tiene un testigo constructivo, un mecanismo
de verificación y un artefacto ejecutable. La ausencia de un eje implica
que la afirmación no compone bajo la disciplina CVE.

**Remediación.** Añade los ejes faltantes — ya sea con la notación de
registro

```verum
@arch_module(
    cve_closure: CveClosure {
        constructive:        Maybe.Some("explicit_constructor_path"),
        verifiable_strategy: Maybe.Some(VerifyStrategy.Certified),
        executable:          Maybe.Some("verum extract --target=rust"),
    },
)
module my_app.checkout;
```

o con los campos planos `cve_closure_C: "…", cve_closure_V_strategy:
Certified, cve_closure_E: "…"` (ambas notaciones alimentan la misma
terna) — **o bien** degrada el ciclo de vida al estado honesto
(`Definition` / `Conditional` / `Postulate` / `Plan` /
`Hypothesis`); para cogs que no son Teorema e intencionadamente son
parciales, `strict: false` mantiene el régimen de advertencia.

---

## Véase también {#see-also}

- [Resumen del catálogo de antipatrones](./overview.md) — la página de
  indexación con la tabla completa de 32 entradas.
- [Ontología de frontera / ciclo de vida / capacidad (AP-011..AP-026)](./articulation.md)
- [Antipatrones modales-temporales (AP-027..AP-032)](./mtac.md)
- [Cierre de tres ejes CVE](../cve/overview.md)
- [Primitivas de ATS-V — capacidad, fundamento, nivel, ciclo de vida](../primitives/overview.md)
