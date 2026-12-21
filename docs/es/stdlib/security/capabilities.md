---
sidebar_position: 14
title: capabilities — límites admitidos
description: "Restricciones de capacidad a nivel de valor, control de permisos en tiempo de ejecución, anotaciones de autorización no admitidas y la distinción frente a las etiquetas de clasificación en tiempo de ejecución."
locale: "es"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "adc0aa766d09b70d"
slug: "/es/docs/stdlib/security/capabilities"
---

# Capacidades y límites de clasificación {#capabilities-and-classification-boundaries}

`core.security.capabilities` no es un módulo disponible de la biblioteca estándar,
y `@cap(...)` no es un contrato de autorización integrado. No los utilice
para establecer quién puede invocar una función o liberar datos sensibles.
Un atributo no reconocido puede aceptarse con una advertencia; una compilación
exitosa no demuestra que la anotación haga cumplir una política.
Consulte el [registro de atributos](/es/docs/reference/attribute-registry).

Para comprobaciones explícitas de permisos en tiempo de ejecución sobre ámbitos
de llamadas al sistema y recursos, la biblioteca estándar proporciona el módulo
independiente `core.security.permission` (`check_permission`, `PermissionScope`,
`PermissionDenied`), que opera de forma independiente de los tipos con restricciones
de capacidad a nivel de valor y de las anotaciones de clasificación del compilador.

## Restricciones de capacidad sobre valores {#capability-restrictions-on-values}

El lenguaje dispone de una forma de tipo separada restringida por capacidades,
`T with [Read, Write]`. Describe restricciones sobre un valor más que
conceder autoridad a una función. Consulte
[atenuación de capacidades](/es/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
para conocer la relación de tipos admitida y sus límites.

Estas restricciones no implementan autenticación de usuarios ni derivan
permisos a partir de una etiqueta de seguridad en tiempo de ejecución. El código de la aplicación debe
validar las credenciales y aplicar su política de autorización antes de la
operación protegida.

## Etiquetas en tiempo de ejecución y desclasificación {#runtime-labels-and-declassification}

[`core.security.labels`](/es/docs/stdlib/security/labels) proporciona etiquetas de
clasificación en tiempo de ejecución. Un `Labeled<T>` tiene un campo `Label` en tiempo de ejecución, no un
parámetro de tipo para la etiqueta. Su API no tiene ninguna función `declassify(Labeled<T>)`,
extractor protegido por capacidades ni auditoría automática de los cambios de etiqueta.

La función de retorno `combine` del módulo recibe valores sin procesar. Su etiqueta de salida
no restringe lo que la función de retorno puede enviar a los registros o a otras salidas.
Revise esas operaciones directamente en lugar de confiar en una anotación `@cap`
o en un informe de desclasificación inferido.

## Anotaciones de clasificación del compilador {#compiler-classification-annotations}

El manejo del compilador para `@classification` y `@declassify` es independiente
de las etiquetas `Labeled<T>` en tiempo de ejecución. En el analizador de flujo descendente de clasificación,
`@declassify` en una función hace que se omita el cuerpo de esa función.
No extrae un `Labeled<T>`, no requiere una concesión `@cap` ni demuestra
que liberar los datos sea seguro.

La canalización ordinaria de compilación aplica comprobaciones de declaración y de límite de
contexto bajo un `mls_level` elevado. El analizador de clasificación de llamadas
no está integrado en esa canalización, y su estructura auxiliar de clasificación no
proporciona seguimiento léxico ni de firmas importadas. Por lo tanto, superar las comprobaciones
de declaración no demuestra no interferencia ni previene toda
divulgación interprocedimental.

El lector de anotaciones y el analizador están definidos en
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
e
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Las etiquetas en tiempo de ejecución no configuran automáticamente este análisis. Trate
el manejo de anotaciones, la autorización de la aplicación y las comparaciones de etiquetas
en tiempo de ejecución como cuestiones separadas al revisar un flujo de datos.

## Guías relacionadas {#related-guidance}

- [Etiquetas](/es/docs/stdlib/security/labels) — API exportada, ordenamiento de etiquetas
  y limitaciones de las funciones de retorno.
- [Guía de seguridad](/es/docs/guides/security) — prácticas de seguridad en aplicaciones.
- [Tipos restringidos por capacidades](/es/docs/language/types#capability-restricted-types)
  — la sintaxis de tipos a nivel de valor.
