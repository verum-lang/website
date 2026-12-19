---
sidebar_position: 90
title: "ATS-V-2 — Inferencia primero (diseño aceptado)"
description: "El diseño sucesor aceptado: Shapes calculados, intención fijada, un juicio bidireccional y cumplimiento físico — con las primeras piezas ya disponibles."
locale: "es"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "8db0f3247bb46362"
slug: "/es/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Inferencia primero {#ats-v-2-inference-first}

ATS-V-1, documentado a lo largo de esta sección, es un sistema *declarativo*:
el autor escribe `@arch_module(...)` y el compilador audita la afirmación.
Su propia historia muestra el modo de fallo al que invita esa dirección: una
capa de anotaciones que no se hace cumplir de forma continua acumula
falsedades seguras de sí mismas (véase la nota de actualización en la
[publicación del blog sobre Architecture-as-Types](/es/blog/architecture-as-types)).

ATS-V-2 es el diseño sucesor aceptado. La dirección de la verdad se
invierte, y las primeras piezas **ya están disponibles**.

## La ley de dos capas {#the-two-layer-law}

1. **Shape inferido.** El compilador recopila hechos de capacidades para operaciones reconocidas y los propaga a través de llamadas resueltas, incluidos los auxiliares mutuamente recursivos. Una sesión de compilación puede suministrar resúmenes de módulos compilados previamente. Una consulta sobre un solo archivo lista los destinatarios montados que no pudo resolver. Un resumen de orden superior puede conservar una fila abierta para un callback hasta que su llamador proporcione un argumento.
2. **Shape fijado.** Un módulo puede restringir las capacidades requeridas mediante `requires`. La comparación identifica las capacidades inferidas fuera de esa restricción. Cuando todas las aristas rastreadas y variables de fila están resueltas, también puede identificar derechos declarados ausentes en los hechos extraídos. Un `requires` omitido no restringe esta superficie; `requires: []` permite explícitamente cero capacidades requeridas. `exposes` declara de forma independiente la superficie ofrecida y no otorga permiso para ejercer esas capacidades en el cuerpo.

Cada hecho lleva su procedencia. Un hecho calculado proviene del análisis. Un hecho citado se apoya en una cota declarada. Una cita encontrada en cualquier lugar de una cadena de llamadas recursivas se propaga a los llamadores que dependen de ella. Un argumento de callback ausente mantiene abierta su fila. Para cerrar un callback como puro, su argumento real debe suministrar una fila vacía.

## Costuras acotadas {#bounded-seams}

* **Los protocolos declaran `@max_shape(...)`**: la cota superior de sus
  implementaciones. Una llamada a través de un parámetro tipado por protocolo
  aporta la cota como un hecho citado y mantiene cerrado el resumen del
  llamador. El borrado de tipos no blanquea capacidades: almacenar en una
  ranura tipada por protocolo se juzga según la misma cota.
* **Extern/FFI** nunca se infiere más allá del horizonte: lleva una
  fijación obligatoria, citada, bajo la autoridad del autor.

## Cumplimiento físico (diseño, próximo en llegar) {#physical-enforcement-design-landing-next}

Las superficies declaradas se compilan en cumplimiento efectivo: filtros de llamadas al sistema a nivel de proceso
derivados del Shape (Verum controla toda su superficie de syscalls,
lo que hace que esto sea excepcionalmente económico), con un límite honestamente
acotado: los filtros solo estrechan, de modo que *ampliar derechos es un renacimiento del proceso,
nunca una mutación de un filtro activo*. El flujo de valores entre dominios
se comprueba estáticamente: una carga útil que porta derechos que el dominio de
destino no permite produce un diagnóstico en tiempo de compilación («este derecho muere
en el límite»), no una terminación inesperada en tiempo de ejecución.

## Lo que ya está disponible hoy {#what-ships-today}

* `verum arch query --at FILE [--json]` — la superficie inferida, la
  fijación, la procedencia por átomo y los resúmenes por función. En JSON,
  `comparison` distingue `unpinned`, `partial`, `ground_match` y
  `ground_difference`. Un resultado parcial conserva las escaladas conocidas y deja
  `dead_rights` en null. `pinned` informa la restricción `requires` redactada;
  `pinned_exposes` informa `exposes` por separado. En ambos campos, `null` significa
  omitido y `[]` significa explícitamente vacío. Los metadatos por sí solos no crean una
  restricción vacía. Las declaraciones inválidas hacen fallar la consulta. Una coincidencia de base (`ground_match`) compara
  los hechos extraídos con la restricción de requisitos; no establece
  equivalencia conductual ni verifica la superficie expuesta.
* Inferencia transitiva entre módulos en la fase del compilador que alimenta
  la misma maquinaria AP-001 que documenta esta sección.
* Declaraciones `@max_shape` en protocolos, analizadas y aplicadas en las costuras.

El tratamiento formal completo (álgebra de filas, regla de generalización,
ley de flujo entre dominios, punto fijo) reside en los documentos de diseño
del repositorio del lenguaje; esta página hace seguimiento de lo que es visible para el usuario.
