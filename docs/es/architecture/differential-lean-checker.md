---
sidebar_position: 11
title: Verificador diferencial en Lean
description: "Compuerta de concordancia certificado a certificado entre el núcleo de base confiable de Verum y un ejecutable independiente en Lean (`verum_replay_checker`). Se ejecuta una batería canónica de 24 certificados en ambos; los veredictos por certificado deben coincidir. Mientras que la reproducción tri-demostrador verifica la forma metateórica de la exportación de solidez, esta compuerta verifica el núcleo operacional: los mismos juicios de aceptación y rechazo que una reimplementación."
locale: "es"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "af94458ade3c550b"
slug: "/es/docs/architecture/differential-lean-checker"
---

# Verificador diferencial en Lean {#differential-lean-checker}

> Estado: compuerta de CI crítica. La batería canónica de 24 certificados se
> ejecuta en el núcleo de base confiable y en el `ReferenceChecker` de Lean en
> cada lanzamiento; la discrepancia de veredicto certificado a certificado hace fallar la auditoría.

## 1. Por qué existe esta compuerta {#1-why-this-gate-exists}

La auditoría de esquemas comprueba el inventario de reglas declarado y exporta
juicios de tipado abstractos. Lean y Coq pueden reproducir los esquemas de reglas
admitidos. Isabelle comprueba el fragmento estructural. Agda registra el inventario.
[Verificación con demostradores externos](./external-prover-verification.md)

El verificador diferencial pregunta si el verificador nativo y su contraparte en
Lean aceptan o rechazan el mismo certificado.

Un error en cualquiera de los dos núcleos que no aflore como una discordancia
de forma metateórica —un desplazamiento de de Bruijn incorrecto, un caso eta
omitido, una sustitución errónea, un error por uno en la aritmética de
universos— es exactamente el tipo de fallo que el verificador metateórico no
puede detectar. La solución de soporte crítico consiste en **ejecutar el mismo
certificado en ambas implementaciones y comparar los veredictos**.

Eso es `--differential-lean-checker`. Véase
[§5](#5-bug-class-this-gate-is-designed-to-catch) para consultar la clase de
errores representativa que saca a la luz este patrón de diseño.

## 2. Los dos núcleos {#2-the-two-kernels}

| Núcleo | Implementación |
|--------|----------------|
| **Base confiable** | El verificador de tipos bidireccional del núcleo sobre un cálculo `Term` de de Bruijn. La autoridad del veredicto. |
| **Referencia en Lean** | Reimplementación independiente en Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) sobre un TAD `Term` estructuralmente idéntico. Refleja las cuatro correcciones DEFECT (completitud $\eta$, guarda de desbordamiento de universos, límite de combustible whnf, validación de que el tipo declarado es un tipo). |

Ambas implementaciones fueron escritas por separado a partir de la misma
especificación abstracta (las reglas de tipado en
`docs/research/proof-tree-formalization.md`, un documento que no existe en
ninguno de los dos repositorios; en su lugar, la especificación reside en
`crates/verum_kernel/src/proof_tree.rs`) — están pensadas para discrepar
únicamente cuando una de ellas tiene un error.

## 3. La batería canónica de 24 certificados {#3-the-24-cert-canonical-battery}

La batería (`canonical_battery` en el crate del núcleo) está diseñada a mano
para ejercitar cada ruta crítica del núcleo y reside en el crate del núcleo como
única fuente de verdad: los mismos 24 certificados fluyen por esta compuerta
(entre lenguajes Rust↔Lean) **y** por la compuerta de N núcleos en proceso
([three-kernel-differential](./three-kernel-differential.md)).
La edición de la batería se realiza en un solo lugar; ambas compuertas recogen
automáticamente la nueva cobertura.

Cubre cuatro ejes ortogonales:

### Fragmento estructural (las partes que ambos núcleos deben aceptar) {#structural-fragment-the-parts-both-kernels-must-accept}

