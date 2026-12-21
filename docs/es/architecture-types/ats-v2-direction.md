---
sidebar_position: 90
title: "ATS-V-2 — Arquitectura Inference-First"
description: "Tipado arquitectónico guiado por inferencia: filas de capacidades calculadas, intención fijada, juicio bidireccional, costuras de protocolo acotadas y el contrato de verum arch query."
locale: "es"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/es/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — Inference-First {#ats-v-2-inference-first}

ATS-V-1, documentado a lo largo de esta sección, es un sistema
*declarativo*: el autor escribe `@arch_module(...)` y el compilador
audita la declaración. La experiencia con anotaciones declarativas
muestra el modo de fallo al que invita esa dirección — una capa de
anotaciones que no se compara continuamente con el código real acumula
falsedades seguras de sí mismas (véase la nota de actualización en la
[publicación del blog sobre
Architecture-as-Types](/es/blog/architecture-as-types)).

ATS-V-2 invierte la dirección de la verdad: el compilador infiere
primero los hechos de capacidad directamente del código y compara esos
hechos inferidos frente a cualquier pin `@arch_module(...)` escrito por
el autor.

## La ley de dos capas {#the-two-layer-law}

1. **Shape inferida.** El compilador recoge hechos de capacidad para las
   operaciones reconocidas y los propaga a través de las llamadas
   resueltas, incluidos los ayudantes mutuamente recursivos. Una sesión
   de compilación puede suministrar resúmenes de módulos compilados
   previamente. Una consulta de un solo archivo enumera los destinos
   montados que no pudo resolver. Un resumen de orden superior puede
   mantener abierta una fila para un callback hasta que quien llama
   proporcione un argumento.
2. **Shape fijada.** Un módulo puede restringir las capacidades
   necesarias con `requires`. La comparación identifica las capacidades
   inferidas fuera de esa restricción (`escalations`). Cuando todas las
   aristas rastreadas y variables de fila están resueltas, también
   identifica derechos declarados ausentes de los hechos extraídos
   (`dead_rights`). Omitir `requires` no restringe esta superficie;
   `requires: []` permite explícitamente cero capacidades requeridas.
   `exposes` declara por separado la superficie ofrecida y no concede
   permiso para ejercer esas capacidades en el cuerpo.

Cada hecho lleva su procedencia. Un hecho `computed` proviene
directamente del análisis del cuerpo. Un hecho `cited` se apoya en una
cota declarada (por ejemplo, `@max_shape` de un protocolo o una
anotación FFI). Cualquier cita encontrada en una cadena recursiva de
llamadas se propaga a todos los llamadores que dependen de ella. Un
argumento de callback ausente mantiene su fila abierta; para cerrar un
callback como puro, su argumento real debe aportar una fila vacía.

## Costuras acotadas {#bounded-seams}

- **Los protocolos declaran `@max_shape(...)`** — la cota superior de
  sus implementaciones (por ejemplo,
  `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`).
  Una llamada a través de un parámetro tipado por protocolo aporta la
  cota como hecho citado y mantiene cerrado el resumen del llamador. El
  borrado no blanquea capacidades: almacenar en una ranura tipada por
  protocolo se juzga con la misma cota.
- **Extern / FFI** nunca se infiere al otro lado de la frontera
  foránea: lleva un pin obligatorio, registrado como `cited` bajo la
  autoridad del autor.

## Frontera de cumplimiento a nivel de proceso {#process-level-enforcement-boundary}

Otro objetivo de diseño de ATS-V-2 es compilar las Shapes de capacidad
declaradas hacia el cumplimiento a nivel de sistema operativo — filtros
de llamadas al sistema por proceso derivados de la Shape, combinados con
comprobación estática del flujo de valores entre dominios que rechaza en
tiempo de compilación cargas útiles con derechos prohibidos en el
dominio destino. Como los filtros de llamadas al sistema del sistema
operativo solo pueden estrecharse, ampliar derechos exige una nueva
frontera de proceso en lugar de mutar un filtro activo.

**Limitación actual:** la emisión de filtros de syscalls a nivel de
proceso y la aplicación del flujo de capacidades entre dominios son
especificaciones de diseño y todavía no las emite el compilador. La
inferencia estática, las costuras de protocolo `@max_shape` y la
comparación mediante `verum arch query` forman la superficie
implementada.

## Superficie actual de consulta e inferencia {#what-ships-today}

- **`verum arch query --at FILE [--json]`** — informa la superficie de
  capacidades inferida, el pin declarado, la procedencia por átomo
  (`computed` o `cited: <source>`), resúmenes por función (`function`,
  `atoms`, `open_over`) y `unresolved_calls`. En la salida JSON:
  - `comparison` distingue `unpinned`, `partial`, `ground_match` y
    `ground_difference`.
  - Un resultado `partial` conserva las `escalations` conocidas y deja
    `dead_rights` en `null` (las filas abiertas o llamadas no resueltas
    impiden afirmar que un derecho esté muerto).
  - `pinned` informa la restricción `requires` escrita; `pinned_exposes`
    informa `exposes` por separado. En ambos campos, `null` significa
    omitido y `[]` significa explícitamente vacío. Los metadatos sin
    capacidades por sí solos no crean una restricción vacía.
  - Las declaraciones `@arch_module(...)` inválidas hacen fallar la
    consulta.
  - Un `ground_match` compara los hechos de capacidad extraídos con la
    restricción `requires`; no establece equivalencia de comportamiento
    ni verifica la superficie `exposes`.
- **Inferencia transitiva entre módulos** en la fase ATS-V del
  compilador (`crates/verum_compiler/src/pipeline/ats_v_phase.rs`), que
  alimenta los mismos diagnósticos `ATS-V-AP-001`
  (`CapabilityEscalation`) documentados en esta sección.
- **Declaraciones `@max_shape` en protocolos**, recopiladas por módulo
  en la sesión del compilador y aplicadas en las costuras de llamada
  tipadas por protocolo.
