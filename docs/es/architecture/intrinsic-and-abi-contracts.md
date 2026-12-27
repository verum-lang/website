---
sidebar_position: 20
title: Contratos de intrínsecos, copia de valores y ABI
description: Invariantes del compilador y del entorno de ejecución que rigen el despacho de intrínsecos VBC, referencias devueltas, copia de valores, búferes de bytes FFI, descenso multiobjetivo y recorrido de pila acotado.
locale: "es"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/es/docs/architecture/intrinsic-and-abi-contracts"
---

# Contratos de intrínsecos, copia de valores y ABI {#intrinsic-value-copy-abi-contracts}

Verum ejecuta cada programa a través de una única representación intermedia — [bytecode VBC](/es/docs/architecture/vbc-bytecode) — consumida tanto por el intérprete de Nivel 0 como por el backend AOT de LLVM de Nivel 1. Dado que ambos niveles deben observar una semántica idéntica sin capas intermedias ocultas en tiempo de ejecución, la frontera entre las declaraciones del lenguaje, los códigos de operación de VBC, la disposición de memoria y las ABI externas se rige por seis contratos arquitectónicos estrictos:

1. **Despacho de intrínsecos centrado en VBC** — un único registro posee la identidad de las primitivas; no existen capas intermedias en C/C++ escritas por el proyecto en ningún nivel.
2. **Ley de recorrido acotado y prohibición de crecimiento de pila** — las pasadas del compilador y del entorno de ejecución usan listas de trabajo explícitas y acotadas sobre pilas de hilos ordinarias del sistema operativo.
3. **Contrato de referencias devueltas (`&T`)** — los productores nativos seleccionados reales y los recibos en el punto de llamada determinan si un registro transporta una dirección o un valor precargado.
4. **Contrato de copia de valores** — `CloneTyped` copia el almacenamiento con propiedad según las declaraciones resueltas a través de siete fronteras sintácticas de copia.
5. **Contrato de búferes de bytes FFI** — los búferes empaquetados `[Byte; N]`, los cortes `FatRef<T>` con zancada reservada y las disposiciones `sockaddr` conscientes del objetivo cruzan la ABI de C limpiamente.
6. **Invariante de descenso multiobjetivo** — cada decisión de generación de código por plataforma lee la terna objetivo del módulo LLVM, nunca el sistema operativo o la arquitectura del anfitrión del compilador.

```mermaid
flowchart LR
    Src["Código fuente Verum (.vr)"] --> VBC["Bytecode VBC + TypeRef"]
    Reg["Registro de intrínsecos<br/>(verum_vbc::intrinsics)"] -. "identidad y aridad" .-> VBC
    VBC --> T0["Nivel 0: Intérprete VBC<br/>manejadores directos de opcodes"]
    VBC --> T1["Nivel 1: Descenso LLVM AOT<br/>target_triple.rs + recibos nativos"]
    T0 --> OS["ABI del SO documentada<br/>(llamadas al sistema / libSystem / Win32)"]
    T1 --> OS
```

---

## Inicio rápido {#quick-start}

