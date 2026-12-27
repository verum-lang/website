---
sidebar_position: 7
title: "Sin libc — invariante arquitectónica fundamental"
description: "Regla a nivel de código fuente sin capa intermedia de C/C++ en todos los niveles, política estricta sin libc para programas AOT generados, requisitos de portabilidad de la CLI anfitriona, comprobaciones pendientes y verificación de artefactos."
locale: "es"
canonicalId: "architecture/no-libc-architecture"
canonicalSha256: "8969d6237e8f5506"
slug: "/es/docs/architecture/no-libc-architecture"
---

# Arquitectura sin libc {#no-libc-architecture}

**Estado: aplican dos límites arquitectónicos separados — una regla a nivel de código fuente
sin capa intermedia de C/C++ en todos los niveles, y un contrato estricto de dependencia sin libc
para programas AOT generados. La CLI anfitriona tiene un requisito separado de compatibilidad
con el SO y de empaquetado.**

## Inicio rápido {#quick-start}

Ejecuta procesamiento de bytes en Verum puro reducido directamente mediante intrínsecos de VBC sin capas adaptadoras de C/C++ ni llamadas a libc:

```verum
/// Pure Verum standard-library operations lowered through VBC intrinsics without C runtime shims.
fn sum_bytes(data: &List<Byte>) -> Int {
    let mut acc = 0;
    for b in data {
        acc = acc + (*b as Int);
    }
    acc
}

fn main() {
    let payload: List<Byte> = [72_u8, 105_u8, 33_u8];
    let checksum = sum_bytes(&payload);
    assert_eq(checksum, 210);
    print(f"no-libc byte checksum = {checksum}");
}
```

## Límite a nivel de código fuente (todos los niveles) {#source-level-boundary-all-tiers}

Las primitivas del lenguaje y de la biblioteca estándar se implementan como **intrínsecos de VBC**.
El registro de intrínsecos posee su identidad; el intérprete (Nivel 0) ejecuta
su operación VBC directamente, y el backend nativo (Nivel 1) reduce esa operación VBC
directamente a instrucciones máquina de destino o a LLVM IR.

**No se permite ninguna capa intermedia de C/C++ escrita en el proyecto para implementar
operaciones de Verum en ningún nivel.** Compilar una capa adaptadora (shim) de C/C++ a un archivo objeto o bitcode
de LLVM, incrustarla en Rust o enlazarla estáticamente está igualmente prohibido.
Un ejecutable estático sin importaciones dinámicas de libc no es prueba de que este
límite a nivel de código fuente se haya respetado. Los enlaces del compilador anfitrión con LLVM, LLD y
TableGen, así como las líneas base de benchmark independientes, son infraestructura de la cadena de herramientas anfitriona y
de medición — no implementaciones de operaciones de Verum. Véase
**[Contratos de intrínsecos, copia de valores y ABI](/es/docs/architecture/intrinsic-and-abi-contracts)**
para los contratos de despacho de intrínsecos de VBC, referencias devueltas y búferes de bytes de FFI.

## Límites binarios y de tiempo de ejecución {#binary-and-runtime-boundaries}

Los **programas AOT** generados por Verum (Nivel 1), incluidos su entorno de ejecución emitido,
bibliotecas y archivos objeto, deben obedecer el límite sin libc siguiente. En macOS,
la ABI soportada `libSystem.B.dylib` de Apple es la excepción de plataforma documentada.

La **CLI `verum` y el intérprete de VBC** (Nivel 0) pueden usar libc y otras
bibliotecas base del sistema. Deben ejecutarse en una instalación limpia de cada
SO de destino documentado y soportado, sin requerir bibliotecas de terceros instaladas
por separado. Esto implica definir y probar una línea base del SO,
no asumir que todas las bibliotecas de la máquina de compilación existen en los sistemas de
los usuarios. Las rutas de OpenSSL de Homebrew son un defecto de empaquetado; el uso de libc por parte de la
herramienta anfitriona no es una violación de la regla sin libc en AOT.

Compilar el compilador requiere además la cadena de herramientas anfitriona documentada de Rust/C++/LLVM.
Los requisitos previos de compilación, las dependencias de despliegue de la CLI y las
dependencias de los programas generados son tres comprobaciones separadas. La descarga de un único archivo
o una ejecución exitosa de `--version` en el anfitrión de compilación no demuestra ninguna de ellas
para una máquina de destino limpia.

Los manejadores del intérprete y las reducciones AOT deben implementar los mismos contratos del lenguaje
y de operaciones de plataforma. El permiso para usar bibliotecas base del SO
en el Nivel 0 no autoriza que las llamadas a libc del anfitrión se filtren al código AOT generado.

