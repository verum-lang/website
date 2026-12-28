---
sidebar_position: 3
title: Bytecode VBC
description: "Documentación de Verum: Bytecode VBC."
locale: "es"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/es/docs/architecture/vbc-bytecode"
---

# VBC — Bytecode de Verum {#vbc-verum-bytecode}

VBC (Verum Bytecode) es la representación intermedia unificada de Verum. Todo programa
se reduce a VBC; a partir de ahí, el intérprete lo ejecuta directamente (Nivel 0)
o el backend AOT lo reduce a LLVM IR (Nivel 1). El mismo formato de módulo
también transporta kernels de GPU reducidos a través de MLIR hacia PTX / HSACO /
SPIR-V / Metal.

## Inicio rápido {#quick-start}

Ejecuta un núcleo compacto de bucle y bifurcación a través del Nivel 0 (`verum run --interp`) o inspecciona su bytecode de registros reducido con `verum build --emit-vbc`:

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## Objetivos de diseño {#design-goals}

1. **IR única** — VBC es tanto el bytecode como el destino de reducción;
   no existe una MIR separada en la canalización principal.
2. **Tipado** — cada valor y registro tiene un tipo que el verificador puede
   comprobar.
3. **Consciente de CBGR** — las comprobaciones de generación / época / capacidad son
   códigos de operación explícitos (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), de modo que las decisiones de nivel se conservan hasta
   el backend.
4. **Consciente de tipos cúbicos** — los tipos de camino y los transportes disponen de códigos de operación que
   el generador de código borra hasta convertirlos en la identidad en compilaciones de lanzamiento.
5. **Portable** — serializable para su distribución (los archivos compilados `.vbca`
   contienen VBC + metadatos + certificados de prueba opcionales).

## Inspección de VBC en la práctica {#inspecting-vbc}

| Objetivo | Comando | Notas |
|---|---|---|
| Ejecutar directamente en el intérprete VBC de Nivel 0 | `verum run --interp src/main.vr` | Omite la generación de código LLVM para ciclos de edición-ejecución menores a un segundo |
| Comprobar la versión del formato VBC del compilador y compatibilidad de archivos | `verum vbc-version <ARCHIVE>` | Imprime la versión del esquema/formato VBC de un archivo `.vbca` |
| Medir los tiempos de compilación por fase (incluida la reducción a VBC) | `verum build --timings` | Desglosa análisis sintáctico, comprobación de tipos, reducción a VBC y generación de código LLVM |
| Inspeccionar las decisiones de promoción de nivel de referencias CBGR | `verum analyze --escape` | Muestra qué referencias `&T` se promueven de `Ref` a `RefChecked` |

## Mapa de códigos de operación {#opcode-map}

Las tablas de VBC declaran **249 códigos de operación primarios** y **973 subcódigos** en **20 tablas de extensión** (`crates/verum_vbc/src/instruction.rs`).
Las cifras incluyen las entradas reservadas.

El byte `0x82` está reservado como código de operación primario. Una entrada de caché no puede determinar a qué función se llama.