Verifique lecturas de campos prestados y copias explícitas de valores a través de una frontera de registro en un fragmento ejecutable:

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. Contrato de despacho de intrínsecos centrado en VBC {#vbc-intrinsic-dispatch}

### Modelo mental {#mental-model}

Las primitivas del lenguaje y de la biblioteca estándar son **intrínsecos VBC**. El registro de intrínsecos (`crates/verum_vbc/src/intrinsics/`) posee la identidad canónica y la aridad de cada operación. El intérprete de Nivel 0 ejecuta la instrucción VBC directamente; el backend de Nivel 1 desciende la misma instrucción VBC a instrucciones de máquina del objetivo o a LLVM IR.

:::caution{title="Prohibición de capas intermedias en C/C++ escritas por el proyecto"}
Ningún nivel de ejecución puede implementar una primitiva de Verum llamando a código C o C++ escrito por el proyecto, compilando un adaptador en C a bitcode o a un archivo estático, ni sustituyéndolo por un atajo opaco en Rust del anfitrión. Los enlaces del compilador anfitrión a LLVM, LLD y TableGen, junto con las ABI del sistema operativo documentadas en la frontera de la plataforma (véase [Arquitectura sin libc](/es/docs/architecture/no-libc-architecture)), son distintos del descenso de operaciones de Verum.
:::

La biblioteca estándar declara los intrínsecos en dos formas válidas:

```verum
// Forma 1: Envoltorio con cuerpo usando la forma de llamada @intrinsic(...)
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Forma 2: Declaración sin cuerpo con un nombre de intrínseco canónico de LLVM
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### Autoridad de `@intrinsic` en el cuerpo frente a la tabla {#body-intrinsic-vs-table-authority}

Toda función pública de la biblioteca estándar cuyo cuerpo sea una única llamada `@intrinsic("...", args)` **no debe** estar pre-registrada además en `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`).

- La llamada `@intrinsic(...)` del cuerpo fuente es la única autoridad de despacho.
- La tabla de pre-registro se reserva exclusivamente para alias de métodos sin cuerpo (como los métodos de ejecución de `Duration`, `Instant`, `Stopwatch`, `PerfCounter` y `DeadlineTimer`) que carecen de un cuerpo paralelo en Verum.
- La identidad invocable proviene de `intrinsic_name`, mientras que la propiedad del código fuente ejecutable proviene de `has_source_body`. Las llamadas directas y las llamadas mediante valores de función de primera clase conservan idénticas comprobaciones de identidad, aridad y capacidades.
- Las implementaciones nativas se enlazan estrictamente mediante la identidad canónica del registro y la ABI verificada: un nombre de símbolo coincidente por sí solo no otorga ningún enlace de intrínseco, y las declaraciones de intrínsecos no admitidas fallan explícitamente en lugar de fabricar valores `Unit` por defecto.

### Requisito de alias canónico de LLVM {#llvm-canonical-alias-requirement}

Toda declaración sin cuerpo `@intrinsic("llvm.<name>.<width>")` en `core/` debe tener un alias coincidente en `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`. Sin esa correspondencia, el descenso de llamadas no puede interceptar la declaración y cae en una llamada vacía sin cuerpo que devuelve `Unit`.

| Atributo canónico de LLVM | Entrada canónica del registro |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Disciplina de aridad en el punto de llamada {#call-site-arity-discipline}

Cada punto de llamada `@intrinsic("...", args)` debe pasar un número de argumentos igual a `param_count` de la entrada del registro. Por ejemplo, las rotaciones de dos operandos (`rotl`, `rotr`) se despachan a `@intrinsic("rotate_left", x, n)` y `@intrinsic("rotate_right", x, n)`, mientras que los desplazamientos en embudo de tres operandos (`fshl`, `fshr`) pasan los tres operandos (`@intrinsic("fshl", a, b, c)`). El relleno silencioso con registros cero o el truncamiento de operandos está prohibido.

### Arquitectura de celda de respaldo para `static mut` {#static-mut-backing-cell-architecture}

Una declaración `static` ordinaria posee una única celda de respaldo estable durante toda la vida del programa; un `@thread_local static` posee una celda de respaldo estable por cada hilo nativo del sistema operativo. Tomar una dirección sin procesar de un estático con nombre desciende directamente a códigos de operación de dirección de celda en lugar de fabricar un patrón de bits de referencia codificado en registro:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — codifica el registro destino y una ranura de declaración relocalizada de 16 bits.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — añade un ancho en bytes en línea para asignaciones planas más amplias.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Desciende a StaticMutAddr (0x40) apuntando a la celda de respaldo estable.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Ambos niveles de ejecución mantienen los mismos invariantes de almacenamiento:

- Las cargas gestionadas, asignaciones, referencias prestadas (`StaticSlotRef`) y conversiones a puntero sin procesar observan exactamente la misma celda de respaldo alineada con el ancho declarado, preservando enteros con signo estrechos, la codificación de byte de `Bool` y los patrones de bits IEEE de `Float32`/`Float64`.
- El arranque del programa ejecuta los constructores estáticos en orden de declaración tras la inicialización del entorno de ejecución; cada hilo nativo ejecuta sus propios inicializadores `@thread_local` de forma perezosa en la primera entrada. Un inicializador completado conserva su valor al reentrar, mientras que un inicializador fallido puede reintentarse tras el desenrollado.
- Las instancias separadas del intérprete poseen celdas estáticas independientes.

### Etiquetado de referencias CBGR y despacho en tres niveles {#cbgr-reference-tagging-three-tier-dispatch}

El [modelo de referencias de tres niveles](/es/docs/architecture/cbgr-internals) de Verum desciende los préstamos según las garantías del análisis de escape y las pruebas de seguridad:

| Nivel | Sintaxis | Sobrecarga objetivo | Cumplimiento |
|---|---|---|---|
| Nivel 0 | `&T`, `&mut T` | `< 15 ns` | Comprobación en tiempo de ejecución de generación + época + capacidad |
| Nivel 1 | `&checked T`, `&checked mut T` | `0 ns` | Seguridad de escape demostrada por el compilador |
| Nivel 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Obligación de prueba explícita `unsafe` |

En el Nivel 0, el intérprete representa las referencias en tres formas distintas en tiempo de ejecución — más proyecciones revocables de ranura en el montículo (`RefField`, `RefFieldNamed`, `RefListElement`):

1. **Referencia de registro CBGR discriminada (`Value::cbgr_regref`)** — emitida para préstamos de registros de marco (`&x`). Empaquetada dentro de `TAG_UNIT` (`0x3`) con el bit 47 de carga útil como marcador discriminador, el bit 46 como mutabilidad, los bits 24–45 como el contador de generación de 22 bits y los bits 0–23 como el índice absoluto de registro de 24 bits (`crates/verum_vbc/src/value.rs`). Como `TAG_UNIT` con el bit 47 activado es completamente disjunto tanto de `TAG_INTEGER` como de `Value::unit()` (carga útil 0), ningún entero de usuario — sin importar su signo o magnitud — puede colisionar con una referencia de registro ni falsificarla. Cada búsqueda valida tanto los límites vivos del marco de registros (`registers.is_live_slot`) como la igualdad de generación (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Puntero interior al montículo / proyección de ranura** — emitida al tomar prestado un campo de registro o un elemento de contenedor (`&record.field`, `&xs[i]`). Las proyecciones de campo gestionadas emiten tiques de montículo revocables que registran el propietario exacto, la extensión del campo, la generación, la época y las capacidades; liberar al propietario revoca inmediatamente todos los tiques pendientes.
3. **`ThinRef<T>`** — estructura de montículo/CBGR de 16 bytes (`ptr`, `generation`, `epoch_and_caps`).

Cada punto de desenvolvimiento del intérprete (`resolve_arg_value`, despacho de métodos, indexación) debe manejar todas las formas de referencia simétricamente para que un escalar prestado, un campo prestado y un elemento de corte prestado se comporten de forma idéntica.

### Claves canónicas de corte y simetría de representación {#canonical-slice-keys-representation-symmetry}

Dos invariantes de despacho complementarios evitan la divergencia entre niveles:

- **Clave de despacho canónica de corte (`Slice`)**: `implement<T> [T]` en `core/collections/slice.vr` registra cada método de corte bajo el prefijo `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Cada capa de resolución de métodos — generación de código VBC, despacho de Nivel 0 y `lower_call_method` de Nivel 1 — normaliza `[T]`, `&[T]`, `&mut [T]`, `&checked [T]` y `&unsafe [T]` a `Slice` manteniendo distintos los arreglos fijos `[T; N]`. Asimismo, el análisis de alcanzabilidad conserva los métodos `Slice.*` aunque los cortes se creen mediante `RefSlice` en lugar de `New`/`NewG`.
- **Propiedad de disposición constructor–método**: cualquier intercepción en tiempo de ejecución que sustituya una disposición de montículo personalizada para un tipo de la biblioteca estándar debe poseer **tanto** la construcción como las lecturas de métodos bajo un único predicado (`WellKnownType::has_builtin_constructor_intercept`), o no poseer ninguna. Tipos como `Channel<T>` y `Once` ejecutan sus cuerpos declarados en la biblioteca estándar de principio a fin cuando ninguna intercepción de disposición unificada cubre todas las operaciones.

---

## 2. Ley de recorrido acotado y prohibición de crecimiento de pila {#bounded-traversal}

Los AST recursivos, las instanciaciones genéricas anidadas, las definiciones de tipos cíclicas y los grafos profundos de valores nunca deben amenazar con desbordar la pila de llamadas del anfitrión.

:::warning{title="Están prohibidas las soluciones basadas en hacer crecer la pila"}
`stacker`, el cambio dinámico de pila, las pilas segmentadas y el aumento del tamaño de pila de los hilos del sistema operativo están prohibidos en el compilador, el precompilador y el entorno de ejecución. La amplificación recursiva de la pila del anfitrión debe reemplazarse por colas de trabajo explícitas respaldadas en el montículo y operaciones estructuralmente acotadas.
:::

Todo dominio recursivo sigue tres reglas:

1. **Listas de trabajo iterativas explícitas**: la unificación de tipos, la planificación de copia de valores (`copy_plan`), el análisis de flujo de datos sobre CFG y la serialización recorren pilas o colas explícitas acotadas en lugar de recurrir sobre la pila de llamadas nativa.
2. **Presupuestos de recursos finitos**: cada pasada acotada define techos explícitos cuyo agotamiento produce un diagnóstico limpio o una alternativa conservadora — nunca comportamiento indefinido ni un fallo de pila.
3. **Validación en pila ordinaria**: tanto las entradas válidas profundamente anidadas como las rutas de rechazo por límite de recursos se prueban sobre pilas de hilos predeterminadas del sistema operativo (incluido el hilo de trabajo independiente de `verum_stdlib_precompiler`).

| Subsistema | Estructura acotada | Límites explícitos | Comportamiento ante agotamiento |
|---|---|---|---|
| Copia tipada de valores (`verum_vbc::copy_plan`) | Pila de trabajo explícita + libro de transacciones | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (carga útil/respaldo) | `CopyFailure::WorkLimit` o `AllocationLimit` determinista + reversión completa |
| Recibos de emisión nativa (`verum_codegen`) | Tablas compactas de punto/cuerpo por compilación | `131,072` puntos, `524,288` palabras de arg, `1,024` args/punto, `262,144` instrs/cuerpo | Descarta evidencia limpiamente; recurre de forma conservadora |
| Análisis de proyección nativa (`verum_codegen`) | Lista de trabajo CFG ordenada + árbol simbólico preasignado | `512` nodos simbólicos (profundidad `16`), `4,096` nodos de hechos vivos, `256` regs, `64` objetos nuevos, `64` estados CFG pendientes, `16,384` instrs/cuerpo, `32` cuerpos recursivos activos, `2,000,000` instrucciones en total | Devuelve `Unknown` (no se emite carga especulativa) |

---

## 3. Contrato de referencias devueltas (`&T`) {#returned-reference-contract}

### Modelo mental {#mental-model-1}

Considere un descriptor de acceso estándar que devuelve una referencia hacia el almacenamiento propiedad de su receptor:

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

En tiempo de ejecución, el tipo superficial `&Text` por sí solo no indica al backend nativo de Nivel 1 qué palabra física de 64 bits reside en el registro destino del llamador:

- **Convención de DIRECCIÓN de ranura**: el registro contiene la dirección de la ranura de almacenamiento que aloja el identificador `Text`; un lector de campos o un consumidor de métodos debe realizar una carga antes de aplicar una disposición, mientras que `*r` o devolver `r` hacia adelante consume la dirección directamente.
- **Convención de VALOR precargado**: el registro ya contiene el valor del elemento cargado (etiquetado como `InteriorReference::LoadedElement`); un lector de campos lee directamente de ese valor, y una carga adicional desreferenciaría datos del usuario como un puntero.

### Los cuatro productores nativos {#the-four-native-producers}

Dado que la sintaxis por sí sola no determina de forma única el código de operación VBC emitido para un préstamo, el contrato clasifica los productores de referencias por instrucción VBC:

| Forma en código fuente | Instrucción VBC | Representación en registro de Nivel 0 | Representación nativa de Nivel 1 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Tique de ranura revocable en el montículo | **DIRECCIÓN** de ranura |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | **DIRECCIÓN** de ranura gestionada o de byte de ABI externa | **DIRECCIÓN** de campo |
| `&self.items[i]` (compartido) | `CbgrExtended::RefListElement` (`0x0B`, acceso `1`) | Referencia revocable comprobada a elemento | **VALOR** de elemento precargado (`LoadedElement`) |
| `&mut self.items[i]` (escribible) | `CbgrExtended::RefListElement` (`0x0B`, acceso `2`) | Referencia escribible comprobada a elemento | **DIRECCIÓN** de almacenamiento + ancho físico del elemento |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | **VALOR** de elemento precargado | **DIRECCIÓN** de almacenamiento |

:::note{title="Por qué DerefValue difiere entre niveles"}
`DerefValue` (`0x1E`) indica que un puntero sin procesar inmutable direcciona una única ranura `Value` de Verum (no un arreglo en línea de registros con disposición de C). En el Nivel 0, un `Deref` genérico no puede distinguir una dirección etiquetada como entero de un valor entero, por lo que `DerefValue` realiza la carga en el productor. En el Nivel 1, `Deref` ya carga a través de una dirección sin procesar, por lo que `DerefValue` conserva la dirección y evita una doble desreferenciación. Los préstamos mutables (`&mut *p`) siempre conservan su dirección en ambos niveles para que las escrituras alcancen el almacenamiento de respaldo.
:::

### Por qué `&T` declarado por sí solo no es autoridad {#why-declared-t-alone-is-not-authority}

El descenso nativo no puede depender de la firma `&T` declarada — ni siquiera de leer un cuerpo VBC de forma aislada — para decidir si debe emitir una carga:

1. **Misma escritura, distintos portadores**: `SliceIter.next` (`RefListElement`) y los iteradores de puntero sin procesar (`RefRawAddr` / `0x0D`) declaran ambos `-> Maybe<&T>`, pero pueden transportar palabras de carga útil opuestas.
2. **Referencias envueltas (`Maybe<&T>`)**: cuando una referencia cruza una frontera de retorno dentro de una carga útil de tipo suma (`GetVariantData` / `GetVariantDataRef`), la autoridad de extracción debe acotarse al propietario suma exacto, la etiqueta de variante y el campo. Un pelado incondicional sobre `Result<&T, E>` corrompería `Err` (que también ocupa el campo 0), y pelar `Maybe<&mut T>` perdería el almacenamiento de escritura directa.
3. **El reemplazo en tiempo de ejecución invalida las suposiciones sobre el cuerpo VBC**: si el descenso nativo redirige una llamada a un intrínseco o a un auxiliar de ejecución en lugar del cuerpo VBC fuente, leer el cuerpo VBC no ejecutado inferiría una dirección de ranura sobre un resultado escalar.

### Recibos de llamada nativos compartidos (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

Los métodos resueltos estáticamente descienden a `Call { func_id }`, las llamadas genéricas descienden a `CallG` y las llamadas dinámicas/a protocolos descienden a `CallM`. Las tres rutas de emisión registran un **recibo de emisión nativa** compartido que representa la llamada realmente emitida:

```mermaid
flowchart TD
    Emit["Emisión Call / CallG / CallM"] --> Receipt["Recibo de emisión nativa<br/>• cuerpo LLVM sellado del llamado<br/>• posiciones de args tras adaptación<br/>• portador de resultado normalizado"]
    Receipt --> Check{"¿Cuerpo sellado y<br/>productor demostrado?"}
    Check -- "No (reemplazado / opaco / cíclico / límite alcanzado)" --> Noop["Unknown → no emitir carga especulativa"]
    Check -- "SlotAddress + llamador quiere contenidos" --> Load["Emitir una carga en el punto de llamada"]
    Check -- "SlotAddress + llamador desref. / escribe / devuelve" --> Pass["Conservar dirección de ranura"]
    Check -- "LoadedElement" --> Mark["Registrar InteriorReference::LoadedElement"]
```

- **Rigor de recorrido asimétrico**: el recorrido hacia atrás desde `Ret` en el lado del llamado debe ser **sólido** — cualquier instrucción ilegible, reemplazo opaco o retorno mixto actúa como barrera devolviendo `Unknown` (un falso positivo desreferenciaría algo que no es un puntero). El recorrido hacia adelante de destino en el lado del llamador es **no destructivo** a través de ramas de flujo de control mutuamente excluyentes, de modo que un préstamo mutable devuelto (como `MapEntry.or_insert_with`) nunca se confunde con una lectura local de contenido.
- **Referencias de campo pasadas como argumentos**: el descenso nativo de `RefField` puede retener un valor de campo cargado para lectores locales mientras mantiene una estructura lateral por alias en tiempo de ejecución que guarda la dirección original del campo (limpiada al sobrescribir, propagada en `Mov`). Los parámetros de referencia escalar, referencia insegura y mutables de solo escritura reciben la dirección original del campo para que los reemplazos in situ (`swap`, `replace`) actualicen directamente el campo del registro propietario.
- **Adaptadores genéricos y zancadas estrechas**: un único adaptador polimórfico como `EnumerateIter.next` o `SkipIter.next` despacha dinámicamente sobre iteradores internos heterogéneos (`List<Int>` con ranuras de 8 bytes frente a `&[Byte]` con zancada de 1 byte). Ninguna regla estática en el punto de llamada puede recuperar una zancada estrecha borrada a través de una profundidad arbitraria de adaptadores; el transporte de referencias a elementos estrechos requiere metadatos de ancho a nivel de portador en lugar de conjeturas en el punto de llamada.

---

## 4. Contrato de copia de valores {#value-copy-contract}

### Modelo mental {#mental-model-2}

En Verum, copiar un valor preserva el origen y otorga al destino la propiedad independiente de cada componente con propiedad. Las fronteras de propiedad se determinan exclusivamente por **declaraciones de tipo resueltas** (`TypeRef` transportado por `CloneTyped` hacia `verum_vbc::copy_plan`), nunca se infieren a partir de nombres cortos de tipo, cabeceras de montículo o formas de puntero sin procesar.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Copia de lugar -> CloneTyped:
                                            //   title y tags se copian en profundidad;
                                            //   owner retiene la misma asignación Shared<Text>.
    let fresh = Document {                  // Temporal nuevo -> se mueve directamente, sin copia extra.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Copia de lugar de Shared<Text> -> retención atómica (+1).
    };
    (independent, fresh)
}
```

### Reglas fundamentales de copia {#core-copy-rules}

1. **Los lugares se copian, los temporales se transfieren**: los enlaces con nombre (incluido `self`) y las desreferencias explícitas (`*r`) se copian cuando su tipo permite copiar; los temporales nuevos se mueven directamente hacia su destino. Los propietarios afines y lineales transfieren su obligación en lugar de invocar `CloneTyped`.
2. **Los componentes con propiedad se copian según su tipo declarado**: los registros, las tuplas, las cargas útiles activas de tipos suma, los arreglos fijos, `Text`, `List<T>`, `Deque<T>` y `Map<K, V>` asignan almacenamiento independiente con propiedad y copian cada hijo con propiedad de forma recursiva mediante `copy_plan`.
3. **La propiedad compartida permanece compartida**: copiar `Shared<T>` retiene la asignación existente mediante `RetainCopy` (incremento atómico en 1). Copiar `Weak<T>` añade un observador (incremento atómico en 2, preservando el bit inferior de reclamo del grupo fuerte usado durante la destrucción de la carga útil). Un `Weak<T>` puede seguir copiándose después de que caiga el último manejador fuerte y siempre asciende a `Maybe.None`.
4. **Las referencias permanecen como referencias**: copiar `&T`, `&checked T` o `&unsafe T` copia el descriptor de referencia y sus calificadores sin duplicar ni extender el tiempo de vida del referente.
5. **El permiso precede a la copia**: un recurso afín o lineal, una referencia mutable, una declaración de tipo no resuelta o una clausura con un entorno capturado sin propiedad nunca obtienen permiso de copia a partir de su representación en tiempo de ejecución. La copia ordinaria de valores nunca invoca un método `Clone` arbitrario definido por el usuario.

### Las siete posiciones sintácticas de copia {#the-seven-syntactic-copy-positions}

La generación de código VBC emite `CloneTyped` con declaración asociada en siete fronteras sintácticas (además de llamadas estructurales verificadas `.clone()` cuando no aplica ninguna anulación de método de usuario):

| # | Posición de copia | Ejemplo en Verum | Semántica |
|---|---|---|---|
| 1 | Enlace local | `let b = a;` | Copia el lugar `a`; transfiere temporales nuevos |
| 2 | Asignación | `b = a;` | Copia el lugar `a` en la ranura destino `b` |
| 3 | Campo de registro / forma abreviada | `Holder { value }` | Copia el lugar con nombre en el almacenamiento del campo con propiedad |
| 4 | Carga útil de suma / campo de variante | `Choice.Value(value)` | Copia la carga útil en el almacenamiento de la variante activa |
| 5 | Argumento de llamada ansioso por valor | `fn consume(v: Holder)` / `async fn` / `CallM` | Copia el lugar copiable en la frontera de llamada; el llamado inventaría y limpia los parámetros por valor |
| 6 | Resultado de parámetro proyectado | `fn take_item(h: Holder) -> Item { h.item }` | Copia el campo/elemento proyectado antes de que se ejecute la limpieza del parámetro contenedor |
| 7 | Traspaso genérico con propiedad y repetición de arreglo | `[seed; count]` (`count > 1`) o lugar genérico `T` | Copia cada ranura bajo un testigo de tipo concreto; la repetición de un solo elemento se mueve directamente |

El traspaso al final de bloque se rige por `ResultDemand`: cuando una expresión envolvente consume el valor final de un bloque y ese final nombra un enlace local, el enlace se transfiere al registro resultado sin disparar un `DropRef` léxico prematuro; cuando el valor de un bloque se descarta (como una sentencia de expresión o el cuerpo de un bucle), el local conserva la limpieza ordinaria de ámbito.

### Operaciones de almacenamiento y garantías transaccionales {#storage-operations-transactional-guarantees}

| Forma declarada | Operación de almacenamiento de `CloneTyped` |
|---|---|
| Escalar o códec inmediato de `Text` | Preserva el valor portador sin asignación en el montículo |
| Registro de `Text` en montículo | Asigna un registro independiente y un búfer de bytes para el prefijo inicializado (capacidad sobrante omitida); verificado por recibo de almacenamiento del productor |
| Referencia (`&T`, `&checked T`, `&unsafe T`) | Preserva la referencia y los calificadores sin recorrer el referente |
| Invocable (`fn(...) -> ...`) | Verifica el productor exacto con entorno vacío y la firma semántica antes de preservar el portador; rechaza capturas sin propiedad |
| Registro o tupla | Asigna almacenamiento independiente y copia cada campo con propiedad |
| Tipo suma | Copia la carga útil de la variante declarada activa en almacenamiento independiente |
| Arreglo fijo `[T; N]` | Copia exactamente `N` elementos bajo la declaración de elemento (comprobando permiso de lectura, extensión viva, formato y longitud exacta) |
| `List<T>` o `Deque<T>` registrados | Asigna almacenamiento de respaldo independiente y copia los elementos inicializados |
| `Map<K, V>` registrado | Asigna tabla independiente y copia las claves y valores ocupados |
| `Shared<T>` / `Weak<T>` registrados | Asigna envoltorio de manejador superficial y retiene atómicamente el contador mediante `RetainCopy` (preservando permisos de escritura de ranuras durante la reducción nativa) |

Toda ejecución de `CloneTyped` es **transaccional**:

- La validación del almacenamiento y todas las nuevas asignaciones de carga útil se completan **antes** de que se ejecute cualquier incremento de retención de manejador compartido.
- Los resultados se publican solo después de que cada retención tenga éxito; ante cualquier fallo, el almacenamiento recién asignado se libera y solo se revierten los incrementos de retención de la transacción actual.
- Los hijos con propiedad repetidos se copian de forma independiente; los ciclos a través de almacenamiento con propiedad se rechazan (`CopyFailure::OwnedCycle`), mientras que los ciclos a través de `Shared<T>` o referencias no se recorren.
- Los códigos de fallo (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) nunca recurren a aliasing superficial.
- Las escrituras de memoria crudas de ancho fijo (`store_byte`, `store_i32`, `store_i64` y `*ptr = v`) rastrean el destino de la ranura direccionada y hacen cumplir de forma nativa los permisos locales de préstamo de solo lectura tanto en Nivel 1 AOT como en Nivel 0, rechazando escrituras mediante punteros derivados de préstamos inmutables.

---

## 5. Contrato de búferes de bytes FFI {#ffi-byte-buffer-contract}

### Modelo mental {#mental-model-3}

Las API externas de C y del sistema operativo esperan bytes contiguos sin procesar (`void*`, `const uint8_t*`), mientras que los contenedores genéricos de Verum almacenan ranuras `Value` de 8 bytes con NaN-boxing. Cruzar la frontera FFI de forma segura requiere **arreglos de bytes empaquetados**, **cortes con zancada reservada** y **firmas de envoltorio que acepten cortes**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Regla: Los envoltorios FFI aceptan &[Byte] / &mut [Byte] y extraen el puntero sin procesar dentro.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Regla: Anotar explícitamente [Byte; N] para asignar almacenamiento empaquetado TypeId::U8.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### `[Byte; N]` empaquetado frente a `List<Byte>` con NaN-boxing {#packed-byte-n-vs-nan-boxed-list}

| Forma | Representación de respaldo | Zancada de elemento | ¿Seguro para `void*` de C? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | `NewByteArray` empaquetado (`0x30`, `TypeId::U8`) | `1 byte` contiguo | **Sí** |
| `let mut b = [0_u8; N];` (sin anotación) | `List` genérica (`TypeId::LIST`) | `8 bytes` (ranuras `Value` con NaN-boxing) | **No** (rompe AOT; requiere marshalling) |

El Nivel 0 y el Nivel 1 también ubican los metadatos de asignación de manera distinta alrededor de los arreglos empaquetados:

- **Intérprete de Nivel 0**: `heap.alloc` antepone un `ObjectHeader`; la referencia de objeto apunta a la base de la cabecera y la carga útil de bytes contigua comienza en `base + OBJECT_HEADER_SIZE`.
- **LLVM AOT de Nivel 1**: `verum_cbgr_allocate` coloca la cabecera `AllocationHeader` de 32 bytes **detrás** del puntero de usuario devuelto (`user_ptr - 32`). Los desplazamientos hacia adelante desde el puntero de usuario leen directamente los bytes de la carga útil, y el frontend pliega la longitud en tiempo de compilación `N` de `[T; N]` en `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]` y `&a`.

### Disposición de `FatRef<T>` con zancada reservada {#reserved-stride-fatref-layout}

Los cortes sin tamaño viajan a través de VBC como descriptores `FatRef<T>` de 32 bytes (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Offset   Size   Field              Significado
------   ----   -----              -----------
0x00     8 B    ptr                Puntero de datos contiguo (base + cabecera o datos de respaldo)
0x08     4 B    generation         Generación de asignación CBGR esperada
0x0C     4 B    epoch_and_caps     Bits 0..15: capacidades | Bits 16..31: época
0x10     8 B    metadata           Cantidad de elementos (cortes) o puntero de vtable (dyn)
0x18     4 B    offset_from_base   Desplazamiento en bytes desde la base de asignación (subcortes)
0x1C     4 B    reserved           Formato de almacenamiento: 0 = ranuras Value, 1/2/4/8 = enteros empaquetados,
                                   0x84/0x88 = Float32/Float64 empaquetados
```

