---
sidebar_position: 12
title: Diferencial de tres núcleos
description: "Compuerta de concordancia de N vías sobre la batería canónica de 24 certificados: Ranura A (proof_checker bidireccional + WHNF), Ranura B (proof_checker_nbe Normalización por Evaluación), Ranura C (verificador guiado por manifiesto kernel_v0). Dos algoritmos de comprobación de términos y un envoltorio de políticas de comprobación directa se comparan certificado a certificado; cualquier discrepancia hace fallar la auditoría."
locale: "es"
canonicalId: "architecture/three-kernel-differential"
canonicalSha256: "60e4adbfc1c0e050"
slug: "/es/docs/architecture/three-kernel-differential"
---

# Diferencial de tres núcleos {#three-kernel-differential}

> Estado: compuerta de CI crítica de carga. La batería canónica de 24 certificados
> se ejecuta a través de las tres ranuras de verificación registradas en proceso en
> cada publicación; cualquier discrepancia por pares en los veredictos hace fallar la auditoría.

## 1. Por qué existe esta compuerta {#1-why-this-gate-exists}

La auditoría de esquema del núcleo inventaría 38 reglas. La reproducción externa comprueba el
subconjunto codificado por cada demostrador seleccionado. [Verificación con demostradores externos](./external-prover-verification.md)

La compuerta diferencial del comprobador en Lean verifica **veredictos del núcleo en tiempo de ejecución
frente a una reimplementación independiente en Lean entre lenguajes distintos**
([differential-lean-checker](./differential-lean-checker.md)).

Ninguna de esas dos comprobaciones responde a la pregunta:

> *¿Son consistentes entre sí las múltiples implementaciones del núcleo en proceso?*

La base confiable ([`proof_checker.rs`](./trusted-kernel.md)) realiza
comprobación de tipos bidireccional con sustitución explícita + WHNF.
El registro también contiene dos ranuras de verificación:

* **`proof_checker_nbe.rs`** — Normalización por Evaluación.
  Evaluación semántica basada en clausuras + citado indexado por niveles.
  Algoritmo diferente; misma relación de entrada/salida.
* **Verificador de manifiesto `kernel_v0`** — se apoya en el veredicto estructural
  de la base confiable y luego realiza comprobaciones **ortogonales** de
  metasolidez: toda regla `kernel_v0` debe estar libre de hallazgos de auditoría, la
  huella de metasolidez debe caber en `ZFC + 2 strongly-inaccessibles`, y
  cada intrínseco estricto por regla debe despacharse positivamente a través
  del registro canónico.

La Ranura B puede exponer defectos de comprobación de términos en la Ranura A porque su algoritmo
de evaluación difiere. La Ranura C llama a la Ranura A y luego añade comprobaciones de política;
comparte cualquier veredicto de término proveniente de esa llamada. Por lo tanto, la concordancia entre
las tres ranuras no equivale a tres derivaciones independientes. Los algoritmos de términos
también comparten sintaxis y utilidades de niveles de universo.

