---
sidebar_position: 4
title: Verum Studio
description: "Un espacio de trabajo gráfico basado en navegador para edición local y en nodo remoto de Verum, depuración interactiva de VBC, Proof Infoview, promoción CBGR, puntos de control y colaboración revisada con agentes."
locale: "es"
canonicalId: "tooling/studio"
canonicalSha256: "87516fbf362d7ece"
slug: "/es/docs/tooling/studio"
---

# Verum Studio {#verum-studio}

Verum Studio abre un espacio de trabajo en su navegador. Edite código fuente de Verum, ejecute un
script, compruebe un módulo o verifique un teorema o un contrato de función finita mientras mantiene visibles juntos el código fuente
y los resultados. Para realizar un recorrido visual con capturas comparativas en los temas Oscuro y Claro,
consulte el **[resumen de Verum Studio](/es/studio)**.

<StudioShot view="workspace" hydrate="visible" locale="es" />

## Recorrido de 5 minutos por Studio {#five-minute-studio-tour}

¿Es nuevo en Verum Studio? Siga estos cinco pasos para pasar del lanzamiento a la depuración en vivo y la inspección de pruebas:

1. **Lanzar:** ejecute `verum studio ./my-project` (o de forma independiente `verum-studio --workspace ./my-project`) y abra la URL con token `http://127.0.0.1:<port>/#<token>` impresa en su terminal.
2. **Editar y comprobar:** abra cualquier archivo `.vr` en el árbol del espacio de trabajo; los diagnósticos, los tipos al pasar el cursor y el autocompletado se ejecutan contra el compilador compartido y el índice LSP.
3. **Ejecutar o depurar VBC:** active Ejecutar para transmitir stdout/stderr en el panel de salida, o establezca un punto de interrupción en el margen e inicie el depurador interactivo de VBC para inspeccionar marcos y variables locales.
4. **Inspeccionar pruebas y CBGR:** sitúe el cursor sobre un `theorem`, un contrato `requires`/`ensures` o una referencia para ver lado a lado las obligaciones de Proof Infoview y las sugerencias de promoción de nivel de CBGR.
5. **Crear puntos de control y revisar:** capture un punto de control del espacio de trabajo antes de refactorizaciones importantes o ediciones revisadas con agentes, y luego compare las diferencias o restaure directamente desde el panel de puntos de control.

## Iniciar un espacio de trabajo {#start-a-workspace}

Compile el host independiente de Studio y el trabajador de pruebas de código fuente desde el repositorio de
Verum:

```bash
cargo build --release -p verum_workbench -p verum_source_proof
mkdir -p experiments
target/release/verum-studio --workspace ./experiments \
  --verum /path/to/verum \
  --proof ./target/release/verum-source-replay
```