Tanto `RefSlice` como los consumidores de cortes (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) consultan un único clasificador unificado de contenedores (`emit_container_view`) que cubre las celdas canónicas de corte de 24 bytes (`{data@0, len@8, elem@16}`), los paquetes sellados `BYTE_SLICE` (producidos por `Text.as_bytes()`) y los objetos `List`, respetando la zancada estática de elemento emitida por el frontend siempre que el tipo de arreglo sea conocido estáticamente.

### Extracción de punteros, eliminación de tamaño y préstamo de registros {#pointer-extraction-unsizing-and-record-borrowing}

- **Coerción a subcorte**: un `&arr` / `&mut arr` simple sobre cualquier `[T; N]` pierde el tamaño mediante `RefSlice` produciendo exactamente el mismo `FatRef` etiquetado con zancada que `&arr[..]` / `&mut arr[..]`. Escribir `&buf[..]` / `&mut buf[..]` sigue siendo la grafía más clara en las fronteras FFI.
- **`.as_ptr()` / `.as_mut_ptr()`**: devuelve el puntero de datos contiguo al primer elemento tanto en subcortes `&[Byte]` / `&mut [Byte]` como en arreglos empaquetados `[Byte; N]`.
- **Nunca usar `transmute` sobre un corte**: `transmute(slice)` reinterpreta los bits del descriptor `FatRef` de 32 bytes en lugar de extraer `slice.ptr`, lo que provoca que las escrituras en C corrompan el descriptor en vez del búfer.
- **Aceptar cortes, nunca punteros sin procesar, en envoltorios seguros**: los auxiliares FFI seguros reciben `&[Byte]` / `&mut [Byte]` e invocan `.as_ptr()` / `.as_mut_ptr()` dentro del envoltorio.
- **Los escalares y los registros no son búferes de bytes sin tipo**: nunca convierta `&scalar as &unsafe Byte` ni `&record as &unsafe Byte` para una carga útil `void*` sin procesar — serialice los bytes sin tipo en un `[Byte; N]` empaquetado. Para structs de C tipados, declare `@repr(C)`: los accesos a campos por puntero `(*p).field` usan el desplazamiento en bytes de la ABI del objetivo, y las llamadas externas de firma fija que toman prestado un registro `@repr(C)` concreto de campos booleanos y enteros empaquetan sus ranuras de palabra de Verum en un temporal de C alineado y copian de vuelta los campos mutables al retornar.
- **Parámetros de salida mutables para alias de punteros crudos**: tomar `&mut handle as *mut Handle` sobre una variable local o parámetro mutable cuyo tipo es un alias de puntero crudo (como `type Handle is *mut Byte;` o `PthreadT`) direcciona la ranura de pila del enlace en lugar del valor de puntero almacenado, permitiendo que los parámetros de salida de C (`*mut Handle`) escriban los manejadores de vuelta limpiamente en ambos niveles preservando las comprobaciones de préstamo inmutable sobre `&ptr`.