## 1. Estrategia de reemplazo por plataforma {#1-per-platform-replacement-strategy}

| Destino AOT | Límite requerido para el entorno de ejecución generado |
|-------------|-------------------------------------------------------|
| Linux | Llamadas al sistema directas al kernel: `syscall` en x86_64, `svc #0` en aarch64; sin glibc ni musl. |
| macOS | ABI soportada `libSystem.B.dylib` de Apple, incluidos sus puntos de entrada de SO e hilos. |
| Windows | `kernel32.dll` + `ntdll.dll`; sin MSVC CRT ni UCRT. |
| FreeBSD | Llamadas al sistema directas al kernel. |
| Embebido | Facilidades bare-metal; sin entorno de ejecución del SO. |

macOS utiliza la ABI soportada de la biblioteca del sistema en lugar de depender de una
interfaz inestable de llamadas al sistema directas. Windows utiliza el límite declarado de DLLs.
Los marcos de GPU y las bibliotecas externas solicitadas por la aplicación introducen
dependencias adicionales que deben divulgarse y auditarse por separado.
Los programas WASM-WASI usan las importaciones WASI de su anfitrión; ese es un límite de ejecución
separado, no la afirmación de un ejecutable nativo independiente.

## 2. Por qué esto importa {#2-why-this-matters}

El contrato AOT hace explícitos el acceso al SO y las dependencias en tiempo de ejecución. En Linux,
cumplirlo elimina la dependencia de la versión de libc de la distribución; las características del kernel
y la arquitectura de destino siguen restringiendo la compatibilidad. También hace que la
implementación del entorno de ejecución esté disponible para su inspección. Ni este
diseño ni la ausencia de una biblioteca enlazada demuestra por sí solo seguridad o rendimiento
para un programa concreto.

## 3. Qué excluye esta arquitectura {#3-what-this-rules-out}

Estos son requisitos para un entorno de ejecución AOT generado conforme, no una
descripción de todas las rutas de implementación actuales ni una prohibición sobre libc en la CLI anfitriona:

- Las operaciones de archivos, red, tiempo y procesos deben usar el límite del destino
  indicado arriba. Los envoltorios de libc en Linux como `open`, `socket`, `clock_gettime` y
  `__errno_location` no deben sustituir a las llamadas al sistema directas.
- La asignación de memoria debe usar el asignador de Verum y primitivas de mapeo del SO, en lugar
  de `malloc`, `calloc`, `realloc` o `free` de un entorno de ejecución C.
- Las operaciones de bytes y cadenas deben usar implementaciones internas o intrínsecos de LLVM
  adecuados. LLVM puede reducir un intrínseco a una llamada a biblioteca, por lo que el
  objeto final y el enlazado aún necesitan inspección.
- El formateo y análisis de números deben usar implementaciones internas en lugar
  de `printf`, `snprintf`, `strtol` o `strtod` de libc.
- El manejo de hilos debe seguir el límite de la plataforma. Linux no debe depender de
  `pthread`; los puntos de entrada pthread de macOS forman parte del límite permitido de
  libSystem. Windows usa sus APIs del SO.
- El manejo de errores debe seguir la ABI del destino: por ejemplo, los resultados de llamadas al
  sistema en Linux devuelven valores errno negativos; macOS puede usar `__error` de libSystem.

## 4. La disciplina de la terna de destino {#4-the-target-triple-discipline}

Las decisiones por plataforma en el código generado — números de llamada al sistema, disposiciones
de estructuras, puntos de entrada de errno y convenciones de llamada — deben leer la
terna de **destino**. Las decisiones mediante `#[cfg(target_os = "...")]` del anfitrión no pueden
sustituir al destino solicitado.

`crates/verum_codegen/src/llvm/target_triple.rs` suministra los predicados canónicos
de Linux / Darwin / Windows y de arquitectura. La configuración de enlazado, los
puntos de entrada y las bibliotecas de destino deben coincidir con ese mismo destino.

## 5. Procedimiento de verificación {#5-verification-procedure}

Audite la descarga exacta de la CLI y el programa generado exacto bajo
**criterios diferentes**. Registre su destino, configuración de compilación y
suma de verificación. Por ejemplo:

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

