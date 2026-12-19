---
id: "page:/es/studio"
slug: "/es/studio"
title: "Verum Studio"
description: "Un espacio de trabajo gráfico local para la edición de código fuente de Verum, diagnósticos LSP en vivo, análisis lint del proyecto, reproducción de pruebas vinculada al código fuente, inspección ATS-V y colaboración revisada con agentes."
locale: "es"
canonicalId: "page:/studio"
canonicalSha256: "6cd860abd0de6417"
---

# Verum Studio {#verum-studio}

**Verum Studio** es el espacio de trabajo gráfico local basado en navegador, integrado directamente en la plataforma Verum (`verum_workbench`). Reúne en una única interfaz coherente la edición de código fuente, los diagnósticos en vivo del servidor de lenguaje, el análisis lint a nivel de proyecto, los comprobantes de ejecución acotada, la reproducción de pruebas vinculada al código fuente, la inspección de arquitectura ATS-V y las sesiones revisadas con agentes, con temas completos **Oscuro** y **Claro** y sin dependencias de CDN.

<StudioGallery hydrate="load" locale="es" />

## Por qué existe Studio {#why-studio-exists}

Verum abarca la programación de sistemas, la verificación gradual, los tipos arquitectónicos y los flujos de trabajo locales con agentes. Leer un error del compilador, ejecutar un script, reproducir un certificado de teorema mediante `verum-source-replay` y revisar el diff propuesto por un agente dependen todos de revisiones exactas del código fuente.

Studio mantiene el búfer del editor, el análisis del compilador, el comprobante de ejecución y la evidencia de prueba vinculados al mismo resumen SHA-256 del código fuente y a la misma revisión del proyecto. Editar una línea invalida los planes obsoletos y marca explícitamente los comprobantes anteriores, en lugar de permitir que comprobaciones desactualizadas se hagan pasar por evidencia vigente.

## Capacidades principales {#core-capabilities}