### Disposición de `sockaddr` por plataforma {#per-platform-sockaddr-layout}

La serialización de direcciones de socket (`serialize_socket_addr` y `deserialize_socket_addr` en `core/net/udp.vr` y `core/net/tcp.vr`) debe coincidir con la disposición en bytes del núcleo objetivo:

| Desplazamiento | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` para IPv4, `28` para IPv6) | byte bajo de `sin_family` (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | byte alto de `sin_family` (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 octetos IPv4) | `sin_addr` (4 octetos IPv4) |
| `8..15` | `sin_zero` (8 bytes en cero) | `sin_zero` (8 bytes en cero) |

Leer el byte `0` en macOS devuelve `sin_len` (`16`), no `AF_INET`; las ramas `@cfg(target_os = ...)` condicionadas por plataforma garantizan que tanto la serialización como la deserialización coincidan con el núcleo.

---

## 6. Invariante de descenso multiobjetivo (`target_triple.rs`) {#cross-target-lowering}

Toda decisión por plataforma en la emisión de LLVM IR — números de llamada al sistema, disposiciones `sockaddr`, constantes de opciones de socket, descriptores de acceso a `errno`, primitivas futex y pisos de montículo para plausibilidad de punteros — **debe inspeccionar la terna objetivo del módulo LLVM**, nunca directivas de compilación `#[cfg(target_os = "...")]` o `#[cfg(target_arch = "...")]` del Rust anfitrión.