# Windows: DLLs importadas.
dumpbin /imports verum.exe
dumpbin /imports program.exe
```

Para un **programa AOT generado en Linux**, rechace glibc/musl y bibliotecas de ejecución
no intencionadas. Una afirmación de **ELF completamente estático** requiere además
comprobar que no haya intérprete de programa ni dependencias de bibliotecas dinámicas;
el enlazado estático por sí solo no excluye una libc enlazada estáticamente. Inspeccione también
los símbolos y las entradas del enlazador. Para programas generados en macOS y Windows,
compare las importaciones con el límite de plataforma AOT y con cualquier biblioteca de
funcionalidades solicitada explícitamente.

Para la **CLI anfitriona**, compare las importaciones y versiones de símbolos con una instalación
limpia de un SO soportado y luego ejecute pruebas de compatibilidad sobre esa línea base.
Los requisitos de símbolos de glibc en Linux son restricciones de compatibilidad, no una violación
de la regla sin libc de la CLI. No se debe asumir que OpenSSL, las bibliotecas de ejecución de C++
ni los componentes CRT de Windows estén presentes en toda instalación; verifique su disponibilidad en
la línea base declarada y empaquete o elimine las dependencias que falten.
La comprobación rápida sin libc para AOT no sustituye a esta prueba en anfitrión limpio.

`scripts/ci/check_no_libc_link.sh` compila un
**programa AOT de prueba rápida generado** en un espacio de trabajo temporal único, o inspecciona
un ejecutable existente con `--artifact PATH`. El inspector selecciona ELF,
Mach-O o PE a partir del artefacto, con independencia del anfitrión. Importaciones desconocidas,
herramientas faltantes, fallos de inspección, salida malformada y formatos no soportados
producen un resultado de fallo. Los controles de Linux no permiten ningún entorno de ejecución dinámico ni
cargador en espacio de usuario; los controles de macOS permiten exactamente libSystem; los controles de Windows
permiten kernel32/ntdll e inspeccionan también importaciones diferidas. Las bibliotecas explícitas de FFI o de
capacidades de la aplicación necesitan una auditoría aparte.

Las pruebas de regresión cubren las decisiones de dependencia y el aislamiento de la prueba rápida. Las comprobaciones
sobre artefactos reales de la CLI anfitriona en ELF, PE y Mach-O rechazaron sus dependencias bajo
la política AOT; los controles generados de Darwin pasaron. La inspección de dependencias no
ejecuta el artefacto. Estas
comprobaciones no establecen la ausencia de libc estática, la cobertura completa del entorno de ejecución ni la
ejecución en Linux/Windows. La compatibilidad de la CLI anfitriona sigue siendo un requisito de publicación separado.

## 6. Implementación y comprobaciones pendientes {#6-implementation-and-remaining-checks}

La generación de código AOT para Linux elimina varias fugas históricas de libc
mediante la reducción directa a través de LLVM IR consciente del destino y
llamadas al sistema de Linux:

- **Errno e identidad de proceso/hilo**: Linux AOT evita `__errno_location`,
  `getpid` y `gettid` de glibc, derivando errno directamente de los retornos
  negativos de las llamadas al sistema de Linux y emitiendo `SYS_getpid` /
  `SYS_gettid` directamente.
- **Primitivas matemáticas y de memoria**: el resto en coma flotante (`fmod`) y
  las rutinas masivas de memoria y cadenas (`memcpy`, `strlen`) utilizan
  reducciones en línea propias o intrínsecos de LLVM seguros para el destino
  en lugar de importar símbolos de libc.
- **Disciplina de tripleta de destino**: las decisiones de reducción por
  plataforma en `verum_codegen` leen `module.get_triple()` a través de
  `crates/verum_codegen/src/llvm/target_triple.rs`, eliminando las fugas de
  `#[cfg(target_os = "...")]` del anfitrión durante la compilación cruzada.
- **Formateo numérico**: la impresión ordinaria de enteros y `Float` utiliza
  formateo propio y un escritor común consciente del destino. Las comprobaciones
  enfocadas en código generado cubren el orden de salida mixta, valores `f64`
  finitos diminutos y grandes, cero con signo, escrituras parciales e
  importaciones del destino.

Estas comprobaciones cubren la reducción desde el fuente, la ejecución LLVM/JIT
y los objetos emitidos; la ejecución completa de la CLI y la aceptación en el
sistema de destino permanecen separadas.

Lo siguiente aún requiere aceptación AOT generada:

| Superficie | Limitación actual |
|------------|-------------------|
| Formateo numérico | La impresión predeterminada de `f64` y la conversión de flotante a texto usan el formateador propio compartido. La precisión explícita, la conversión solo desde el fuente y los modos de presentación restantes necesitan comprobaciones semánticas por separado. Una comprobación de formateo exitosa no certifica todas las rutas de salida o del enlazador. |
| Respaldo del enlazador | `NoLibcConfig::nostdlib_cc_driver_enabled` en `crates/verum_codegen/src/link.rs` está desactivado por defecto (activación opcional mediante `VERUM_NOSTDLIB_CC_DRIVER`). Por lo tanto, el respaldo del controlador del compilador puede añadir bibliotecas de ejecución predeterminadas a los programas generados. Que exista una configuración sin libc en el código fuente no demuestra que todo enlazado final la utilice. |

Las rutas de terminal de la biblioteca estándar (`core/term/raw/termios.vr` y
`core/term/event/source.vr`) no contienen declaraciones `@ffi("libc")`: el control
de terminal en Linux usa llamadas al sistema `ioctl` directas (`core.sys.linux.syscall`),
macOS usa el límite documentado de `libSystem` (`core.sys.darwin.libsystem`),
y el sondeo de disponibilidad se enruta a través de `core.sys.common` y `kernel32.dll`
en Windows.

Las superficies anfitrionas siguientes tienen un **requisito de portabilidad separado**, no
una prohibición general de libc:

| Superficie anfitriona | Qué debe comprobarse |
|-----------------------|----------------------|
| CLI distribuida | El flujo de trabajo de compilación realiza una prueba rápida de `--version` y comprueba el ejecutable empaquetado en busca de dependencias externas de Git/OpenSSL. Esa comprobación no certifica versiones de símbolos en Linux, disponibilidad del entorno de ejecución en Windows ni ejecución en un SO limpio. [Instalación](../getting-started/installation.md#what-the-verum-binary-itself-links-against) enlaza la evidencia de inspección de artefactos y explica las comprobaciones de compatibilidad requeridas. |
| Red del intérprete | `crates/verum_vbc/src/interpreter/dispatch_table/handlers/net_runtime.rs` usa `std::net` y operaciones de socket de libc. Estas son elecciones de implementación permitidas para el anfitrión, sujetas a la línea base del SO soportado y a la paridad de API con AOT. |
| FFI del intérprete | `crates/verum_vbc/src/ffi/platform/linux.rs` usa funciones de carga dinámica y mapeo de libc. Sus dependencias del anfitrión y las bibliotecas externas solicitadas explícitamente necesitan sus propias comprobaciones de despliegue; no deben convertirse en dependencias implícitas del entorno de ejecución AOT. |

La reducción de excepciones en Linux ahora usa intrínsecos SJLJ de LLVM; Darwin usa
`_setjmp` / `longjmp` de libSystem. Esto elimina la antigua afirmación de que el cuerpo de Linux
necesariamente llama a libc, pero el artefacto resultante aún necesita sus
propias comprobaciones de enlazado y ejecución.

Un programa AOT de prueba rápida que pasa solo establece el límite inspeccionado de ese
programa. Otras rutas emitidas aún necesitan comprobaciones de inspección y ejecución.
La conformidad completa sin libc en AOT sigue sin estar terminada; la portabilidad de la CLI se
valida por separado.

## 7. Responsables y mecanismo {#7-owner-and-mechanism}

Los mantenedores de generación de código y del entorno de ejecución son responsables del límite estricto de AOT generado y de la
invariante a nivel de código fuente sin capa intermedia de C/C++.
Los mantenedores del intérprete deben preservar la semántica del lenguaje y de las operaciones de plataforma
entre niveles. Los mantenedores de lanzamientos son responsables de la compatibilidad de la CLI con una
línea base limpia de SO soportado. Las revisiones deben indicar qué artefacto resulta afectado
y aplicar sus comprobaciones correspondientes; las violaciones de AOT y los defectos de empaquetado del anfitrión
deben permanecer visibles sin confundir ambos requisitos.

## 8. Referencias cruzadas {#8-cross-references}

- [Contratos de intrínsecos, copia de valores y ABI](/es/docs/architecture/intrinsic-and-abi-contracts) — autoridad de despacho de intrínsecos de VBC, referencias devueltas, copia de valores, búferes de bytes de FFI y reducción multiplataforma
- [Stdlib → Intrínsecos](/es/docs/stdlib/intrinsics) — superficie de intrínsecos de VBC provistos por el compilador
- [Instalación y dependencias del binario distribuido](../getting-started/installation.md#what-the-verum-binary-itself-links-against)
- [Arquitectura → Tubería de compilación](./compilation-pipeline.md)
- [Arquitectura → Generación de código](./codegen.md)
- [Arquitectura → Niveles de ejecución](./runtime-tiers.md)
- [Verificación → Atestación de generación de código](../verification/codegen-attestation.md)
