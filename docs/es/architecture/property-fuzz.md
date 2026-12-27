---
sidebar_position: 13
title: Fuzzing basado en propiedades
description: "Fuzzing de propiedades basado en mutaciones y generativo sobre el repertorio de semillas de la batería canónica. Cada iteración elige una semilla, muestrea una cadena de 1 a 3 mutaciones, la aplica y ejecuta el mutante a través del registro de núcleos predeterminado (Ranura A / B / C). Las discrepancias se reducen automáticamente a un caso mínimo de fallo; el sesgo de muestreo es observable mediante instrumentación de cobertura por mutación, por semilla y por distribución de longitudes de cadena."
locale: "es"
canonicalId: "architecture/property-fuzz"
canonicalSha256: "2cc10259523cf037"
slug: "/es/docs/architecture/property-fuzz"
---

# Fuzzing basado en propiedades {#property-fuzz}

> Estado: compuerta de CI crítica. 500 iteraciones de fuzzing en cada
> lanzamiento. Las discrepancias se reducen automáticamente a un caso mínimo
> de fallo para su triaje; la instrumentación de cobertura expone el sesgo
> de muestreo cuando la compuerta pasa.

## Inicio rápido {#quick-start}

Ejecute una propiedad algebraica determinista de involución (`reverse(reverse(xs)) == xs`) representativa de los invariantes de pruebas basadas en propiedades y fuzzing de Verum:

```verum
/// Deterministic property invariant: reversing a list twice restores the original sequence.
fn reverse_ints(xs: &List<Int>) -> List<Int> {
    let mut out: List<Int> = List.new();
    let mut i = xs.len();
    while i > 0 {
        i = i - 1;
        out.push(xs[i]);
    }
    out
}

fn main() {
    let orig: List<Int> = [3, 1, 4, 1, 5];
    let rev = reverse_ints(&orig);
    let twice = reverse_ints(&rev);
    assert_eq(twice, orig);
    print(f"property-fuzz involution ok: len={twice.len()}");
}
```

## 1. Por qué existe esta compuerta {#1-why-this-gate-exists}

La batería canónica de 24 certificados ejercita la superficie curada: las
formas que el autor del núcleo pensó en probar. Pero un núcleo puede coincidir
en cada certificado curado y aun así divergir en un caso límite que el
curador nunca consideró. Dos núcleos algorítmicamente distintos que
comparten una ruta de rechazo rápido son el punto ciego clásico: ambos
rechazan pronto la misma familia de términos mal formados y parecen
idénticos, mientras difieren sutilmente en formas casi bien tipadas.

El **fuzzing basado en propiedades** es el complemento de cola larga: toma
los certificados canónicos de la ruta de aceptación como **semillas**, aplica
mutaciones estructurales (de 1 a 3 por iteración) y ejecuta cada mutante a través
de todos los núcleos registrados. El invariante de la propiedad es:

> *Para todo mutante, todo núcleo registrado alcanza el mismo
> veredicto (aceptar o rechazar).*

La discrepancia es la señal de fallo de auditoría: un error de implementación
del núcleo es exactamente ese caso. Las 500 iteraciones se ejecutan puramente
en proceso, sin dependencias externas, manteniendo la compuerta ligera en CI.

Esta compuerta complementa a
[`--differential-kernel`](./three-kernel-differential.md) (que
ejecuta la batería canónica *curada* a través del mismo registro)
y a [`--differential-lean-checker`](./differential-lean-checker.md)
(que ejecuta la batería curada entre lenguajes Rust↔Lean).

## 2. Arquitectura {#2-architecture}

