---
sidebar_position: 11
title: Comprobador diferencial en Lean
description: "Puerta de concordancia certificado por certificado entre el núcleo de base confiable de Verum y un ejecutable independiente en Lean (verum_replay_checker). Una batería canónica de 24 certificados se ejecuta a través de ambos; los veredictos por certificado deben coincidir. Donde la reproducción con tres demostradores comprueba la forma metateórica de la exportación de solidez, esta puerta comprueba el núcleo operativo: los mismos juicios de aceptación/rechazo que una reimplementación."
locale: "es"
canonicalId: "architecture/differential-lean-checker"
canonicalSha256: "2e7fe02fbe49530e"
slug: "/es/docs/architecture/differential-lean-checker"
---

# Comprobador diferencial en Lean {#differential-lean-checker}

> Estado: puerta de CI estructuralmente crítica. La batería canónica de 24 certificados
> se ejecuta mediante el núcleo de base confiable y el `ReferenceChecker` de Lean en
> cada lanzamiento; el desacuerdo de veredicto en un certificado hace fallar la auditoría.

## Inicio rápido {#quick-start}

Ejecute una ley de asociatividad acotada que los comprobadores de pruebas independientes verifican de forma idéntica junto con su comprobación en tiempo de ejecución:

```verum
/// Arithmetic symmetry law checked uniformly across independent kernel backends.
theorem add_assoc_bounded(a: Int, b: Int, c: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000 && c >= 0 && c <= 1000
    ensures (a + b) + c == a + (b + c)
{
    proof by auto
}

fn main() {
    let lhs = (11 + 22) + 33;
    let rhs = 11 + (22 + 33);
    assert_eq(lhs, rhs);
    print(f"differential-lean add_assoc verified: {lhs} == {rhs}");
}
```

## 1. Por qué existe esta puerta {#1-why-this-gate-exists}

La auditoría de esquemas comprueba el inventario de reglas declaradas y exporta juicios
de tipado abstractos. Lean y Coq pueden reproducir los esquemas de reglas admitidos.
Isabelle comprueba el fragmento estructural. Agda registra el inventario.
[Verificación con demostradores externos](./external-prover-verification.md)

El comprobador diferencial pregunta si el comprobador nativo y su contraparte en Lean
aceptan o rechazan el mismo certificado.

Un error en cualquiera de los dos núcleos que no aflore como una discrepancia de forma
metateórica —un desplazamiento de de Bruijn erróneo, un caso eta omitido, una
sustitución incorrecta, un error por uno en la aritmética de universos— es exactamente
el tipo de fallo que el comprobador metateórico no puede detectar. La solución
estructuralmente crítica consiste en **ejecutar el mismo certificado a través de ambas
implementaciones y comparar los veredictos**.

