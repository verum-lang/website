---
sidebar_position: 13
title: Fuzzing basado en propiedades
description: "Fuzzing basado en propiedades por mutación + generativo sobre el elenco de semillas de la batería canónica. Cada iteración elige una semilla, muestrea una cadena de 1–3 mutaciones, la aplica y ejecuta el mutante a través del registro de núcleos predeterminado (Ranura A / B / C). Las discrepancias se reducen automáticamente a un caso mínimo de fallo; el sesgo de muestreo es observable mediante instrumentación de cobertura por mutación, por semilla y de distribución de longitud de cadena."
locale: "es"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "3a512a5c00f4e72e"
slug: "/es/docs/architecture/property-fuzz"
---

# Fuzzing basado en propiedades {#property-fuzz}

> Estado: puerta de CI fundamental. 500 iteraciones de fuzzing en cada
> lanzamiento. Las discrepancias se reducen automáticamente a un caso
> mínimo de fallo para su triaje; la instrumentación de cobertura expone
> el sesgo de muestreo cuando la puerta pasa.

## 1. Por qué existe esta puerta {#1-why-this-gate-exists}

La batería canónica de 24 certificados ejercita la superficie curada — las
formas que el autor del núcleo pensó en probar. Sin embargo, un núcleo puede
coincidir en cada certificado curado y divergir en un caso límite que el
curador nunca consideró. Dos núcleos algorítmicamente distintos que comparten
una ruta de rechazo rápido son el punto ciego clásico: ambos rechazan
tempranamente la misma familia de términos malformados y parecen idénticos,
mientras difieren sutilmente en formas casi bien tipadas.

El **fuzzing basado en propiedades** es el complemento de cola larga: toma
los certificados canónicos de la ruta de aceptación como **semillas**, aplica
mutaciones estructurales (1–3 por iteración) y ejecuta cada mutante a través
de cada núcleo registrado. El invariante de propiedad es:

> *Para todo mutante, todo núcleo registrado alcanza el mismo
> veredicto (aceptar o rechazar).*

Una discrepancia es la señal de fallo de auditoría — un error de implementación
del núcleo es exactamente ese caso. 500 iteraciones se ejecutan en ~50ms;
económico en CI y denso en detección de errores.

La puerta complementa a
[`--differential-kernel`](./three-kernel-differential.md) (que
ejecuta la batería canónica *curada* a través del mismo registro)
y a [`--differential-lean-checker`](./differential-lean-checker.md)
(que ejecuta la batería curada entre lenguajes Rust↔Lean).

## 2. Arquitectura {#2-architecture}

```
        seed_certificates() (16 certificados canónicos de ruta de aceptación +
                             1 semilla más profunda de combinador K construida a mano)
                       ↓
     [iteración N — seed[N % seeds.len()]]
                       ↓
     sample_mutation_chain(rng, MAX_MUTATION_CHAIN_LEN=3)
                       ↓
        chain = [m₁, m₂, m₃]    ← 1–3 mutaciones de una gramática de 11
                       ↓
     apply_mutation_chain(seed, chain)
                       ↓
     mutant : Certificate
                       ↓
     KernelRegistry::default().verify_all(&mutant)
                       ↓
        MultiVerdict { agreement: Unanimous|UnanimousReject|Disagreement }
                       ↓
     ┌── Unanimous → coverage++  ─────────────────────────┐
     ├── UnanimousReject → coverage++  ───────────────────┤
     └── Disagreement → SHRINK ──────────────────────────►│
                       ↓                                   │
            shrink_disagreement(registry, seed, chain)     │
                       ↓                                   │
            ShrinkReport { minimal_chain, steps_taken }    │
                       ↓                                   │
                       └───────────────────────────────────┘
                       ↓
     FuzzCampaignReport (veredictos + informes de reducción + cobertura)
```

## 3. Elenco de semillas {#3-seed-roster}

El conjunto de semillas procede de los **certificados de ruta de aceptación
de la batería canónica** — los 15 certificados que todo núcleo registrado
acepta. Esto comparte el elenco de semillas con `--differential-kernel`: una
regresión en cualquiera de las dos puertas ejercita la misma superficie de términos.

Se amplía con una semilla adicional construida a mano — el **combinador K**
(`λA. λB. λa. λ_. a` de tipo `ΠA. ΠB. Πa. Π_. A`) — que tiene
4 niveles de anidamiento de ligadores, más profundo que cualquier elemento de
la batería canónica. Esto da margen a las cadenas de mutación para alcanzar
formas novedosas que las semillas canónicas superficiales no podrían producir
por sí solas.