Abra la URL impresa por el proceso. La URL contiene la credencial de
sesión; manténgala en privado. Los recursos del editor están empaquetados, por lo que la edición y la
ejecución local no requieren un CDN ni un servicio Node.js en ejecución. Para alojar Studio
en un nodo remoto de desarrollo, compilación o GPU, pase `--host` y `--port` (véase
[Alojamiento local y en nodo remoto](#local-and-remote-node-hosting) más abajo).

Sin un token, Studio muestra una página de conexión. El espacio de trabajo solo se abre después de que
el servidor acepte la credencial; Escape no omite ese paso. El token
se almacena en la pestaña actual del navegador y se comprueba en cada solicitud a la API. Un acceso de sesión
rechazado vuelve a bloquear el espacio de trabajo mientras conserva su borrador del editor.

Las compilaciones de la CLI que incluyen Studio también proporcionan `verum studio [WORKSPACE]`, con
`verum playground` como alias. Use `--codex` o `--agy` para seleccionar el ejecutable local
del proveedor y `--proof` para seleccionar el trabajador de pruebas de código fuente. Studio
busca los nombres predeterminados de los ejecutables en `PATH`.

### Alojamiento local y en nodo remoto {#local-and-remote-node-hosting}

Tanto `verum studio [WORKSPACE]` (alias `verum playground`) como el binario independiente
`verum-studio` admiten sesiones locales en un único equipo así como alojamiento en servidores
remotos de desarrollo, compilación o GPU:

| Opción de CLI | Variable de entorno | Valor predeterminado | Propósito |
| --- | --- | --- | --- |
| `--host <IP_OR_HOST>` | `VERUM_STUDIO_HOST` | `127.0.0.1` | IP o nombre de host de interfaz en la que escuchar (`127.0.0.1`, `::1`, `0.0.0.0`, `::`, o una IP concreta de LAN / WireGuard / Tailscale). |
| `--port <PORT>` | — | `0` | Puerto TCP explícito de escucha para nodos remotos, proxies inversos o contenedores (`0` selecciona un puerto disponible). |
| `--public-origin <ORIGIN>` (repetible) | `VERUM_STUDIO_PUBLIC_ORIGIN` (separada por comas) | *(ninguno)* | Fija las cabeceras `Host` y `Origin` permitidas detrás de un proxy inverso HTTPS (p. ej. `https://studio.node1.example.com`). |
| `--token <TOKEN>` | `VERUM_STUDIO_TOKEN` | *(generado)* | Token de sesión precompartido opcional (`>= 24` caracteres imprimibles sin espacios). Cuando se omite, Studio genera un nuevo token CSPRNG de 256 bits al iniciar. |

Por defecto, Studio se vincula a `127.0.0.1` con protección estricta contra reenlace de DNS y
acepta tanto `127.0.0.1:<port>` como `localhost:<port>`, lo que funciona directamente a través
del reenvío de puertos SSH.

**1. Reenvío de puertos SSH (enlace loopback predeterminado):**

```bash
# En el nodo remoto
verum studio /srv/project --port 7788

# En su máquina local
ssh -L 7788:127.0.0.1:7788 user@remote-node
```

Abra la URL `http://127.0.0.1:7788/...` (o `http://localhost:7788/...`) impresa en su navegador
local.

**2. Enlace directo en interfaz WireGuard o Tailscale:**

```bash
verum studio /srv/project \
  --host 100.64.0.12 \
  --port 7788
```

Cuando se vincula a una IP no loopback específica sin `--public-origin`, Studio fija `Host` a esa
interfaz y exige que las cabeceras `Origin` del navegador coincidan con el mismo host y puerto.

**3. Proxy inverso HTTPS (nginx, Caddy, Traefik, Tailscale Serve):**

```bash
verum studio /srv/project \
  --host 127.0.0.1 \
  --port 7788 \
  --public-origin https://studio.node1.example.com \
  --token "$VERUM_STUDIO_TOKEN"
```

Studio fija tanto `Host` como `Origin` a los orígenes públicos declarados y envía
automáticamente `X-Accel-Buffering: no` en su flujo de eventos enviados por el servidor
(`GET /events`) para que los proxies inversos entreguen las actualizaciones en vivo sin
almacenarlas en búfer.

**4. Enlace comodín de interfaz (`0.0.0.0` o `::`) para contenedores o nodos remotos:**

```bash
verum studio /srv/project \
  --host 0.0.0.0 \
  --port 7788 \
  --token "$VERUM_STUDIO_TOKEN"
```

Al vincularse a una dirección comodín sin `--public-origin`, Studio acepta
cualquier cabecera `Host` sintácticamente válida siempre que la cabecera `Origin`
del navegador coincida con el mismo host y puerto. Añada `--public-origin`
cuando desee restringir `Host` y `Origin` a puntos de entrada públicos
específicos. Al iniciar, Studio imprime la URL de acceso con token
(`http://<bind>/#<token>`, o `<public-origin>/#<token>` junto con
`Listening on: http://<bind>`) y muestra un aviso de transporte remoto cuando
escucha fuera de loopback.

:::caution{title="Límites de seguridad y ejecución"}
La autenticación con token Bearer en tiempo constante es obligatoria en cada solicitud `/api` y
`/events`, y las solicitudes CSRF de origen cruzado se rechazan. Studio habla HTTP plano en su
socket de escucha: termine siempre el cifrado de transporte mediante un proxy inverso HTTPS,
WireGuard, Tailscale o un túnel SSH cuando exponga Studio más allá del loopback. Los programas
enviados se ejecutan con los permisos de la cuenta del sistema operativo del nodo remoto: abra y
ejecute únicamente código en el que confíe. Los presupuestos externos de tiempo real y de salida
son límites de recursos, no un entorno aislado (*sandbox*) del sistema operativo. La edición
colaborativa multiusuario no está soportada.
:::

## Organizar el espacio de trabajo {#arrange-your-workspace}

Las flechas en los encabezados de los paneles contraen el Explorador y el Colaborador en franjas
estrechas con el estado de archivos y agentes, y Resultados en una banda de resumen. Seleccione una
franja o la flecha de Resultados para restaurar el panel. Arrastre un divisor para redimensionar un panel;
con el divisor enfocado, use las teclas de flecha, Inicio o Fin, o Enter para contraerlo.
Los tamaños de los paneles y las preferencias de contracción se guardan en este navegador.
El encabezado proporciona la paleta de comandos, los conmutadores de paneles, el cambio de tema y Configuración.
Pase el cursor sobre un icono de acción o enfóquelo con el teclado para ver su etiqueta. El botón de tema
alterna directamente entre Sistema, Claro y Oscuro; Sistema sigue la preferencia de su
sistema operativo.

Studio reserva espacio para el editor a medida que se estrecha la ventana. Expandir un panel
lateral le da prioridad cuando no caben ambos paneles laterales. En pantallas pequeñas,
use la navegación inferior para cambiar de panel. En ventanas de poca altura, expandir Resultados
utiliza el área central; contraerlo vuelve al editor. Las barras de desplazamiento permanecen
sutiles en reposo y aparecen durante la interacción.

El editor incluye una **barra multipestaña** para mantener abiertos simultáneamente varios archivos
del espacio de trabajo, junto con controles de **tamaño de fuente** y **ligaduras de programación**
en **Configuración** (guardados por navegador junto con la disposición de paneles y la elección de
tema).

## Comandos de teclado {#keyboard-commands}

<StudioShot view="commands" hydrate="visible" locale="es" />

Abra la **Paleta de comandos** con Command/Ctrl + Shift + P o mediante su icono en el encabezado.
Busque por el nombre traducido del comando o por el identificador estable del comando, use Arriba/Abajo para
seleccionar y Enter para ejecutar. Escape cierra la paleta y restaura el foco.
Los comandos no disponibles permanecen visibles pero no se pueden ejecutar. Los comandos de la paleta y los
botones de la barra de herramientas usan las mismas acciones y comprobaciones de disponibilidad.

| Acción | Atajo predeterminado |
| --- | --- |
| Paleta de comandos | Command/Ctrl + Shift + P |
| Atajos de teclado | F1 |
| Configuración | Command/Ctrl + Comma |
| Buscar un archivo del proyecto | Command/Ctrl + P |
| Mostrar u ocultar Explorador | Command/Ctrl + B |
| Mostrar u ocultar Colaborador | Command/Ctrl + Shift + B |
| Mostrar u ocultar Resultados | Command/Ctrl + J |
| Enfocar editor / colaborador / resultados | Alt + 1 / 2 / 3 |
| Guardar código fuente | Command/Ctrl + S |
| Ejecutar código fuente, con el editor enfocado | Command/Ctrl + Enter |
| Comprobar módulo, con el editor enfocado | Command/Ctrl + Shift + Enter |
| Comprobar una declaración, con el editor enfocado | Alt + Shift + Enter |
| Buscar en el código fuente | Command/Ctrl + F |
| Búsqueda en el espacio de trabajo | Command/Ctrl + Shift + F |
| Ir a la línea | Alt + G |
| Ir a la definición | F12 |
| Inspeccionar definición | Alt + F12 |
| Ir a la implementación | Alt + Shift + F12 |
| Buscar todas las referencias | Shift + F12 |
| Símbolos del documento / Símbolos del espacio de trabajo | Command/Ctrl + Shift + O / Alt + Shift + O |
| Jerarquía de llamadas | Alt + Shift + H |
| Mostrar tipo y documentación | Command/Ctrl + Shift + Space |
| Navegar atrás / adelante | Ctrl + F12 / Ctrl + Shift + F12 |
| Diagnóstico siguiente / anterior en el editor | F8 / Shift + F8 |
| Renombrar símbolo entre archivos | F2 |
| Formatear documento | Alt + Shift + F |
| Solicitar autocompletado | Ctrl + Space |
| Alternar punto de interrupción | F9 |
| Depurador: continuar / paso sobre / entrar en / salir de / detener | F5 / F10 / F11 / Shift + F11 / Shift + F5 |
| Abrir Proof Infoview y mapa de calor CBGR | Alt + Shift + P |
| Inspeccionar análisis de escape de CBGR | Alt + Shift + E |
| Promover referencia CBGR segura (`&T` → `&checked T`) | Alt + Shift + C |
| Enviar mensaje al agente, con el compositor enfocado | Command/Ctrl + Enter |

**Mostrar tipo y documentación** abre la misma ventana emergente de LSP que utiliza el ratón,
incluyendo firmas formateadas y documentación. Presione Escape
para cerrarla. Mover el cursor o editar el documento cierra la ventana emergente
de teclado. El comando también está disponible en la paleta y puede reasignarse.

**Formatear documento** utiliza la operación de formateo compartida de LSP de Verum y el
ejecutable de Verum configurado. Edita el búfer actual sin guardar y
crea un único paso de deshacer. Si el documento cambia durante el formateo, Studio rechaza
el resultado obsoleto. Los rangos no válidos, las ediciones superpuestas y las ediciones que dividen un
carácter Unicode se rechazan antes de aplicar cualquier cambio. El formateador mantiene los
comentarios vinculados a los mismos tokens de código y conserva la escritura de los literales.
La ordenación de importaciones se omite en archivos que contienen comentarios o tokens multilínea.
Un fallo del formateador informa su causa y deja el búfer sin cambios.

Abra **Configuración → Atajos de teclado** o presione F1 para buscar, editar o restablecer
asignaciones. Introduzca una combinación como `Mod+Shift+K` o `F6` y luego presione Enter
en ese campo o seleccione su icono Aplicar. `Mod` sigue a la plataforma: Command en
macOS y Ctrl en los demás sistemas. `Ctrl` y `Meta` seleccionan modificadores explícitos;
`Alt` y `Shift` pueden calificar una tecla. Los signos de puntuación usan nombres de teclas físicas como
`Slash` o `Comma`. Las asignaciones siguen las posiciones de las teclas entre distintas distribuciones de teclado.
Una asignación vacía desactiva el atajo; restablecer restaura su valor predeterminado. Las combinaciones
originales de Studio permanecen reservadas después de reasignarse para que no invoquen inesperadamente
una acción del navegador como Guardar página.

Se rechazan las asignaciones de Studio en conflicto dentro de contextos superpuestos. El editor
y el compositor del agente pueden compartir un atajo porque sus contextos de entrada son
independientes. Los comandos básicos del editor, incluidos deshacer, rehacer, búsqueda y autocompletado,
participan en este registro; sus asignaciones anteriores dejan de despacharse después de
reasignarlas. La selección de texto nativa, el movimiento del cursor y los demás atajos de
edición del editor siguen funcionando. Las asignaciones personalizadas tienen prioridad sobre esos
valores predeterminados del editor. Las reservas del navegador y del sistema operativo pueden seguir impidiendo
que algunas combinaciones lleguen a la página.

Las preferencias se almacenan en este navegador. Los textos emergentes y las sugerencias de atajos de
accesibilidad reflejan las asignaciones activas. Los cuadros de diálogo y la composición de métodos de entrada (IME) suspenden
el despacho del espacio de trabajo. Tab desplaza el foco entre controles; use las flechas en el árbol de archivos,
las pestañas de resultados y los divisores enfocados. Escape seguido de Tab le permite salir del
editor sin insertar sangría. Los controles locales del árbol y de la paleta también
respetan la composición de métodos de entrada y los modificadores de tecla exactos. Mantener presionado Enter no
abre archivos ni ejecuta comandos de la paleta repetidamente; la navegación con flechas sí puede
repetirse. En el árbol, Alt + Enter abre la revisión de un archivo modificado y no hace nada
para un archivo sin cambios.

## Navegar por un proyecto y revisar cambios {#navigate-a-project-and-review-changes}

La navegación por el código fuente conserva las ubicaciones de archivos y selecciones durante esta sesión. Use los
iconos Atrás/Adelante o sus comandos de teclado para volver desde definiciones,
diagnósticos y enlaces de arquitectura. Las ediciones reasignan las ubicaciones dentro del búfer
actual. Cancelar un cambio de archivo conserva el borrador y el destino en el historial.
Si un archivo guardado cambió externamente, Studio abre el código fuente actual e informa
que no restauró la selección obsoleta. Estos comandos se pueden reasignar
en **Configuración → Atajos de teclado**.

El Explorador carga los directorios cuando los expande y admite la gestión de archivos
del espacio de trabajo (**crear**, **renombrar** y **eliminar** archivos y carpetas, con
confirmación y validación de seguridad de rutas). Los subárboles cerrados no requieren
un escaneo recursivo inicial. La expansión de carpetas se recuerda por espacio de trabajo. Use las
teclas de flecha para navegar, Izquierda/Derecha para contraer o expandir, Enter para abrir un archivo
e Inicio/Fin para llegar a la primera o última entrada visible. Escribir un prefijo de nombre de archivo
mueve el foco dentro del árbol visible. **Contraer carpetas** restaura la vista raíz.

El filtro de archivos busca rutas en todo el proyecto, incluidas las carpetas cerradas.
Después de Command/Ctrl + P, escriba una ruta y presione Enter para abrir el primer archivo
coincidente. Abajo/Arriba mueve el foco a la primera/última entrada visible del árbol para continuar
navegando con el teclado. Los resultados conservan su jerarquía de carpetas. La búsqueda se detiene tras 200 coincidencias o 50,000
entradas visitadas e informa del truncamiento; refine la consulta para acotar el resultado.
Un único directorio puede contener como máximo 10,000 entradas expuestas. Las rutas ocultas,
los enlaces simbólicos, `target`, `node_modules` y `llvm` se excluyen de la navegación.

**Cambios** filtra el árbol a los cambios de Git, incluidos los archivos eliminados y sin seguimiento.
Los recuentos de carpetas resumen los descendientes modificados. Las insignias de dos caracteres muestran por separado
el estado del índice y del árbol de trabajo de Git: `M` significa modificado, `A` añadido,
`D` eliminado, `R` renombrado y `??` sin seguimiento; un punto significa sin cambios en ese lado.
Los estados de conflicto permanecen visibles. El pie de página distingue una rama de Git, un
espacio de trabajo sin Git y una inspección de Git no disponible.

Seleccione una insignia de cambio o presione Alt+Enter sobre un archivo modificado para revisarlo.
**Preparados** compara el índice con HEAD; **Árbol de trabajo** compara los archivos guardados
con el índice. Un archivo sin seguimiento muestra su texto guardado completo. Los borradores no guardados del editor
tienen un punto separado y no forman parte de ninguna comparación de Git. Desde la
vista de cambios, Studio admite **preparar** (`workspace.git_stage`),
**retirar de preparación** (`workspace.git_unstage`) y **confirmar**
(`workspace.git_commit`) directamente los cambios revisados; las operaciones destructivas
de restablecimiento y descarte permanecen fuera de Studio.
El estado se actualiza automáticamente mediante eventos en vivo del espacio de trabajo
mientras la página está visible; **Actualizar archivos** solicita una actualización inmediata.
La actualización conserva las filas de archivos existentes, el foco del teclado y los botones de revisión de cambios.
Si un archivo enfocado desaparece, el foco se mueve a un directorio padre superviviente o a una fila
vecina; un árbol vacío devuelve el foco al filtro de archivos.
El estado de Git y los parches describen su momento de lectura, no una instantánea atómica del repositorio.

### Puntos de control y búsqueda en el espacio de trabajo {#checkpoints-and-workspace-search}

**Búsqueda en el espacio de trabajo** (`Command/Ctrl + Shift + F`) abre un panel acoplable
para buscar en todos los archivos guardados del espacio de trabajo con coincidencia por
expresiones regulares, palabra completa, distinción entre mayúsculas y minúsculas y filtros
de inclusión/exclusión de rutas. Seleccionar una coincidencia salta directamente al archivo y
a la línea.

Los **Puntos de control** guardan instantáneas del estado de los archivos del espacio de trabajo
bajo `.verum-studio/checkpoints/` para que pueda experimentar con seguridad antes de ediciones
amplias o refactorizaciones:

- `checkpoint.create` captura una instantánea con nombre de los archivos rastreados del espacio de trabajo.
- `checkpoint.list` examina los puntos de control conservados con marcas de tiempo y recuentos de archivos.
- `checkpoint.diff` muestra una vista previa en vivo en formato diff unificado entre un punto de control y el espacio de trabajo actual.
- `checkpoint.restore` revierte los archivos al punto de control y recarga limpiamente las pestañas abiertas del editor afectadas.

Las ediciones multiarchivo (como el renombrado entre archivos con `F2` y los conjuntos de
ediciones verificadas de agentes) crean un punto de control automático previo a la aplicación
antes de escribir cambios en disco.

Studio mantiene además un observador del sistema de archivos conectado al servidor de lenguaje
(`didChangeWatchedFiles`) y envía diagnósticos en vivo, eventos del observador, actualizaciones
de Git y notificaciones de depuración/pruebas a las pestañas conectadas mediante un flujo
autenticado de eventos enviados por el servidor (`GET /events`).

Las herramientas revisadas de agentes `verum_files` y `verum_changes` utilizan estos mismos servicios de directorio,
búsqueda de rutas y Git. El descubrimiento en el sistema de archivos no establece cobertura de análisis del compilador
ni de pruebas. Las propuestas de código fuente de Verum conservan su capacidad de solo código fuente
y su comprobación de revisión.

Al abrir, recargar o crear un documento se comprueba que el borrador actual no haya
cambiado mientras estaba pendiente una lectura o confirmación. Si continúa escribiendo,
Studio conserva ese borrador y anuncia que la transición debe reintentarse.
Guardar un borrador también preserva las ediciones realizadas mientras la solicitud de guardado está en curso.

## Revisar el lint del proyecto {#review-project-lint}

<StudioShot view="diagnostics" hydrate="visible" locale="es" />

Abra **Resultados → Diagnósticos** y seleccione **Lint del proyecto**. Studio escanea los archivos fuente
de Verum guardados en el espacio de trabajo y aplica la configuración de lint de cada
paquete. Busque por ruta de archivo, regla, mensaje o sugerencia. Elija una gravedad
para acotar los resultados. La pestaña muestra el recuento de coincidencias y el total cuando hay un
filtro activo. El resumen también muestra cuántas coincidencias hay en pantalla y
cuántos archivos aceptó el analizador sintáctico. Seleccione un hallazgo para abrir su ubicación en el
código fuente.

Use comillas dobles para buscar una frase exacta dentro de un campo. Puede
combinar una frase con palabras sueltas. Por ejemplo, `main.vr "unused import"`
busca la ruta y la frase en el mismo hallazgo. La búsqueda no distingue entre mayúsculas y minúsculas.
Una comilla de apertura agrupa el resto del texto mientras escribe.

Presione **Enter** en el campo de búsqueda del proyecto para abrir el primer hallazgo
mostrado. **Shift + Enter** abre el último hallazgo mostrado. Elija **Mostrar más
hallazgos** para incluir el siguiente grupo en la navegación con teclado.

Use **Copiar diagnósticos visibles** junto a los filtros del proyecto para copiar los
hallazgos mostrados en orden. **Mostrar más hallazgos** añade las siguientes coincidencias
al informe. Cada entrada incluye la gravedad, la regla, la ruta relativa al espacio de
trabajo y el mensaje, además de la línea y columna basadas en uno y la **Acción sugerida**
cuando esté disponible. El informe excluye las cargas útiles de edición, los hashes de código fuente y los
cambios sin guardar. Actualice la inspección después de modificar archivos fuente guardados.

Expanda **Archivos que no se pudieron analizar** para abrir cualquier archivo afectado, incluso
cuando sus hallazgos estén filtrados o en una página posterior. Si un archivo falló al
analizarse y el informe no tiene un diagnóstico del analizador sintáctico para él, Studio cuenta un
error para ese archivo. Las reglas que escanean texto aún pueden informar otros hallazgos.

**Acción sugerida** muestra el consejo del linter debajo del mensaje. Cuando el
linter también proporciona ediciones, elija **Revisar edición sugerida** para inspeccionar el
texto exacto que cambiaría la regla. **Aplicar al editor** crea una única
edición deshacible. Guarde el archivo cuando el cambio esté listo. Si el código fuente cambió
después de la inspección, actualice el informe antes de aplicar la edición.

La paleta de comandos expone **Inspeccionar el proyecto con el linter**. Los agentes usan
`verum_lint` y los clientes de línea de comandos usan `verum lint --inspect`. Cada informe
incluye el SHA-256 del código fuente y los rangos de edición UTF-16 para cada archivo afectado.
En el informe JSON, el campo opcional `finding.suggestion` contiene texto plano.
Un hallazgo puede tener una sugerencia sin ediciones aplicables automáticamente. El
servidor de lenguaje incluye la sugerencia en una línea separada del mensaje de
diagnóstico.

### Ejecutor de pruebas nativo {#native-test-runner}

Studio integra un **Ejecutor de pruebas nativo** en el panel Resultados para descubrir
y ejecutar conjuntos de pruebas `@test` en todo el espacio de trabajo sin salir del editor.
Filtre pruebas por nombre o módulo, inspeccione el estado de aprobada/fallida/omitida y los
diagnósticos de fallo por prueba, y salte directamente a las aserciones fallidas. Los agentes
invocan el mismo ejecutor mediante `verum_test`.

## Elegir el idioma de la interfaz {#choose-an-interface-language}

Abra **Configuración** para elegir inglés o ruso e inspeccionar la ruta del espacio de trabajo,
la dirección del servidor y el estado de la conexión.
Studio sigue inicialmente un idioma de navegador soportado y recuerda una elección
explícita. El cambio actualiza la interfaz, las etiquetas de accesibilidad y la búsqueda del editor
sin recargar el espacio de trabajo ni descartar borradores, el historial de deshacer o las operaciones
activas. El código fuente, los diagnósticos del compilador, los informes de pruebas y las respuestas de los agentes
conservan su texto original.

## Inspeccionar una compilación de la biblioteca estándar {#inspect-a-standard-library-build}

En **Configuración → Informe de la biblioteca estándar**, elija un registro de compilación local con una
sola línea `[stdlib-unavailable]` o un archivo JSON que contenga el informe de
esa línea. El navegador lee el archivo seleccionado localmente. Los totales describen
la compilación que produjo el informe. Una lista vacía deja el comportamiento en tiempo de ejecución
sin probar.

Filtre por cualquier parte del nombre de un módulo, función u operación. La búsqueda ignora
mayúsculas y minúsculas. Los grupos coincidentes se expanden y el recuento filtrado aparece por separado
de los totales de compilación. Cada entrada indica el desplazamiento en bytes dentro del código fuente del módulo
usado para esa compilación. **Limpiar filtro** restaura los grupos anteriores. Elegir
otro informe actual borra la búsqueda.

Para comparar compilaciones, elija el archivo anterior en **Informe anterior (opcional)**.
Studio enumera qué operaciones aparecieron, cuáles desaparecieron y cuáles permanecen.
Agrupa las llamadas repetidas por módulo, función y operación. Mover una llamada
a un desplazamiento en bytes diferente deja su recuento sin cambios.

La comparación abarca ambos informes completos. El campo de búsqueda filtra únicamente el
informe actual. Elija **Quitar informe anterior** para volver a una sola
compilación. Una llamada puede desaparecer cuando un módulo sale de la compilación, por lo que debe usar una prueba
en tiempo de ejecución independiente para confirmar que una funcionalidad funciona.

## Explorar un script {#explore-a-script}

El experimento inicial es un script completo de Verum:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Elija **Ejecutar** para ejecutarlo a través de la entrada estándar de scripting de la CLI.
La salida es `42`. El búfer enviado se ejecuta incluso si no se ha
guardado. El modo script utiliza la misma implementación del lenguaje y de la biblioteca estándar
que la CLI; Studio no traduce los experimentos a
otro lenguaje.

Abra **Opciones de ejecución** para seleccionar **Modo de código fuente**, el presupuesto de tiempo real y los
permisos del script. **Declaraciones de código fuente** conserva la sintaxis de módulo y reconoce
una cabecera de script. **Entrada de script** permite explícitamente sentencias de nivel superior en el
documento actual. Esta elección se aplica conjuntamente al análisis del editor, Ejecutar y Comprobar;
no cambia cómo se analizan los archivos importados. La selección dura mientras dure la
pestaña actual del navegador. Use la cabecera de script cuando la intención deba viajar con el
archivo. Las operaciones de prueba requieren **Declaraciones de código fuente**.

**Valores predeterminados de código fuente / CLI** conserva la política de frontmatter de la CLI; sin
una política explícita, la ejecución puede no tener restricciones. **Denegar todos los permisos** pasa
`--deny-all`, borrando los permisos incluidos los del frontmatter. **Permitir todos los permisos**
pasa `--allow-all`. Estos son controles de política del intérprete, no aislamiento del sistema
operativo: la cobertura depende de la operación en tiempo de ejecución y no confina todas las
rutas de FFI o de ejecución anidada. Ejecute únicamente código de confianza.

**Inspeccionar plan de ejecución** muestra el hash del código fuente, el ejecutable, el presupuesto y el modo seleccionado
sin iniciar un proceso. Editar el código fuente o la configuración de ejecución invalida
el plan mostrado. Cada ejecución conserva el mismo contrato en su recibo; un recibo anterior
sin un modo de permiso registrado se muestra como **No registrado**. Las comprobaciones de módulo
y de prueba rechazan las anulaciones de permisos de script en lugar de ignorarlas
silenciosamente. Las herramientas de agentes utilizan el mismo planificador y lanzador: `verum_plan` inspecciona una
solicitud, mientras que la ejecución sigue manteniendo el flujo existente de revisión humana.

**Comprobar módulo** ejecuta `verum check` sobre una instantánea del código fuente. Úselo para código fuente
de módulo, como:

```verum
fn main() {
    print(42);
}
```

La cabecera de script selecciona el análisis de script para la CLI, el LSP y Studio. Las sentencias
sueltas de nivel superior requieren **Entrada de script** en Studio. Cambiar de modo
invalida el análisis y los planes incluso cuando los bytes del código fuente no han cambiado.
Los recibos registran el modo: un modo diferente, o un recibo anterior sin un
modo registrado, no puede presentarse como evidencia para el documento actual.

Studio serializa sus propios guardados y compara la revisión en disco con la
revisión que usted abrió antes de reemplazar un archivo. Una edición externa detectada
rechaza el guardado y deja su borrador disponible para revisión. Esto es
detección optimista de conflictos: un escritor independiente aún puede competir con el
reemplazo en el sistema de archivos. Evite escrituras simultáneas mientras aplica cambios.
El editor también abre y guarda archivos de texto normales del proyecto en UTF-8 de hasta 512 KiB.
Ejecutar, Comprobar y Probar se aplican a archivos fuente `.vr`; el texto de apoyo utiliza edición de texto
plano sin diagnósticos de Verum. Se rechazan las rutas ocultas, el recorrido hacia directorios padres, el contenido
binario y los enlaces simbólicos.

## Depurador interactivo de VBC {#interactive-vbc-debugger}

Studio incluye un **depurador interactivo VBC de Nivel 0** integrado para avanzar paso a paso
por programas Verum directamente desde el editor:

- **Puntos de interrupción**: haga clic en el margen del editor o presione **F9** para alternar puntos de interrupción en líneas ejecutables.
- **Control de ejecución**: inicie o continúe con **F5**, avance paso sobre con **F10**, entre en función con **F11**, salga de función con **Shift + F11**, detenga con **Shift + F5** o pause una sesión en curso (`debug.pause`).
- **Pila de llamadas, variables y registros**: inspeccione los marcos activos de la pila, los enlaces locales y los registros VBC en cada parada. Las referencias CBGR muestran **etiquetas de referencia CBGR** en línea con el nivel (`&T`, `&checked T`, `&unsafe T`), el tipo de referencia, la generación, la época, las capacidades y el estado de vigencia.
- **Consola y evaluador de expresiones**: inspeccione en vivo la salida capturada de `stdout` y `stderr` junto al **evaluador de expresiones** (`debug.evaluate`) para consultar valores en el marco activo.
- **Contadores de telemetría CBGR**: siga en vivo los recuentos de comprobaciones CBGR, el desglose por nivel y los recuentos de fallos en la barra de telemetría del depurador durante la ejecución.

## Inspeccionar diagnósticos en tiempo de ejecución {#inspect-runtime-diagnostics}

Elija **Ejecutar con diagnósticos en tiempo de ejecución** en la paleta de comandos o active
**Registrar diagnósticos en tiempo de ejecución** en Opciones de ejecución. El comando puede tener
su propia asignación en Atajos de teclado. La herramienta revisada de agente `verum_run`
acepta la misma opción `runtime_diagnostics: true` y devuelve el mismo recibo.
Use un ejecutable de Verum que admita `--runtime-report`.

**Mediciones de despacho de métodos** registra los despachos `CallM` de VBC (Verum Bytecode) ejecutados en este
intérprete. Cada fila identifica la instancia del módulo, el llamador, la posición en el bytecode,
el selector de método y el resultado, con un recuento de llamadas y el tiempo total/máximo del manejador en
nanosegundos. Las filas se ordenan por tiempo total del manejador. Este es el tiempo dentro del
manejador de despacho de métodos: una llamada que entra en el marco de otra función no
incluye la ejecución posterior de esa función. Las llamadas anidadas síncronas pueden superponerse,
por lo que sumar todas las filas no da el tiempo total del programa. La captura acotada conserva
hasta 64 filas distintas de sitio/resultado e informa explícitamente de las llamadas descartadas.
Las llamadas resueltas estáticamente y otras instrucciones no se cuentan como `CallM`.

La operación conserva un informe acotado de errores de CBGR (referencias generacionales basadas en capacidades) devueltos por el
despachador de tablas de ese intérprete. Inspeccione el tipo de fallo, el registro o la dirección
opaca, los valores de generación o época cuando estén disponibles, la función y la ubicación
en el bytecode. Los contadores permanecen como cadenas decimales para que los lectores JSON no los redondeen.
El informe indica si las comprobaciones de CBGR estaban habilitadas cuando comenzó la captura.
Se conservan como máximo 256 observaciones de despacho; una captura completa informa explícitamente de las
observaciones descartadas. Un único fallo puede aparecer en varios límites de llamada.

**Cola de tareas** muestra una instantánea de hasta 64 tareas cooperativas recientes, incluidas
las tareas cuyos manejadores fueron descartados. Cada fila conserva su ID de tarea, su estado
actual del planificador y la función de entrada real cuando se entró en un marco.
Las tareas fallidas muestran el mismo error de intérprete registrado que recibe un llamador que
las espera. El texto del error está limitado a 2048 bytes UTF-8; el truncamiento y la omisión de
tareas más antiguas son explícitos. Una tarea completada puede devolver un valor de error de
aplicación. La finalización no establece corrección.

La instantánea se recopila cuando finaliza la ejecución de la CLI; no es telemetría en vivo
de un servidor en ejecución. Los trabajos de nursery y los hilos trabajadores nativos quedan fuera de esta
captura. Un ejecutable anterior puede omitir por completo las observaciones de tareas; la ausencia no
significa que se hayan ejecutado cero tareas. La captura no altera la planificación, no propaga un
fallo desacoplado al padre ni acorta los tiempos de vida de los manejadores de tareas.

El informe JSON serializado tiene un límite compartido de **1 MiB**. El escape de JSON cuenta
contra ese límite. Si es necesario, la exportación elimina observaciones completas e informa
recuentos separados para los registros de CBGR, sitios de métodos y resultados de tareas omitidos. Estos
son adicionales a los recuentos de llamadas descartadas y tareas más antiguas de la captura. Los errores
y mediciones conservados no se reescriben para ajustarse. La identidad del código fuente y de la ejecución permanecen
intactas. Los registros de CBGR y de métodos conservan su prefijo original; los registros de tareas conservan
las entradas más recientes. Las secciones vacías con omisiones no establecen que no hayan ocurrido
fallos.

El sobre `verum.runtime-report/2` requiere contabilidad `export_loss`, incluidos los
recuentos en cero. Studio también lee informes de versión 1, cuya ausencia de contabilidad de exportación
no establece una garantía de presupuesto de bytes. Los consumidores que solo entienden la
versión 1 deben rechazar la versión 2 en lugar de ignorar silenciosamente sus metadatos de pérdida.

El informe debe coincidir tanto con el ID de operación como con el hash del código fuente enviado.
Los informes ausentes, malformados o que no coinciden permanecen no disponibles. No pueden convertirse
en una captura exitosa vacía. Estos son registros de diagnóstico de un proceso local de
confianza, no certificados resistentes a la manipulación para programas hostiles.

**Mostrar línea de código fuente** abre el archivo del espacio de trabajo registrado cuando una entrada exacta
del mapa de código fuente lo identifica. Studio comprueba la revisión del código fuente antes de seleccionar la
línea y tiene en cuenta la cabecera sintética de script de la CLI. Para dependencias y
bytecode en caché sin un mapa de código fuente coincidente, el informe muestra ubicaciones
de bytecode.

Esta captura no rastrea los tiempos de vida de las asignaciones, las comprobaciones de referencias exitosas,
otras instancias del intérprete ni la ejecución nativa/AOT. Una captura de CBGR vacía
sin omisiones de captura o exportación significa que no se observó ningún error de CBGR cubierto;
no es una prueba de seguridad de memoria.

## Inspeccionar evidencia de pruebas {#inspect-proof-evidence}

<StudioShot view="proof" hydrate="visible" locale="es" />

Abra el ejemplo de identidad. En **Opciones de ejecución**, seleccione **Teorema lógico**
en **Alcance de la prueba**, seleccione `identity` en **Declaración de prueba** y elija
**Comprobar una declaración**:

```verum
theorem identity(A: Type, x: A): A proof = x;
```

El trabajador de código fuente comprueba esta declaración utilizando el
[perfil lógico `verum-source-pi-id/1`](./native-proof-replay.md) explícito.
El selector de declaraciones proviene del análisis actual del compilador. Ofrece
teoremas lógicos, lemas y corolarios para el alcance lógico, y funciones
con postcondiciones para el alcance finito. No se ofrecen axiomas ni nombres duplicados
ambiguos. El descubrimiento no implica que una declaración sea compatible o esté
probada; el verificador seleccionado la comprueba de forma independiente.

Studio recuerda el alcance de la prueba y la selección por separado para cada documento
dentro de la sesión conectada. Un único objetivo no ambiguo se selecciona en el primer
uso. La edición invalida las acciones de prueba hasta que llegue un análisis nuevo. Eliminar
o renombrar una declaración seleccionada requiere elegir un objetivo actual; Studio
no sustituye otra declaración. Bloquear la sesión borra las selecciones.

Cambiar el término de prueba de `x` a `A` produce un rechazo. Este es un
juicio de prueba lógica; no establece correspondencia con la implementación en tiempo
de ejecución ni utilidad empírica.

Para comprobar el cuerpo de una función ordinaria y sus contratos, seleccione **Contrato de función
finita** y seleccione la función. El
[perfil de código fuente finito](./native-proof-replay.md#finite-source-function-contracts)
comprueba funciones booleanas y con variantes sin campos, incluidas las llamadas con guarda a
auxiliares con contrato. Un resultado exitoso enumera los contratos de función comprobados
y las obligaciones de llamada con sus propietarios y funciones llamadas. Expanda **Informe completo del
verificador** para inspeccionar los rangos exactos del código fuente y el paquete de pruebas.

Para un contrato finito, active **Check for admissible inputs** si desea demostrar por separado que existen argumentos que satisfacen `requires`. Si el dominio está vacío, Studio indica que esta comprobación ha fallado aunque la implicación sea válida. Repita la comprobación para confirmar un resultado guardado.

Use **Mostrar ubicación de la prueba** junto a una declaración, obligación o diagnóstico
ubicado para seleccionar su código fuente exacto. Las obligaciones de llamada muestran el sitio de la llamada;
los contratos de función muestran su declaración. La navegación puede volver a abrir el archivo registrado. Studio verifica los hashes
del código fuente y del rango, preserva los límites de caracteres Unicode y comprueba de nuevo
la revisión del editor antes de mover la selección.

Cada resultado registra su perfil seleccionado, declaración y revisión de código fuente.
Editar el búfer marca un resultado anterior como perteneciente a una revisión diferente.
Studio valida la respuesta del trabajador frente a esa solicitud, las identidades actuales del elaborador
de código fuente y del verificador nativo, y una evidencia nativa completa y
consistente. Los rangos de declaración y de dependencia deben coincidir en hash con el código fuente capturado;
los rangos de llamada deben encontrarse dentro de su declaración propietaria capturada y referirse a una
función llamada capturada. Un código de salida cero o un campo de estado `verified` por sí solos son insuficientes.
Un éxito conservado que carezca de esta vinculación, incluida la evidencia de otra
versión del verificador, pasa a ser inconcluso al restaurarse. El trabajador configurado y el
almacenamiento local de evidencia siguen siendo de confianza; estas comprobaciones de consistencia no son firmas
digitales ni una prueba independiente de la implementación del trabajador.

Las construcciones de código fuente no soportadas permanecen distintas de los contratos rechazados. Un fallo del
trabajador, un informe que no coincide o un informe ausente es inconcluso; agotar un límite de
recursos no es un teorema rechazado. Los artefactos de prueba tienen el presupuesto de salida del trabajador de
código fuente, separado del texto de proceso ordinario, de modo que los paquetes comprobados completos no
se truncan al límite del flujo de consola. Studio decodifica los informes del trabajador
(`SourceReport::decode_for`) y los recibos persistidos de trabajos de prueba
(`decode_bounded_json` con `RECEIPT_JSON_NESTING_LIMIT` y los presupuestos estructurales de `AdmissionLimits`)
mediante una comprobación iterativa acotada de envoltura JSON sobre pilas ordinarias, de modo que los
informes de prueba profundos que superan los 128 contenedores JSON se validan correctamente tanto en vivo
como al recargarse tras un reinicio.

### Proof Infoview y mapa de calor CBGR {#proof-infoview-and-cbgr-heatmap}

Junto a la reproducción vinculada al código fuente, Studio ofrece dos paneles en vivo de
métodos formales impulsados por el análisis del compilador:

- **Proof Infoview interactivo** (**Alt + Shift + P**): sigue el cursor dentro de teoremas,
  lemas y funciones con contrato para mostrar objetivos de prueba abiertos, hipótesis y
  sugerencias de tácticas independientes del solucionador. Un **REPL en línea de prueba de
  tácticas** permite ensayar tácticas candidatas contra el objetivo actual sin modificar el
  búfer, mientras los avisos de honestidad destacan cualquier advertencia de **axioma
  transitivo** o **dependencia no demostrada** (`admit` / `sorry` / funciones llamadas no
  verificadas) que afecte a la declaración.
- **Análisis de escape y mapa de calor de referencias CBGR** (**Alt + Shift + E** para el análisis de escape; **Alt + Shift + P** para Proof Infoview y el mapa de calor CBGR): superpone los niveles del
  análisis de escape directamente en el editor para distinguir de un vistazo las referencias
  predeterminadas `&T` (Nivel 0), `&checked T` demostradas por el compilador (Nivel 1) y
  `&unsafe T` (Nivel 2). Para referencias demostradas seguras frente a escape por el
  compilador, presione **Alt + Shift + C** (o use la acción de código en línea) para una
  promoción segura en un clic de `&T` a `&checked T`.

## Trabajar con un agente {#work-with-an-agent}

En Colaborador, elija un proveedor y luego **Conectar**. Codex utiliza una CLI local de
Codex con app-server v2 y herramientas dinámicas. Antigravity utiliza una CLI local
`agy` que admite el Agent Client Protocol (ACP) mediante `agy acp`.
Al conectar se comprueban el protocolo y la sesión guardada del proveedor. **Iniciar sesión** utiliza el flujo de cuenta
propio del proveedor: ChatGPT para Codex o Google para Antigravity. Studio mantiene un perfil
independiente para cada proveedor en el directorio de datos locales de aplicaciones del sistema operativo
bajo `VerumStudio`. Se aplican el acceso de la cuenta y los límites de suscripción.

Antigravity recibe el texto que usted envía y utiliza el modelo predeterminado de la cuenta.
Se ejecuta en un directorio de trabajo privado. Studio comprueba las restricciones de herramientas del
perfil antes de reenviar un prompt. Un carácter `/` inicial invoca la sintaxis de comandos de la CLI,
por lo que Studio rechaza esa entrada en una conversación de texto.

Elija un rol antes de enviar el primer mensaje. Un **Autor** de Codex recibe
el búfer del editor seleccionado, incluidas las ediciones sin guardar, y su revisión guardada.
Puede proponer un reemplazo de código fuente o solicitar una ejecución, comprobación o prueba de Verum.
Revise la propuesta exacta antes de aceptarla. Un reemplazo requiere la
revisión en disco esperada.

Para `verum_run`, `verum_check` y `verum_proof`, el host construye el plan
a partir de la solicitud exacta que espera aprobación en el turno activo del autor. Expanda
**Inspeccionar código fuente exacto** para leer el texto enviado. Revise su ruta y
SHA-256, el ejecutable, el modo de análisis y el límite de tiempo. Las ejecuciones también muestran el
modo de permisos del script y la configuración de diagnósticos en tiempo de ejecución. Las comprobaciones de prueba muestran
la declaración y el perfil de prueba. La vista previa deja la solicitud pendiente.
Si falla, **Rechazar** es la única acción disponible.
Cuando la operación finaliza, la respuesta de su herramienta incluye el recibo completo e
informa éxito únicamente para el estado `succeeded`. Lea el informe del verificador
para conocer un juicio de prueba. El recibo registra la conexión, la conversación y el
turno, además del `review_id` emitido por el host para la solicitud aprobada. Seleccione
**Abrir recibo de operación** en la solicitud completada para ver su recibo en
**Resultados**. Adjuntar la operación a un paquete de evidencia incluye estos
identificadores tal como se registraron. Para recibos anteriores de agentes sin un ID de revisión, el turno es el
identificador más específico disponible.

Use un **Revisor** de Codex para obtener una evaluación independiente. Indíquele la pregunta, el
comportamiento esperado y cualquier ID de ejecución que deba inspeccionar. Studio envía la ruta seleccionada y la
revisión guardada junto con la tarea. El revisor puede inspeccionar el código guardado, los cambios de
Git, los diagnósticos del compilador, las definiciones y los recibos de operación conservados.
El host restringe este rol a lecturas revisadas durante toda la conversación.
Para ejecutar una revisión independiente mientras el autor trabaja, elija **Nueva conversación**,
seleccione **Revisor** y envíe la pregunta de revisión. Use el selector de **Conversación**
o el comando de teclado **Cambiar de conversación** para moverse entre ellas.
Cada conversación mantiene su propio borrador, transcripción e historial de eventos.
Una solicitud de revisión en segundo plano aparece en el panel del colaborador. Cambie a su
conversación para inspeccionarla y aprobarla. **Detener** interrumpe el turno seleccionado.
Estas conversaciones pertenecen a la pestaña actual del navegador y a la sesión del proveedor.

Use **Reenviar mensaje…** en una respuesta completada del agente para compartirla con otra
conversación. Elija el destinatario y revise el texto exacto. Studio identifica
tanto al remitente como al destinatario por la conexión del proveedor y el ID de conversación, selecciona
la respuesta por su número de secuencia de evento y comprueba el SHA-256 de su texto
UTF-8. **Enviar a la bandeja de entrada** almacena el mensaje aprobado en el buzón del proyecto.
Abra **Mensajes compartidos** para leer el texto entregado. **Todo el proyecto**
permite al operador encontrar una transferencia después de que la sesión original del proveedor
haya finalizado. La entrega deja el siguiente turno del destinatario a criterio del operador.

Un autor de Codex puede proponer una transferencia con `verum_handoff`. El operador
revisa el mismo mensaje antes de la entrega. Un autor o revisor de Codex puede
solicitar `verum_inbox` para leer su propio buzón. Para una conversación de Antigravity,
abra **Mensajes compartidos** e inserte la cita recibida en el borrador antes de
enviarla.

Expanda **Orden de acciones** en Colaborador para inspeccionar la conversación seleccionada.
El host sigue cada ID de revisión a través de llamadas intercaladas. Comprueba que la
aprobación preceda al despacho y que el resultado pertenezca a la misma herramienta,
turno y revisión. Rechazar una solicitud la finaliza antes del despacho. Una secuencia **comprobada**
puede incluir una llamada fallida o un rechazo antes del despacho. El host
conserva hasta 128 pasos por conversación. **Incompleta** identifica una decisión
pendiente, una llamada sin terminar, pasos omitidos o una ejecución completada a la que le falta
su recibo o identidad de revisión. **Infracción** identifica la primera observación
en conflicto.

Los autores y revisores de Codex pueden solicitar `verum_action_sequence` sin argumentos
para inspeccionar su propia conversación. La instantánea devuelta excluye esa
lectura en curso y nombra su ID de revisión en `inspecting_review`. El
panel del operador incluye la lectura en el orden de acciones de la conversación.

Desde la vista de arquitectura, elija **Inspeccionar evidencia del documento** o el
botón de evidencia junto a una declaración. El paquete muestra la revisión exacta del
código fuente, el alcance del análisis del compilador, el recuento de diagnósticos del documento y los
contratos o campos de la declaración seleccionada. Expanda **Evidencia legible por máquina** para
inspeccionar el paquete completo, o use **Copiar paquete** para entregárselo a un revisor.

La herramienta revisada `verum_evidence` acepta una ruta del espacio de trabajo y
`expected_source_hash`. Use el ID de declaración y la revisión del proyecto de
`verum_analyze` para fijar la misma selección. Un `operation_id` opcional adjunta
una operación conservada a su documento de entrada exacto. Para adjuntarla a una declaración
en particular, el informe del verificador también debe identificar esa declaración por nombre,
rango de bytes UTF-8 y resumen criptográfico (digest). La revisión del proyecto de una ejecución no se registra.
El paquete informa por separado de la revisión del proyecto del compilador. Use
**Inspeccionar evidencia de operación** en Resultados cuando el editor coincida con la
entrada de la operación.

Por ejemplo, pida al revisor que inspeccione una ejecución con `verum_receipt`. Proporcione
el ID de ejecución exacto y, al evaluar un código fuente específico, su
`expected_source_hash`. Un hash que no coincida se rechaza. Una ejecución de script
exitosa establece un resultado observado para esa invocación. Para un teorema,
inspeccione la declaración, el perfil de prueba y el resultado del verificador. Para una afirmación sobre
ejecución nativa, inspeccione la evidencia adicional que vincula el modelo con esa
implementación.

### Compuerta de verificación síncrona y conjunto de herramientas de agentes {#synchronous-verify-gate-and-agent-toolset}

Antes de presentar para aceptación el conjunto de ediciones propuesto por un agente, Studio
ejecuta una **compuerta de verificación síncrona** sobre la revisión candidata y señala
directamente sobre la propuesta las infracciones de políticas y arquitectura:

- **Honestidad de reglas arquitectónicas (`ARH-001`..`ARH-009`)** y **comprobaciones de
  antipatrones ATS-V (`ATS-V-AP-043`)** que protegen frente a contratos vacuos, fugas
  silenciosas de axiomas o `admit` y fronteras arquitectónicas rotas.
- **Comprobaciones de regresión CBGR (`CBGR-REG-001`, `CBGR-REG-002`)** que detectan
  degradaciones no deseadas de referencias del Nivel 1 al Nivel 0 o introducciones no
  comprobadas de `unsafe`.
- **Comprobaciones de escalada de capacidades (`CAP-ESC-001`)** que señalan capacidades de
  contexto `using` recién añadidas que amplían la autoridad de una declaración.

Además de `verum_files`, `verum_changes`, `verum_lint`, `verum_plan`, `verum_run`,
`verum_check`, `verum_proof`, `verum_analyze`, `verum_project`, `verum_format`,
`verum_evidence`, `verum_receipt`, `verum_handoff`, `verum_inbox` y `verum_action_sequence`,
Studio expone las siguientes herramientas revisadas de agentes:

| Herramienta | Propósito |
| --- | --- |
| `verum_test` | Ejecuta el Ejecutor de pruebas nativo del espacio de trabajo con filtros opcionales por nombre o módulo y devuelve diagnósticos estructurados de aprobación/fallo. |
| `verum_grep` | Busca en archivos guardados del espacio de trabajo con filtros de expresión regular, palabra completa, mayúsculas y minúsculas y rutas. |
| `verum_cbgr` | Inspecciona los niveles del análisis de escape CBGR y los candidatos seguros de promoción `&T` → `&checked T` para un archivo. |
| `verum_proof_view` | Consulta el estado de objetivos de Proof Infoview, las hipótesis, las sugerencias de tácticas y las advertencias de axiomas transitivos o dependencias no demostradas en una posición del cursor. |
| `verum_verify_proposal` | Ejecuta la compuerta de verificación síncrona (`ARH-001`..`009`, `CBGR-REG-001/002`, `CAP-ESC-001`, `ATS-V-AP-043`) sobre un conjunto de ediciones candidato antes de la revisión. |
| `verum_explain` | Consulta explicaciones estructuradas y orientación de corrección para códigos de diagnóstico del compilador, del linter y de verificación. |

Los clientes locales utilizan los protocolos documentados de los proveedores.
[Autenticación y herramientas de Codex app-server](https://learn.chatgpt.com/docs/app-server) ·
[Antigravity CLI y ACP](https://antigravity.google/docs/cli/acp).
No se proporciona integración con la suscripción de Claude: la
[documentación de Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
requiere la aprobación de Anthropic para productos de terceros que ofrezcan inicio de sesión con suscripción de
Claude. Studio no sustituye ese requisito por un flujo de clave de API.

## Mantener un experimento inspeccionable {#keep-an-experiment-inspectable}

Studio conserva cada código fuente enviado y cada recibo de ejecución bajo
`.verum-studio/runs/` en el espacio de trabajo. Un recibo registra la operación, el
hash del código fuente, la ruta del ejecutable, el presupuesto de tiempo, la salida, la información de salida y el
informe de pruebas cuando está disponible. Los resultados recientes se restauran tras un reinicio;
una ejecución interrumpida por un cierre es inconclusa.

Esto vincula el resultado con el código fuente de entrada, no con una copia congelada de todas las
dependencias del proyecto, del binario del compilador o del sistema operativo.
Los archivos importados pueden cambiar de forma independiente. Conserve esos artefactos por separado
cuando una afirmación reproducible de todo el proyecto los requiera.

Como máximo se ejecutan dos operaciones de forma concurrente. Cada flujo de salida está acotado;
el límite externo de tiempo real es configurable hasta cinco minutos. La cancelación
termina el proceso hijo; en Unix también termina su grupo de procesos.
El trabajador de pruebas aplica además sus propios límites de admisión y de proceso.
Estos límites no demuestran que toda operación aritmética interna sea
interrumpible o se cargue a un presupuesto de trabajo semántico.

## Inspeccionar el análisis del lenguaje y la estructura del proyecto {#inspect-language-analysis-and-project-structure}

<StudioShot view="architecture" hydrate="visible" locale="es" />

Studio ejecuta el mismo servicio LSP utilizado por `verum lsp` en un trabajador de análisis
dedicado con **colas prioritarias rápidas y lentas**: las consultas interactivas (información al
pasar el cursor, autocompletado, ayuda de firmas, navegación y tokens semánticos) se mantienen
ágiles en la vía rápida mientras las comprobaciones completas del espacio de trabajo y la
verificación se ejecutan en la vía lenta, y un observador del sistema de archivos propaga los
cambios externos mediante `didChangeWatchedFiles`. Los diagnósticos se refieren al búfer actual,
incluidas las ediciones sin guardar.

En el editor, el servidor de lenguaje impulsa el **resaltado de tokens semánticos** (distinguiendo
visualmente símbolos `&checked`, `&unsafe`, `deprecated` y `async`), el **plegado de código LSP**,
la **Ayuda de firmas** con seguimiento en vivo de `activeParameter`, las **Sugerencias integradas**
(tipos inferidos y nombres de parámetros), la **Jerarquía de llamadas** (**Alt + Shift + H**), la
**Jerarquía de tipos**, **Ir a la definición de tipo**, **Ir a la implementación** (**Alt + Shift + F12**; **Alt + F12**
abre **Inspeccionar definición**),
los **Símbolos del documento y del espacio de trabajo** (**Command/Ctrl + Shift + O** / **Alt + Shift + O**)
y **Buscar todas las referencias** (**Shift + F12**).
Seleccione el indicador de análisis en la barra de estado del editor para abrir **Diagnósticos**.
Los diagnósticos de una declaración importada muestran el archivo de dependencia y su propio
rango de código fuente. No subrayan texto en el archivo importador. Al seleccionar uno
se abre la dependencia y se comprueban su hash de código fuente y su revisión del proyecto antes de
seleccionar el rango; los códigos fuente modificados requieren un análisis nuevo.

En **Archivo actual**, busque por código de diagnóstico, mensaje o ruta. La búsqueda
incluye las notas del compilador y las ubicaciones relacionadas. Introduzca varias palabras para exigir
todas ellas, en cualquier orden. Como en el lint del proyecto, las comillas dobles mantienen junta
una frase. Por ejemplo, `E400 "type mismatch"` exige tanto el código como la
frase. Elija una gravedad para acotar aún más los resultados.
El recuento de la pestaña muestra los hallazgos coincidentes y el total, incluidas las dependencias.

En el campo de búsqueda de diagnósticos, presione **Enter** para abrir la primera coincidencia
mostrada o **Shift + Enter** para abrir la última. Ambos atajos pueden abrir una
dependencia. La búsqueda permanece intacta al volver a la lista.

**F8** y **Shift + F8** se desplazan entre los hallazgos coincidentes en el archivo abierto.
Cuando la única coincidencia ya está seleccionada, cualquiera de las dos teclas abre su información emergente.
Seleccione un hallazgo de dependencia en la lista para abrir su código fuente. Use **Restablecer filtros**
o presione **Escape** en los controles de filtro para mostrar todos los hallazgos de nuevo.
**Lint del proyecto** mantiene su propia configuración de búsqueda y gravedad. Mientras esa vista
está abierta, **F8** y **Shift + F8** navegan por todos los diagnósticos del archivo
actual. Vuelva a **Archivo actual** para reanudar el uso de sus filtros.

Seleccione un diagnóstico para navegar a su rango de código fuente. Expanda **Detalles del compilador**
junto a un hallazgo para leer las notas del compilador y la acción sugerida. El editor
muestra los mismos detalles en su información emergente de diagnóstico. Para errores dentro de una función,
la nota nombra la declaración envolvente cuando el compilador puede localizarla.
La herramienta de análisis del agente recibe esas notas y sugerencias junto con el diagnóstico.

Una operación guardada puede tener mensajes en **Diagnósticos / salida de error estándar**.
Studio ofrece una consulta para cada uno de los primeros ocho códigos distintos en las
líneas de error y advertencia formateadas. Seleccione un código para leer su explicación.
Una vez finalizada la operación, seleccione una ubicación como `src/main.vr:2:19` para
abrir la línea y columna correspondientes. Studio enumera hasta ocho ubicaciones
distintas en archivos Verum dentro del espacio de trabajo. Para **Comprobar**, el nombre de archivo
temporal se asigna de nuevo al archivo que comprobó. Tanto para **Comprobar** como para **Ejecutar**,
el archivo de entrada debe seguir coincidiendo con el código fuente registrado, incluidas las ediciones sin guardar.
Si el compilador marca una expresión con acentos circunflejos y toda la línea de código fuente
coincide, Studio selecciona esa expresión. Por ejemplo, cuando un diagnóstico
subraya ambos dígitos de `42`, el enlace selecciona ambos dígitos. Si el subrayado
falta o es ambiguo, el enlace sitúa el cursor en la columna informada.
Una ubicación en una dependencia hace referencia al búfer abierto o a la versión en disco.

Un programa también puede imprimir texto en este formato. Studio conserva la
salida original y el estado de la operación. Abrir una ubicación o una explicación deja el
código fuente sin cambios.

Elija **Corrección rápida / Acciones de código** junto a un hallazgo en el archivo abierto para
solicitar acciones únicamente para ese hallazgo. El editor conserva su selección.
Para un hallazgo en una dependencia, abra primero la dependencia.

Cuando el compilador proporciona una edición de texto, **Detalles del compilador** muestra su título.
Puede buscar el título en el filtro de diagnósticos. Seleccione un título en el
archivo abierto para previsualizar la edición. Studio solicita al servicio de lenguaje una acción
actual y comprueba que su archivo, rango y reemplazo sigan coincidiendo. Si la
acción ha cambiado o coinciden varias acciones, seleccione de nuevo el hallazgo actual.

Por ejemplo, el compilador puede ofrecer corregir un campo mal escrito cuando existe
una única coincidencia cercana entre los campos visibles. Para un inicializador abreviado,
compruebe que la vista previa mantenga la variable original a la derecha de los dos puntos.

Para un contexto desconocido en una lista `using`, **F8** selecciona el nombre. Presione
**Ctrl + .** (**Cmd + .** en macOS) para solicitar acciones de código para la selección.
Studio envía los diagnósticos en esa selección al servicio de lenguaje.
También pueden aparecer refactorizaciones en la lista.

Elija una edición de texto para revisar sus ubicaciones, el texto eliminado y el texto insertado.
**F2** abre una vista previa unificada de diff multiarchivo tras introducir un nuevo nombre de
símbolo. En ediciones de un solo archivo, **Aplicar al editor** actualiza el búfer actual para
que pueda guardar cuando esté listo; **Cancelar** deja el búfer intacto.

El renombrado multiarchivo con `F2` y las refactorizaciones entre archivos utilizan aplicación
atómica de comparación e intercambio (`workspace.apply_edits`): Studio verifica la revisión
esperada de cada archivo destino, crea un punto de control automático previo a la aplicación en
`.verum-studio/checkpoints/`, aplica todas las ediciones juntas y revierte limpiamente ante
cualquier discrepancia de revisión para que nunca queden renombrados parciales en disco. Si ha
editado un búfer destino mientras esperaba, vuelva a solicitar la acción.

En **Diagnósticos**, seleccione **Archivo actual** y elija **Copiar diagnósticos
visibles** junto a los filtros para copiar un informe en el orden mostrado. Para
recopilar solo los errores en una dependencia, seleccione **Error** e introduzca su
ruta en el cuadro de búsqueda. También puede enfocar el botón de copiar y presionar
**Enter**. La copia está disponible mientras el análisis actual tenga al menos
un hallazgo coincidente. Esta vista incluye diagnósticos de dependencias. Para
archivos fuente guardados en todo el espacio de trabajo, consulte [Revisar el lint del proyecto](#review-project-lint).

Use **Copiar diagnóstico** junto a un hallazgo en **Archivo actual** para preparar un
informe de error. El texto incluye la gravedad, el código cuando esté disponible, el archivo y la
línea y columna basadas en uno. Incluye el mensaje completo, las notas, las acciones
sugeridas y las ubicaciones relacionadas, incluso cuando **Detalles del compilador** está contraído.
Las ubicaciones de archivos usan rutas relativas al espacio de trabajo. Si Studio no puede resolver una ruta
en el espacio de trabajo, conserva la línea y la columna y omite la ruta.

Studio comprueba que el análisis esté actualizado antes de copiar. Si su navegador
bloquea el portapapeles, permita el acceso al portapapeles e inténtelo de nuevo. Revise el informe
antes de compartirlo. Studio no adjunta el búfer del editor, pero los mensajes del
compilador pueden citar su código fuente.

Cuando una escritura invalidaría un testigo dependiente, el diagnóstico principal selecciona el
objetivo de escritura o el nombre del método mutante. Su
ubicación relacionada selecciona la proyección de campo anterior que estableció el
tipo del testigo. Ambos rangos siguen las ediciones en el búfer actual.

El autocompletado y la información al pasar el cursor utilizan
el servidor de lenguaje, y **F12** navega a una definición. La navegación a otro
archivo conserva el flujo de revisión existente para los cambios sin guardar.

**Estructura** proyecta declaraciones, requisitos de contexto, precondiciones y
postcondiciones a partir del AST analizado del servidor de lenguaje. Seleccione una declaración o
cláusula para volver a su rango exacto de código fuente. Las tarjetas de teorema, lema y corolario
proporcionan una acción de prueba lógica; las funciones con postcondiciones proporcionan una acción de
contrato finito. Estas acciones utilizan el mismo modelo de declaración actual que el
selector de pruebas. El inspector de proyectos combina el inventario de archivos del espacio de trabajo con
instantáneas de documentos analizados. Cada instantánea lleva su versión de documento,
hash de código fuente y hash de generación del proyecto. Las dependencias cerradas pueden marcarse como
**Código fuente indexado**: sus declaraciones están disponibles para importaciones, mientras que sus
cuerpos no han recibido la comprobación de búfer abierto. Otros archivos se marcan como no
analizados.
Las revisiones de código fuente no válidas o pendientes no muestran una estructura anterior como actual.

Abra **Archivos del proyecto** en **Arquitectura del código fuente** para explorar los archivos fuente del espacio de trabajo
en orden de ruta. **Cargar más archivos fuente** añade la página siguiente y mantiene disponibles los
archivos anteriores. La herramienta de agente `verum_project` utiliza el mismo inventario.
Pase `workspace.next` como `after` para continuar. Un cursor nulo marca la última página.

**Estructura** también muestra declaraciones [`@arch_module`](../architecture-types/index.md)
en su módulo o elemento propietario. **Arquitectura declarada** significa que el
atributo fue interpretado por el mismo analizador del núcleo que utiliza el compilador. No
significa que las restricciones declaradas se hayan comprobado ni que el módulo esté probado.
Los argumentos explícitos, como `foundation`, `stratum` y `lifecycle`, conservan su
escritura original en el código fuente. Seleccione un valor de argumento o el nombre del atributo para navegar a
su rango exacto en la revisión capturada.

Expanda **Interpretación del núcleo y valores predeterminados** para inspeccionar la forma canónica,
incluidos los valores proporcionados por el analizador. Esos valores predeterminados son independientes de los
argumentos explícitos del código fuente. Una **Declaración de arquitectura no válida** conserva sus
argumentos e informa del error de interpretación sin presentar una forma
canónica. Si el archivo no se puede analizar, las declaraciones de arquitectura no están disponibles;
una anotación ausente no establece corrección arquitectónica.

Las solicitudes de análisis y evidencia de agentes reciben estos mismos estados de declaración,
argumentos y rangos de código fuente en la instantánea vinculada a la revisión. Los diagnósticos del compilador,
las ejecuciones y los resultados de pruebas siguen siendo evidencia separada; una anotación de ciclo de vida
no puede sustituir una comprobación de prueba exitosa.

El servicio compartido resuelve importaciones por ruta de módulo respecto a los archivos fuente capturados del proyecto
y las dependencias de ruta locales, usando el registro de módulos del compilador y la preparación de
declaraciones. **Estructura** muestra los enlaces de importación resueltos y los tipos de declaración
inferidos; las definiciones importadas navegan a su código fuente declarante, incluso a través de
alias y reexportaciones. Las ediciones en dependencias que cambian una interfaz exportada
vuelven a comprobar los consumidores afectados, mientras que las ediciones limitadas al cuerpo
reutilizan las comprobaciones en caché de los consumidores mediante huellas de interfaz
insensibles a intervalos y actualizan los intervalos de definición en el sitio. Use el control
de actualización del proyecto tras cambios externos; devolver el foco también actualiza el
análisis del código fuente actual.

Abra **Arquitectura del código fuente** en un archivo de proyecto guardado para inspeccionar el módulo
seleccionado. **Importado por** enumera los módulos que importan enlaces desde él, incluidos los
archivos cerrados en el editor. **Importaciones desde** agrupa los nombres resueltos del módulo
seleccionado por proveedor. Expanda un módulo para ver el `mount` original
y sus nombres locales. Seleccione el `mount` para visitar su rango de código fuente, o un nombre
con una definición en el espacio de trabajo para visitar su declaración.

**Dependientes de importación indirecta** enumera los módulos alcanzables a través de dos o más
importaciones resueltas, ordenados por distancia más corta. Expanda un módulo para inspeccionar una
cadena más corta y seleccione un `mount` para visitar su código fuente. La vista utiliza los mismos
bordes de resolución vinculados a la revisión expuestos a las herramientas de agentes; no infiere enlaces
a partir de coincidencias de texto ni convenciones de nomenclatura. Los ciclos no repiten módulos. Esto es
alcanzabilidad de importación, no una prueba de que una edición cambie el comportamiento. Las importaciones sin resolver
y los archivos fuente fuera del índice pueden ocultar rutas adicionales.

La línea de cobertura muestra los módulos inspeccionados frente a los archivos fuente indexados, las importaciones
sin resolver y los archivos fuente que no pudieron inspeccionarse. Expándala para ver las brechas de análisis o
registro de módulos y los fallos de resolución, incluidos los archivos cerrados. Filtre
la lista y muestre entradas adicionales sin renderizar todo el índice a la
vez. Seleccione un código fuente o un `mount` para visitar su ubicación. Una lista vacía de bordes
resueltos no establece aislamiento cuando la cobertura es incompleta.
El módulo seleccionado también muestra sus propios fallos y sus mensajes del resolvedor. La configuración determina qué importaciones están activas. Las relaciones
describen la resolución de nombres para la revisión del proyecto mostrada. Para establecer
si una ruta se ejecuta o si un contrato se cumple, ejecute la ejecución o la prueba
correspondiente. Las herramientas de agentes reciben las mismas relaciones en `import_topology` desde
`verum_project`. La topología identifica su alcance como `indexed-source-mounts`,
lleva la revisión del proyecto y adjunta la identidad del código fuente capturado a cada
relación o fallo. Studio rechaza combinar estos resultados con una
revisión de proyecto o un hash de código fuente diferente. Las versiones del editor se actualizan incluso
cuando los bytes del código fuente permanecen sin cambios. Estas son relaciones de importación; no
afirman flujo de datos, orden en tiempo de ejecución ni cobertura de pruebas.

Un manifiesto del proyecto selecciona la disposición del proyecto: `src/` es la raíz del código fuente cuando
ese directorio existe. Sin un manifiesto, el directorio del espacio de trabajo es la
raíz del código fuente; un `src/` anidado sigue siendo un espacio de nombres de módulo ordinario y no
oculta los scripts situados junto a él.

Una nueva entrada sin guardar aún puede usar importaciones del proyecto, tipos y navegación a
definiciones, incluso cuando su ruta está fuera de `src/` pero dentro del espacio de trabajo.
Su identidad de módulo y el búfer del editor se capturan juntos. Las entradas fuera de
la disposición del código fuente participan mediante sus sesiones de documento sin requerir
un archivo en disco. Un propietario de módulo en conflicto se diagnostica en lugar de elegirse por
orden de archivo. Las mismas reglas se aplican al modo declarado en código fuente y al modo script explícito.

`verum studio` utiliza los metadatos incrustados de la biblioteca estándar del compilador de lanzamiento.
El servidor independiente acepta `--stdlib-metadata /path/to/runtime.core_metadata`
de la versión correspondiente. El editor, la vista Estructura y las herramientas revisadas de agentes
comparten la misma identidad de metadatos y el mismo análisis de tipos. Los tipos de declaración exportados
conservan su módulo declarante mediante importaciones renombradas, incluidas las referencias anidadas
y los argumentos genéricos. La escritura de una importación privada de una biblioteca no crea un nuevo
tipo público. Las reexportaciones públicas conservan al propietario de la declaración original en lugar
del módulo de archivo que contiene un descriptor copiado; las declaraciones no relacionadas
con el mismo nombre no establecen una identidad. Los símbolos de biblioteca sin texto de código fuente
muestran sus tipos y el módulo
declarante sin un objetivo de navegación.
En **Diagnósticos**, el alcance del análisis identifica los archivos fuente y la información de biblioteca utilizados para la revisión actual. Cuando Studio usó metadatos de lanzamiento, expanda el alcance para ver su versión de esquema y resumen SHA-256. Editar el documento borra el alcance anterior hasta que finaliza el análisis.

Los cogs binarios instalados y la siembra de protocolos generales (blanket) de solo código fuente quedan fuera de esta
ruta del editor. La aceptación de compilación y prueba de todo el proyecto aún requiere la
operación de CLI correspondiente. Las solicitudes de análisis tienen un presupuesto compartido de 30 segundos,
incluido el tiempo en cola. Las solicitudes caducadas o abandonadas señalan cancelación cooperativa
al análisis del compilador; las solicitudes en cola caducadas se omiten. Los puntos de control del
compilador detienen el trabajo interrumpido sin publicar un veredicto exitoso ni
retener información de tipos parcial. Esto es cancelación cooperativa, no una
garantía de ejecución en tiempo real. Abrir otro archivo fuente guardado sin cambios reutiliza
el análisis válido para los documentos ya abiertos. Las ediciones no relacionadas también reutilizan las
comprobaciones completadas cuando sus entradas de módulo observadas siguen coincidiendo; las
ediciones limitadas al cuerpo en una dependencia reutilizan las comprobaciones en caché de los
consumidores mediante huellas de interfaz insensibles a intervalos y actualizan los intervalos de
definición sin volver a comprobar tipos de consumidores sin cambios, mientras que los cambios de
interfaz desencadenan nuevas comprobaciones en los dependientes afectados. Un análisis agotado por
tiempo límite no es una comprobación exitosa.
La vista de declaración/contexto es una proyección de código fuente
para explorar la arquitectura como tipo; no es evidencia de correspondencia con la implementación
en tiempo de ejecución. Consulte [Alcance del análisis de LSP](./lsp.md#diagnostics)
para conocer los límites de captura de código fuente y la cobertura de dependencias.
El análisis en vivo y el planificador de operaciones comparten el modo de código fuente seleccionado.
Las solicitudes de agentes aceptan `source_mode: "source"` o `source_mode: "script"`,
con valor predeterminado `source`; el paquete de evidencia requiere el mismo modo en su
análisis y en la operación conservada.

Las herramientas revisadas de agentes `verum_analyze` y `verum_project` utilizan este mismo
servicio y formato de instantánea. El análisis puede inspeccionar código fuente enviado sin
escribirlo en disco; omitir el código fuente analiza el archivo guardado. La inspección del lenguaje
no puede ejecutar comandos LSP arbitrarios ni omitir las restricciones de ruta del espacio de trabajo.
La herramienta revisada `verum_format` devuelve ediciones de revisión vinculadas mediante el mismo
formateador sin escribir archivos; aplicar una propuesta sigue siendo una revisión independiente.

El transporte MCP, un grafo completo de arquitectura entre módulos, la importación de artefactos
de casos nativos y la reanudación duradera de conversaciones no están integrados en Studio.
Las herramientas de terminal existentes siguen siendo capacidades independientes.
