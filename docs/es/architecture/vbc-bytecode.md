---
sidebar_position: 3
title: Bytecode VBC
description: "Documentación de Verum: Bytecode VBC."
locale: "es"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "8813b61fba8d7d01"
slug: "/es/docs/architecture/vbc-bytecode"
---

# VBC — Verum Bytecode {#vbc-verum-bytecode}

VBC (Verum Bytecode) es la representación intermedia unificada de Verum. Todo programa
desciende a VBC; a partir de ahí, el intérprete lo ejecuta directamente (Nivel 0)
o el backend AOT lo reduce a LLVM IR (Nivel 1). El mismo formato de módulo
también transporta núcleos de GPU reducidos mediante MLIR a PTX / HSACO /
SPIR-V / Metal.

## Objetivos de diseño {#design-goals}

1. **IR única** — VBC es tanto el bytecode como el objetivo de reducción;
   no hay un MIR separado en la canalización principal.
2. **Tipada** — cada valor y registro tiene un tipo que el verificador puede
   comprobar.
3. **Consciente de CBGR** — las comprobaciones de generación / época / capacidad son
   opcodes explícitos (`Ref`, `Deref`, `ChkRef`, `RefChecked`,
   `RefUnsafe`, `DropRef`), de modo que las decisiones de nivel sobreviven hasta
   el backend.
4. **Consciente de lo cúbico** — los tipos de camino y los transportes tienen opcodes que
   la generación de código borra convirtiéndolos en identidad en compilaciones de lanzamiento.
5. **Portable** — serializable para su distribución (los archivos compilados `.vbca`
   transportan VBC + metadatos + certificados de prueba opcionales).

## Mapa de opcodes {#opcode-map}

El conjunto de instrucciones VBC comprende aproximadamente 350 opcodes primarios
más varias tablas de opcodes extendidos para aritmética, operaciones sobre
tensores, primitivas cúbicas y reducción de niveles CBGR.

| Rango          | Familia                      | Opcodes representativos |
|----------------|-----------------------------|------------------------|
| 0x00 – 0x0F    | Carga / movimiento / conversión | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | Aritmética entera          | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI` |
| 0x20 – 0x2F    | Aritmética flotante y extendida | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | Bit a bit + aritmética genérica | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | Comparación                 | `EqI`/`NeI`/`Lt`/`Le`/`Gt`/`Ge` (entero + flotante), `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | Flujo de control            | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | Objetos / colecciones       | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **Referencias CBGR**        | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | Extensiones de CBGR / texto | `CbgrExtended` (0x78), `TextExtended` (0x79) |
| 0x80 – 0x8F    | Despacho genérico           | `CallG`, `CallV`, `CallC`, `SizeOfG`, `AlignOfG`, `Instantiate`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf` |
| 0x90 – 0x9F    | Coincidencia de patrones y lógica | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not` |
| 0xA0 – 0xAF    | Asíncrono / concurrencia estructurada | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error` |
| 0xB0 – 0xBF    | Contexto / capacidad / meta | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | Iteración / texto / conjunto | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | Excepciones / contratos / cúbico / canales | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | Llamadas al sistema / atómicos / autodiff | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xFF    | Tensor / GPU / ML           | `TensorNew`, `TensorBinop`, `TensorUnop`, `TensorMatmul`, `TensorReduce`, `TensorReshape`, `TensorTranspose`, `TensorSlice`, `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD), `TensorFull` (0xFE), `TensorFromSlice` (0xFF) |

### Tablas de opcodes extendidos {#extended-opcode-tables}

Varios opcodes primarios actúan como prefijos hacia tablas de segundo byte:

- **`CubicalExtended` (0xDE)** — camino / intervalo / univalencia.
  `PathRefl`, `PathLambda`, `PathApp`, `PathSym`, `PathTrans`,
  `PathAp`, `Transport`, `Hcomp`, `IntervalMeet`, `IntervalJoin`,
  `IntervalRev`, `Ua`, `UaInv`, `EquivFwd`, `EquivBwd`.