:::warning{title="Las directivas #[cfg] del anfitrión rompen la compilación cruzada"}
El `#[cfg(target_os = "...")]` del anfitrión se vincula cuando se compila el propio `verum_codegen`, no cuando se desciende el programa de un usuario. Un compilador en macOS que apunte a Linux aarch64 emitiría llamadas a `libSystem` de Darwin y constantes `CLOCK_MONOTONIC` de Darwin en lugar de llamadas al sistema `svc #0` de Linux (`SYS_clock_gettime = 113` en aarch64 frente a `228` en x86_64); un compilador en Linux que apunte a Darwin emitiría trampas crudas del núcleo Linux dentro de un binario Mach-O.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` es la única API de inspección canónica:

| API auxiliar | Ámbito | Qué selecciona |
|---|---|---|
| `target_is_linux(module)` | `Module` de LLVM | Descenso directo sin libc mediante `syscall` / `svc #0` |
| `target_is_darwin(module)` | `Module` de LLVM | ABI `libSystem.B.dylib` de Apple (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | `Module` de LLVM | ABI `kernel32.dll` + `ntdll.dll` |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | `Module` de LLVM | Familia ABI BSD (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | `Module` de LLVM | Tablas de llamadas al sistema y descenso de instrucciones específicos de arquitectura |
| `target_supports_native_futex(module)` | `Module` de LLVM | `__ulock_wait`/`__ulock_wake` de Darwin o `SYS_futex` de Linux x86_64/aarch64 |
| `heap_floor(module)` | `Module` de LLVM | Piso de plausibilidad de punteros (`0x1_0000_0000` en Darwin; `0x1_0000` en los demás) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | Cadena de terna sin procesar | Selección previa al módulo de banderas del enlazador y entorno de ejecución |

---

## Véase también {#see-also}

- [Bytecode VBC](/es/docs/architecture/vbc-bytecode) — codificación de instrucciones, tablas de códigos de operación extendidos y formato de transmisión de bytecode.
- [Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` y mecánica de comprobación de generación.
- [Generación de código](/es/docs/architecture/codegen) — canalización de descenso de VBC a LLVM de Nivel 1.
- [Arquitectura sin libc](/es/docs/architecture/no-libc-architecture) — fronteras estrictas con el sistema operativo de los programas generados y flujo de verificación.
- [Arquitectura de anillos de la biblioteca estándar](/es/docs/architecture/stdlib-ring-architecture) — la estratificación en nueve anillos de `core/` y la precompilación `.vbca`.