| Rango          | Familia                        | Códigos de operación representativos |
|----------------|--------------------------------|--------------------------------------|
| 0x00 – 0x0F    | Carga / movimiento / conversión | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Aritmética entera y ext.       | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | Aritmética flotante y extendida | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bit a bit + aritmética genérica | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Comparación                    | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Flujo de control               | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objetos / colecciones          | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Referencias CBGR**           | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR / texto / refs tipadas    | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | Despacho genérico              | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | Coincidencia de patrones y lógica | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | Asíncrono / concurrencia estructurada | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | Contexto / capacidad / meta    | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iteración / texto / conjuntos  | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Excepciones / contratos / cúbico / canales | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Llamadas al sistema / atómicos / autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | Sistema / tiempo / Mach / sincronización | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU / tensores / ML            | `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD) |

Las ranuras de códigos de operación `0xF4–0xF7` y `0xFE–0xFF` están sin asignar. Los antiguos
códigos de operación de tensores de nivel superior se consolidaron en `TensorExtended`
(`0xFC`), liberando `0xF0–0xF3` para extensiones de tiempo de plataforma, SO/tiempo de ejecución, Mach VM
y sincronización.

### Tablas de códigos de operación extendidos {#extended-opcode-tables}

Los códigos de operación de prefijo primario despachan hacia tablas de subcódigos de operación de segundo byte:

- **`TimeExtended` (0xF0)** — relojes monotónico, en tiempo real, monotónico sin ajuste,
  relojes de CPU de hilo/proceso, espera en nanosegundos/milisegundos y
  `Rdtscp` (`TimeSubOpcode`, 8 operaciones).
- **`SysExtended` (0xF1)** — PID/TID, `Mmap`/`Munmap`/`Madvise`,
  entropía y RNG, vigilancia de señales de Linux, consulta del nivel de ejecución, marcos
  de traza de pila, entorno/argv, operaciones sobre ranuras de contexto y esperas de
  disponibilidad de E/S (`SysSubOpcode`, 32 operaciones).
- **`MachExtended` (0xF2)** — Mach VM de Darwin (`VmAllocate`,
  `VmDeallocate`, `VmProtect`), semáforos de Mach, cadenas de error y
  `SleepUntil` (`MachSubOpcode`, 9 operaciones).
- **`SyncExtended` (0xF3)** — espera/despertar de futex, spinlocks, park/unpark,
  grupos de espera, operaciones RMW atómicas, barreras de hilo/compilador y acceso a ranuras TLS
  (`SyncSubOpcode`, 23 operaciones).
- **`TensorExtended` (0xFC)** — espacio de nombres unificado de instrucciones tensoriales
  respaldado por `TensorSubOpcode` (152 operaciones: multiplicación matricial, multiplicación matricial por lotes,
  convolución, einsum, softmax, normalización por capas, normalización por lotes, reducciones,
  indexación, auxiliares de regex/geometría) y la tabla de desbordamiento
  `TensorExtSubOpcode` (17 operaciones: `RmsNorm`, `FlashAttention`, `Fft`,
  `Scatter`, vistas contiguas, ganchos de permisos).
- **`GpuExtended` (0xF8)** — lanzamiento de kernels, sincronización, memcpy, gestión de
  flujos y eventos, asignación en dispositivo (`GpuSubOpcode`, 97 operaciones).
- **`CubicalExtended` (0xDE)** — camino / intervalo / univalencia
  (`CubicalSubOpcode`, 19 operaciones): `PathRefl`, `PathLambda`, `PathApp`,
  `PathSym`, `PathTrans`, `PathAp`, `Transport`, `Hcomp`,
  `IntervalI0`, `IntervalI1`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`, `GlueEmpty`, `Unglue`.
- **`SimdExtended` (0x2A)** — 67 operaciones SIMD que incluyen `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. El número de variantes está fijado por la prueba de regresión
  `simd_meta_count_pinned_at_sixty_seven` sobre
  `SimdSubOpcode::ALL`.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CbgrExtended` (0x78)**, **`CmpExtended` (0x4F)**,
  **`MlExtended` (0xFD)** — extensiones por familia.
- **`Extended` (0x1F)** — byte de extensión de propósito general para
  instrucciones de primera clase que no encajan en ningún espacio de nombres de una sola
  familia (`ExtendedSubOpcode`, 109 operaciones). Formato en el flujo de bytes
  `[0x1F] [sub_op:u8] [operands...]`. El subcódigo `0x00` está reservado como
  ancla de compatibilidad hacia adelante; los codificadores no lo emiten y los decodificadores
  lo aceptan como una operación nula.

#### Prefijo de longitud de operando extendido {#extended-operand-length-prefix}

Las familias con prefijo de longitud incluyen aritmética, FFI, memoria, CBGR,
tensores y operaciones de GPU. Su disposición en el flujo de bytes es:

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

El conteo de bytes permite que un decodificador estructural localice la instrucción
siguiente incluso cuando solo necesita copiar la carga útil. El
código de operación de propósito general `Extended` utiliza un formato distinto cuyo
subcódigo determina directamente los operandos.

En tiempo de ejecución, cada operando de registro, entero y coma flotante
debe caber dentro de la función actual. Un operando truncado provoca
`InvalidBytecode` en su contador de programa inicial, incluso cuando otra
función sigue inmediatamente en el módulo.