Total: 16 semillas. Añadir un nuevo certificado de ruta de aceptación a la
batería canónica lo añade automáticamente al elenco de semillas de fuzzing.

## 4. Gramática de mutaciones {#4-mutation-grammar}

11 mutaciones cubren los bordes fundamentales del núcleo:

| Mutación | Qué hace | Efecto típico |
|----------|----------|---------------|
| `LiftAllUniverses { delta }` | Sumar `delta` a cada `Universe(level)` TANTO en el término como en el tipo, recorriendo sumandos `Concrete` de `Level::Succ`/`Max` | Suele preservar la tipabilidad (prueba de acumulatividad) |
| `LiftTermUniversesOnly` | Elevar únicamente los universos del lado del término | Suele fallar — ambos núcleos DEBEN rechazar de forma idéntica |
| `LiftClaimedTypeUniversesOnly` | Elevar únicamente los universos del lado del tipo | Suele fallar — ídem |
| `ReplaceTermWithUniverseZero` | Reemplazar el término por `Universe(Concrete(0))` | Suele fallar |
| `ReplaceClaimedTypeWithUniverseZero` | Reemplazar el tipo por `Universe(Concrete(0))` | Suele fallar |
| `ReplaceTermWithFreeVariable { idx }` | Reemplazar el término por `Var(idx)` (libre en contexto vacío) | DEBE rechazar como `UnboundVariable` |
| `AppToNonFunction` | Envolver el término en `App(term, Universe(0))` | DEBE rechazar (App sobre no-función) |
| `WrapTermInExtraLam { domain }` | Envolver el término en una capa lambda adicional | Suele fallar (cambia el tipo del término) |
| `SwapTermAndType` | Intercambiar los campos `term` y `claimed_type` | Suele fallar |
| `PiDomainToUniverseZero` | Reemplazar el dominio del ligador Pi superior por `Universe(0)` | A menudo rompe la compatibilidad del cuerpo |
| `LamDomainToUniverseZero` | Reemplazar el dominio del ligador Lam superior por `Universe(0)` | A menudo rompe |

Una **cadena de mutación** consta de 1–3 mutaciones aplicadas en secuencia.
Las cadenas > 3 se saturan (las mutaciones dejan de producir formas novedosas) y
desperdician presupuesto de CI. `MAX_MUTATION_CHAIN_LEN = 3` es la constante.

## 5. Determinismo + reproducibilidad {#5-determinism-reproducibility}

El PRNG es xorshift64* inicializado con la constante `base_seed` de la
campaña (`0xA174_F022_5EE7_DEAD`). Sin dependencia del crate `rand` —
el núcleo mantiene mínima su superficie de dependencias.

**Misma semilla → misma secuencia de mutantes.** Una discrepancia encontrada
en CI es bisecable volviendo a ejecutar localmente con la semilla registrada;
la terna exacta `(iteration, seed_index, chain_tags)` del informe de auditoría
identifica de forma única al mutante que falla.

## 6. Reducción (*shrinking*) {#6-shrinking}

Cuando se encuentra una discrepancia, el arnés de pruebas **reduce automáticamente**
la cadena a un caso mínimo de fallo.

Algoritmo: eliminación voraz de 1 elemento, repetida hasta punto fijo. En cada
paso intenta eliminar una mutación de la cadena (cada posición) y vuelve a
ejecutar a través del registro. La primera eliminación que *preserva* la
discrepancia pasa a ser la nueva cadena; se repite. Termina cuando ninguna
eliminación de un solo elemento preserva la discrepancia.

Para `MAX_MUTATION_CHAIN_LEN = 3`, esto toma como máximo 6 llamadas al registro
por reducción — un coste despreciable frente al presupuesto de ejecución de CI.

Una cadena reducida a vacía es la clase de error de mayor prioridad: la
semilla por sí sola discrepa, lo que significa que la deriva en la implementación
del núcleo existe sobre la superficie curada *sin mutar*. Esto se notifica
de forma diferenciada en la salida de auditoría.

## 7. Instrumentación de cobertura {#7-coverage-instrumentation}

Se registran tres ejes de cobertura para cada campaña:

* **`per_mutation_hits`** — conteo por etiqueta de mutación. Una mutación
  con cero aciertos en 500 iteraciones es sospechosa (probable error en
  `sample_mutation` o renombrado de etiqueta).