```
        seed_certificates() (15 certs canónicos de ruta de aceptación +
                             1 semilla más profunda del combinador K construida a mano = 16 semillas)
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
        MultiVerdict { agreement: Incomplete|Unanimous|UnanimousReject|Disagreement }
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

## 3. Repertorio de semillas {#3-seed-roster}

El conjunto de semillas procede de los **certificados de ruta de aceptación de la
batería canónica**: los 15 certificados que todo núcleo registrado acepta. Esto
comparte el repertorio de semillas con `--differential-kernel`: una regresión
en cualquiera de las dos compuertas ejercita la misma superficie de términos.

Se amplía con una semilla adicional construida a mano —el **combinador K**
(`λA. λB. λa. λ_. a` con tipo `ΠA. ΠB. Πa. Π_. A`)—, que tiene
anidamiento de 4 ligadores, más profundo que cualquier elemento de la batería canónica.
Esto da margen a las cadenas de mutación para alcanzar formas nuevas que las
semillas canónicas superficiales no podrían producir por sí solas.

Total: 16 semillas. Añadir un nuevo certificado de ruta de aceptación a la batería
canónica lo incorpora automáticamente al repertorio de semillas de fuzzing.

## 4. Gramática de mutaciones {#4-mutation-grammar}

11 mutaciones cubren los bordes críticos del núcleo:

| Mutación | Qué hace | Efecto típico |
|----------|----------|---------------|
| `LiftAllUniverses { delta }` | Suma `delta` a cada `Universe(level)` TANTO en término como en tipo, recorriendo los sumandos `Concrete` de `Level::Succ`/`Max` | Suele preservar la tipabilidad (prueba de acumulatividad) |
| `LiftTermUniversesOnly { delta }` | Eleva únicamente los universos del lado del término | Suele romperse: ambos núcleos DEBEN rechazar de forma idéntica |
| `LiftClaimedTypeUniversesOnly { delta }` | Eleva únicamente los universos del lado del tipo | Suele romperse: lo mismo |
| `ReplaceTermWithUniverseZero` | Sustituye el término por `Universe(Concrete(0))` | Suele romperse |
| `ReplaceClaimedTypeWithUniverseZero` | Sustituye el tipo por `Universe(Concrete(0))` | Suele romperse |
| `ReplaceTermWithFreeVariable { idx }` | Sustituye el término por `Var(idx)` (libre en contexto vacío) | DEBE rechazar como `UnboundVariable` |
| `AppToNonFunction` | Envuelve el término en `App(term, Universe(0))` | DEBE rechazar (`App` sobre no-función) |
| `WrapTermInExtraLam { domain }` | Envuelve el término en una capa lambda adicional | Suele romperse (cambia el tipo del término) |
| `SwapTermAndType` | Intercambia los campos `term` y `claimed_type` | Suele romperse |
| `PiDomainToUniverseZero` | Sustituye el dominio del ligador Pi superior por `Universe(0)` | A menudo rompe la compatibilidad del cuerpo |
| `LamDomainToUniverseZero` | Sustituye el dominio del ligador Lam superior por `Universe(0)` | A menudo se rompe |

Una **cadena de mutación** consta de 1 a 3 mutaciones aplicadas en secuencia.
Las cadenas > 3 se saturan (las mutaciones dejan de producir formas nuevas) y
desperdician presupuesto de CI. `MAX_MUTATION_CHAIN_LEN = 3` es la constante.

## 5. Determinismo y reproducibilidad {#5-determinism-reproducibility}

El PRNG es xorshift64* inicializado con la constante `base_seed` de la campaña
(`0xA174_F022_5EE7_DEAD`). Sin dependencia del crate `rand`:
el núcleo mantiene mínima su superficie de dependencias.

**Misma semilla → misma secuencia de mutantes.** Una discrepancia hallada en CI
es bisectable volviendo a ejecutar localmente con la semilla registrada; la
terna exacta `(iteration, seed_index, chain_tags)` en el informe de auditoría
identifica unívocamente al mutante fallido.

## 6. Reducción (shrinking) {#6-shrinking}

Cuando se encuentra una discrepancia, el arnés **reduce automáticamente**
la cadena a un caso mínimo de fallo.

Algoritmo: eliminación voraz de 1 elemento, repetida hasta alcanzar un punto fijo. En
cada paso intenta eliminar una mutación de la cadena (en cada
posición) y vuelve a ejecutar a través del registro. La primera eliminación
que *preserva* la discrepancia pasa a ser la nueva cadena;
se itera. Termina cuando ninguna eliminación de un solo elemento preserva
la discrepancia.

Para `MAX_MUTATION_CHAIN_LEN = 3` esto requiere como máximo 6 llamadas al registro
por reducción: un coste despreciable frente al presupuesto de tiempo de ejecución de CI.

Una cadena reducida a vacía es la clase de error de mayor prioridad: la
semilla por sí sola ya discrepa, lo que significa que la deriva de implementación
del núcleo existe sobre la superficie curada *sin mutar*. Esto se notifica
de forma diferenciada en la salida de auditoría.

## 7. Instrumentación de cobertura {#7-coverage-instrumentation}

Se registran tres ejes de cobertura para cada campaña:

* **`per_mutation_hits`**: recuento por etiqueta de mutación. Una
  mutación con cero impactos tras 500 iteraciones es sospechosa (probablemente
  un error en `sample_mutation` o un renombrado de etiqueta).
* **`per_seed_hits`**: recuento por índice de semilla. En una campaña de
  500 iteraciones sobre 16 semillas, cada semilla debería tener ≈ 31
  impactos (planificación por turnos o *round-robin*).
* **`chain_length_distribution`**: histograma de longitudes de cadena
  observadas. El índice `i` contiene el recuento de iteraciones cuya cadena
  tuvo longitud `i+1`. La distribución debería ser aproximadamente uniforme sobre
  1..=`MAX_MUTATION_CHAIN_LEN`.

Se muestra en la salida en formato plano cuando la compuerta **pasa**:
detecta el sesgo de muestreo antes de que oculte un error del núcleo.

## 8. Defectos que esta compuerta está diseñada para detectar {#8-defects-this-gate-is-designed-to-catch}

Las clases de errores que esta compuerta detecta y que
`--differential-kernel` (batería curada) no puede detectar:

* **Desplazamiento de De Bruijn erróneo en un núcleo**: un desplazamiento que
  concuerda consigo mismo pero discrepa de un núcleo basado en
  clausuras. Las cadenas de mutación que elevan universos en profundidad
  ejercitan la cascada de desplazamientos.
* **Error por uno (*off-by-one*) en aritmética de universos**: toda
  cadena encabezada por `LiftAllUniverses` sondea la escalera de universos.
* **Deriva de η-equivalencia**: `WrapTermInExtraLam` produce formas
  η-redex; un núcleo al que le falte η-equivalencia diverge.
* **Captura por sustitución en ligadores sombreados**: las reescrituras
  encadenadas de dominio (`PiDomainToUniverseZero` seguido de
  `WrapTermInExtraLam`) construyen el patrón de sombreado.

## 9. Ejecución local {#9-running-locally}

```bash
verum audit --differential-kernel-fuzz