| ID de cert. | Término | Tipo declarado | Motivo |
|-------------|---------|----------------|--------|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ en el universo más bajo |
| `univ-3-in-4` | `Universe(3)` | `Universe(4)` | T-Univ a mitad de la torre |
| `id-at-univ0` | `λ.0` | `Π Universe(0). Universe(0)` | Identidad en el tipo 0 |
| `id-at-univ1` | `λ.0` | `Π Universe(1). Universe(1)` | Identidad en el tipo 1 |
| `polymorphic-id-shape` | `λ. λ. 0` | `Π Universe(0). Π 0. 0` | Identidad polimórfica |
| `pi-form-univ0` | `Π Universe(0). Universe(0)` | `Universe(1)` | T-Pi-Form |
| `app-elim-correct` | `(λ.0) Universe(0)` | `Universe(0)` | T-App-Elim con argumento correcto |
| `nested-binders-deep4` | λ anidado de profundidad 4 | cadena Π correspondiente | Desplazamiento de de Bruijn profundo |
| `const-function` | `λ. λ. 1` | tipo de función constante | Sombreado de variables |
| `eta-redex-via-app` | `(λ.0) (λ.0)` en `Π U(0).U(0)` | forma `λ.0` | Equivalencia η |

### Casos negativos (ambos núcleos deben rechazar) {#negative-cases-both-kernels-must-reject}

| ID de cert. | Motivo del rechazo |
|-------------|--------------------|
| `univ-mismatch` | T-Univ violada: `Universe(0) : Universe(2)` (salta un nivel) |
| `app-on-non-function` | T-App aplicada a algo que no es una función |
| `app-elim-domain-mismatch` | T-App-Elim con tipo de dominio incorrecto |
| `unbound-var-deep` | Índice de de Bruijn más allá de la longitud de Γ |
| `claimed-not-a-type` | `claimed_type` no posee en sí mismo una especie de universo |

### Certificados de límites (batería de regresión) {#boundary-pin-certs-regression-battery}

| ID de cert. | Qué fija |
|-------------|----------|
| `defect-1-mirror` | Captura de sustitución en codominio dependiente |
| `defect-2-univ-max-overflows` | Desbordamiento de universo en `u32::MAX` |
| `defect-2-univ-max-minus-one-ok` | Límite superior de la torre: `MAX-1 : MAX` aceptado |
| `defect-3-mirror` | Introducción de Pi sin comprobación de especie del tipo del ligador |
| `defect-4-claimed-is-value` | Validación de `claimed_type`: debe ser en sí mismo un tipo |
| `defect-4-claimed-is-pi-of-value` | Validación de `claimed_type`, caso anidado |

### Formas polimórficas / de instanciación cruzada {#polymorphic-cross-instantiation-shapes}

| ID de cert. | Motivo |
|-------------|--------|
| `polymorphic-id-applied` | Identidad instanciada en `Universe(0)` |
| `polymorphic-id-instantiated-at-univ1` | Identidad instanciada en `Universe(1)` |
| `nested-app-pipeline` | App anidado con profundidad 3 a través del fragmento estructural |

Total: 24 certificados. La batería es cerrada bajo regresión: cualquier
nuevo defecto encontrado contra el núcleo añade un certificado `defect-N-mirror`.

## 4. El protocolo {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  load_differential_battery()     │
        │  → 24 estructuras BatteryCert    │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌──────────────────┐             ┌────────────────────┐
  │  núcleo de base  │             │  Serializar batería│
  │  confiable       │             │  → archivo JSON    │
  │                  │             └─────────┬──────────┘
  │  Certificate::   │                       │
  │  verify(cert)    │                       ▼
  │  para cada cert. │             ┌────────────────────┐
  │                  │             │  lake build        │
  │  → Vec<Verdict>  │             │  verum_replay_     │
  └────────┬─────────┘             │  checker (exe Lean)│
           │                       └─────────┬──────────┘
           │                                 │
           │                                 ▼
           │                       ┌────────────────────┐
           │                       │  Ejecutar exe Lean │
           │                       │    ruta del binario│
           │                       │    .lake/build/    │
           │                       │    bin/verum_      │
           │                       │    replay_checker  │
           │                       │  → veredictos JSON │
           │                       └─────────┬──────────┘
           │                                 │
           └─────────────────┬───────────────┘
                             ▼
                  ┌──────────────────────┐
                  │  Comprobación cruzada│
                  │  paridad campo ok    │
                  │  certificado a cert. │
                  └──────────┬───────────┘
                             │
                             ▼
                ┌──────────────────────────┐
                │  Total: 24, Concordancias│
                │  24, Discrepancias: 0    │
                └──────────────────────────┘
