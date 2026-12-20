---
sidebar_position: 20
title: Inspección de certificados SMT
description: "Documentación de Verum: Inspección de certificados SMT."
locale: "es"
canonicalId: "tooling/cert-replay"
canonicalSha256: "5fda9d1c9065a9b1"
slug: "/es/docs/tooling/cert-replay"
---

# Inspección de certificados SMT {#smt-certificate-inspection}

`verum cert-replay` inspecciona formatos de certificados SMT y recopila resultados de adaptadores. El adaptador solo de núcleo comprueba el hash del cuerpo, la teoría reconocida, la sintaxis y los nombres de reglas registrados. **No** verifica la validez lógica de cada inferencia desde sus premisas hasta su conclusión. Su resultado exitoso es `StructuralOnly`, no `Accepted`.

Un certificado puede contener una conclusión falsa junto con un hash recién calculado que coincida perfectamente. Del mismo modo, reconocer el nombre `refl` no establece que los dos términos de su conclusión sean iguales. La integridad y la cobertura de nombres de reglas son diagnósticos útiles, pero ninguno elimina un solver SMT de la base de cómputo confiable.

Para términos de prueba nativos utilice [reproducción nativa de juicios](./native-proof-replay.md), que comprueba un enunciado exacto mediante ambos comprobadores nativos de Verum.

## Comandos {#commands}

```sh
verum cert-replay replay --backend kernel_only --cert proof.cert.json --output json
verum cert-replay cross-check --cert proof.cert.json --require-consensus --output json
verum cert-replay formats --output json
verum cert-replay backends --output json
```

`replay` y `cross-check` siempre conservan el resultado de la inspección del núcleo. Ambos devuelven un código de salida distinto de cero cuando solo hay evidencia estructural disponible, incluso `cross-check` sin `--require-consensus`. Los informes siguen estando disponibles en texto plano, JSON y Markdown en caso de fallo. La ausencia de adaptadores o herramientas solicitadas también impide el éxito; eliminar `--require-consensus` no omite estos requisitos.

Los adaptadores externos de reproducción de inferencias no están implementados. Seleccionar cualquier adaptador externo de reproducción de solucionadores produce un `Error` que nombra al adaptador ausente. Instalar el ejecutable de un solver no implementa el adaptador. Los dobles de prueba solo existen en compilaciones de pruebas unitarias y no pueden seleccionarse desde la CLI. Listar un backend o formato no implica soporte de reproducción semántica.

## Autoridad de resultados {#result-authority}

| Resultado | Significado |
| --- | --- |
| `StructuralOnly` | Se inspeccionaron integridad y sintaxis; no se estableció la validez de la inferencia. |
| `Accepted` | El adaptador seleccionado informa una reproducción exitosa. Deben identificarse su implementación y su frontera de confianza. |
| `Rejected` | La inspección o reproducción rechazó el artefacto; inspeccione la etapa de diagnóstico. |
| `ToolMissing` | El adaptador solicitado no pudo ejecutarse. |
| `Error` | La reproducción no produjo un resultado utilizable. |

La certificación nativa de teoremas requiere un enunciado bien formado, una prueba en forma de término comprobada frente a él, supuestos explícitos y una elaboración fiel desde el código fuente. La certificación entre formatos requiere además una traducción que preserve el enunciado y una comprobación real por parte del sistema de destino. Ni el nombre de archivo de un certificado ni un comando de exportación exitoso demuestran el cumplimiento de estas obligaciones.