# Salida JSON (detalles completos de discrepancias + matriz de cobertura).
verum audit --differential-kernel-fuzz --format json
```

Salida (extracto — compuerta aprobada):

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

Forma parte de `verum audit --bundle`. Sin dependencias externas:
completamente en Rust dentro del mismo proceso.

```yaml
- name: Property fuzz over kernel registry
  run: verum audit --differential-kernel-fuzz
```

## 11. Mantenimiento {#11-maintenance}

**Añadir una semilla**: añade un certificado de ruta de aceptación a la batería
canónica. El repertorio de semillas de fuzzing lo recoge automáticamente.

**Añadir una mutación**:

1. Añade una variante al enum `Mutation` en el módulo
   `differential-fuzz`.
2. Implementa su rama `apply_mutation`.
3. Extiende la etiqueta diagnóstica estable de la variante.
4. Extiende `sample_mutation` para seleccionarla.
5. Ejecuta `verum audit --differential-kernel-fuzz`; la nueva etiqueta
   debería aparecer en la matriz de cobertura con impactos distintos de cero.

**Triaje de una discrepancia**:

1. Lee los detalles de la discrepancia más la cadena mínima reducida del
   informe de auditoría.
2. Reconstruye el mutante aplicando la cadena mínima a
   `seed_certificates()[seed_index]`.
3. Depura paso a paso los núcleos en desacuerdo de forma independiente: el núcleo
   que produce el veredicto erróneo según las reglas de tipado en
   `crates/verum_kernel/src/proof_tree.rs` y
   `crates/verum_proof/src/proof_checker.rs` es el que tiene el error.
4. Añade un certificado de regresión que refleje el mutante mínimo a la
   batería canónica para que el error nunca vuelva a reaparecer en silencio.

## 12. Referencias cruzadas {#12-cross-references}

- [Núcleo confiable](./trusted-kernel.md) — Ranura A.
- [Diferencial de tres núcleos](./three-kernel-differential.md) —
  la compuerta hermana sobre la batería curada (mismo registro, distinta
  distribución de entradas).
- [Verificador diferencial en Lean](./differential-lean-checker.md) —
  complemento entre lenguajes.
- [Superficie CLI de `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabla completa de indicadores de auditoría.
