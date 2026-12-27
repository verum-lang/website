---
sidebar_position: 10
title: Verificación con demostradores externos
description: "Alcance, supuestos y cobertura de backends de los esquemas de reglas exportados del núcleo."
locale: "es"
canonicalId: "architecture/external-prover-verification"
canonicalSha256: "b4573fe347d66857"
slug: "/es/docs/architecture/external-prover-verification"
---

# Verificación con demostradores externos {#external-prover-verification}

Verum exporta un juicio de tipado abstracto para revisión externa. Lean y Coq
pueden comprobar que la conclusión de una regla se sigue de sus premisas
declaradas aplicando el constructor correspondiente de ese juicio. Por ejemplo,
la regla de aplicación toma evidencia de que la función tiene un tipo de
función dependiente y de que su argumento tiene el tipo del dominio. Concluye
que la aplicación tiene el codominio con el argumento sustituido por el ligador.

Este resultado concierne a la definición de tipado en el archivo exportado.
Demostrar que Rust comprueba esas premisas requiere una prueba de
correspondencia para el verificador ejecutable. Relacionar el juicio con el
código fuente de Verum también requiere una justificación del análisis
sintáctico y la elaboración. [Canalización de verificación](./verification-pipeline.md)

## Inicio rápido {#quick-start}

Verifique localmente una afirmación sólida de monotonía a través de la canalización SMT de Verum antes de ejecutar la batería de auditoría con demostradores externos:

```verum
/// Sound arithmetic implication that both Verum's SMT pipeline and external checkers agree on.
theorem nonneg_sum_monotone(x: Int, y: Int)
    requires x >= 0 && x <= 10000 && y >= 0 && y <= 10000
    ensures x + y >= x && x + y >= y
{
    proof by auto
}

fn main() {
    let x = 15;
    let y = 27;
    assert(x + y >= x && x + y >= y);
    print(f"external-prover check ok: {x} + {y} = {x + y}");
}
```

## Cobertura de reglas {#rule-coverage}

El registro de reglas en Rust y el inventario de Verum en
`core/verify/kernel_soundness/` describen 38 identificadores de reglas.

| Estado en inventario | Reglas | Significado |
|---|---:|---|
| `Proved` | 21 | Los modelos de Lean y Coq tienen una derivación local de la regla declarada a partir de sus premisas. |
| `UnverifiedFrameworkReference` | 7 | Una regla estructural tiene una derivación de esquema local y una cita separada. La aplicabilidad del resultado citado permanece sin verificar. |
| `Unsupported` | 5 | El núcleo ejecutable rechaza la operación o no tiene ninguna regla que autorice la inferencia declarada. La exportación omite la regla de inferencia. |
| `ModelUnavailable` | 5 | La comprobación nativa requiere información ausente del modelo. La exportación omite la regla de inferencia. |
| `Admitted` | 0 | El exportador registra el motivo de la obligación sin resolver y omite su teorema. |