### Códigos de operación de slices (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Los slices en VBC son valores `FatRef` que transportan metadatos `(ptr, len, elem_size)`
en el campo `reserved` (`0 = Value con NaN-boxing`,
`1/2/4/8 = paso de entero sin procesar`, `0x84/0x88 = flotantes empaquetados`). Los
subcódigos correspondientes son:

| Subcódigo          | Código | Formato                                  | Notas |
|--------------------|--------|------------------------------------------|-------|
| `RefSlice`         | 0x00   | `dst, src, start, len`                   | Subreferencia desde un arreglo o lista; infiere el paso desde el ObjectHeader de origen. |
| `RefInterior`      | 0x01   | `dst, base, field_offset:u32`            | Referencia interior de estructura. |
| `RefArrayElement`  | 0x02   | `dst, base, index`                       | Referencia a elemento de arreglo. |
| `RefTrait`         | 0x03   | `dst, src, vtable_id:u32`                | Puntero ancho de objeto de rasgo. |
| `Unslice`          | 0x04   | `dst, slice_ref`                         | Extrae el puntero sin procesar. |
| `SliceLen`         | 0x05   | `dst, slice_ref`                         | Lee `metadata` desde la FatRef. |
| `SliceGet`         | 0x06   | `dst, slice_ref, index`                  | Consciente del paso (respeta `reserved`). |
| `SliceGetUnchecked`| 0x07   | `dst, slice_ref, index`                  | Igual, sin comprobación de límites. |
| `SliceSubslice`    | 0x08   | `dst, src, start, end`                   | Subslice consciente del paso. |
| `SliceSplitAt`     | 0x09   | `dst1, dst2, src, mid`                   | Dos FatRef `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A   | `dst, ptr, len, stride:u8`               | Construye una FatRef a partir del puntero sin procesar con el paso de elemento especificado (1, 2, 4 u 8 bytes). |

`TextSubOpcode::AsBytes` (`0x34`, bajo `TextExtended` 0x79) es el
destino de despacho de `text.as_bytes()` con independencia de si el
valor es una cadena pequeña con NaN-boxing o un `Text` asignado en el montículo.
Materializa una `FatRef` de slice de bytes con `elem_size = 1`, copiando los
seis bytes en línea de una cadena pequeña en un búfer nuevo del montículo para que la
referencia devuelta tenga una dirección estable.

Las tablas más grandes son `TensorSubOpcode` (152), `ExtendedSubOpcode`
(109), `GpuSubOpcode` (97), `MathSubOpcode` (84), `MlSubOpcode` (70),
`MemSubOpcode` (67), `SimdSubOpcode` (67), `ArithSubOpcode` (64) y
`CbgrSubOpcode` (60).

## Formato de módulo {#module-format}

Un módulo VBC tiene una disposición autodescriptiva:

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

El bytecode del módulo admite compresión LZ4 y Zstd. La carga construye
las tablas decodificadas y el bytecode; el formato no promete una deserialización
sin copias.

### Compatibilidad de archivos y visibilidad de campos {#archive-compatibility-and-field-visibility}

La versión actual del formato binario de módulos VBC es **`2.157`** (`VERSION_MAJOR = 2`,
`VERSION_MINOR = 157` en `crates/verum_vbc/src/format.rs`). El contenedor
externo de archivos `.vbca` lleva su propia versión, **`1.2`**
(`ARCHIVE_VERSION_MAJOR = 1`, `ARCHIVE_VERSION_MINOR = 2` en
`crates/verum_vbc/src/archive.rs`), que añade páginas compartidas comprimidas
de rangos de bytes de constantes/tipos (`ArchiveFlags::SHARED_BASE`, decodificadas
mediante `crates/verum_vbc/src/archive/compact.rs`) con rachas delta reversibles
con predictor de bytes para que los módulos dentro de un archivo reutilicen prefijos
de tabla comunes sin volver a almacenar bytes idénticos.

Los archivos complementarios de metadatos del compilador usan el formato **`VRMETA2`** fragmentado y cargado bajo demanda
(`b"VRMETA2\0"`, esquema **v51**, `CORE_METADATA_VERSION = 51`
en `crates/verum_types/src/core_metadata.rs` y
`core_metadata_index.rs`). Una cabecera de 64 bytes expone un resumen de contenido
BLAKE3 en O(1), seguido de un directorio de metadatos comprimido con zstd y
fragmentos zstd por módulo que se verifican frente a su resumen
BLAKE3 por fragmento y se decodifican de forma perezosa en el primer acceso. Las cachés de metadatos
cuya versión de esquema no coincide con el compilador consumidor se
rechazan y deben regenerarse desde el código fuente.

El desplazamiento cero de cadenas siempre identifica la cadena vacía. Los nombres no vacíos
tienen desplazamientos distintos; la cabecera del módulo identifica su nombre mediante
`module_name_offset`. Las entradas de cadenas tienen desplazamientos de bytes únicos y
contiguos. La carga rechaza tablas con una entrada de cadena vacía ausente,
cadenas duplicadas o desplazamientos incoherentes, en lugar de adivinar qué
declaración pretendía nombrar un desplazamiento. Recompile los archivos afectados
desde el código fuente con la cadena de herramientas actual; cambiar la cabecera de versión
no puede reparar identidades ambiguas.

Desde VBC 2.25, los descriptores de campo transportan la visibilidad declarada completa,
incluidas las restricciones al alcance de un cog o módulo. Los módulos anteriores a
VBC 2.25 se decodifican sin esta política de declaración; una política ausente
permanece desconocida porque la antigua bandera de visibilidad gruesa no puede
reconstruirla. Superar una comprobación de compatibilidad de formato, por tanto,
no establece la política de acceso a campos que necesita el compilador.

Si el compilador informa visibilidad archivada o de declaración desconocida y
pide recompilar el cog declarante, recompile ese cog desde el código fuente con
la cadena de herramientas actual mediante
[`verum cog precompile`](/es/docs/reference/cli-commands#verum-cog-precompile).
La recompilación preserva las políticas de las declaraciones fuente en el nuevo
archivo; cambiar la cabecera de versión de un archivo no aporta los metadatos
faltantes.

### Declaraciones invocables y entornos {#callable-declarations-and-environments}

Los metadatos del código fuente distinguen el requisito invocable `F: fn(A) -> B`
de la ecuación de tipos exacta `where F = fn(A) -> B`. Un requisito invocable
comprueba si un argumento satisface el contrato de llamada declarado;
no sustituye la identidad de ese argumento por la
signatura. VBC preserva esta distinción en las declaraciones retenidas de función, tipo
e implementación (introducida en VBC 2.64 y mantenida
en 2.155). Los portadores más antiguos que no pueden establecer la
distinción se rechazan; las declaraciones no relacionadas y sin ambigüedad no
requieren esa representación fuente más reciente.

La creación de clausuras transporta sus tipos de captura declarados, los argumentos
de tipo léxicos y un contrato explícito de propiedad del entorno (añadido en
VBC 2.63). Una signatura de función por sí sola no establece quién posee sus
capturas. El intérprete copia las capturas inmutables mediante la transacción compartida
de copia tipada y retiene el entorno resultante a través de
copias invocables; el propietario final destruye sus capturas. La evidencia ausente,
incoherente o no admitida provoca un rechazo. Véase
[clausuras](/es/docs/language/functions#closures) para los límites nativos y de
capturas mutables.

### Tipos de función polimórficos con alcance {#scoped-polymorphic-function-types}

Los parámetros de tipo de rango 2 tienen alcance léxico explícito. Bajo un ligador que
introduce `N` parámetros, los IDs inferiores a `N` se refieren a parámetros locales;
el ID `N + k` se refiere al parámetro `k` del alcance envolvente. Los ligadores
anidados aplican la misma regla. La sustitución preserva los parámetros cuantificados
localmente y desplaza los parámetros libres al cruzar un ligador, de modo que un
tipo externo no puede capturar uno local.

Desde VBC 2.35, la etiqueta de tipo `0x0C` codifica esta representación tanto en
signaturas de módulo como en operandos de instrucción. Las etiquetas anteriores de rango 2,
`0x09` en tablas de módulo y `0x08` en instrucciones, se rechazan
porque no distinguían estos alcances. Cambiar una cabecera
no puede reparar la distinción faltante: recompile el cog y los artefactos
de la biblioteca estándar desde el código fuente con el compilador correspondiente.
Otras codificaciones de tipos heredadas admitidas conservan su significado.

Los portadores de tipos en JSON usan `ScopedRank2Function`; el antiguo nombre
`Rank2Function` se rechaza. Las codificaciones binarias serde sin versión no pueden
distinguir ambos significados y se rechazan para los tipos de rango 2. Las herramientas
binarias deben usar el códec VBC versionado. Los sellos de signatura de uso en código fuente
también utilizan esa codificación canónica de tipos y un dominio de resumen dedicado; un
sello anterior no puede autorizar una semántica de alcance modificada.

### Presencia del cuerpo fuente {#source-body-presence}

Desde VBC 2.24, los descriptores de función usan el bit de bandera 3 para registrar si
la declaración fuente tiene cuerpo. Un bloque vacío cuenta como cuerpo; una
declaración adelantada no. Los descriptores sintéticos y los módulos de
versiones de formato anteriores no establecen este hecho. Los lectores no
lo infieren de un bytecode no vacío: una declaración adelantada puede contener una
instrucción de retorno generada.

La carga de archivos preserva esta información para la selección de métodos
numéricos. Identifica un cuerpo fuente declarado, sin establecer
su almacenamiento de retorno, comportamiento de propiedad ni corrección. Véase
[despacho de métodos numéricos](/es/docs/stdlib/base#method-dispatch-surface).

## Frontera de confianza en la carga de módulos {#module-load-trust-boundary}

Cargar un módulo `.vbc` cruza una frontera de confianza: los bytes pueden
haber venido del compilador del propio proceso (fuente de confianza) o del disco,
la red o un archivo de cog compartido (fuente no confiable). El entorno de ejecución expone
**dos niveles de carga** para que cada punto de llamada declare su suposición de confianza
de forma explícita.

### Carga permisiva (fuente de confianza) {#lenient-load-trusted-source}

El nivel permisivo realiza la decodificación estructural más la comprobación de la bandera
V-LLSI «¿interpretable?», nada más. Úselo cuando el
bytecode provenga del compilador que se está ejecutando en ese momento — por
ejemplo, después de que `verum run` compile un programa en proceso y entregue
el bytecode recién emitido directamente al intérprete. Ejecutar
el validador sobre bytecode cuya procedencia ya es confiable sería
trabajo desperdiciado.

### Carga validada (fuente no confiable) {#validated-load-untrusted-source}

El nivel validado ejecuta cuatro pasadas antes de permitir que el módulo se
ejecute:

1. **Decodificación estructural** — igual que el nivel permisivo.
2. **Verificación del hash de contenido.** La cabecera incluye una huella BLAKE3
   sobre los bytes posteriores a la cabecera. En el momento de la carga, el
   entorno de ejecución recalcula la huella y rechaza cualquier discrepancia.
   Esto detecta manipulaciones de un solo bit en el artefacto en disco. La comprobación
   se ejecuta **antes de la descompresión**, ya que el hash cubre los bytes
   sin procesar en el flujo — la manipulación se detecta sin pagar primero el
   costo de descompresión.
3. **Verificación del hash de dependencias.** Una huella independiente
   del grafo de dependencias de distribución de cogs (un BLAKE3 sobre los
   hashes de dependencias concatenados). Permite a una caché de compilación,
   un verificador de reproducibilidad o un resolvedor de cogs comparar los árboles de
   dependencias de dos módulos en `O(1)` sin recorrer toda la tabla de
   dependencias.
4. **Validación de bytecode por instrucción.** Recorre el bytecode de cada
   función y rechaza:
   - Referencias a funciones fuera de rango en `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Discrepancias de aridad de llamada** — el número de argumentos de cada punto de llamada
     debe coincidir con el número de parámetros declarado del destino.
   - Referencias a registros que exceden el tamaño declarado del archivo de registros
     de la función.
   - Desplazamientos de salto (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) que caen fuera de la región de bytecode de la
     función, o que aterrizan en medio del flujo de operandos de otra
     instrucción.
   - Referencias fuera de rango al grupo de constantes, la tabla de cadenas o la tabla de tipos.
   - Fallos del decodificador a mitad del flujo (un conteo de bytes de bytecode
     de función demasiado pequeño para la secuencia de instrucciones codificada).

