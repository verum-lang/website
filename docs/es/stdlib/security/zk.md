---
sidebar_position: 9
title: "zk — conocimiento cero Halo2 + STARK"
description: "Halo2 + KZG10 (estilo Plonk sobre BLS12-381) y STARK + FRI (poscuántico, configuración transparente). Dos sistemas complementarios de pruebas de conocimiento cero que comparten un diseño DSL de circuitos."
status: partial
status_detail: "Anillo 5 (domain). Motores Halo2 + KZG10 y STARK + FRI en Verum puro; core-tests/security/zk/halo2/{circuit, prover, srs, verifier} y core-tests/security/zk/stark/{air, prover} pasan bajo el intérprete, mientras que core-tests/security/zk/stark/verifier permanece sin verificar y la paridad con AOT nativo se sigue por separado."
locale: "es"
canonicalId: "stdlib/security/zk"
canonicalSha256: "8234ff952a254806"
slug: "/es/docs/stdlib/security/zk"
---

# `core.security.zk` — sistemas de pruebas de conocimiento cero {#core-security-zk-zero-knowledge-proof-systems}

**Anillo 5 (`domain`) — Motores de pruebas Halo2 + KZG10 y STARK + FRI en Verum puro**

El módulo incluye motores **Halo2 + KZG10** y **STARK + FRI** en Verum puro (`core/security/zk/halo2/engine.vr` y `core/security/zk/stark/engine.vr`) sin capas intermedias en C/C++ ni intrínsecos en tiempo de ejecución sin registrar. Ambos proporcionan constructores de circuitos/AIR, evaluadores iterativos, generación de pruebas y verificación. La tabla muestra las características de los sistemas de pruebas subyacentes.

| Sistema | Configuración | Poscuántico | Tamaño de prueba | Tiempo de verificación | Ideal para |
|---|---|:---:|---|---|---|
| **Halo2 + KZG10** | SRS universal (una ceremonia, cualquier circuito) | ✗ (BLS12-381 + DLog) | ~1–2 KB | ~3–5 ms | pruebas de rollup, agregación recursiva, pruebas de vida corta |
| **STARK + FRI** | transparente (solo elección de cuerpo + hash) | ✓ (solo resistencia a colisiones) | ~50–200 KB | ~5–15 ms | atestaciones de larga duración, despliegues poscuánticos |

Ambos sistemas comparten el **patrón de diseño DSL de circuitos**: el usuario construye una descripción inmutable de la relación a probar (`Circuit` para Halo2, `Air` para STARK) y luego invoca al probador con las entradas de testigo (*witness*). Los artefactos del lado del verificador (`VerifyingKey` / `AirVk`) están direccionados por contenido.

---

## Cuándo elegir cuál {#choosing-a-proof-system}

### Elija Halo2 si {#choose-halo2-if}

* Necesita **pruebas diminutas** en la red (1–2 KB frente a 50–200 KB).
* Necesita **composición recursiva de pruebas**: probar N pruebas en una única prueba externa sucinta, utilizada por los agregadores de rollup.
* Su modelo de confianza acepta una ceremonia única de SRS universal.
* Necesita la máxima velocidad de verificación para un volumen alto de pruebas.

### Elija STARK si {#choose-stark-if}

* Necesita **seguridad poscuántica** de forma nativa. STARK se basa únicamente en la resistencia a colisiones del hash subyacente; no aplican supuestos de retículos ni emparejamientos.
* Necesita una **configuración transparente**: sin ceremonia ni residuos tóxicos.
* Optimiza el rendimiento del probador en GPUs comerciales.
* Su verificador puede absorber entre 50 y 200 KB por prueba.

Los dos sistemas no son mutuamente excluyentes: un despliegue híbrido utiliza Halo2 para rutas calientes de rollup y STARK para atestaciones de archivo de larga duración.

---

## Disposición de circuitos Halo2 {#halo2-circuit-layout}

`core.security.zk.halo2` exporta `CircuitColumnType`, `GateConstraint`, `ConfigureContext`, `Circuit`, `ProvingKey`, `VerifyingKey` y `precompute`. La configuración asigna índices consecutivos de manera independiente a columnas `advice`, `instance`, `fixed` y `selector`. `build(k)` consume la configuración y devuelve sus columnas, selectores, compuertas y búsquedas en orden de declaración. El número de filas es `2^k` y debe caber en un `Int` con signo.