```

El ejecutable de Lean (`verum_replay_checker`) es un objetivo de Lake
definido en `verification/external/lean/lakefile.toml`. El arnés de auditoría
en Rust lo compila bajo demanda (almacenado en caché tras la primera
compilación) y luego lo invoca pasando la ruta del JSON de la batería como
`argv[0]`. La salida se lee desde stdout, se analiza y se compara de forma
cruzada frente a los veredictos de Rust.

Los veredictos se comparan únicamente por el campo `ok : Bool` —las etiquetas
de error se guardan para lectura diagnóstica, pero **no** se exige que
coincidan entre implementaciones (las distintas categorías de error son una
decisión de implementación, no una afirmación de corrección).

## 5. Clase de errores que esta compuerta está diseñada para detectar {#5-bug-class-this-gate-is-designed-to-catch}

El patrón diferencial detecta divergencias algorítmicas visibles únicamente
cuando dos núcleos estructuralmente distintos discrepan sobre la misma entrada.
Un caso representativo en la batería de regresión: el límite superior de la
torre de universos. Cuando el verificador de certificados del núcleo infiere
la especie de `claimed_type`, un `Universe(u32::MAX)` dispara `UniverseOverflow`
en su sucesor —incluso aunque `claimed_type` *sea* un tipo válido en la cima
de la torre de universos. El tipo `Nat` de Lean no tiene cota, por lo que una
implementación ingenua en Lean acepta el certificado mientras que el núcleo
de base confiable lo rechaza correctamente.

La resolución de Verum: la verificación de certificados trata el
`UniverseOverflow` procedente del paso de comprobación de especie como
«`claimed_type` reside en la cima de la torre de universos — sigue siendo un
tipo». La comprobación posterior de igualdad definicional entre el tipo
inferido y el declarado detecta cualquier discrepancia de tipos genuina aguas
abajo. El certificado límite (`defect-2-univ-max-minus-one-ok`) forma parte
permanente de la batería de regresión.

## Certificados de traza generales {#general-trace-certificates}

El verificador portátil admite declaraciones completas de tipos de datos de
primer orden, constructores con propiedad, campos de constructor dependientes,
familias indexadas, inducción dependiente y definiciones locales verificadas.
Los dominios de índices forman un telescopio dependiente; los índices de
resultado del constructor y los índices de campos recursivos deben verificarse
contra él. `verification/certificates/check_indexed_induction.py` reproduce un
teorema general de longitud de vector indexado y rechaza índices modificados o
evidencia de inducción alterada. El verificador de referencia independiente en
Lean consume el mismo certificado serializado; no selecciona una regla de
prueba a partir del nombre o los metadatos del teorema.

`verification/certificates/generate_conservative_refinement.py` construye
pruebas generales cerradas de ejecución finita y preservación de observaciones.
Cuantifican sobre tipos de estado y acción, funciones de transición, elevación
de acciones dependiente del estado y proyección. Se exige conmutación de pasos
en cada acción admisible ejecutada. La conclusión preserva los estados
visitados y los distintos resultados de continuación, detención y rechazo,
incluidas las cargas útiles terminales y de rechazo. La preservación de
observaciones requiere además la conmutación puntual de observaciones.

Ejecute la comprobación de aceptación desde la raíz del repositorio de Verum:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

El ejecutor utiliza el proceso nativo acotado real y la reproducción
independiente en Lean. Los controles alteran el estado de continuación, la
clasificación de resultados, las cargas útiles, la admisibilidad recursiva y
la evidencia de observación conservando el enunciado formal original. El
rechazo debe alcanzar la comprobación de pruebas; un error de decodificación o
un presupuesto de recursos agotado no cuenta como un control negativo exitoso.

Estas pruebas son leyes condicionales de ejecución. No establecen la calidad
del aprendizaje, búsqueda o selección, la disponibilidad universal de un estado
elevado inicial ni la implementación de un entorno de ejecución particular de
las premisas de transición y entrega. La concordancia con el verificador de
referencia independiente tampoco constituye una prueba de corrección de la
implementación del verificador en Rust.

## 6. Ejecución local {#6-running-locally}

Ejecute los comandos desde la raíz del repositorio de Verum.
`verification/external/lean/lean-toolchain` selecciona la versión exacta de
Lean; utilice esa fijación para las comprobaciones locales y de CI en lugar de
mantener una segunda versión.

```bash
# Predeterminado — ejecuta el núcleo de base confiable + exe Lean e informa los veredictos por cert.
verum audit --differential-lean-checker

