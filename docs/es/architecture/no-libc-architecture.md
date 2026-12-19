---
sidebar_position: 15
title: "Sin libc — invariante arquitectónico fundamental"
description: "Restricción estricta sin libc para programas AOT generados, requisitos de portabilidad de la CLI anfitriona, brechas actuales y verificación de artefactos."
slug: "/es/docs/architecture/no-libc-architecture"
locale: "es"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "984529ebf5a79cd8"
---

# Arquitectura sin libc {#no-libc-architecture}

**Estado: la restricción estricta sin libc es un requisito arquitectónico
para los programas AOT generados; persisten brechas en la implementación
nativa. La CLI anfitriona tiene un requisito independiente de compatibilidad
con el sistema operativo y de empaquetado.**

Los **programas AOT** generados por Verum (Nivel 1), incluidos su entorno de
ejecución emitido, sus bibliotecas y sus archivos objeto, deben cumplir el
límite sin libc que se detalla a continuación. En macOS, la ABI compatible de
libSystem de Apple constituye el límite de plataforma documentado.

La **CLI `verum` y el intérprete de VBC** (Nivel 0) pueden usar libc y otras
bibliotecas base del sistema. Deben ejecutarse en una instalación limpia de
cada sistema operativo de destino compatible documentado, sin requerir
bibliotecas de terceros instaladas por separado. Esto implica definir y
probar una línea base del sistema operativo, no asumir que toda biblioteca
presente en la máquina de compilación existe en los sistemas de los
usuarios. Las rutas de OpenSSL de Homebrew son un defecto de empaquetado;
el uso de libc por parte de la herramienta anfitriona no constituye una
violación de la regla sin libc en AOT.

Compilar el compilador requiere además la cadena de herramientas anfitriona
documentada de Rust/C++/LLVM. Los requisitos previos de compilación, las
dependencias de despliegue de la CLI y las dependencias de los programas
generados son tres comprobaciones distintas. La descarga de un único
archivo o una ejecución exitosa de `--version` en el equipo anfitrión no
demuestra ninguna de ellas en una máquina de destino limpia.

Los manejadores del intérprete y las reducciones (lowerings) AOT deben
implementar los mismos contratos del lenguaje y de operaciones de
plataforma. El permiso para usar libc en el Nivel 0 no autoriza que las
llamadas a libc del anfitrión se filtren al código AOT generado.

## 1. Estrategia de reemplazo por plataforma {#1-per-platform-replacement-strategy}

| Destino AOT | Límite requerido para el entorno de ejecución generado |
|-------------|--------------------------------------------------------|
| Linux | Llamadas al sistema directas del núcleo: `syscall` en x86_64, `svc #0` en aarch64; sin glibc ni musl. |
| macOS | ABI compatible `libSystem.B.dylib` de Apple, incluidos sus puntos de entrada del sistema operativo y de hilos. |
| Windows | `kernel32.dll` + `ntdll.dll`; sin MSVC CRT ni UCRT. |
| FreeBSD | Llamadas al sistema directas del núcleo. |
| Embebido | Facilidades bare-metal; sin entorno de ejecución del sistema operativo. |

macOS utiliza la ABI compatible de la biblioteca del sistema en lugar de
depender de una interfaz inestable de llamadas directas al sistema. Windows
utiliza el límite de DLL declarado. Los frameworks de GPU y las bibliotecas
externas solicitadas por la aplicación introducen dependencias adicionales
que deben declararse y auditarse por separado. Los programas WASM-WASI usan
las importaciones WASI de su anfitrión; ese es un límite de ejecución
distinto, no una afirmación de ejecutable nativo independiente.

## 2. Por qué esto importa {#2-why-this-matters}

El contrato AOT hace explícitos el acceso al sistema operativo y las
dependencias en tiempo de ejecución. En Linux, cumplirlo elimina la
dependencia respecto a la versión de libc de la distribución; las
características del núcleo y la arquitectura de destino siguen restringiendo
la compatibilidad. También deja disponible para inspección la
implementación del entorno de ejecución. Ni este diseño ni la ausencia de
una biblioteca enlazada demuestra por sí solo seguridad o rendimiento para
un programa concreto.

## 3. Qué descarta esto {#3-what-this-rules-out}

Estos son requisitos para un entorno de ejecución AOT generado conforme, no
una descripción de cada ruta de implementación actual ni una prohibición
sobre la libc de la CLI anfitriona:

- Las operaciones de archivo, red, tiempo y procesos deben usar el límite
  del destino indicado arriba. Los envoltorios de libc en Linux como
  `open`, `socket`, `clock_gettime` y `__errno_location` no deben sustituir
  a las llamadas directas al sistema.
- La asignación de memoria debe usar el asignador de Verum y las primitivas
  de mapeo del sistema operativo, en lugar de `malloc`, `calloc`, `realloc`
  o `free` de un entorno de ejecución en C.