### Inicio rápido {#quick-start}

```verum
mount core.security.zk.halo2.{ConfigureContext, GateConstraint, Gate};

fn main() {
    let mut cfg = ConfigureContext.new();
    let x = cfg.alloc_advice("x");
    let expected = cfg.alloc_instance("public x");
    let selector = cfg.alloc_selector("on");
    let equation = GateConstraint.column(x).sub(GateConstraint.column(expected));
    cfg.add_gate(Gate.new("public equality", selector, [equation]));
    match cfg.build(5) {
        Result.Ok(circuit) => {
            assert(circuit.dimension_exponent() == 5);
            assert(circuit.column_count() == 3 && circuit.gate_count() == 1);
        }
        Result.Err(_) => assert(false, "expected a valid layout"),
    }
}
```

Cada compuerta necesita al menos una restricción. Una búsqueda (*lookup*) necesita un selector asignado y una columna de tabla fija por cada expresión de entrada. `set_membership_constraint` añade una búsqueda de una sola columna y rechaza una tabla de un tipo incorrecto. `gate_count()`, `lookup_count()`, `selector_count()` y `column_count()` inspeccionan la disposición almacenada.

`UniversalSrs.capacity_exponent()` proporciona su exponente de dimensión soportado. `precompute` valida ese exponente frente al circuito antes de derivar las claves de prueba y de verificación. El motor Halo2 en Verum puro (`core/security/zk/halo2/engine.vr`) implementa NTT/INTT de Cooley-Tukey de base 2 en `F_r` de BLS12-381 y LDE sobre coclases, la ceremonia de SRS universal KZG10 (`setup`, `setup_with_entropy`, `verify`, `serialize`, `load`) sobre `G1`/`G2` de BLS12-381, un aplanador y evaluador iterativo (sin recursión) de `GateConstraint`, compuertas personalizadas, booleanidad de selectores, argumentos de permutación de restricciones de copia Plonk, argumentos de búsqueda Halo2, fragmentación del cociente, y apertura multipunto por lotes y verificación por lotes de KZG10.

## STARK + FRI — `core.security.zk.stark` {#stark-fri-core-security-zk-stark}

IOP Reed-Solomon con prueba de bajo grado FRI. Seguro frente a computación cuántica bajo la resistencia a colisiones de la función hash. Configuración transparente. Utilizado por StarkWare, RISC Zero, Plonky3 y diseños recursivos de zk-VM.

### Submódulos {#sub-modules}

```
core/security/zk/stark/
├── air.vr       — DSL AIR: Expr (polinomio sobre celdas de traza) /
│                  TransitionConstraint / BoundaryConstraint /
│                  TraceLayout / AirBuilder / FieldChoice / ProofParams
├── engine.vr    — Motor STARK + FRI en Verum puro (cuerpos, NTT, Merkle, DEEP-ALI, FRI)
├── prover.vr    — StarkProof + prove
└── verifier.vr  — AirVk + verify + verify_batch
```

### AIR — Representación Intermedia Algebraica {#air-algebraic-intermediate-representation}

En un STARK, la afirmación del probador es «existe una *traza* (una secuencia de N filas de K elementos de cuerpo cada una) tal que:

1. cada fila, excepto la última, satisface la *restricción de transición* respecto a su sucesora;
2. algunas celdas específicas satisfacen las *restricciones de frontera*».

La AIR es el *lenguaje* en el que se expresan ambos tipos de restricción: polinomios multivariables de bajo grado sobre las columnas de la traza.

### Elección de cuerpo {#field-choice}

```verum
public type FieldChoice is
    | Goldilocks    // 𝔽_p, p = 2^64 − 2^32 + 1 — Plonky2 / RISC Zero
    | Mersenne31    // 𝔽_p, p = 2^31 − 1 — compatible con SIMD, familia M31
    | BabyBear      // 𝔽_p, p = 2^31 − 2^27 + 1 — compatible con NTT, Plonky3
    | Custom { public modulus: List<Byte> };
```

### Superficie de API {#api-surface}