Cuando el validador encuentra múltiples defectos, el diagnóstico se
presenta como una lista numerada — detalle forense completo en lugar de un
resumen con solo el conteo.

Use el nivel validado siempre que el bytecode provenga de cualquier lugar distinto
al compilador en este proceso: archivos cargados desde disco,
módulos descargados de un registro de cogs, archivos pasados por línea de
comandos, bytecode cargado por red o módulos compartidos por IPC. El costo es
`O(N)` en bytes totales (hash) + `O(M)` en número de instrucciones, pagado
una sola vez en la carga. La ejecución comprueba cada operando contra la función
activa.

### Defensas en la capa de codificación {#encoding-layer-defenses}

La carga validada de cuatro pasadas anterior opera sobre bytes ya
decodificados. Otras defensas viven una capa más abajo — en el propio decodificador de bytes
y lector de archivos:

#### Enteros de longitud variable de ancho completo {#full-width-variable-length-integers}

Un entero VBC sin signo utiliza hasta diez bytes. Cada uno de los nueve primeros
aporta siete bits de carga útil. Si hay un décimo byte, sus únicos
valores legales son `0x00` y `0x01`. Una carga útil mayor superaría los 64
bits y un bit de continuación exigiría un undécimo byte. Nueve
bytes `0xff` seguidos de `0x01` codifican `u64::MAX`. Los mismos bytes
codifican `i64::MIN` cuando la instrucción requiere un entero con signo en codificación
ZigZag.