* **`per_seed_hits`** — conteo por índice de semilla. En una campaña de
  500 iteraciones sobre 16 semillas, cada semilla debería tener ≈ 31 aciertos
  (planificación por turnos rotatorios).
* **`chain_length_distribution`** — histograma de longitudes de cadena
  observadas. El índice `i` guarda el conteo de iteraciones cuya cadena
  tuvo longitud `i+1`. La distribución debería ser aproximadamente uniforme
  sobre 1..=`MAX_MUTATION_CHAIN_LEN`.

Se muestra en la salida en formato plano cuando la puerta **pasa** —
detecta sesgos de muestreo antes de que oculten un error del núcleo.

## 8. Defectos que esta puerta está diseñada para detectar {#8-defects-this-gate-is-designed-to-catch}

Las clases de errores que esta puerta detecta y que `--differential-kernel`
(batería curada) no puede:

* **Desplazamiento de de Bruijn incorrecto en un núcleo** — un desplazamiento
  que concuerda consigo mismo pero discrepa de un núcleo basado en clausuras.
  Las cadenas de mutación que elevan universos en profundidad ejercitan la
  cascada de desplazamientos.
* **Error por uno (*off-by-one*) en aritmética de universos** — toda cadena
  encabezada por `LiftAllUniverses` sondea la escalera de universos.
* **Deriva en equivalencia η** — `WrapTermInExtraLam` produce formas de
  redex η; un núcleo sin equivalencia η diverge.
* **Captura por sustitución en ligadores sombreados** — reescrituras
  encadenadas de dominio (`PiDomainToUniverseZero` y luego
  `WrapTermInExtraLam`) construyen el patrón de sombreado.

## 9. Ejecución local {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# Salida JSON (detalles completos de discrepancias + matriz de cobertura).
verum audit --differential-kernel-fuzz --format json
```

Salida (extracto — puerta aprobada):

```
Differential-kernel fuzz — mutation-based property testing
──────────────────────────────────────────────────────────
Iterations:            500
Base seed:             0xa174f0225ee7dead
Registered kernels:    proof_checker, proof_checker_nbe, kernel_v0
Unanimous accept:      X
Unanimous reject:      Y
✓ Disagreements:       0

Mutation coverage:
  app_to_non_function                       ~45
  lam_domain_to_universe_zero               ~45
  lift_all_universes                        ~45
  lift_claimed_type_universes_only          ~45
  ... (11 mutations, all > 0)

Chain-length distribution: len=1 → 167  len=2 → 167  len=3 → 166
```

## 10. Integración en CI {#10-wiring-in-ci}

Forma parte de `verum audit --bundle`. Sin dependencias externas — íntegramente
en Rust dentro del mismo proceso.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Mantenimiento {#11-maintenance}

**Añadir una semilla**: añada un certificado de ruta de aceptación a la batería
canónica. El elenco de semillas de fuzzing lo incorpora automáticamente.

**Añadir una mutación**:

1. Añada una variante al enum `Mutation` en el módulo de fuzzing
   diferencial.
2. Implemente su rama en `apply_mutation`.
3. Amplíe la etiqueta diagnóstica estable de la variante.
4. Amplíe `sample_mutation` para seleccionarla.
5. Ejecute `verum audit --differential-kernel-fuzz`; la nueva etiqueta
   debería aparecer en la matriz de cobertura con aciertos distintos de cero.

**Triaje de una discrepancia**:

1. Lea los detalles de la discrepancia + la cadena mínima reducida en el
   informe de auditoría.
2. Reconstruya el mutante aplicando la cadena mínima a
   `seed_certificates()[seed_index]`.
3. Ejecute paso a paso los núcleos en desacuerdo de forma independiente — el
   núcleo que produzca el veredicto incorrecto según las reglas de tipado
   (`docs/research/proof-tree-formalization.md`) es el error.
4. Añada un certificado de regresión que refleje el mutante mínimo a la
   batería canónica para que el error nunca reaparezca en silencio.

## 12. Referencias cruzadas {#12-cross-references}

- [Núcleo confiable](./trusted-kernel.md) — Ranura A.
- [Diferencial de tres núcleos](./three-kernel-differential.md) —
  la puerta hermana sobre la batería curada (mismo registro, distinta
  distribución de entrada).
- [Verificador diferencial en Lean](./differential-lean-checker.md) —
  complemento entre lenguajes.
- [Superficie CLI de `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabla completa de opciones de auditoría.