Las siete referencias acompañan a la formación de funciones dependientes, la
introducción de lambda, la aplicación, la formación de tipos de pares
dependientes, el emparejamiento y las dos proyecciones. Los lemas de reglas
asociados de Lean y Coq utilizan constructores locales. Un verificador de
pruebas que liste las dependencias de esos lemas ve las declaraciones que
utilizan. Los identificadores de marco y las citas bibliográficas están
disponibles en el informe de confianza. [Axiomas de marco](../verification/framework-axioms.md#the-iou-axiom-registry-kernel-rule-trust-extension)

Las cinco entradas `Unsupported` cubren rechazos distintos.

| Reglas | Motivo de omisión |
|---|---|
| `K_HComp`, `K_Glue` | El núcleo nativo rechaza la composición y el pegado (*gluing*) porque sus comprobaciones de frontera y coherencia no están disponibles. |
| `K_Smt` | Un envoltorio opaco de resolvedor no suministra ninguna reconstrucción verificada. El núcleo lo rechaza incluso cuando reconoce la etiqueta del resolvedor. |
| `K_Eps_Mu`, `K_Round_Trip` | Ninguna regla nativa autoriza transferir un tipo arbitrario desde una realización hacia una articulación ni asignar un tipo recuperado basándose únicamente en una afirmación de ida y vuelta. |

Para `ModelUnavailable`, la distinción es visible en el punto de entrada
nativo. Una referencia de axioma obtiene su tipo del registro de axiomas. La
formación inductiva necesita el registro de declaraciones y las comprobaciones
de parámetros. La positividad necesita un análisis de los argumentos de los
constructores, y la eliminación comprueba las ramas frente a la declaración
registrada. La formación de refinamientos omega comprueba una cota ordinal
sobre la profundidad modal. El modelo carece de esos juicios para `K_FwAx`,
`K_Inductive`, `K_Pos`, `K_Elim` y `K_Refine_Omega`. Omitir una regla de
inferencia sigue permitiendo que la exportación describa la sintaxis de
términos para esa operación.

## Qué comprueba cada backend {#what-each-backend-checks}

| Backend | Alcance |
|---|---|
| Lean 4 | Codifica los esquemas admitidos como una relación inductiva `Typing`. Los lemas por regla aplican sus constructores. |
| Coq / Rocq | Codifica los esquemas admitidos como una relación inductiva `Typing` y comprueba las pruebas mediante constructores de los lemas correspondientes. |
| Isabelle/HOL | Comprueba las nueve reglas estructurales para variables, universos, funciones dependientes y pares dependientes. Su cobertura de pruebas termina en ese fragmento. |
| Cubical Agda | Representa el inventario de reglas y registra citas y omisiones. No suministra pruebas de tipado por regla. |

Para la introducción de refinamientos, las premisas declaradas incluyen un
testigo del predicado instanciado en el valor propuesto. Para la eliminación de
cocientes, incluyen evidencia de que la función de casos respeta la relación.
Para la conjunción modal, cada componente tiene una premisa de tipado y la
conclusión tiene especie `Prop`. La solidez de la sustitución, la
correspondencia de estas premisas con Rust y la consistencia del cálculo
completo son obligaciones metateóricas independientes.

## Ejecución de las auditorías {#running-the-audits}

En una copia de trabajo de Verum, ejecute estos comandos desde el directorio
del proyecto `core/` con la CLI de Verum en su ruta. El primer comando informa
la cobertura declarada y emite los archivos de Lean y Coq bajo
`target/audit-reports/kernel-soundness/`. Sus entradas JSON `backend_models`
cuentan las derivaciones de esquemas de tipado frente a las 38 reglas del
catálogo. Lean y Coq cubren 28 cada uno, Isabelle cubre nueve y Agda cubre
cero. Los campos de autoridad indican `external_replay: "not_run"` e
`implementation_correspondence: "not_established"`. El segundo comando enumera
las clasificaciones, citas y motivos de omisión.

```bash
verum audit --kernel-soundness --format json
verum audit --trust-extension-report --format json
```

`--external-prover-replay` regenera los archivos de Lean
(`KernelSoundness.lean`), Coq (`kernel_soundness.v`) e Isabelle
(`KernelSoundness.thy`) bajo `target/audit-reports/kernel-soundness/`, y luego
invoca a Lean mediante `lake build`, a Coq mediante `coqc` y a Isabelle mediante
`isabelle build`. `--backend` acepta `lean`, `coq`, `isabelle` o `all`, y por
defecto ejecuta los tres backends reproducibles. Con `--format json`, el
controlador también escribe
`target/audit-reports/kernel-soundness/external-prover-replay.json`. Instale la
versión de Lean indicada en `verification/external/lean/lean-toolchain`. El
inventario de Agda en `verification/external/agda/KernelSoundness.agda` queda
fuera de esta reproducción por CLI.

```bash
verum audit --external-prover-replay --backend lean
verum audit --external-prover-replay --strict --format json
```

| Veredicto JSON de reproducción | Interpretación |
|---|---|
| `SchemaElaborated` | La herramienta aceptó su esquema generado bajo las definiciones y supuestos del destino. |
| `IouOnly` | El controlador de reproducción notificó un marcador explícito de admisión. |
| `HardError` | La reproducción falló. El informe incluye la salida de diagnóstico. |
| `NotAvailable` | No se pudo encontrar la herramienta seleccionada o su proyecto. Con `--strict` esto hace que el comando falle. |

El resumen JSON distingue `execution_passes` de `schema_elaboration_complete`.
Por ejemplo, un demostrador ausente puede ser meramente informativo y dejar la
elaboración incompleta. Lea los campos de alcance junto con el resultado del
proceso. El controlador informa `axiom_dependencies: "not_inspected"` e
`implementation_correspondence: "not_established"`.

Para comparar decisiones ejecutables sobre un conjunto de certificados, utilice
el verificador diferencial. Compara la aceptación o el rechazo en Rust y Lean
para cada entrada de la batería. Su resultado aplica a los certificados
ejercitados. [Verificador diferencial en Lean](./differential-lean-checker.md)