- **`SimdExtended` (0x2A)** — 67 operaciones SIMD que incluyen `VecSplat`,
  `VecLoad`, `VecAdd`, `VecFma`, `VecShuffle`, `VecReduce`, gather /
  scatter. El recuento de variantes queda fijado por la prueba de deriva
  `simd_meta_count_pinned_at_sixty_seven` sobre `SimdSubOpcode::ALL`.
- **`TensorExtended` (0xFC)** — atención, softmax, layernorm,
  batchnorm, einsum, conv y el intrínseco flash-attention.
- **`GpuExtended` (0xF8)** — lanzamiento de núcleos, sincronización, memcpy, gestión de
  flujos y asignación en dispositivo.
- **`MathExtended` (0x29)**, **`LogExtended` (0xBE)**,
  **`FfiExtended` (0xBC)**, **`MemExtended` (0xBF)**, **`ArithExtended`
  (0xBD)**, **`CharExtended` (0x2B)**, **`TextExtended` (0x79)**,
  **`CmpExtended` (0x4F)**, **`MlExtended` (0xFD)** — extensiones por
  familia.
- **`Extended` (0x1F)** — byte de extensión de propósito general para
  instrucciones de primera clase que no encajan en ningún espacio de nombres de familia.
  Formato de transmisión `[0x1F] [sub_op:u8] [operands...]`. El sub-opcode `0x00`
  está reservado como ancla de compatibilidad futura; los codificadores no deben emitirlo,
  y los decodificadores lo aceptan como una operación nula para que futuras extensiones
  aterricen limpiamente sin romper intérpretes más antiguos. Extraído de una
  ranura de opcode previamente reservada durante una auditoría del espacio de opcodes.

#### Prefijo de longitud de operandos extendidos {#extended-operand-length-prefix}

Las familias con prefijo de longitud incluyen operaciones aritméticas, FFI, memoria, CBGR, tensores y GPU. Su disposición en transmisión es

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

El conteo de bytes permite a un decodificador estructural localizar la instrucción siguiente incluso cuando solo necesita copiar la carga útil. El opcode de propósito general `Extended` utiliza un formato distinto. Su sub-opcode determina directamente los operandos.

En tiempo de ejecución, cada operando de registro, entero y coma flotante debe caber dentro de la función actual. Un operando truncado provoca `InvalidBytecode` en su contador de programa inicial, incluso cuando otra función sigue inmediatamente en el módulo.

### Opcodes de slices (`CbgrExtended` 0x00–0x0A) {#slice-opcodes-cbgrextended-0x00-0x0a}

Los slices en VBC son valores `FatRef` que llevan metadatos `(ptr, len, elem_size)`
en el campo reservado (`0 = Value NaN-boxed`, `1/2/4/8 =
paso entero sin procesar`). Los sub-opcodes correspondientes:

| Sub-op             | Código | Formato                                  | Notas |
|--------------------|-------|------------------------------------------|-------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | Subreferencia desde un array/lista; infiere el paso desde el ObjectHeader fuente. |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | Referencia interior de registro. |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | Referencia a elemento de array. |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | Puntero ancho de objeto de rasgo. |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | Extrae el puntero sin procesar. |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | Lee `metadata` del FatRef. |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | Consciente del paso (respeta `reserved`). |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | Igual, sin comprobación de límites. |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | Subslice consciente del paso. |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | Dos FatRefs `[0..mid)` / `[mid..len)`. |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | Construye un FatRef a partir del puntero sin procesar con el paso de elemento especificado (1, 2, 4 u 8 bytes). |

`TextSubOpcode::AsBytes` (`0x34`, bajo `TextExtended` 0x79) es el
objetivo de despacho para `text.as_bytes()`, independientemente de si el
valor es una cadena pequeña NaN-boxed o un Text asignado en el montículo.
Materializa un FatRef de slice de bytes con `elem_size=1`, copiando los seis
bytes en línea de una cadena pequeña en un búfer nuevo del montículo para que la
referencia devuelta tenga una dirección estable.

Sumando las tablas primarias + extendidas: 250 opcodes primarios más 863 sub-opcodes repartidos en 20 tablas extendidas — **1113 en total**, contados a partir de `pub enum Opcode` y las veinte enumeraciones `*SubOpcode` en `crates/verum_vbc/src/instruction.rs`.