El lector de archivos y el intérprete hacen cumplir esta regla de ancho. Los valores cortos aún pueden
tener codificaciones más largas (por ejemplo, tanto `00` como `80 00` decodifican
a cero). Los sistemas que necesiten una representación de bytes única deben usar
la forma más corta del codificador.

#### Guardas de asignación para tamaños hostiles {#hostile-size-allocation-guards}

Los manejadores de despacho del intérprete que construyen un `Layout` de asignación
a partir de operandos de bytecode (`CbgrAlloc` en `ffi_extended.rs`; `GpuAlloc`,
`MallocManaged`, `GpuMemAlloc`, `Free` en `gpu.rs`) manejan tamaños
hostiles cercanos a `isize::MAX` sin entrar en pánico ni degradarse silenciosamente a
un diseño más pequeño:

- **Las rutas de asignación** devuelven un puntero nulo si falla el diseño (el
  contrato estándar de fallo de asignación).
- **Las rutas de desasignación** rechazan llamar a `dealloc` con un diseño
  discordante, recurriendo a una alternativa segura si la reconstrucción del diseño falla.

#### Límites de amplificación de memoria en archivos {#archive-memory-amplification-bounds}

Un archivo compilado `.vbca` en disco es un directorio de entradas de módulos;
la cabecera contiene `module_count`, y cada entrada del índice declara
`name_len`, `dep_count` y `data_size`. Sin límites, estos
tamaños controlados por un atacante podrían convertir una cabecera hostil de 32 bytes en una
solicitud de asignación de varios terabytes antes de leer la carga útil.

