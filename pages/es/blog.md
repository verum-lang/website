---
id: "page:/es/blog"
slug: "/es/blog"
ogType: "website"
title: "Blog de ingeniería de Verum"
description: "Cómo probar scripts de Verum, rastrear escrituras perdidas y comprobar contratos en el código de agentes de IA."
locale: "es"
canonicalId: "page:/blog"
canonicalSha256: "042cf97387050aa2"
---

# Blog de ingeniería de Verum {#verum-engineering-blog}

¿Cómo detectar un fallo al cambiar una sola línea? Modificamos un programa en Verum y seguimos las llamadas para ver qué cubren las pruebas y qué podemos demostrar.

## [Agentes de IA, ocho respuestas correctas y un contrato incumplido](/es/blog/ai-agents-tests-and-proofs) {#when-ai-agents-write-the-tests-a-green-build-is-not-enough}

*2026-10-28 · Equipo de Verum*

Un agente modifica una condición. Las ocho salidas siguen siendo correctas. Al revisar la secuencia de llamadas aparece la precondición que las pruebas dejaron sin comprobar.

## [¿Cuándo podemos dar por terminada una escritura?](/es/blog/architecture-as-types) {#architecture-as-types-contracts-that-survive-agent-written-changes}

*2026-04-25 · Equipo de Verum*

El cliente recibe la confirmación de que se ha guardado la versión 42. Tras reiniciar, lee la 41. Seguimos la escritura para decidir en qué punto simular el fallo.

## [¿Qué puede demostrar Verum sobre un número de puerto?](/es/blog/verum-examined) {#verum-examined-making-program-intent-checkable}

*2026-04-17 · Equipo de Verum*

El servicio acepta el puerto 443 y rechaza el 65535. Ejecuta el script, cambia una comparación y pide al verificador que encuentre la entrada que incumple el contrato.
