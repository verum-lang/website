---
sidebar_position: 7
title: Registro de puentes de Diakrisis
description: "Superficie de frontera confiable: admisiones explícitas y nombradas que exponen en el núcleo de Verum resultados de teoría de tipos bloqueados por prepublicación."
locale: "es"
canonicalId: "verification/diakrisis-bridge-roster"
canonicalSha256: "480f10170612960f"
slug: "/es/docs/verification/diakrisis-bridge-roster"
---

# Registro de puentes de Diakrisis {#diakrisis-bridge-roster}

El mecanismo de **puente de Diakrisis** hace que las dependencias de prepublicación en el
núcleo de Verum sean **explícitas en la superficie del núcleo** en lugar de quedar silenciosas
en los cuerpos de las pruebas. Cada admisión de puente nombra un resultado específico de Diakrisis
(párrafo + número de teorema) y se expone mediante la pista de auditoría
[`BridgeAudit`](#bridgeaudit-api).

## Inicio rápido {#quick-start}

Modela un registro de puentes que empareja cada identificador de puente con su veredicto de descarga:

```verum
/// Bridge witness record pairing a named bridge entry with its verification verdict.
type BridgeVerdict is Proved | Pending;

type BridgeEntry is {
    id: Text,
    verdict: BridgeVerdict,
};

fn count_proved(entries: &List<BridgeEntry>) -> Int {
    let mut n = 0;
    let mut i = 0;
    while i < entries.len() {
        if entries[i].verdict is BridgeVerdict.Proved {
            n = n + 1;
        }
        i = i + 1;
    }
    n
}

fn main() {
    let roster: List<BridgeEntry> = [
        BridgeEntry { id: "B01", verdict: BridgeVerdict.Proved },
        BridgeEntry { id: "B02", verdict: BridgeVerdict.Proved },
    ];
    let proved = count_proved(&roster);
    assert_eq(proved, 2);
    print(f"diakrisis-bridge roster proved = {proved}/{roster.len()}");
}
```

## ¿Por qué puentes? {#why-bridges}

Cuando un núcleo de pruebas encuentra una obligación de teoría de tipos fuera de
su fragmento decidible, una elección binaria entre **rechazar** (la prueba falla)
y **admitir silenciosamente** (una suposición implícita descarga el objetivo) no
es aceptable para un asistente de pruebas auditable.

Las admisiones de puente con nombre ofrecen una tercera opción: el núcleo
registra QUÉ resultado de Diakrisis se admite, clasifica su régimen algorítmico
de decidibilidad, produce una pista de auditoría estructurada y expone la
dependencia a auditores externos mediante `verum audit --bridge-admits`.

## Registro {#roster}

El inventario completo de admisiones de puente en
`verum_kernel::diakrisis_bridge::BridgeId` respeta la tricotomía de decidibilidad
de Diakrisis §16 (`DecidableOnDConv`, `UndecidableRequiresWitness` y
`ConditionalAxiom`):

| `BridgeId` | Cadena de auditoría | Régimen de decidibilidad | Resultado de Diakrisis | Consumidor en el núcleo |
|---|---|---|---|---|
| `ConfluenceOfModalRewrite` | `diakrisis-16.10` | `DecidableOnDConv` | Teoremas 16.5 y 16.10 (confluencia de reescritura modal en `D_conv`) | `verum_kernel::round_trip::canonical_form` |
| `QuotientCanonicalRepresentative` | `diakrisis-16.10-dconv` | `DecidableOnDConv` | Teoremas 16.5 y 16.10 (selector canónico de cociente restringido a `D_conv`) | `admit_quotient_canonical_representative` / `select_quotient_representative` |
| `GeneralGaugeEquivalenceWitness` | `diakrisis-16.7-witness` | `UndecidableRequiresWitness` | Teorema 16.7 (indecidibilidad general de `~_gauge`) + Teorema 16.6 (verificación `Σ₁` de testigos) | `admit_general_gauge_equivalence_with_witness` / `select_quotient_representative` |
| `CohesiveAdjunctionUnitCounit` | `diakrisis-14.3` | `ConditionalAxiom` | Teorema 14.3 (triple adjunción cohesiva `(∫ ⊣ ♭ ⊣ ♯)`) | `admit_cohesive_adjunction_unit_counit` |
| `EpsMuTauWitness` | `diakrisis-A-3` | `ConditionalAxiom` | Proposición 5.1 [C] / MSFS `(O-AC2)` / Axioma A-3 (testigo `τ` de `σ_α / π_α`) | `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final` |
| `DrakeReflectionExtended` | `diakrisis-131.L4` | `ConditionalAxiom` | Lema 131.L4 (reflexión de Drake extendida más allá de `κ_2`) | `verum_kernel::universe_ascent::check_universe_ascent_v2` |

### Diakrisis 16.10 — Confluencia de la reescritura modal {#diakrisis-16-10-confluence-of-modal-rewrite}

**Enunciado** (prepublicación, parafraseado): el sistema de reescritura sobre
los operadores modales `Box`, `Diamond`, `Shape`, `Flat`, `Sharp` (modalidades
cohesivas) es confluente y canonizable sobre el fragmento convergente `D_conv`
(Definición 16.3a, Teoremas 16.5 y 16.10). Dos reducciones distintas de un
término modal en `D_conv` confluyen en un reducto común posterior.

**Por qué depende de la prepublicación**: la demostración se apoya en la
interacción de la triple adjunción cohesiva `(∫ ⊣ ♭ ⊣ ♯)` con la regla de
necesitación `Box`/`Diamond`, para la cual no existe un algoritmo estructural
de reducto común dentro del núcleo. La prepublicación de Diakrisis contiene la
prueba; el núcleo registra una admisión de puente explícita mientras el
algoritmo estructural permanezca externo.

**Dónde se invoca**: `verum_kernel::round_trip::canonical_form` — cuando se
agota el presupuesto de iteraciones (`CANONICALIZE_ITERATION_BUDGET = 64`),
`admit_confluence_of_modal_rewrite` registra
`BridgeId::ConfluenceOfModalRewrite` (`diakrisis-16.10`).

**Ruta de promoción**: reemplazar el cuerpo de
`admit_confluence_of_modal_rewrite` por el cálculo estructural del reducto
común pasa los puntos de llamada previamente admitidos de
`audit = {diakrisis-16.10}` a `audit = {}`, reduciendo de forma monótona la
frontera de confianza.

### Diakrisis 16.10 (`D_conv`) — Representante canónico de cociente {#diakrisis-16-10-dconv-quotient-canonical-representative}

**Enunciado**: selección decidible de representante canónico para
`Quotient(base, equiv)` **estrictamente restringida al fragmento convergente
`D_conv`** (Definición 16.3a, Teoremas 16.5 y 16.10).

**Frontera crítica**: este puente NO DEBE citar el Teorema 16.7. El Teorema
16.7 demuestra lo contrario: que la equivalencia general `~_gauge` es
algorítmicamente indecidible incluso para teorías finitamente axiomatizadas
(mediante Novikov–Boone / Adian–Rabin). Las presentaciones finitamente
axiomatizadas generales y las recursivamente enumerables se rechazan con
`QuotientSelectionError::UndecidableOutsideDConv` sin mutar `BridgeAudit`.

**Precondiciones (`ConvergentFragmentCert`)**: `check_d_conv_membership` y
`admit_quotient_canonical_representative` verifican los tres requisitos de la
Definición 16.3a antes de registrar `diakrisis-16.10-dconv`:

1. `presentation` es `EquationalPresentation::GroundCongruenceClosure` o un
   `EquationalPresentation::ConvergentTrs` certificado (reglas orientadas,
   certificado de confluencia no vacío y medida de terminación bien fundada) —
   nunca `GeneralFinitelyAxiomatized` ni `RecursivelyEnumerable`.
2. `finite_skeleton_objects` es un esqueleto finito no vacío de objetos para
   `Syn_fin(α)`.
3. `gauge_orbit_bound` es una cota superior finita positiva para
   `|Orb_D(α)|`.

**Dónde se invoca**: `admit_quotient_canonical_representative` y el punto de
entrada unificado `select_quotient_representative` bajo
`QuotientSelectionGate::ConvergentDConv`.

### Diakrisis 16.7 / 16.6 — Testigo de equivalencia gauge general {#diakrisis-16-7-16-6-general-gauge-equivalence-witness}

**Enunciado**: fuera de `D_conv`, la equivalencia general `~_gauge` es
algorítmicamente indecidible (Teorema 16.7) y como máximo `Σ₁`-semidecidible
mediante la verificación de un certificado finito explícito de equivalencia
(Teorema 16.6).

**Validación (`GaugeEquivalenceWitness`)**: los llamadores fuera de `D_conv`
proporcionan un `GaugeEquivalenceWitness` con los extremos `(lhs, rhs)`,
`forward_morphism` / `inverse_morphism` no vacíos y testigos de 2-celdas
invertibles `left_round_trip_cell` / `right_round_trip_cell` (rechazando
formaciones `CoreTerm::PathTy` sin probar y extremos `Refl(_)` incompatibles
mediante `QuotientSelectionError::InvalidGaugeWitness` sin mutar
`BridgeAudit`).

**Dónde se invoca**: `admit_general_gauge_equivalence_with_witness` y
`select_quotient_representative` bajo
`QuotientSelectionGate::ExplicitGaugeWitness`, registrando
`BridgeId::GeneralGaugeEquivalenceWitness` (`diakrisis-16.7-witness`).

### Diakrisis 14.3 — Unidad/counidad de la adjunción cohesiva {#diakrisis-14-3-cohesive-adjunction-unit-counit}

**Enunciado**: naturalidad de unidad/counidad para la triple adjunción cohesiva
`(∫ ⊣ ♭ ⊣ ♯)`.

**Por qué depende de la prepublicación**: necesaria para colapsar
`Flat(Sharp(x))` y `Sharp(Flat(x))` en el lado correspondiente de la adjunción.
Diakrisis 14.3 contiene la demostración.

**Dónde se invoca**: `admit_cohesive_adjunction_unit_counit` (sin cablear en
`canonical_form`; reservado para reescrituras de adjunción cohesiva).

### Diakrisis A-3 — Testigo τ de K-Eps-Mu {#diakrisis-a-3-k-eps-mu-τ-witness}

**Enunciado**: construcción del testigo `τ` de `σ_α / π_α` para la regla de
naturalidad `K-Eps-Mu` (Proposición 5.1 [C] / MSFS `(O-AC2)` / Axioma A-3). En
concreto: dados un 2-funtor `M` y una articulación `α`, construir la
equivalencia natural `τ : ε ∘ M ≃ A ∘ ε`.

**Por qué depende de la prepublicación**: el testigo combina el morfismo
`Code_S` con la naturalidad de `Perform_{ε_math}` a través del Axioma A-3. La
prepublicación contiene la construcción completa; su mecanización en el núcleo
está pendiente.

**Dónde se invoca**: `verum_kernel::eps_mu::check_eps_mu_coherence_v3_final`
registra `EpsMuTauWitness` (`diakrisis-A-3`) para cuadrados canónicos de
naturalidad no identidad una vez que aceptan las compuertas estructurales
decidibles.

**Cobertura de compuertas decidibles**: las compuertas de preservación de
profundidad, preservación de variables libres e invariancia bajo
β-normalización son decidibles y no invocan el puente; cubren el fragmento
decidible central más los subcasos de identidad de `K-Adj-Unit/Counit`.

### Diakrisis 131.L4 — Reflexión de Drake extendida {#diakrisis-131-l4-extended-drake-reflection}

**Enunciado**: reflexión de Drake `κ_n → κ_n` en niveles inaccesibles
arbitrarios `n ≥ 3`, más allá del límite ajustado `κ_2` del Teorema 134.T.

**Por qué depende de la prepublicación**: el Teorema 134.T establece que el
universo `κ_2` basta para el modelo de `(∞,2)`-pilas; el Lema 131.L4 extiende
la clausura por reflexión de Drake a niveles superiores de la torre `κ`
mediante un argumento de ascenso multipaso que permanece sin mecanizar en el
núcleo.

**Dónde se invoca**: `verum_kernel::universe_ascent::check_universe_ascent_v2`
admite esto para cualquier ascenso que involucre `KappaN(n)` con `n ≥ 3` o
saltos multipaso `κ_s → κ_t` con `t > s + 1`.

## API de `BridgeAudit` {#bridgeaudit-api}

La pista de auditoría es `verum_kernel::diakrisis_bridge::BridgeAudit`.
Su superficie:

`BridgeAudit` es un recolector opaco de auditoría con las siguientes
operaciones:

| Operación | Efecto |
|---|---|
| `new()` | Construye una auditoría vacía. |
| `record(bridge, context)` | Registra que `bridge` fue admitido en `context`. Idempotente sobre pares `(bridge, context)`. |
| `admits()` | Devuelve las entradas `BridgeAdmit` registradas en orden de inserción. |
| `is_decidable()` | Devuelve `true` si y solo si la pista de auditoría está vacía (sin admisiones de puente registradas). |
| `bridges()` | Devuelve la lista ordenada y sin duplicados de los identificadores `as_audit_str()` registrados en esta pista. |

**Invariante de idempotencia**: `record(bridge, ctx)` es idempotente sobre
pares `(bridge, context)`. El mismo puente invocado desde el mismo punto de
llamada se registra una sola vez.

**Invariante de decidibilidad**: `audit.is_decidable() == audit.admits().is_empty()`.
Una ejecución que concluye dentro del fragmento decidible deja la auditoría
vacía.

## Invariante estrictamente más fuerte {#strict-stronger-invariant}

Todo verificador extendido con puentes es **estrictamente más fuerte** que el
fragmento decidible central:

> ∀ par `p` aceptado por el verificador decidible central, `p` también es
> aceptado por el verificador extendido con puentes con auditoría vacía
> (`audit.is_decidable() == true`).

Los pares que requieren una admisión de puente producen **pistas de auditoría
no vacías**. La frontera de confianza se reduce de forma monótona a medida que
los puentes se sustituyen por algoritmos estructurales dentro del núcleo.

## Flujo de trabajo del auditor {#auditor-workflow}

Los auditores externos usan `verum audit --bridge-admits` (JSON de esquema
versión 1) para enumerar cada teorema de un corpus que depende de una admisión
de puente. Una ejecución limpia informa:

```
scanned files: N
theorems with bridge-admits: 0
  (decidable corpus — every theorem proves within the decidable fragment)
```

Una huella no vacía:

```
scanned files: N
theorems with bridge-admits: 12

by bridge:
  diakrisis-16.10       3
  diakrisis-A-3         9

per-theorem footprint:
  msfs_lemma_3_4_outputs_in_s_s_global   diakrisis-A-3 :: core/math/s_definable/lemma_3_4.vr
  ...
```

## Frontera de exportación de pruebas externas {#foreign-proof-export-boundary}

`verum export` actualmente **rechaza** los destinos de prueba externos
(`lean`, `coq`, `agda`, `dedukti` y `metamath`) antes de crear o modificar
archivos de salida (código de salida `106`), porque la traducción exacta de
proyectos con preservación de enunciados aún no está habilitada. Véase
[Exportación de pruebas](proof-export.md) para los requisitos de admisión y
los destinos actualmente habilitados (`typed-ir` y `owl2-fs`).

Dentro de los componentes internos de renderizado de
`verum_codegen::proof_export`, las admisiones de puente se representan como
suposiciones explícitas a nivel de destino en lugar de derivaciones ocultas:

| Renderizador destino | Representación de una admisión de puente |
|---|---|
| Lean 4 | `axiom diakrisis_16_10 : ...` |
| Coq | `Axiom diakrisis_16_10 : ...` |
| Agda | `postulate diakrisis-16-10 : ...` |
| Dedukti | `diakrisis_16_10 : ...` (símbolo sin cuerpo) |
| Metamath | sentencia de axioma `$a` en la etiqueta correspondiente |

Hasta que la exportación de pruebas externas satisfaga la preservación completa
de enunciados y la reproducción en el verificador destino,
`verum audit --bridge-admits` constituye la pista de auditoría autoritativa para
las suposiciones puente.

## Promoción de un puente a un algoritmo estructural {#v3-promotion-roadmap}

Cuando un puente de Diakrisis se vuelve mecanizable, promoverlo a un algoritmo
dentro del núcleo es un cambio localizado:

1. Sustituir el cuerpo de `admit_<bridge>` por el algoritmo estructural.
2. La maquinaria de `BridgeAudit` no cambia: cada punto de llamada que antes
   registraba una admisión termina sin invocar `audit.record`.
3. El recorrido `verum audit --bridge-admits` informa `0` para el puente
   descargado.
4. Las pistas de auditoría aguas abajo y cualquier futuro exportador de pruebas
   externas dejan de portar una suposición puente para esa regla.

La frontera de confianza se reduce de forma monótona.

## Informes de auditoría {#audit-reports}

La auditoría de `bridge-admits` emite JSON analizable por máquina
(`schema_version: 1`) por la salida estándar cuando se invoca con
`--format json` (redirigible a un archivo como
`audit-reports/bridge-admits.json`). Ejemplo:

```json
{
  "schema_version": 1,
  "scanned_files": 245,
  "total_with_admits": 12,
  "by_bridge": {
    "diakrisis-16.10": 3,
    "diakrisis-A-3": 9
  },
  "rows": [
    {
      "theorem": "msfs_lemma_3_4_outputs_in_s_s_global",
      "file": "core/math/s_definable/lemma_3_4.vr",
      "bridges": ["diakrisis-A-3"]
    }
  ]
}
```

Consumo en CI:

```yaml
- name: La huella de bridge-admits no debe crecer
  run: |
    verum audit --bridge-admits --format json > audit-reports/bridge-admits.json
    # Comparar contra la línea base; fallar si aumentó algún conteo de puentes.
    python3 scripts/audit-bridge-diff.py \
      --baseline baseline/bridge-admits.json \
      --current  audit-reports/bridge-admits.json
```

## Véase también {#see-also}

- [Núcleo confiable](trusted-kernel.md) — referencia de reglas K centrales
- [Honestidad de pruebas](proof-honesty.md) — auditoría de cuerpos de teoremas en todo el corpus
- [Exportación de pruebas](proof-export.md) — destinos de exportación habilitados, rechazo de destinos de prueba externos y fronteras de certificados
- [Axiomas de marco](framework-axioms.md) — atribución `@framework(name, "citation")`