Véase [§4](#4-bug-class-this-gate-is-designed-to-catch) para la
clase representativa de errores que este diseño saca a la luz.

## 2. Los tres núcleos {#2-the-three-kernels}

| Ranura | Algoritmo |
|------|-----------|
| **A** | Comprobación de tipos bidireccional con sustitución explícita + WHNF (`proof_checker.rs`). La base confiable. |
| **B** | Normalización por Evaluación con clausuras + citado indexado por niveles (`proof_checker_nbe.rs`). Estructuralmente distinto de la Ranura A. |
| **C** | Verificador de metasolidez guiado por manifiesto (`kernel_v0`). Se apoya en el veredicto estructural de la Ranura A y luego recorre el registro de reglas de arranque afirmando ausencia de hallazgos de auditoría + huella de metasolidez + despacho de intrínsecos estrictos. |

El `KernelRegistry` predeterminado registra los tres. Una nueva ranura debe especificar su cálculo, dependencias de confianza y comportamiento de terminación
antes de poder unirse de forma significativa a la comparación.

## 3. La batería canónica {#3-the-canonical-battery}

Una única biblioteca de 24 certificados —el registro de la batería canónica— es
la fuente de verdad para **toda** auditoría diferencial de núcleos.
Tanto esta compuerta como `--differential-lean-checker` la consumen; la
primera la ejecuta a través de las Ranuras A / B / C, y la segunda a través del núcleo
en Rust + el ejecutable ReferenceChecker de Lean. Una sola batería, dos
compuertas, cobertura complementaria.

La batería cubre:

| Sección | IDs de certificado | Reglas del núcleo ejercitadas |
|---------|----------|------------------------|
| Formación de universos | `univ-0-in-1`, `univ-5-in-6`, `univ-mismatch` | T-Univ + frontera superior de la torre de universos |
| Búsqueda de variables | `var0-empty-ctx-fails` | T-Var (negativa) |
| Identidad | `id-at-univ0`, `id-at-univ0-wrong-claim`, `id-at-univ3`, `id-arrow` | T-Lam-Intro + T-Var |
| Identidad polimórfica | `poly-id-shape`, `nested-lam-correct` | T-Lam-Intro + T-Var (profundidad 2) |
| Formación de Pi | `pi-univ-univ`, `pi-takes-max`, `high-pi`, `nested-pi` | T-Pi-Form |
| Aplicación | `app-domain-mismatch`, `app-non-function`, `nested-app-domain-mismatch` | T-App-Elim |
| Frontera de desbordamiento de universo | `defect-2-univ-max-overflows`, `defect-2-univ-max-minus-one-ok` | Rechazo de `Universe(u32::MAX)` + vía de escape en la cima de la torre |
| Validación de tipo reclamado | `defect-4-claimed-is-value` | `claimed_type` debe ser en sí mismo un tipo |
| Función constante | `const-fn` | T-Lam-Intro profundidad 2 |
| Ligador profundo | `deep-var` | T-Var profundidad 3 |
| η-redex | `eta-via-id-application` | T-Conv vía η |
| Discordancia de tipos | `id-claimed-as-universe` | T-Conv (negativa) |

Total: 24 certificados. Añadir una nueva entrada fija una regresión para cada
núcleo: el certificado fluye automáticamente por las Ranuras A / B / C y por el
ReferenceChecker de Lean.

## 4. Clase de errores que esta compuerta está diseñada para detectar {#4-bug-class-this-gate-is-designed-to-catch}

El patrón diferencial detecta errores algorítmicos visibles únicamente cuando
dos núcleos estructuralmente distintos discrepan sobre la misma entrada.
Dos casos representativos que la compuerta detectó:

1. **Desbordamiento de universo en la cima de la torre.** El núcleo NbE (Ranura B)
   aceptaba `Universe(u32::MAX) : Universe(0)` porque su rama
   `Term::Universe(n)` usaba aritmética ingenua `n + 1`, dando la vuelta
   a 0 en compilaciones de lanzamiento, mientras que el núcleo bidireccional (Ranura A)
   rechazaba correctamente. Ambos núcleos ahora pasan por
   `Level::checked_succ`, devolviendo `None` (→ `UniverseOverflow`)
   cuando el portador concreto alcanza `u32::MAX`. Los portadores simbólicos
   (`Var`/`Succ`/`Max`) no están acotados, por lo que el desbordamiento es imposible por
   construcción.

2. **App sobre una cabeza que no es función.** El núcleo NbE aceptaba
   `App(Universe(MAX-1), x) ≡ Universe(MAX-1)` porque el
   respaldo de `apply_value` descartaba silenciosamente la aplicación. La Ranura A
   rechazaba mediante `NotAFunction`; el colapso silencioso de la Ranura B producía una
   aceptación falsa. Se corrigió introduciendo `Neutral::NStuck(Box<Value>)`:
   las cabezas que no son función se envuelven como `NApp(NStuck(f), x)` para que `def_eq` vea
   la aplicación estructuralmente y nunca iguale `App(stuck, x)`
   con `stuck` a secas. La misma compuerta ahora envuelve `Fst`/`Snd` y
   `J(_, _, scrutinee)` sobre escrutinios no canónicos.

En ambos casos, el error habría llegado en silencio a la compilación de lanzamiento
de NbE. La compuerta diferencial los detectó en la primera ejecución contra
la batería canónica; ambos casos límite ahora son pruebas de regresión fijadas
+ invariantes de pruebas aleatorias basadas en propiedades.

## 5. Ejecución local {#5-running-locally}

```bash
# Predeterminado: ejecuta los tres núcleos e imprime la matriz de veredictos por certificado.
verum audit --differential-kernel

# Salida JSON para consumo automatizado. El informe se escribe en
# target/audit-reports/differential-kernel.json.
verum audit --differential-kernel --format json
```

Sin dependencias externas: los tres núcleos están en proceso en Rust.
Se ejecuta en ~5 ms sobre la batería canónica.

## 6. Integración en CI {#6-wiring-in-ci}

Forma parte de `verum audit --bundle` (la auditoría general).

```yaml
- name: Three-kernel differential
  run: verum audit --differential-kernel
```

Modo de fallo en CI: el informe enumera cada certificado con discrepancia indicando
qué núcleos lo aceptaron y cuáles lo rechazaron. Investigación para depuración:

1. Lea el `term` y el `claimed_type` del certificado en la batería del
   lado del núcleo (el registro de la batería canónica).
2. Ejecute paso a paso los núcleos discrepantes de forma independiente. Cada núcleo tiene
   su propio punto de entrada `verify`; marque el paso de reducción que falla.
3. El núcleo que produce el veredicto *incorrecto* según las reglas de tipado
   (`docs/research/proof-tree-formalization.md`) es el que contiene el error.

## 7. Mantenimiento {#7-maintenance}

Al **añadir un certificado** a la batería canónica:

1. Añada un `CanonicalCert::accept(id, term, claimed_type)` (o
   `::reject(...)`) al registro de la batería canónica. Cada
   certificado lleva su resultado esperado mediante el campo
   `expected_outcome: bool`, por lo que no hay una tabla paralela de
   veredictos que mantener sincronizada.
2. Ejecute `verum audit --differential-kernel` y
   `verum audit --differential-lean-checker`. Ambas compuertas deben
   alcanzar concordancia unánime, Y las pruebas de cordura por núcleo
   deben coincidir con `cert.expected_outcome`, antes de fusionar.

Al **encontrar una discrepancia entre núcleos**:

1. Audite el informe para ver *qué* ranura discrepa.
2. Contraste el veredicto de la Ranura A con las reglas de tipado:
   la Ranura A es la base confiable, así que debería ser correcta a menos que hayan
   cambiado las propias reglas de tipado.
3. Corrija la ranura con comportamiento erróneo. Documente el defecto en el registro
   de auditoría (`docs/architecture/verum-kernel-audit.md` — aún no redactado).
4. Confirme que la discrepancia pasa a ser unánime.

## 8. Referencias cruzadas {#8-cross-references}

- [Núcleo confiable](./trusted-kernel.md) — Ranura A.
- [Comprobador diferencial en Lean](./differential-lean-checker.md) —
  el complemento entre lenguajes (núcleo de la base confiable ↔
  ReferenceChecker en Lean sobre la misma batería canónica).
- Para la cobertura por backend de los esquemas de reglas exportados, véase [Verificación con demostradores externos](./external-prover-verification.md).
- [Interfaz CLI de `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabla completa de opciones de auditoría.