| Superficie del espacio de trabajo | Qué inspecciona y ejecuta | Referencia |
| --- | --- | --- |
| **Explorador y revisión de Git** | Árbol de directorios bajo demanda, filtro de rutas (`Cmd/Ctrl+P`), distintivos del índice y del árbol de trabajo de Git (`M`, `A`, `D`, `R`, `??`) y revisión de solo lectura de diffs preparados y en el árbol de trabajo | [Navegar por un proyecto](/es/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Editor LSP compartido** | Editor integrado impulsado por el mismo worker `verum lsp`: diagnósticos en vivo de búferes sin guardar, firmas al pasar el cursor, autocompletado, formateo, ir a la definición (`F12`), correcciones rápidas (`Cmd/Ctrl+.`) y renombrado de símbolos (`F2`) | [Análisis del lenguaje](/es/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Análisis lint y diagnósticos del proyecto** | Analizador lint para todo el espacio de trabajo con búsqueda exacta de frases, filtros de severidad, informes de diagnóstico copiables y vistas previas de edición reversibles en un solo paso | [Revisar el análisis lint del proyecto](/es/docs/tooling/studio#review-project-lint) |
| **Inspector de pruebas y CBGR** | Proof Infoview en vivo, comprobaciones de honestidad y mapa de calor de referencias CBGR (referencias generacionales basadas en capacidades) con promoción segura en un clic (`&T → &checked T`) | [Inspeccionar evidencia de pruebas](/es/docs/tooling/studio#inspect-proof-evidence) |
| **Depurador interactivo de VBC (Verum Bytecode)** | Puntos de interrupción en el margen, ejecución paso a paso (step-over, step-into y step-out), pila de llamadas en vivo, variables y registros, y barra de telemetría CBGR | [Explorar un script](/es/docs/tooling/studio#explore-a-script) |
| **Reproducción de pruebas vinculada al código fuente** | Ejecuta `verum-source-replay` sobre teoremas lógicos (`verum-source-pi-id/1`) y contratos de funciones finitas, mostrando los rangos de obligaciones y los paquetes del verificador | [Inspeccionar evidencia de pruebas](/es/docs/tooling/studio#inspect-proof-evidence) |
| **Estructura y ATS-V** | Árbol de declaraciones del AST con contextos `using`, cláusulas `requires`/`ensures`, interpretaciones y valores predeterminados del núcleo `@arch_module`, y paquetes de evidencia documental legibles por máquina | [Estructura del proyecto](/es/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Ejecución y diagnósticos en tiempo de ejecución** | Ejecuta scripts y módulos mediante la CLI con presupuestos configurables de tiempo real, modos de permisos, instantáneas de despacho de métodos/CBGR/tareas en `verum.runtime-report/2` y comprobantes persistidos en `.verum-studio/runs/` | [Diagnósticos en tiempo de ejecución](/es/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Colaborador agente revisado** | Conecta proveedores locales Codex o Antigravity (`agy acp`) con roles separados de Autor y Revisor, inspección explícita de planes antes del envío, entregas mediante buzón y trazas verificadas del orden de acciones | [Trabajar con un agente](/es/docs/tooling/studio#work-with-an-agent) |
| **Prioridad al teclado y temas duales** | Paleta de comandos (`Cmd/Ctrl+Shift+P`), registro de atajos reasignables (`F1`), temas Sistema / Claro / Oscuro y cambio en vivo de interfaz entre inglés y ruso sin descartar borradores | [Comandos de teclado](/es/docs/tooling/studio#keyboard-commands) |

## Inicio rápido {#quick-start}

Compile el host independiente de Studio y el worker nativo de pruebas sobre código fuente desde el repositorio de Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio \
  --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Abra en su navegador la URL de bucle local (loopback) impresa. La URL de lanzamiento incluye una credencial por sesión que se almacena en la pestaña actual del navegador y se verifica en cada llamada a la API. Las compilaciones de la CLI que incluyen Studio también exponen `verum studio DIRECTORY` (y `verum playground`).

:::note{title="Límite de seguridad y ejecución"}
Verum Studio se vincula exclusivamente a la interfaz de bucle local (`127.0.0.1`) para el trabajo de ingeniería local de un solo usuario. Los programas Verum enviados se ejecutan con los permisos de su cuenta local del sistema operativo; los presupuestos de tiempo real y de flujos de salida son límites de recursos y no un entorno aislado (sandbox) del sistema operativo. Abra y ejecute únicamente código en el que confíe.
:::

## Paridad entre los temas claro y oscuro {#light-and-dark-theme-parity}

Cada panel de Verum Studio —Explorador, editor CodeMirror, Diagnósticos, Evidencia de prueba, Estructura, Revisión de diffs, Paleta de comandos y Ajustes— está diseñado sobre una única tabla semántica de tokens CSS compatible con los modos **Sistema**, **Claro** y **Oscuro**. Use el botón **Comparar ambos** en la galería de capturas en vivo anterior para inspeccionar en paralelo la paridad entre los temas Claro y Oscuro, o haga clic en cualquier captura para examinarla a pantalla completa.

## Lectura adicional {#continue-reading}

- [Manual de referencia completo de Verum Studio](/es/docs/tooling/studio) — atajos, contratos de reproducción de pruebas, diagnósticos en tiempo de ejecución, roles de agentes y comparaciones de compilación de stdlib
- [Reproducción nativa de pruebas (`verum-native/1`)](/es/docs/tooling/native-proof-replay) — reglas exactas de sustitución dual + NbE del núcleo utilizadas por el worker de pruebas
- [Protocolo de servidor de lenguaje (`verum lsp`)](/es/docs/tooling/lsp) — servicio compartido de análisis del compilador
- [CLI y herramientas](/es/docs/tooling/cli) — flujos de trabajo en línea de comandos para compilación, comprobación, verificación y paridad de niveles