- Las operaciones sobre bytes y cadenas deben usar implementaciones internas
  o intrínsecos de LLVM adecuados. LLVM puede reducir un intrínseco a una
  llamada de biblioteca, por lo que el objeto final y el enlazado aún
  requieren inspección.
- El formateo y análisis sintáctico de números deben usar implementaciones
  internas en lugar de `printf`, `snprintf`, `strtol` o `strtod` de libc.
- El manejo de hilos debe seguir el límite de la plataforma. Linux no debe
  depender de `pthread`; los puntos de entrada pthread de macOS forman parte
  del límite permitido de libSystem. Windows usa sus API del sistema
  operativo.
- El manejo de errores debe seguir la ABI de destino: por ejemplo, los
  resultados de llamadas al sistema en Linux transportan valores errno
  negativos; macOS puede usar `__error` de libSystem.

## 4. La disciplina del triple de destino {#4-the-target-triple-discipline}

Las decisiones por plataforma en el código generado —números de llamada al
sistema, disposición de estructuras, puntos de entrada de errno y
convenciones de llamada— deben leer el triple de **destino**. Las decisiones
del anfitrión mediante `#[cfg(target_os = "...")]` no pueden sustituir al
destino solicitado.

`crates/verum_codegen/src/llvm/target_triple.rs` proporciona los predicados
canónicos de Linux / Darwin / Windows y de arquitectura. La configuración
de enlazado, los puntos de entrada y las bibliotecas de destino deben
coincidir con ese mismo destino.

## 5. Procedimiento de verificación {#5-verification-procedure}

Audite la descarga exacta de la CLI y el programa exacto generado según
**criterios distintos**. Registre su destino, configuración de compilación
y suma de comprobación. Por ejemplo:

```bash
# Linux: inspeccionar sin ejecutar el binario.
readelf -l ./verum          # intérprete de programa, si está presente
readelf -d ./verum          # bibliotecas compartidas NEEDED, si están presentes
readelf --version-info ./verum
nm -u ./verum               # símbolos sin definir; inspeccionar también objetos emitidos

# Repetir para el programa producido por verum build.
readelf -l ./program
readelf -d ./program

# macOS: bibliotecas y frameworks importados.
otool -L ./verum
otool -L ./program

# Windows: DLL importadas.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Para un **programa AOT generado en Linux**, rechace glibc/musl y
bibliotecas de ejecución no previstas. Una afirmación de **ELF
completamente estático** requiere además comprobar que no existe intérprete
de programa ni dependencia de biblioteca dinámica; el enlazado estático por
sí solo no excluye una libc enlazada estáticamente. Inspeccione también los
símbolos y las entradas del enlazador. Para programas generados en macOS y
Windows, compare las importaciones con el límite de plataforma AOT y con
cualquier biblioteca de funcionalidades solicitada explícitamente.

Para la **CLI anfitriona**, compare las importaciones y versiones de
símbolos con una instalación limpia de un sistema operativo compatible y
luego ejecute pruebas de compatibilidad sobre esa línea base. Los
requisitos de símbolos de glibc en Linux son restricciones de
compatibilidad, no una violación de sin libc de la CLI. No debe asumirse que
OpenSSL, las bibliotecas de ejecución de C++ ni los componentes CRT de
Windows estén presentes en toda instalación; verifique su disponibilidad en
la línea base declarada y empaquete o elimine las dependencias ausentes. La
comprobación de humo AOT sin libc no sustituye a esta prueba en anfitrión
limpio.

`scripts/ci/check_no_libc_link.sh` compila un **programa de humo AOT
generado** en un espacio de trabajo temporal único, o inspecciona un
ejecutable existente con `--artifact PATH`. El inspector selecciona ELF,
Mach-O o PE a partir del artefacto, con independencia del anfitrión. Las
importaciones desconocidas, herramientas faltantes, fallos de inspección,
salidas malformadas y formatos no admitidos producen un resultado distinto
de éxito. Los controles de Linux no permiten ningún entorno de ejecución
dinámico ni cargador en espacio de usuario; los controles de macOS permiten
exactamente libSystem; los controles de Windows permiten kernel32/ntdll e
inspeccionan también las importaciones diferidas. Las bibliotecas explícitas
de FFI de la aplicación o de capacidades requieren una auditoría
independiente.

Las pruebas de regresión cubren las decisiones de dependencias y el
aislamiento de la prueba de humo. Las comprobaciones de artefactos reales
de la CLI anfitriona en ELF, PE y Mach-O rechazaron sus dependencias bajo la
política AOT; los controles generados en Darwin pasaron. La inspección de
dependencias no ejecuta el artefacto. Estas comprobaciones no demuestran la
ausencia de libc estática, una cobertura completa del entorno de ejecución
ni la ejecución en Linux/Windows. La compatibilidad de la CLI anfitriona
sigue siendo un requisito de lanzamiento independiente.

## 6. Implementación y comprobaciones pendientes {#6-implementation-and-remaining-checks}

La impresión ordinaria de enteros y Float utiliza ahora formateo propio y
un escritor común consciente del destino. Las comprobaciones focalizadas de
código generado cubren el orden de salida mixta, valores f64 diminutos y
grandes finitos, cero con signo, escrituras parciales y las importaciones de
destino. Estas comprobaciones cubren la reducción desde código fuente, la
ejecución LLVM/JIT y los objetos emitidos; la ejecución completa de la CLI
y la aceptación en sistemas de destino siguen siendo independientes.

Lo siguiente aún requiere aceptación en AOT generado:

| Superficie | Limitación actual |
|------------|-------------------|
| Soporte de terminal | `core/term/raw/termios.vr` declara `@ffi("libc")` para operaciones de terminal/E/S; `core/term/event/source.vr` también declara `poll` de libc. La reducción AOT debe respetar el límite de destino: llamadas directas al sistema en Linux, puntos de entrada permitidos de libSystem en macOS. |
| Formateo numérico | La impresión predeterminada de f64 y la conversión de flotante a texto usan el formateador propio compartido. La precisión explícita, la conversión solo en fuente y los modos de presentación restantes requieren comprobaciones semánticas independientes. Una comprobación exitosa de formateo no certifica todas las rutas de salida ni de enlazado. |
| Respaldo del enlazador | `NoLibcConfig::nostdlib_cc_driver_enabled` en `crates/verum_codegen/src/link.rs` está deshabilitado por defecto. Por lo tanto, el respaldo mediante controlador de compilador puede añadir bibliotecas de ejecución predeterminadas a los programas generados. Que exista una configuración sin libc en el código fuente no demuestra que cada enlazado final la utilice. |

Las superficies del anfitrión siguientes tienen un **requisito de
portabilidad independiente**, no una prohibición general de libc:

| Superficie anfitriona | Qué debe comprobarse |
|-----------------------|----------------------|
| CLI distribuida | El flujo de trabajo de compilación realiza una prueba de humo con `--version` y comprueba en el ejecutable empaquetado la presencia de dependencias externas de Git/OpenSSL. Esa comprobación no certifica versiones de símbolos en Linux, disponibilidad del entorno de ejecución en Windows ni ejecución en un sistema operativo limpio. [Instalación](../getting-started/installation.md#what-the-verum-binary-itself-links-against) enlaza la evidencia de inspección de artefactos y explica las comprobaciones de compatibilidad requeridas. |
| Red del intérprete | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` usa `std::net` y operaciones de sockets de libc. Son elecciones de implementación permitidas en el anfitrión, sujetas a la línea base de sistema operativo compatible y a la paridad de API con AOT. |
| FFI del intérprete | `crates/verum_vbc/src/ffi/platform/linux.rs` usa funciones de carga dinámica y mapeo de libc. Sus dependencias en el anfitrión y las bibliotecas externas solicitadas explícitamente requieren sus propias comprobaciones de despliegue; no deben convertirse en dependencias implícitas del entorno de ejecución AOT. |

La reducción de excepciones en Linux usa ahora intrínsecos SJLJ de LLVM;
Darwin usa `_setjmp` / `longjmp` de libSystem. Esto elimina la antigua
afirmación de que el cuerpo de Linux llama necesariamente a libc, pero el
artefacto resultante aún necesita sus propias comprobaciones de enlazado y
ejecución.

Un programa de humo AOT que pasa establece únicamente el límite medido para
ese programa. Otras rutas emitidas aún necesitan comprobaciones de
inspección y ejecución. La conformidad completa sin libc en AOT sigue
inconclusa; la portabilidad de la CLI se valida por separado.

## 7. Responsable y mecanismo {#7-owner-and-mechanism}

Los responsables de codegen y del entorno de ejecución son propietarios del
límite estricto de AOT generado. Los responsables del intérprete deben
preservar la semántica del lenguaje y de las operaciones de plataforma entre
niveles. Los responsables de lanzamientos son propietarios de la
compatibilidad de la CLI con una línea base limpia de sistema operativo
compatible. Las revisiones deben indicar qué artefacto resulta afectado y
aplicar sus comprobaciones correspondientes; las violaciones AOT y los
defectos de empaquetado del anfitrión deben permanecer visibles sin
confundir ambos requisitos.

## 8. Referencias cruzadas {#8-cross-references}

- [Instalación y dependencias del binario distribuido](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Arquitectura → Tubería de compilación](./compilation-pipeline.md)
- [Arquitectura → Generación de código](./codegen.md)
- [Arquitectura → Niveles de ejecución](./runtime-tiers.md)
- [Verificación → Atestación de generación de código](../verification/codegen-attestation.md)