Las tablas más grandes son `Tensor` (149), `Gpu` (97), `Math` (84), la
tabla general `Extended` (71), `Simd` (67), `Arith` (63), `Ml` (62) y
`Cbgr` (60).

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

El bytecode de módulo admite compresión LZ4 y Zstd. La carga construye
tablas y bytecode decodificados; el formato no promete deserialización de copia cero.

### Compatibilidad de archivos y visibilidad de campos {#archive-compatibility-and-field-visibility}

El formato actual de módulo VBC es **2.64**. Desde 2.25, los descriptores de campo pueden
transportar la visibilidad declarada completa, incluidas restricciones al ámbito de un cog o de un módulo.
Este es el formato interno del módulo; el contenedor externo de archivo `.vbca` tiene
su propia versión, **1.0**.

El desplazamiento de cadena cero identifica siempre la cadena vacía. Los nombres no vacíos tienen
desplazamientos distintos; la cabecera del módulo identifica su nombre mediante
`module_name_offset`. Las entradas de cadena tienen desplazamientos de bytes únicos y contiguos.
La carga rechaza tablas a las que les falte la entrada de cadena vacía, con cadenas duplicadas
o con desplazamientos inconsistentes, en lugar de adivinar qué declaración pretendía
nombrar un desplazamiento. Recompile los archivos afectados desde el código fuente con la
cadena de herramientas actual; cambiar la versión de la cabecera no repara identidades ambiguas.

Los módulos anteriores a VBC 2.25 se decodifican sin esta política de declaración. Una
política ausente permanece desconocida: el indicador antiguo de visibilidad gruesa no puede
reconstruirla. Superar una comprobación de compatibilidad de formato, por tanto, no
establece la política de acceso a campos que necesita el compilador.