# Salida JSON para consumo automático. La batería + veredictos Rust
# se guardan en target/audit-reports/differential-lean/battery.json;
# los veredictos de Lean y el veredicto final van a stdout.
verum audit --differential-lean-checker --format json
```

Requisitos previos:
- Lean 4 a través de elan: <https://leanprover.github.io/get_started/>
- El paso de compilación de Lake es incremental: la primera ejecución tarda ~30 s; las ejecuciones repetidas tardan ~1 s.

## 7. Integración en CI {#7-wiring-in-ci}

La compuerta forma parte de `verum audit --bundle` (la auditoría paraguas).
Añádala a la matriz de GitHub Actions junto a la reproducción tri-demostrador:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (necesarios para ambas compuertas)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Modo de fallo en CI: si algún certificado discrepa, el arnés sale con código
distinto de cero e imprime los IDs de los certificados discrepantes junto con
ambos veredictos. El patrón de investigación para depuración es:

1. Leer el `term` y el `claimed_type` del certificado desde el JSON de la
   batería.
2. Ejecutar paso a paso ambas implementaciones (el núcleo mediante `cargo test
   -p verum_kernel proof_checker -- --nocapture`; Lean mediante el REPL
   `lake env lean` sobre `ReferenceChecker.lean`).
3. El núcleo que produce el veredicto *incorrecto* según las reglas de tipado
   de `docs/research/proof-tree-formalization.md` es el que tiene el error.

## 8. Mantenimiento {#8-maintenance}

Al **añadir un nuevo certificado** a la batería:

1. Añada un `BatteryCert` a `load_differential_battery()`. Utilice un
   identificador estable para futuras referencias en la bibliografía de
   regresiones.
2. Ejecute `verum audit --differential-lean-checker`. El nuevo certificado debe
   alcanzar un acuerdo unánime de 24+1 antes de fusionar.

Al **encontrar una discrepancia de núcleo** (es decir, la compuerta falló):

1. Añada un certificado `defect-N-mirror` a la batería que capture la forma
   mínima que falla.
2. Corrija el núcleo o los núcleos. Documente el defecto en el registro de
   auditoría (`docs/architecture/verum-kernel-audit-2026.md`).
3. Confirme que el certificado pasa a tener concordancia unánime.

## 9. Referencias cruzadas {#9-cross-references}

- El alcance y los supuestos de los esquemas de reglas generados se describen en [Verificación con demostradores externos](./external-prover-verification.md).
- [Núcleo confiable](./trusted-kernel.md) — la base de cómputo confiable (TCB) sobre la que esta compuerta aporta una capa de segunda opinión diferencial.
- [Superficie CLI de `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabla completa de opciones de auditoría.
