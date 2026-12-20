---
id: "page:/es/studio"
slug: "/es/studio"
title: "Verum Studio"
description: "Un espacio de trabajo gráfico basado en navegador para edición local y en nodo remoto de Verum, diagnósticos LSP en vivo, depuración interactiva de VBC, Proof Infoview, promoción CBGR, puntos de control y colaboración revisada con agentes."
locale: "es"
canonicalId: "page:/studio"
canonicalSha256: "283c9e3d59756c0a"
---

# Verum Studio {#verum-studio}

**Verum Studio** es el espacio de trabajo gráfico basado en navegador integrado directamente en la plataforma Verum (`verum_workbench`) tanto para estaciones de trabajo locales como para nodos remotos de desarrollo o compilación. Reúne en una única interfaz coherente la edición de código fuente multipestaña, los diagnósticos en vivo del servidor de lenguaje, la búsqueda y el análisis lint a nivel de proyecto, los puntos de control, la depuración interactiva de VBC Nivel 0, la ejecución nativa de pruebas, Proof Infoview y la promoción CBGR, la reproducción de pruebas vinculada al código fuente, la inspección de arquitectura ATS-V y las sesiones revisadas con agentes, con temas completos **Oscuro** y **Claro** y sin dependencias de CDN.

<StudioGallery hydrate="load" locale="es" />

## Por qué existe Studio {#why-studio-exists}

Verum abarca la programación de sistemas, la verificación gradual, los tipos arquitectónicos y los flujos de trabajo locales con agentes. Leer un error del compilador, ejecutar un script, reproducir un certificado de teorema mediante `verum-source-replay` y revisar el diff propuesto por un agente dependen todos de revisiones exactas del código fuente.

Studio mantiene el búfer del editor, el análisis del compilador, el comprobante de ejecución y la evidencia de prueba vinculados al mismo resumen SHA-256 del código fuente y a la misma revisión del proyecto. Editar una línea invalida los planes obsoletos y marca explícitamente los comprobantes anteriores, en lugar de permitir que comprobaciones desactualizadas se hagan pasar por evidencia vigente.

## Capacidades principales {#core-capabilities}