Si el compilador informa de visibilidad archivada o de declaración desconocida y
pide recompilar el cog declarante, recompile ese cog desde el código fuente con la
cadena de herramientas actual mediante [`verum cog precompile`](/es/docs/reference/cli-commands#verum-cog-precompile).
Recompilar preserva las políticas de las declaraciones fuente en el nuevo archivo;
cambiar la cabecera de versión de un archivo no aporta los metadatos faltantes.

### Declaraciones invocables y entornos {#callable-declarations-and-environments}

Los metadatos fuente distinguen el requisito invocable `F: fn(A) -> B`
de la ecuación exacta de tipos `where F = fn(A) -> B`. Un requisito invocable
comprueba si un argumento satisface el contrato de llamada declarado; no
sustituye la identidad de ese argumento por la signatura. VBC 2.64 preserva esta
distinción en las declaraciones retenidas de función, tipo e implementación. Los portadores
anteriores que no pueden establecer la distinción son rechazados; las declaraciones no
relacionadas y sin ambigüedad no requieren esa representación fuente más reciente.
Las cachés de metadatos del compilador utilizan el esquema 11 y deben regenerarse cuando su
esquema no coincida con el compilador consumidor.

La creación de clausuras transporta sus tipos de captura declarados, argumentos de tipo léxicos
y un contrato explícito de propiedad del entorno. VBC 2.63 añade ese contrato de
propiedad a la instrucción de creación atestiguada. Una signatura de función por sí sola
no establece quién posee sus capturas. El intérprete copia las capturas inmutables
mediante la transacción compartida de copia tipada y retiene el entorno resultante
entre copias invocables; el último propietario destruye sus capturas.
Una evidencia faltante, inconsistente o no soportada constituye un rechazo. Véase
[clausuras](/es/docs/language/functions#closures) para los límites nativos y de captura
mutable.

### Tipos función polimórficos con alcance {#scoped-polymorphic-function-types}

Los parámetros de tipo de rango 2 tienen alcance léxico explícito. Bajo un ligador que introduce
`N` parámetros, los ID por debajo de `N` se refieren a parámetros locales; el ID `N + k` se refiere al
parámetro `k` del ámbito envolvente. Los ligadores anidados aplican la misma regla.
La sustitución preserva los parámetros cuantificados localmente y desplaza los parámetros libres
al cruzar un ligador, de modo que un tipo externo no puede capturar a uno local.

VBC 2.35 usa la etiqueta de tipo `0x0C` para esta representación tanto en signaturas de módulo
como en operandos de instrucción. Las etiquetas anteriores de rango 2, `0x09` en tablas de módulo y
`0x08` en instrucciones, se rechazan porque no distinguían estos
alcances. Cambiar una cabecera no repara la distinción faltante: recompile el
cog y los artefactos de la biblioteca estándar desde el código fuente con el compilador correspondiente.
Otras codificaciones heredadas de tipos soportadas conservan su significado.

Los portadores de tipos en JSON usan `ScopedRank2Function`; el antiguo nombre `Rank2Function` se
rechaza. Las codificaciones binarias serde sin versión no distinguen ambos significados
y se rechazan para tipos de rango 2. Las herramientas binarias deben usar el códec VBC con versión.
Los sellos de signatura de uso en fuente también usan esa codificación canónica de tipos y un nuevo
dominio de hash; un sello anterior no puede autorizar una semántica de alcance modificada.

### Presencia del cuerpo fuente {#source-body-presence}

Los descriptores de función de VBC 2.24 usan el bit de bandera 3 para registrar si la declaración
fuente tiene un cuerpo. Un bloque vacío cuenta como cuerpo; una declaración adelantada
no. Los descriptores sintéticos y los módulos de versiones de formato anteriores
no establecen este hecho. Los lectores no lo infieren a partir de bytecode no vacío:
una declaración adelantada puede contener una instrucción de retorno generada.

La carga de archivos preserva esta información para la selección de métodos numéricos.
Identifica un cuerpo fuente declarado, sin establecer su almacenamiento de retorno,
comportamiento de propiedad ni corrección. Véase [despacho de métodos numéricos](/es/docs/stdlib/base#method-dispatch-surface).

## Límite de confianza al cargar módulos {#module-load-trust-boundary}

Cargar un módulo `.vbc` cruza un límite de confianza: los bytes podrían
provenir del propio compilador de este proceso (confiable) o del disco, de la
red o de un archivo de cog compartido (no confiable). El entorno de ejecución expone
**dos niveles de carga** para que cada punto de llamada declare su suposición de confianza
explícitamente.

### Carga permisiva (fuente confiable) {#lenient-load-trusted-source}

El nivel permisivo realiza la decodificación estructural + la comprobación de la bandera
«¿interpretable?» de V-LLSI, nada más. Úselo cuando el
bytecode provenga del compilador que se está ejecutando ahora mismo —por
ejemplo, después de que `verum run` compile un programa en proceso y entregue
el bytecode recién emitido directamente al intérprete. Ejecutar
el validador sobre bytecode cuya procedencia ya es confiable sería
simplemente trabajo desperdiciado.

### Carga validada (fuente no confiable) {#validated-load-untrusted-source}

El nivel validado ejecuta cuatro pasadas antes de que el módulo pueda
ejecutarse:

1. **Decodificación estructural** — igual que el nivel permisivo.
2. **Verificación de hash de contenido.** La cabecera lleva una huella blake3
   sobre los bytes posteriores a la cabecera. En el momento de carga, el
   entorno de ejecución recalcula la huella y rechaza cualquier discordancia.
   Esto detecta manipulación de un solo bit en el artefacto en disco:
   alguien editó un archivo `.vbc` en sitio y olvidó volver a estampar
   el hash. La comprobación se ejecuta **antes de la descompresión**, ya que el
   hash cubre los bytes sin procesar en transmisión. Para un módulo comprimido
   esa es la carga útil comprimida, exactamente lo que calculó el serializador,
   así que la manipulación se detecta sin pagar primero el coste de
   descompresión.
3. **Verificación de hash de dependencias.** Una huella independiente
   del grafo de dependencias de distribución de cogs (un blake3 sobre los
   hashes de dependencias concatenados). Permite que una caché de compilación,
   un comprobador de reproducibilidad o un resolvedor de cogs compare los árboles de dependencias
   de dos módulos en `O(8)` sin recorrer la tabla completa de dependencias.
4. **Validación de bytecode por instrucción.** Recorre el bytecode de cada
   función y rechaza:
   - Referencias a funciones fuera de rango en `Call` / `TailCall` /
     `CallG` / `NewClosure`.
   - **Discordancias de aridad en llamadas** — el conteo de argumentos de cada punto
     de llamada debe coincidir con el conteo de parámetros declarado del destino.
   - Referencias a registros más allá del tamaño declarado del archivo de registros
     de la función.
   - Desplazamientos de salto (`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`) que caen fuera de la región de bytecode de la
     función, O que aterrizan en mitad de una instrucción dentro del flujo de
     operandos de otra instrucción.
   - Referencias fuera de rango al grupo de constantes, tabla de cadenas o tabla
     de tipos.
   - Fallos del decodificador a mitad del flujo (un conteo de bytes de bytecode de la
     función demasiado pequeño para la secuencia de instrucciones codificada).

Cuando el validador encuentra múltiples defectos, el diagnóstico se
presenta como una lista numerada —detalle forense completo en lugar de un
resumen con solo el recuento.

Use el nivel validado siempre que el bytecode provenga de cualquier lugar distinto
del compilador en este proceso: archivos cargados desde disco,
módulos descargados de un registro de cogs, archivos pasados por línea de
comandos, bytecode cargado por red o módulos compartidos por IPC. El coste es
`O(N)` en bytes totales (hash) + `O(M)` en número de instrucciones, pagado
una sola vez al cargar. La ejecución comprueba cada operando frente a la función activa.

### Por qué importa la arquitectura {#why-the-architecture-matters}

El mismo antipatrón arquitectónico vivía en tres lugares: el
validador de bytecode, el hash de contenido y el hash de dependencias.
Cada uno era una defensa crítica de seguridad implementada como un campo
público o función con **cero invocadores en producción**: inerte hasta que la
conexión en tiempo de carga actuó sobre ella. La lección: un campo público que transporta
un valor crítico de seguridad sin ninguna ruta de código que ACTÚE sobre el valor
es un TODO independientemente de cómo se nombre o documente el campo.

### Defensas en la capa de codificación {#encoding-layer-defenses}

La carga validada en cuatro pasadas anterior opera sobre bytes ya
decodificados. Dos defensas adicionales viven una capa más abajo, en el propio
decodificador de bytes:

#### Enteros de longitud variable de ancho completo {#full-width-variable-length-integers}

Un entero VBC sin signo usa hasta diez bytes. Cada uno de los primeros nueve aporta siete bits de carga útil. Si hay un décimo byte, sus únicos valores legales son `0x00` y `0x01`. Una carga útil mayor superaría los 64 bits, y un bit de continuación requeriría un undécimo byte. Nueve bytes `0xff` seguidos de `0x01` codifican `u64::MAX`. Los mismos bytes codifican `i64::MIN` cuando la instrucción requiere un entero con signo ZigZag.

El archivo y el intérprete hacen cumplir esta regla de anchura. Los valores cortos aún pueden tener codificaciones más largas. Por ejemplo, tanto `00` como `80 00` se decodifican a cero. Los sistemas que necesiten una representación de bytes única deben usar la forma más corta del codificador.

#### Guardas contra asignaciones de tamaño hostil {#hostile-size-allocation-guards}

Varios manejadores de despacho del intérprete VBC (`CbgrAlloc` en
`ffi_extended.rs`; `GpuAlloc`, `MallocManaged`, `GpuMemAlloc`,
`Free` en `gpu.rs`) construyen un `Layout` de asignación a partir de tamaños de operando
transportados en el bytecode. Un bytecode adversario puede solicitar
tamaños cercanos a `isize::MAX`; `Layout::from_size_align` devuelve
correctamente un error para tales tamaños, pero el código circundante solía:

- **Entrar en pánico** en el intérprete mediante `.unwrap()` en un respaldo encadenado
  (superficie de DoS), o
- **Degradar silenciosamente** a un diseño de 1 byte `Layout::new::<u8>()`
  mientras el invocador seguía creyendo que había obtenido `size` bytes: un
  desbordamiento de montículo esperando a ocurrir en la primera escritura más allá del byte 0, y
  en la ruta de desasignación un `dealloc(ptr, 1-byte-layout)` para una
  asignación de `N` bytes = comportamiento indefinido de `std::alloc`.

La solución fundamental:

- **Las rutas de asignación** devuelven un puntero nulo en caso de fallo de diseño
  (el contrato estándar de fallo de malloc; se dispara la rama `Err(e) => ...`
  del invocador).
- **La ruta de desasignación** *filtra (deja sin liberar)* el búfer en caso de fallo de diseño
  en lugar de llamar a `dealloc` con un diseño incorrecto. El
  invariante arquitectónico (`allocated_buffers` solo contiene
  tamaños que construyeron con éxito un diseño de asignación) hace que la
  rama de fallo sea inalcanzable en la práctica; filtrar es el respaldo seguro por
  defecto para el caso imposible.

La lección de la clase de error: en un manejador de límite de confianza, `unwrap_or(default)`
es *especialmente* peligroso cuando el valor por defecto es funcionalmente menor
que el recurso solicitado: miente a los invocadores sobre el
recurso y produce un modo de fallo peor que el caso de error real.

#### Límites de amplificación de memoria en archivos {#archive-memory-amplification-bounds}

Un archivo `.vbca` compilado en disco es un directorio de entradas de módulos; la
cabecera transporta `module_count`, y cada entrada del índice declara
`name_len`, `dep_count` y `data_size`. Sin límites, estos
tamaños controlados por el atacante convierten una cabecera hostil de 32 bytes en una
solicitud de asignación de terabytes: una denegación de servicio por amplificación de memoria
que derriba el cargador antes siquiera de leer el contenido real del archivo.

[`verum cog precompile`](/es/docs/reference/cli-commands#verum-cog-precompile)
produce archivos `.vbca` compilados.
[`verum package publish`](/es/docs/tooling/cog-packages#source-archive) envía
tarballs de código fuente comprimidos usando un formato de publicación distinto.

El deserializador hace cumplir límites superiores arquitectónicos **antes
de cualquier asignación**:

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — los archivos que superen este
  conteo de módulos, incluida una cabecera que declare `u32::MAX`, se rechazan
  en la compuerta de la cabecera.
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — los nombres de módulo son
  rutas separadas por puntos; 16 KB equivalen aproximadamente a 1 000 segmentos.
- **`MAX_DEPS_PER_MODULE     = 4 096`** — que un único módulo
  dependa de más de 4 K otros es inverosímil.
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — un bytecode de un solo módulo
  por encima de 1 GB es estructuralmente sospechoso y se rechaza.

Cada mensaje de error de rechazo nombra el campo infractor para que el triaje
sea inmediato.

#### Límites de amplificación de memoria en tablas de módulo {#module-table-memory-amplification-bounds}

El deserializador por módulo incorpora la misma clase de defensa
una capa más abajo: una cabecera de módulo hostil (cargada directamente, no
a través de un archivo) declara cuatro campos `*_count` —
`type_table_count`, `function_table_count`, `constant_pool_count`,
`specialization_table_count` — cada uno un `u32` usado para dirigir una
asignación `Vec::with_capacity(count as usize)` **antes** de que el
deserializador lea una sola entrada.

Una cabecera de módulo hostil de 64 bytes podría solicitar entre 500 GB y 2 TB entre
las cuatro tablas. El deserializador impone `MAX_*_ENTRIES =
1 048 576` por tabla, rechazado antes de cualquier asignación. Los módulos del mundo real
contienen a lo sumo unos pocos miles de entradas en cualquiera de estas
tablas; 1 M está cómodamente por encima de cualquier módulo verosímil mientras
permanece muy por debajo del precipicio de desbordamiento.

Un error tipado `TableTooLarge { field, count, max }` nombra el
campo infractor para el triaje.

#### Límites de amplificación de memoria a nivel de descriptor {#descriptor-level-memory-amplification-bounds}

Una capa más abajo: cada descriptor de tipo / función / especialización
lleva conteos codificados como varint (`type_params_count`,
`fields_count`, `variants_count`, `protocols_count`,
`methods_count`, …) que dirigen asignaciones por descriptor.
Un varint puede codificar `u64::MAX`, que se convierte a `usize::MAX` en
plataformas de 64 bits: `with_capacity(usize::MAX)` aborta el
proceso en la mayoría de los asignadores de Rust.

Límites arquitectónicos estrictos (según la superficie de descriptores del mundo real
observada en la stdlib integrada):

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR   = 64`** — coincide con el
  tope de recursión `ast_to_type` que ya filtra el front-end,
  de modo que todo tipo aceptado por el front-end siempre cabrá.
- **`MAX_FIELDS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR      = 4 096`**
- **`MAX_PROTOCOLS_PER_DESCRIPTOR     = 256`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL    = 4 096`**

La misma recursión desciende a los conteos por parámetro de tipo / por variante /
por referencia de tipo, cada uno con un límite más estricto:

- **`MAX_BOUNDS_PER_TYPE_PARAM      = 64`** — restricciones de protocolo
  sobre un parámetro de tipo (`fn f<T: P + Q>`).
- **`MAX_FIELDS_PER_VARIANT         = 1 024`** — campos de registro por
  variante (`Some { a, b, c }`).
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — aridad de
  instanciación genérica (`List<Int, String, …>`).
- **`MAX_FN_TYPE_REF_PARAMS         = 256`** — conteo de parámetros de
  signatura de tipo función.
- **`MAX_FN_TYPE_REF_CONTEXTS       = 32`** — lista de contextos de
  tipo función (`using [Logger, Database, …]`).

Junto con los límites del descriptor externo, estos cierran toda
asignación `Vec` / `SmallVec` dirigida por varint en el deserializador
de VBC.

#### Límites de la sección de bytecode {#bytecode-section-bounds}

Las ramas comprimidas de la sección de bytecode leen
`uncompressed_size: u32` de la cabecera en transmisión y lo pasan al
descompresor, que asigna esa cantidad de bytes con `Vec::with_capacity`
antes de leer ninguna entrada comprimida. Una sección hostil
que declarara `u32::MAX` desencadenaba ~4 GB de asignación. Límite:

- **`MAX_DECOMPRESSED_BYTECODE_BYTES  = 1 GB`** — los módulos reales de Verum
  son de kilobytes; la stdlib integrada (todos los `core/*.vr`
  compilados) suma ~14 MB.

Una corrección de fiabilidad aparte eliminó un subdesbordamiento aritmético
(`section_size as usize - 1`) que con una entrada `section_size == 0`
daba la vuelta a `usize::MAX` y provocaba un intento de slice de múltiples EB.
El lector de bytecode ahora rechaza secciones de tamaño cero en la
entrada y usa `checked_add` en todo el recorrido.

### Superficie de implementación (Rust) {#implementation-surface-rust}

Para desarrolladores del compilador / entorno de ejecución: el límite de confianza se expone como
dos familias paralelas de constructores en el crate `verum_vbc`
(permisivo → validado): `deserialize_module` / `deserialize_module_validated`,
`VbcArchive::load_module` / `load_module_validated` e
`Interpreter::try_new` / `try_new_validated`. El fallo de validación
aflora como `InterpreterError::ValidationFailed { module_name,
reason }`; `reason` contiene la lista renderizada de defectos.

### Validación en tiempo de generación de código {#codegen-time-validation}

Más allá de la validación en tiempo de carga, la canalización de generación de código ejecuta el mismo
validador estructural sobre cada módulo recién construido antes de
devolverlo al invocador. La compuerta es `CodegenConfig.validate`,
que por defecto es `true` para que las compilaciones de producción siempre cuenten con esta red de seguridad:

| Campo | Por defecto | Qué hace |
|-------|---------|--------------|
| `validate` | `true` | Después de que `build_module()` construye el `VbcModule` final a partir del estado acumulado de generación de código, `finalize_module` llama a `validate::validate_module(&module)` (modo estricto). Los fallos del validador afloran como `CodegenError::internal` con el nombre del módulo y el diagnóstico subyacente incrustados en el mensaje. La comprobación es la contraparte en generación de código a las defensas en tiempo de carga del deserializador: cuando la generación de código tiene un error, el fallo aflora aquí en el punto de llamada de generación de código en lugar de como un pánico del intérprete / error del serializador varias capas más tarde. |

Desactive mediante `config.validate = false` únicamente cuando el invocador ya
haya validado aguas arriba (p. ej., una recompilación incremental en ruta crítica
que reutiliza un estado validado previamente). El validador se ejecuta en
`O(module-size)` y se mantiene holgadamente dentro del presupuesto de generación de código para módulos
típicos.

## Intérprete {#interpreter}

El intérprete de bytecode (`verum_vbc::interpreter`) despacha a través de una
tabla dividida en **37 archivos de manejadores** en
`interpreter/dispatch_table/handlers/`, agrupados por familia:

- `cbgr.rs` + `cbgr_helpers.rs` — Ref / Deref / comprobaciones de nivel.
- `cubical.rs` — sub-opcodes 0xDE (borrados en la generación de código AOT; implementados para
  REPL / intérprete).
- `tensor.rs` + `tensor_extended.rs` — opcodes de tensor (0xF0–0xF7,
  0xFC, 0xFE, 0xFF).
- `method_dispatch.rs` — resolución de métodos de protocolo.
- `async_nursery.rs` — concurrencia estructurada 0xA0–0xAF.
- `context.rs` — pila de capacidades / contextos 0xB0–0xB7.
- `meta.rs` — reflexión / citado 0xB8–0xBB.
- `gpu.rs` — despacho de GPU 0xF8–0xFB (en el intérprete, estos van a
  un simulador en CPU).
- …y 29 manejadores adicionales por familia para aritmética, flujo de control,
  colecciones, cadenas, iteradores, autodiff, excepciones, etc.

El estado de ejecución reside en `interpreter::state`: un archivo de registros, una
pila, el montículo CBGR y la pila de contextos.

## Reducción AOT {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` recorre VBC y emite LLVM IR
equivalente. La reducción CBGR consciente del nivel selecciona entre
estrategias `CbgrValidated`, `DirectLoad` y `UncheckedLoad` según
el opcode de la referencia (`Ref` frente a `RefChecked` frente a `RefUnsafe`).
Los opcodes cúbicos se reducen a identidad / paso directo (borrado de pruebas).

Los enlaces de llamadas sobre arrays conservan el acceso genérico a elementos hasta que se
establece el almacenamiento físico. La reducción a LLVM deriva ese almacenamiento del productor
ejecutable seleccionado, no de la forma declarada del array ni de la bandera de cuerpo fuente. Su
análisis acotado distingue resultados de lista y empaquetados y rechaza casos de
parámetros o flujo de control no soportados; véase
[almacenamiento de resultados de llamadas sobre arrays](/es/docs/architecture/codegen#storage-of-array-call-results).

## Reducción a GPU {#gpu-lowering}

Las funciones `@device(GPU)` se enrutan a través de `verum_codegen::mlir` en lugar
de LLVM — `TensorMatmul`, `TensorExtended::Attention`, etc. se reducen al
dialecto `verum.tensor` → `linalg` → `gpu` → PTX / HSACO / SPIR-V /
Metal. Véase **[generación de código → backend MLIR](/es/docs/architecture/codegen#mlir-backend)**.

## Código portador de pruebas {#proof-carrying-code}

Cuando `@verify(certified)` está activo, VBC incluye certificados de prueba:

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

Los consumidores aguas abajo pueden confiar en el certificado y omitir la verificación,
volver a comprobar la prueba sin conexión o volver a verificarla con una nueva ejecución del solucionador.

## Inspección {#inspection}

Genere un volcado de VBC legible por humanos como parte de una compilación:

```bash
verum build --emit-vbc
```

El volcado queda en `target/{debug,release}/<name>.vbc.txt` junto con
los artefactos habituales. Para un desglose por fases, añada `--timings`.

## Véase también {#see-also}

- **[Canalización de compilación](/es/docs/architecture/compilation-pipeline)**
  — VBC se emite en la Fase 5.
- **[Generación de código](/es/docs/architecture/codegen)** — VBC → LLVM / MLIR.
- **[Niveles de ejecución](/es/docs/architecture/runtime-tiers)** — Nivel 0
  interpretación frente a Nivel 1 AOT.
- **[Funcionamiento interno de CBGR](/es/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — los opcodes 0x70–0x77 en detalle.
