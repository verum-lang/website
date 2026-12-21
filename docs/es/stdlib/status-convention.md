---
sidebar_position: 0
title: Convención de estado
description: Etiquetas de conformidad, cobertura de API y backends, y la evidencia requerida para actualizar el estado de un módulo.
locale: "es"
canonicalId: "stdlib/status-convention"
canonicalSha256: "89b5242854b8e97a"
slug: "/es/docs/stdlib/status-convention"
---

# Convención de estado de módulos de la biblioteca estándar {#stdlib-module-status-convention}

Las páginas de módulos describen las APIs y los backends de ejecución cubiertos por las suites de conformidad en `core-tests/`. Un estado solo tiene sentido junto con ese alcance y las limitaciones restantes.

La auditoría por módulo registra la evidencia, `core-tests/INVENTORY.md` la resume y el sitio web presenta a los usuarios el comportamiento soportado. Una edición de documentación por sí sola no establece un nuevo resultado de conformidad.

## Palabras clave de estado {#status-keywords}

Las filas del inventario y el *frontmatter* de las páginas usan estas etiquetas:

| Estado | Significado |
|---|---|
| `complete` | El comportamiento de la API pública, las leyes algebraicas y la integración entre módulos están cubiertos, con los hallazgos de auditoría resueltos o explícitamente documentados. La compleción requiere comprobaciones de extremo a extremo tanto en la ruta del intérprete como en la de AOT nativo. |
| `stable` | La suite cubierta del intérprete pasa. Una cobertura más amplia y la paridad nativa requieren evidencia separada. |
| `partial` | Un subconjunto de la API tiene cobertura de conformidad. La página y la auditoría identifican las rutas no probadas o con fallos. |
| `regression-only` | Defectos en capas superiores bloquean la mayor parte del uso de la API pública. Las pruebas de regresión registran las formas que fallan y cualquier subconjunto funcional. |
| `undocumented` | No se ha documentado evidencia de conformidad para la superficie de API del módulo. La referencia de código fuente por sí sola no establece el comportamiento en tiempo de ejecución. |
| `unverified` | El inventario no registra ningún resultado de conformidad afirmado. Esto es una ausencia de evidencia, no un resultado de aprobación o fallo. |

El panel de estado muestra la etiqueta `undocumented` del inventario como **`unaudited`**: no hay una evaluación de conformidad publicada para esta superficie; consulte la documentación del módulo y las pruebas. Esto no afirma que no existan pruebas. Las demás etiquetas conservan sus nombres y significados del inventario.

Las páginas agregadas no deben afirmar una cobertura superior a la de sus submódulos. Una fila `unverified` no puede tratarse como un resultado aprobado al evaluar un agregado. Consulte la puerta de comparación del repositorio al conciliar los metadatos de la página con el inventario:

```sh
python3 scripts/ci/check_doc_status_matches_inventory.py
```

## Lectura del panel de estado {#reading-the-status-panel}

El estado identifica el nivel de cobertura. Su detalle indica las APIs, el backend de ejecución y los límites restantes. Cuando un panel enumera limitaciones conocidas, cada fila identifica el área afectada y el comportamiento observable. Esas filas siguen formando parte del contrato del módulo incluso cuando otros controles pasan.

La ausencia de un panel no implica una cobertura completa o estable. Consulte las notas de API del módulo y la auditoría de conformidad antes de depender de una ruta en particular.

## Convención para páginas agregadas {#aggregate-page-convention}

Las páginas de familia como `base`, `collections` y `async` incluyen una tabla de cobertura de submódulos. Cada fila enlaza a su suite de conformidad e indica el backend y las rutas abiertas cubiertas por esa evidencia.

Un constructor que pasa no establece la corrección del ciclo de vida. Un resultado de intérprete no establece la paridad nativa. Un control nativo focalizado no establece todas las APIs de un módulo.

## Procedimiento de actualización {#update-procedure}

Cuando cambia la cobertura verificada:

1. Registre el comando, el artefacto probado o el alcance de código fuente, los resultados y las limitaciones restantes en la suite de conformidad por módulo bajo `core-tests/`.
2. Actualice la fila correspondiente en `core-tests/INVENTORY.md` con esa evidencia.
3. Actualice la declaración de cobertura de la página y las limitaciones de la API para reflejar el comportamiento verificado. Conserve las limitaciones sin resolver a menos que la evidencia las cierre.
4. Mantenga coherentes el panel de estado y las tablas de submódulos con esa evidencia.
5. Confirme el cambio coherente de documentación y verifique sus enlaces.

La evidencia de verificación precede al inventario y a la referencia pública. Cambiar una palabra clave de estado requiere actualizar sus consumidores y verificar la referencia renderizada; una etiqueta no sustituye a la validación.