| Superficie del espacio de trabajo | Qué inspecciona y ejecuta | Referencia |
| --- | --- | --- |
| **Explorador, búsqueda y Git** | Árbol de directorios bajo demanda con operaciones CRUD de archivos, filtro de rutas (`Cmd/Ctrl+P`), Búsqueda en el espacio de trabajo acoplable (`Cmd/Ctrl+Shift+F`, filtros de expresiones regulares/palabra completa/mayúsculas y minúsculas/rutas), distintivos de Git (`M`, `A`, `D`, `R`, `??`), revisión de diffs, preparación (*staging*), retirada de preparación y confirmación (*commit*) | [Navegar por un proyecto](/es/docs/tooling/studio#navigate-a-project-and-review-changes) |
| **Editor LSP compartido** | Editor multipestaña impulsado por `verum lsp` con colas prioritarias rápidas/lentas, resaltado semántico (`&checked`/`&unsafe`/`deprecated`/`async`), plegado, sugerencias integradas, ayuda de firmas, jerarquía de llamadas/tipos, símbolos, referencias, correcciones rápidas (`Cmd/Ctrl+.`) y renombrado atómico multiarchivo (`F2`) | [Análisis del lenguaje](/es/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Puntos de control y actualización en vivo** | Puntos de control del espacio de trabajo (`.verum-studio/checkpoints/`) con vista previa de diff, restauración multipestaña e instantáneas automáticas previas a la aplicación junto con actualizaciones en vivo mediante SSE autenticado (`GET /events`) | [Puntos de control y búsqueda en el espacio de trabajo](/es/docs/tooling/studio#checkpoints-and-workspace-search) |
| **Análisis lint del proyecto y pruebas nativas** | Analizador lint para todo el espacio de trabajo con búsqueda de frases, filtros de severidad y vistas previas de edición reversibles en un solo paso, además de un Ejecutor de pruebas nativo integrado | [Revisar el análisis lint del proyecto](/es/docs/tooling/studio#review-project-lint) |
| **Proof Infoview y mapa de calor CBGR** | Proof Infoview interactivo (`Alt+Shift+P`) con sugerencias de tácticas independientes del solucionador, REPL de tácticas en línea y advertencias de axiomas/dependencias, además del mapa de calor de referencias CBGR (`Alt+Shift+E`) con promoción segura en un clic (`&T → &checked T`, `Alt+Shift+C`) | [Proof Infoview y mapa de calor CBGR](/es/docs/tooling/studio#proof-infoview-and-cbgr-heatmap) |
| **Depurador interactivo de VBC** | Depurador de Nivel 0 con puntos de interrupción en el margen (`F9`), avance paso a paso (`F5`/`F10`/`F11`/`Shift+F11`), pila de llamadas en vivo, variables y registros con etiquetas de referencia CBGR, evaluador de expresiones, consola capturada y telemetría CBGR | [Depurador interactivo de VBC](/es/docs/tooling/studio#interactive-vbc-debugger) |
| **Reproducción de pruebas vinculada al código fuente** | Ejecuta `verum-source-replay` sobre teoremas lógicos (`verum-source-pi-id/1`) y contratos de funciones finitas, mostrando los rangos de obligaciones y los paquetes del verificador | [Inspeccionar evidencia de pruebas](/es/docs/tooling/studio#inspect-proof-evidence) |
| **Estructura y ATS-V** | Árbol de declaraciones del AST con contextos `using`, cláusulas `requires`/`ensures`, interpretaciones y valores predeterminados del núcleo `@arch_module`, compuerta de verificación síncrona y paquetes de evidencia documental legibles por máquina | [Estructura del proyecto](/es/docs/tooling/studio#inspect-language-analysis-and-project-structure) |
| **Ejecución y diagnósticos en tiempo de ejecución** | Ejecuta scripts y módulos mediante la CLI con presupuestos configurables de tiempo real, modos de permisos, instantáneas de despacho de métodos/CBGR/tareas en `verum.runtime-report/2` y comprobantes persistidos en `.verum-studio/runs/` | [Diagnósticos en tiempo de ejecución](/es/docs/tooling/studio#inspect-runtime-diagnostics) |
| **Colaborador agente revisado** | Conecta proveedores Codex o Antigravity (`agy acp`) con roles separados de Autor y Revisor, verificación síncrona de propuestas, inspección explícita de planes antes del envío, entregas mediante buzón y trazas verificadas del orden de acciones | [Trabajar con un agente](/es/docs/tooling/studio#work-with-an-agent) |
| **Alojamiento local y en nodo remoto** | Bucle local seguro `127.0.0.1` por defecto con túnel SSH, enlace directo LAN/Tailscale/WireGuard (`--host`, `--port`), fijación de origen para proxy inverso HTTPS (`--public-origin`) y autenticación obligatoria con token Bearer en tiempo constante (`--token`) | [Alojamiento local y en nodo remoto](/es/docs/tooling/studio#local-and-remote-node-hosting) |
| **Prioridad al teclado y temas duales** | Paleta de comandos (`Cmd/Ctrl+Shift+P`), registro de atajos reasignables (`F1`), controles de tamaño de fuente y ligaduras, temas Sistema / Claro / Oscuro y cambio en vivo de interfaz entre inglés y ruso sin descartar borradores | [Comandos de teclado](/es/docs/tooling/studio#keyboard-commands) |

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

Abra en su navegador la URL impresa. Por defecto, Studio se vincula a `127.0.0.1` con una credencial de sesión CSPRNG fresca de 256 bits que se comprueba en cada solicitud `/api` y `/events`. Las compilaciones de la CLI que incluyen Studio también exponen `verum studio [WORKSPACE]` (alias `verum playground`).

Tanto `verum studio` como `verum-studio` independiente admiten también el alojamiento en nodos remotos de desarrollo, compilación o GPU mediante `--host` (`VERUM_STUDIO_HOST`), `--port`, `--public-origin` (`VERUM_STUDIO_PUBLIC_ORIGIN`) y `--token` (`VERUM_STUDIO_TOKEN`, de al menos 24 caracteres):

```bash
# Detrás de un proxy inverso HTTPS en un nodo remoto
verum studio ./project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com
```

Consulte [Alojamiento local y en nodo remoto](/es/docs/tooling/studio#local-and-remote-node-hosting) para el reenvío de puertos SSH, el enlace directo WireGuard/Tailscale y la configuración de proxies inversos.

:::note{title="Límite de seguridad y ejecución"}
Verum Studio se vincula a `127.0.0.1` por defecto con protección estricta contra reenlace de DNS y exige autenticación con token Bearer en tiempo constante en cada solicitud `/api` y `/events`, rechazando solicitudes CSRF de origen cruzado. Al alojar en un nodo remoto, termine TLS mediante un proxy inverso HTTPS, WireGuard, Tailscale o un túnel SSH. Los programas Verum enviados se ejecutan con los permisos de la cuenta del sistema operativo anfitrión; los presupuestos de tiempo real y de flujos de salida son límites de recursos y no un entorno aislado (*sandbox*) del sistema operativo. Abra y ejecute únicamente código en el que confíe.
:::

## Paridad entre los temas claro y oscuro {#light-and-dark-theme-parity}

Cada panel de Verum Studio —Explorador, editor CodeMirror, Diagnósticos, Evidencia de prueba, Estructura, Revisión de diffs, Paleta de comandos y Ajustes— está diseñado sobre una única tabla semántica de tokens CSS compatible con los modos **Sistema**, **Claro** y **Oscuro**. Use el botón **Comparar ambos** en la galería de capturas en vivo anterior para inspeccionar en paralelo la paridad entre los temas Claro y Oscuro, o haga clic en cualquier captura para examinarla a pantalla completa.

## Lectura adicional {#continue-reading}

- [Manual de referencia completo de Verum Studio](/es/docs/tooling/studio) — atajos, contratos de reproducción de pruebas, diagnósticos en tiempo de ejecución, roles de agentes y comparaciones de compilación de stdlib
- [Reproducción nativa de pruebas (`verum-native/1`)](/es/docs/tooling/native-proof-replay) — reglas exactas de sustitución dual + NbE del núcleo utilizadas por el worker de pruebas
- [Protocolo de servidor de lenguaje (`verum lsp`)](/es/docs/tooling/lsp) — servicio compartido de análisis del compilador
- [CLI y herramientas](/es/docs/tooling/cli) — flujos de trabajo en línea de comandos para compilación, comprobación, verificación y paridad de niveles