```verum
mount core.security.zk.stark.{
    Air, AirBuilder, AirError, BoundaryConstraint, Expr,
    FieldChoice, TraceLayout, TransitionConstraint,
};

fn relation() -> Result<Air, AirError> {
    let mut builder = AirBuilder.new(FieldChoice.Goldilocks, TraceLayout.new(4, 2));
    let step = Expr.next(1).sub(Expr.cell(0).mul(Expr.cell(1)));
    builder.add_transition(TransitionConstraint.new("step", step));
    let value: List<Byte> = [0; 8];
    builder.add_boundary(BoundaryConstraint.new("initial", 1, 0, value));
    builder.with_public_input_arity(1).build()
}
```

`build()` consume el constructor. Comprueba el conteo de filas potencia de dos, el conteo positivo de columnas, la longitud en bytes representable y la aridad de entradas públicas. Cada transición puede referenciar la fila actual o la siguiente. Las columnas, las filas de frontera y los exponentes polinómicos se validan antes de devolver la AIR. `prove()` comprueba el conteo de entradas y la forma de la traza antes de solicitar la generación de la prueba. Una fila final parcial informa la longitud real de la traza en bytes y los bytes requeridos por fila.


### Parámetros de prueba {#proof-params}

`ProofParams.{fast, production}` son presupuestos preestablecidos para el equilibrio entre solidez y tamaño:

* `fast()` — 100 bits de solidez, probador rápido. Adecuado para testnet, entornos de desarrollo y pruebas de bajo riesgo.
* `production()` — 128 bits de solidez, probador más lento, pruebas más grandes.

O construya un literal de registro directamente (`ProofParams { blowup_factor, num_queries, grinding_factor }`; los tres campos son `public`).

### Generación y verificación de pruebas {#proof-generation-and-verification}

El motor STARK en Verum puro (`core/security/zk/stark/engine.vr`) implementa la
canalización completa de generación y verificación de pruebas directamente en
Verum sin enlaces externos de probadores:

- **Cuerpos finitos**: Goldilocks (`p = 2^64 - 2^32 + 1`), BabyBear (`2^31 - 2^27 + 1`), extensión cuadrática Mersenne31 `F_{p^2}` (2-adicidad 32) y módulos primos personalizados arbitrarios mediante `BigUint`.
- **Aritmética polinómica y de traza**: NTT/INTT iterativa de Cooley-Tukey de base 2, extensión de bajo grado sobre coclases y evaluación y acotación de grado iterativas en orden prefijo de `AirTerm` (sin recursión).
- **Compromisos y FRI**: árboles Merkle BLAKE3 con separación de dominios según RFC 6962, transcripción de esponja Fiat-Shamir, polinomio de composición DEEP-ALI, plegado FRI, *grinding* de prueba de trabajo y verificación individual o por lotes.

## Módulos relacionados {#related-modules}

* [`core.security.ecc.bls12_381`](/es/docs/stdlib/security/ecc#bls12-381-pairing-friendly-threshold-signatures)
  — backend de emparejamiento para Halo2 + KZG10.
* [`core.hash.crypto.blake3`](/es/docs/stdlib/hash#blake3) —
  backend de compromisos Merkle para STARK.

---

## Referencias {#references}

### Halo2 {#halo2}

* Bowe, Grigg, Hopwood, «[Halo: Recursive Proof Composition without a Trusted Setup](https://eprint.iacr.org/2019/1021)» (2019)
* [Halo2 Book](https://zcash.github.io/halo2/) — Zcash Foundation
* Kate, Zaverucha, Goldberg, «Constant-Size Commitments to Polynomials and Their Applications» (KZG10, 2010)
* Gabizon, Williamson, Ciobotaru, «[PLONK: Permutations over Lagrange-bases for Oecumenical Noninteractive arguments of Knowledge](https://eprint.iacr.org/2019/953)» (2019)

### STARK {#stark}

* Ben-Sasson, Bentov, Horesh, Riabzev, «[Scalable, transparent and post-quantum secure computational integrity](https://eprint.iacr.org/2018/046)» (2018)
* Ben-Sasson, Bentov, Horesh, Riabzev, «[Fast Reed-Solomon Interactive Oracle Proofs of Proximity](https://eccc.weizmann.ac.il/report/2017/134/)» (FRI, 2018)
* StarkWare, «[Cairo — a Turing-complete STARK-friendly CPU architecture](https://eprint.iacr.org/2021/1063)» (2021)