Eso es `--differential-lean-checker`. Véase
[§5](#5-bug-class-this-gate-is-designed-to-catch) para conocer la clase de errores
representativa que saca a la luz este patrón de diseño.

## 2. Los dos núcleos {#2-the-two-kernels}

| Núcleo | Implementación |
|--------|----------------|
| **Base confiable** | El comprobador de tipos bidireccional del núcleo sobre un cálculo de `Term` de de Bruijn. La autoridad del veredicto. |
| **Referencia en Lean** | Reimplementación independiente en Lean 4 (`verification/external/lean/VerumExternalReplay/ReferenceChecker.lean`) sobre un ADT `Term` estructuralmente idéntico. Refleja los cuatro invariantes endurecidos del núcleo: completitud η, guarda de desbordamiento de universos, techo de combustible WHNF y validación del tipo reclamado. |

Ambas implementaciones se redactaron por separado frente a la misma especificación
de reglas de tipado (`crates/verum_kernel/src/proof_tree.rs` y
`crates/verum_proof/src/proof_checker.rs`): están diseñadas para discrepar únicamente
cuando una de ellas tiene un error.

## 3. La batería canónica de 24 certificados {#3-the-24-cert-canonical-battery}

La batería (`canonical_battery()` en `crates/verum_kernel/src/canonical_battery.rs`)
está elaborada manualmente para ejercitar cada ruta crítica del núcleo y reside en el
crate del núcleo como una única fuente de verdad: los mismos 24 certificados fluyen a
través de esta puerta (lenguaje cruzado Rust↔Lean) **y** a través de la puerta de N
núcleos en el mismo proceso ([diferencial de tres núcleos](./three-kernel-differential.md)).
La edición de la batería se realiza en un único lugar; ambas puertas incorporan
automáticamente la nueva cobertura.

### Certificados de ruta de aceptación (15 certificados — ambos núcleos deben aceptar) {#accept-path-certificates-15-certs-both-kernels-must-accept}

| ID de certificado | Término | Tipo reclamado | Reglas del núcleo ejercitadas |
|---|---|---|---|
| `univ-0-in-1` | `Universe(0)` | `Universe(1)` | T-Univ en el universo más bajo |
| `univ-5-in-6` | `Universe(5)` | `Universe(6)` | T-Univ a mitad de la torre |
| `id-at-univ0` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | T-Lam-Intro + T-Var en `U(0)` |
| `id-at-univ3` | `λ(_:U(3)). 0` | `Π(_:U(3)). U(3)` | T-Lam-Intro + T-Var en `U(3)` |
| `poly-id-shape` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | Identidad polimórfica (profundidad 2) |
| `pi-univ-univ` | `Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form |
| `pi-takes-max` | `Π(_:U(2)). U(5)` | `Universe(6)` | T-Pi-Form (`max` de dominio/codominio) |
| `defect-2-univ-max-minus-one-ok` | `Universe(u32::MAX - 1)` | `Universe(u32::MAX)` | Límite superior de la torre de universos |
| `const-fn` | `λ(_:U(0)). λ(_:U(0)). 1` | `Π(_:U(0)). Π(_:U(0)). U(0)` | T-Lam-Intro + búsqueda de ligador externo |
| `high-pi` | `Π(_:U(2)). U(7)` | `Universe(8)` | T-Pi-Form en universo superior |
| `id-arrow` | `λ(_:U(0)). 0` | `Π(_:U(0)). U(0)` | Flecha identidad en `U(0)` |
| `deep-var` | `λ(A:U(0)). λ(_:A). λ(x:A). x` | `Π(A:U(0)). Π(_:A). Π(_:A). A` | Búsqueda de ligador profundo (profundidad 3) |
| `eta-via-id-application` | `λ(x:U(0)). (λ(y:U(0)). y) x` | `Π(_:U(0)). U(0)` | T-Conv mediante reducción β/η |
| `nested-pi` | `Π(_:U(0)). Π(_:U(0)). U(0)` | `Universe(1)` | T-Pi-Form anidado (profundidad 2) |
| `nested-lam-correct` | `λ(A:U(0)). λ(x:A). x` | `Π(A:U(0)). Π(_:A). A` | T-Lam-Intro anidado (profundidad 2) |

### Certificados de ruta de rechazo (9 certificados — ambos núcleos deben rechazar) {#reject-path-certificates-9-certs-both-kernels-must-reject}

| ID de certificado | Término | Tipo reclamado | Motivo de rechazo |
|---|---|---|---|
| `univ-mismatch` | `Universe(0)` | `Universe(2)` | T-Univ incumplido (salta un nivel de universo) |
| `var0-empty-ctx-fails` | `Var(0)` | `Universe(0)` | T-Var variable libre en contexto vacío |
| `id-at-univ0-wrong-claim` | `λ(_:U(0)). 0` | `Universe(0)` | Discrepancia en T-Conv (función reclamada como `U(0)`) |
| `app-domain-mismatch` | `(λ(_:U(0)). 0) U(5)` | `Universe(0)` | Discrepancia de dominio en T-App-Elim (`U(5)` frente a `U(0)`) |
| `app-non-function` | `U(0) U(0)` | `Universe(0)` | T-App-Elim aplicado a algo que no es función |
| `defect-2-univ-max-overflows` | `Universe(u32::MAX)` | `Universe(0)` | El sucesor exacto de universo nunca debe dar la vuelta a `0` |
| `defect-4-claimed-is-value` | `λ(_:U(0)). 0` | `λ(_:U(0)). 0` | Validación de `claimed_type`: debe ser a su vez un tipo |
| `nested-app-domain-mismatch` | `(λ(_:U(0)). 0) ((λ(_:U(0)). 0) U(0))` | `Universe(0)` | Discrepancia de dominio en T-App-Elim anidado |
| `id-claimed-as-universe` | `λ(_:U(0)). 0` | `Universe(1)` | Discrepancia en T-Conv (función reclamada como `U(1)`) |

Total: 24 certificados (15 de aceptación + 9 de rechazo). La batería es cerrada frente
a regresiones: cualquier nuevo defecto descubierto contra el núcleo añade una entrada
de regresión a `canonical_battery()`.

## 4. El protocolo {#4-the-protocol}

```
    ┌──────────────────────────────────────────────────────────┐
    │   verum audit --differential-lean-checker                │
    └────────────────────┬─────────────────────────────────────┘
                         │
                         ▼
        ┌──────────────────────────────────┐
        │  canonical_battery()             │
        │  → 24 entradas CanonicalCert     │
        └────────────────────┬─────────────┘
                             │
            ┌────────────────┴────────────────┐
            │                                 │
            ▼                                 ▼
  ┌────────────────────┐           ┌────────────────────┐
  │ núcleo de base     │           │ Serializar batería │
  │ confiable          │           │ → archivo JSON     │
  │                    │           └─────────┬──────────┘
  │ Certificate::      │                     │
  │ verify(cert)       │                     ▼
  │ para cada cert     │           ┌────────────────────┐
  │                    │           │ lake build         │
  │ → Vec<Verdict>     │           │ verum_replay_      │
  └─────────┬──────────┘           │ checker (exe Lean) │
            │                      └─────────┬──────────┘
            │                                │
            │                                ▼
            │                      ┌────────────────────┐
            │                      │ Ejecutar exe Lean  │
            │                      │ .lake/build/bin/   │
            │                      │ verum_replay_      │
            │                      │ checker <json>     │
            │                      │ → veredictos JSON  │
            │                      └─────────┬──────────┘
            │                                │
            └───────────────┬────────────────┘
                            ▼
                 ┌──────────────────────┐
                 │ Comprobación cruzada │
                 │ paridad del campo ok │
                 │ cert por cert        │
                 └──────────┬───────────┘
                            │
                            ▼
               ┌──────────────────────────┐
               │ Total: 24, Acuerdos:     │
               │ 24, Desacuerdos: 0       │
               └──────────────────────────┘
```

El ejecutable de Lean (`verum_replay_checker`) es un objetivo de Lake
definido en `verification/external/lean/lakefile.toml`. El banco de
auditoría en Rust (`load_differential_battery()` en
`crates/verum_cli/src/commands/audit.rs`) lo compila bajo demanda (en caché
tras la primera compilación) y luego lo invoca con la ruta del JSON de la batería
como primer argumento de línea de comandos. La salida se lee desde stdout, se
analiza y se compara de forma cruzada con los veredictos de Rust.

Los veredictos se comparan únicamente mediante el campo `ok : Bool` —las etiquetas
de error se almacenan para lectura diagnóstica, pero **no** es obligatorio que
coincidan entre implementaciones (distintas categorías de error son una elección
de implementación, no una afirmación de corrección)—.

## 5. Clase de errores para cuya detección se diseñó esta puerta {#5-bug-class-this-gate-is-designed-to-catch}

El patrón diferencial detecta divergencias algorítmicas visibles únicamente
cuando dos núcleos estructuralmente distintos discrepan sobre la misma entrada.
Un caso representativo en la batería de regresión: el límite superior de la
torre de universos. Cuando el verificador de certificados del núcleo infiere el
*kind* de `claimed_type`, un `Universe(u32::MAX)` activa `UniverseOverflow` en su
sucesor —a pesar de que `claimed_type` *es* un tipo válido en la cima de la
torre de universos—. El `Nat` de Lean no está acotado, por lo que una
implementación ingenua en Lean acepta el certificado mientras que el núcleo de
base confiable lo rechaza.

La resolución de Verum: la verificación de certificados trata `UniverseOverflow`
procedente del paso de comprobación de *kind* como «`claimed_type` reside en la
cima de la torre de universos — sigue siendo un tipo». La comprobación posterior
de igualdad definicional entre el tipo inferido y el reclamado detecta cualquier
discrepancia de tipos genuina aguas abajo. El certificado de límite
(`defect-2-univ-max-minus-one-ok`) forma parte de manera permanente de la
batería de regresión.

## Certificados generales de traza {#general-trace-certificates}

El comprobador portátil admite declaraciones completas de tipos de datos de primer
orden, constructores propios, campos de constructores dependientes, familias
indexadas, inducción dependiente y definiciones locales comprobadas. Los dominios de
índice forman un telescopio dependiente; los índices de resultado del constructor y
los índices de campos recursivos deben comprobarse frente a él.
`verification/certificates/check_indexed_induction.py` reproduce un teorema general
de longitud de vector indexado y rechaza índices o evidencias de inducción
modificadas. El comprobador de referencia independiente en Lean consume el mismo
certificado serializado; no selecciona una regla de prueba a partir del nombre del
teorema ni de los metadatos.

`verification/certificates/generate_conservative_refinement.py` construye
demostraciones generales cerradas de ejecución finita y preservación de
observaciones. Cuantifican sobre tipos de estado y de acción, funciones de
transición, y elevación y proyección de acciones dependientes del estado. Se exige
conmutación de paso en cada acción admisible ejecutada. La conclusión preserva los
estados visitados y los distintos resultados de continuación, detención y rechazo,
incluidas las cargas útiles terminales y de rechazo. La preservación de observaciones
exige además conmutación puntual de observaciones.

Ejecute la comprobación de aceptación desde la raíz del repositorio de Verum:

```bash
cargo build --release -p verum_proof --features process --bin verum-proof
(cd verification/external/lean && lake build verum_replay_checker)
python3 verification/certificates/check_conservative_refinement.py \
  --native target/release/verum-proof \
  --lean verification/external/lean/.lake/build/bin/verum_replay_checker \
  --report conservative-refinement-acceptance.json
```

El ejecutor utiliza el proceso nativo acotado real y la reproducción independiente en
Lean. Los controles alteran el estado de continuación, la clasificación de resultados,
las cargas útiles, la admisibilidad recursiva y la evidencia de observación mientras
conservan el enunciado formal original. El rechazo debe alcanzar la comprobación de
pruebas; un error de decodificación o un presupuesto de recursos agotado no cuenta
como un control negativo exitoso.

Estas demostraciones son leyes de ejecución condicional. No establecen la calidad
del aprendizaje, de la búsqueda o de la selección, la disponibilidad universal de un
estado elevado inicial, ni la implementación en un entorno de ejecución concreto de
las premisas de transición y entrega. La concordancia del comprobador de referencia
independiente tampoco constituye una prueba de la corrección de la implementación
del comprobador en Rust.

## 6. Ejecución local {#6-running-locally}

Ejecute los comandos desde la raíz del repositorio de Verum.
`verification/external/lean/lean-toolchain` selecciona la versión exacta de Lean;
utilice esa fijación para las comprobaciones locales y la CI en lugar de mantener una
segunda versión.


```bash
# Predeterminado — ejecuta el núcleo de base confiable + el ejecutable Lean e informa veredictos por certificado.
verum audit --differential-lean-checker

# Salida JSON para consumo automatizado. Batería + veredictos de Rust
# guardados en target/audit-reports/differential-lean/battery.json;
# veredictos de Lean y veredicto final por stdout.
verum audit --differential-lean-checker --format json
```

Requisitos previos:
- Lean 4 mediante elan: <https://leanprover.github.io/get_started/>
- El paso de compilación con Lake es incremental: la compilación inicial compila
  `verum_replay_checker`, y las ejecuciones posteriores reutilizan el binario en caché.

## 7. Integración en la CI {#7-wiring-in-ci}

La puerta forma parte de `verum audit --bundle` (la auditoría general).
Añádala a la matriz de GitHub Actions junto con la reproducción de tres demostradores:

```yaml
- name: Differential Lean checker
  run: |
    # elan + lake (necesario para ambas puertas)
    curl -sSf https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh \
      | sh -s -- -y --default-toolchain "$(cat verification/external/lean/lean-toolchain)"
    source $HOME/.elan/env
    verum audit --differential-lean-checker
```

Modo de fallo en CI: si algún certificado discrepa, el banco de pruebas termina con
código distinto de cero e imprime los ID de los certificados en desacuerdo junto con
ambos veredictos. El patrón de investigación para depuración es:

1. Leer `term` y `claimed_type` del certificado en el JSON de la batería.
2. Ejecutar paso a paso ambas implementaciones (el comprobador nativo mediante
   `cargo test -p verum_proof` y `cargo test -p verum_kernel canonical_battery -- --nocapture`;
   Lean mediante `lake env lean` sobre `ReferenceChecker.lean`).
3. El núcleo que produce el veredicto *incorrecto* según las reglas de tipado de
   `crates/verum_kernel/src/proof_tree.rs` y `crates/verum_proof/src/proof_checker.rs`
   es el que contiene el error.

## 8. Mantenimiento {#8-maintenance}

Al **añadir un nuevo certificado** a la batería:

1. Añada una entrada `CanonicalCert::accept(...)` o `CanonicalCert::reject(...)`
   a `canonical_battery()` en `crates/verum_kernel/src/canonical_battery.rs`.
   Utilice un ID estable en *kebab-case* para futuras referencias de regresión;
   `load_differential_battery()` en `crates/verum_cli/src/commands/audit.rs`
   proyecta directamente desde esta única fuente de verdad.
2. Ejecute `verum audit --differential-lean-checker` y
   `verum audit --differential-kernel`. La batería actualizada debe alcanzar
   acuerdo unánime antes de fusionarse.

Al **encontrar un desacuerdo entre núcleos** (es decir, la puerta falló):

1. Añada un certificado mínimo de regresión que falle a `canonical_battery()`.
2. Corrija el o los núcleos con comportamiento incorrecto y documente la clase de
   defecto en los comentarios de la batería canónica y en las pruebas unitarias del
   núcleo.
3. Confirme que el certificado pasa a tener acuerdo unánime en todos los comprobadores.

## 9. Referencias cruzadas {#9-cross-references}

- El alcance y los supuestos de los esquemas de reglas generados se describen en [Verificación con demostradores externos](./external-prover-verification.md).
- [Núcleo confiable](./trusted-kernel.md) — la TCB sobre la cual esta puerta actúa como una capa de segunda opinión diferencial.
- [Superficie CLI de `verum audit`](../tooling/cli.md#kernel-soundness-band-13-gates)
  — tabla completa de opciones de auditoría.
