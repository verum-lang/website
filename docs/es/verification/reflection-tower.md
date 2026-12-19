---
sidebar_position: 9
title: "Torre de reflexión — diagnósticos estructurales"
description: "Inspeccione huellas de universo declaradas y muestras finitas de reflexión sin confundirlas con pruebas matemáticas comprobadas."
slug: "/es/docs/verification/reflection-tower"
locale: "es"
canonicalId: "verification/reflection-tower"
canonicalSha256: "c97b008469f34a5c"
---

# Torre de reflexión {#reflection-tower}

`verum audit --reflection-tower` inspecciona huellas de reglas declaradas y
muestras finitas de reflexión. No reproduce una prueba de consistencia,
estabilización de metaclasificación, una cota cardinal o un estrato absoluto
vacío. Su estado de prueba es `structural_only`, incluso cuando toda condición
estructural observada se cumple.

Esta distinción determina cómo usar el informe. Puede exponer desviaciones en
metadatos y cálculos muestreados. No puede establecer un teorema universal
a partir de un conjunto finito de índices, convertir una cita en una prueba ni sortear
los teoremas de incompletitud de Gödel.

## Qué describen las etapas {#what-the-stages-describe}

El informe conserva cuatro etapas nombradas del modelo de reflexión:

| Constructor | Datos inspeccionados | Qué no queda demostrado |
|---|---|---|
| `Base` | Axiomas declarados por regla y huella de cardinal inaccesible. | Que la regla sea derivable a partir de esas suposiciones. |
| `StableUnderUniverseAscent` | Indicadores de testigo muestreados en índices de universo seleccionados. | Estabilización en todo índice o equivalencia de las teorías subyacentes. |
| `BoundedByOneInaccessible` | Comparación de los índices cardinales declarados con el techo configurado. | Un teorema de consistencia relativa para toda una torre reflexiva. |
| `AbsoluteBoundaryEmpty` | La condición de frontera registrada del modelo y su cita. | Inexistencia de un objeto matemático que satisfaga el enunciado fuente. |

Nombres como `ConstructiveMetaStabilisationWitness` y campos heredados
que contienen `discharge` pertenecen a la API del modelo. Sus valores booleanos son
observaciones, no habitantes de las proposiciones nombradas por el modelo.
El estado de prueba autoritativo los acompaña explícitamente.

## Ejecutar el diagnóstico {#run-the-diagnostic}

```bash
verum audit --reflection-tower --format json
```

El comando escribe `target/audit-reports/reflection-tower.json`. Termina con un código
distinto de cero porque el informe contiene obligaciones de prueba sin verificar. Una
observación estructural positiva no hace pasar esa puerta de prueba.

El informe utiliza `schema_version: 4` y separa estos campos:

| Campo | Significado |
|---|---|
| `proof_status` | `structural_only`: esta auditoría no reprodujo ninguna prueba matemática. |
| `load_bearing` | `false`: los diagnósticos estructurales no descargan las obligaciones enunciadas. |
| `structurally_consistent` | Si las condiciones estructurales inspeccionadas concuerdan. |
| `structurally_positive_stage_count` | Número de etapas con diagnósticos positivos. |
| `structurally_positive_sample_count` | Número de índices muestreados con diagnósticos positivos. |
| `discharged_stage_count` | Cero; no es un alias del conteo de etapas positivas. |
| `constructive_discharged_count` | Cero; no es un alias del conteo de muestras positivas. |
| `base_footprint.declared_footprint_within_ceiling` | Si la huella declarada cabe dentro del techo configurado. |

Cada entrada de `stages` contiene `diagnostic_holds`,
`proof_status: "structural_only"` y `discharges: false`. Las entradas del
arreglo heredado `constructive_discharges_at_sampled_indices` mantienen la misma
separación. Las referencias bibliográficas y rutas de origen identifican la
matemática prevista; no certifican su traducción ni su prueba.

## Frontera de confianza {#trust-boundary}

`VerificationVerdict::StructuralOnly` impide que la agregación trate un
diagnóstico positivo como una prueba. Un certificado aceptado para algún otro
enunciado no puede descargar estas obligaciones restantes.

Para demostrar una de las afirmaciones matemáticas, proporcione su enunciado
formal exacto, todas las suposiciones y un término de prueba comprobado frente a ese enunciado.
La ruta de prueba nativa reproduce juicios mediante los verificadores de sustitución y
normalización de `verum_proof`. La certificación a nivel fuente también
requiere una elaboración fiel de la declaración fuente seleccionada. Ninguna de las dos
rutas deriva un teorema externo a partir de los indicadores del modelo de reflexión.

La implementación está en `crates/verum_kernel/src/reflection_tower.rs`;
la serialización en la CLI y el comportamiento de salida están en
`crates/verum_cli/src/commands/audit.rs`.

## Documentación relacionada {#related-documentation}

- [Auditoría de honestidad de pruebas](./proof-honesty.md): forma del cuerpo de pruebas e inventarios de evidencia.
- [Exportación de pruebas](./proof-export.md): correspondencia de origen y fronteras de certificados.
- [Mapa de módulos del núcleo](./kernel-module-map.md): superficies diferenciadas de verificación y auditoría.
- [Protocolo de auditoría](../architecture-types/audit-protocol.md): interpretación de informes por puerta.