[`verum cog precompile`](/es/docs/reference/cli-commands#verum-cog-precompile)
produce archivos compilados `.vbca`.
[`verum package publish`](/es/docs/tooling/cog-packages#source-archive)
envía archivos tar de código fuente comprimidos mediante un formato de publicación distinto.

El deserializador aplica cotas superiores arquitectónicas **antes de cualquier
asignación** (`crates/verum_vbc/src/archive.rs`):

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — los archivos que exceden este
  conteo de módulos, incluida una cabecera que declare `u32::MAX`, se rechazan
  en la puerta de entrada de la cabecera.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — los nombres de módulo son
  rutas con puntos; 16 KB albergan aproximadamente 1000 segmentos.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — rechaza conteos inverosímiles de
  dependencias por módulo.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — se rechaza el bytecode de un solo módulo
  por encima de 1 GB.

Cada error de rechazo nombra el campo infractor para un triaje inmediato.

#### Límites de amplificación de memoria en tablas de módulo {#module-table-memory-amplification-bounds}

El deserializador por módulo aplica la misma clase de defensa una
capa más abajo (`crates/verum_vbc/src/deserialize.rs`): la cabecera de un módulo
declara cuatro campos `*_count` — `type_table_count`,
`function_table_count`, `constant_pool_count` y
`specialization_table_count` — cada uno limitado a **`1 048 576`**
(`MAX_*_ENTRIES = 1 << 20`) antes de asignar cualquier búfer de tabla.
Las infracciones devuelven un error tipado `TableTooLarge { field, count, max }`.

#### Límites de amplificación de memoria por descriptor {#descriptor-level-memory-amplification-bounds}

Cada descriptor de tipo, función y especialización lleva
conteos codificados con varint que se acotan antes de asignar cualquier colección
por descriptor:

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — coincide con el
  tope de recursión del front-end.
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

Los conteos anidados por parámetro, por variante y por referencia de tipo llevan
límites más estrictos:

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — restricciones de protocolo
  en un parámetro de tipo (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — campos de estructura por
  variante (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — aridad de instanciación
  genérica (`MyType<Int, Text, …>`).
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — número de parámetros de la
  signatura de un tipo de función.
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — lista de contextos de un tipo
  de función (`using [Logger, Database, …]`).

#### Límites de sección de bytecode {#bytecode-section-bounds}

Las secciones de bytecode comprimidas limitan `uncompressed_size` antes de
la asignación para descompresión:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — rechaza cabeceras con
  longitudes infladas antes de reservar búferes de descompresión.

Las secciones de bytecode de tamaño cero se rechazan en la entrada y la aritmética
de desplazamientos de sección utiliza suma comprobada en todo momento.

### Superficie de implementación (Rust) {#implementation-surface-rust}

La frontera de confianza se expone en el crate `verum_vbc` como pares
permisivo/validado (`deserialize_module` / `deserialize_module_validated` e
`Interpreter::try_new` / `try_new_validated`), mientras que
`VbcArchive::load_module` llama incondicionalmente a
`deserialize_archive_member_validated`. El fallo de validación aparece como
`InterpreterError::ValidationFailed { module_name, reason }`, donde
`reason` contiene la lista de defectos renderizada.

### Validación en tiempo de generación de código {#codegen-time-validation}

Más allá de la validación en tiempo de carga, la canalización de generación de código ejecuta el mismo
validador estructural sobre cada módulo recién construido antes de
devolverlo al llamador. El control es `CodegenConfig.validate`,
que por defecto vale `true` para que las compilaciones de producción siempre cuenten con la red de seguridad:

| Campo | Valor por defecto | Qué hace |
|-------|-------------------|----------|
| `validate` | `true` | Después de que `build_module()` construye el `VbcModule` final a partir del estado acumulado de generación de código, `finalize_module` llama a `validate::validate_module(&module)` (modo estricto). Los fallos del validador aparecen como `CodegenError::internal` con el nombre del módulo y el diagnóstico subyacente incrustados en el mensaje. |

Desactívelo mediante `config.validate = false` únicamente cuando el llamador ya haya
validado aguas arriba (por ejemplo, una recompilación incremental
que reutiliza un módulo validado previamente). El validador se ejecuta en
`O(module-size)`.

## Intérprete {#interpreter}

El intérprete de bytecode (`verum_vbc::interpreter`) despacha mediante una
tabla dividida en **89 archivos de manejadores** bajo
`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` (75
archivos de nivel superior incluido `mod.rs`, más 14 anidados en
`arith_extended/`, `extended/`, `memory_collections/`, `scalar_leaf/`
y `scalar_run/`), agrupados por familia:

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / comprobaciones de nivel y
  `CbgrExtended` (`0x78`).
- `cubical.rs` — suboperaciones `0xDE` (borradas en la generación de código AOT; ejecutadas
  directamente en el intérprete / REPL).
- `time_extended.rs`, `sys_extended.rs`, `mach_extended.rs`,
  `sync_extended.rs` — subcódigos `0xF0–0xF3` de temporización, SO/tiempo de ejecución, Mach VM y
  sincronización.
- `tensor_extended.rs` — subcódigos tensoriales unificados `0xFC`
  (`TensorSubOpcode` y `TensorExtSubOpcode`).
- `ml_extended.rs` — subcódigos de ML `0xFD`.
- `gpu.rs` — despacho de GPU `0xF8–0xFB` (ejecutado mediante un simulador de CPU
  en el intérprete).
- `method_dispatch.rs` + `object_dispatch.rs` — resolución de métodos de protocolo
  y de objeto.
- `async_nursery.rs` + `async_runtime.rs` — concurrencia estructurada `0xA0–0xAF`.
- `context.rs` + `ctx_runtime.rs` — pila de capacidades y contextos `0xB0–0xB7`.
- `meta.rs` — reflexión y citado en tiempo de compilación `0xB8–0xBB`.
- Los restantes manejadores por familia cubren aritmética entera/flotante/genérica,
  operaciones bit a bit, comparaciones, flujo de control, llamadas, copia/retención
  tipada, colecciones (`list_storage.rs`, `deque_storage.rs`,
  `text_storage.rs`), iteradores, generadores, excepciones, puentes de tiempo de ejecución para archivos/red/procesos/stdio/entorno/rutas
  y SIMD.

El estado de ejecución reside en `interpreter::state` — un archivo de registros, una
pila de llamadas, el montículo CBGR y la pila de contextos.

## Reducción AOT {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` recorre VBC y emite LLVM IR equivalente. La reducción de CBGR consciente del nivel mapea `verum_vbc::types::CbgrTier`
(`Tier0` / `Tier1` / `Tier2`) a `RefTier` (`Tier0` / `Tier1` / `Tier2`)
según el código de operación de la referencia (`Ref` frente a `RefChecked` frente a `RefUnsafe`).
Los códigos de operación cúbicos se reducen a la identidad / paso directo (borrado de pruebas).

Las vinculaciones de llamadas de arreglo conservan el acceso genérico a elementos hasta que se
establece el almacenamiento físico. La reducción a LLVM deriva ese almacenamiento del
productor ejecutable seleccionado, no de la forma declarada del arreglo ni de la
bandera de cuerpo fuente. Su análisis acotado distingue resultados de lista y empaquetados
y rechaza casos no admitidos de parámetros o flujo de control; véase
[almacenamiento de resultados de llamadas de arreglo](/es/docs/architecture/codegen#storage-of-array-call-results).

## Reducción para GPU {#gpu-lowering}

Las funciones `@device(gpu)` se enrutan a través de `verum_codegen::mlir` en lugar
de LLVM — las operaciones `TensorExtended` (`0xFC`) tales como
`BatchMatmul`, `Conv` y `FlashAttention` se reducen a través de
`verum.tensor` → `linalg` → dialecto `gpu` → PTX / HSACO / SPIR-V /
Metal. Véase **[generación de código → backend MLIR](/es/docs/architecture/codegen#mlir-backend)**.

## Código portador de pruebas {#proof-carrying-code}

Cuando se establece `@verify(certified)`, VBC incluye certificados de prueba:

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

Los consumidores aguas abajo pueden confiar en el certificado y omitir la verificación,
volver a comprobar la prueba sin conexión mediante `verum_proof`, o reverificarla con una
nueva ejecución del resolvedor.

## Inspección {#inspection}

Genere un volcado legible de VBC como parte de una compilación:

```bash
verum build --emit-vbc
```

El volcado se escribe junto al archivo de entrada como `<input>.vbc.txt`
(`input.with_extension("vbc.txt")`). Para obtener un desglose por fases,
añada `--timings`.

## Véase también {#see-also}

- **[Canalización de compilación](/es/docs/architecture/compilation-pipeline)**
  — VBC se emite en la Fase 5.
- **[Generación de código](/es/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — interpretación de Nivel 0
  frente a AOT de Nivel 1.
- **[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — los códigos de operación 0x70–0x77 (y las referencias tipadas 0x7A–0x7D) en detalle.
