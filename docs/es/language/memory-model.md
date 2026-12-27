---
sidebar_position: 10
title: Modelo de memoria
description: "El modelo de memoria de Verum: valores predeterminados de copia por valor, propiedad afín y lineal opcional, referencias CBGR de tres niveles, semántica de copia de valores y arquitectura del asignador."
locale: "es"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/es/docs/language/memory-model"
---

# Modelo de memoria {#memory-model}

El modelo de memoria de Verum está diseñado en torno a una pregunta: **¿cómo se
obtiene seguridad de memoria garantizada sin malabares de tiempos de vida desde
el primer día?**

## El modelo mental del día 1 {#the-day-1-mental-model}

Tres reglas cubren casi todos los programas en Verum que escribirás:

1. **Los valores ordinarios se copian por valor.** Los números, registros
   (`Point`), `List<T>` y `Text` no tienen restricciones: asignar `let b = a` o
   pasar `a` a una función conserva `a` con almacenamiento en propiedad
   independiente. No tienes que luchar contra un verificador de préstamos para
   escribir código cotidiano.
2. **La asignación en el montón y la propiedad de un solo uso son explícitas y
   opcionales.** Usa `Heap<T>` para asignación única en el montón, `Shared<T>`
   para propiedad compartida con conteo atómico de referencias, y `type affine` /
   `type linear` cuando un recurso (descriptor de archivo, socket, transacción)
   no debe duplicarse ni descartarse en silencio.
3. **Las referencias existen en tres niveles.** Usa por defecto `&T` (Nivel 0,
   verificada por CBGR mediante generación, presupuesto objetivo de `< 15 ns`,
   sin necesidad de anotaciones de tiempo de vida). El análisis de escape
   promueve automáticamente las referencias que no escapan a `&checked T`
   (Nivel 1, `0 ns`). Reserva `&unsafe T` (Nivel 2, `0 ns`) para pruebas
   manuales de seguridad dentro de código `unsafe`.

```verum
type Point is { x: Float, y: Float };          // sin restricciones: copia por valor
type affine FileHandle is { fd: Int };         // opcional: recurso solo movible

fn distance_sq(p: &Point) -> Float {           // préstamo Nivel 0 (&T) — promovido si no escapa
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // copia de valor: a y b son independientes
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b no se ve afectado

    let d = distance_sq(&b);                   // préstamo sin copiar
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // propietario único en el montón
    let shared: Shared<Point> = Shared.new(a); // propietario con conteo atómico de referencias
    let shared2 = shared.clone();              // comparte la misma asignación
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Para las reglas VBC/LLVM de más bajo nivel detrás de estos tres pilares,
consulta **[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)** y
el
**[Contrato de copia de valores](/es/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Propiedad y valores {#ownership-and-values}

Copiar un valor, tomarlo prestado y transferir un recurso siguen contratos
distintos. `Heap<T>` declara propiedad única de una asignación; `Shared<T>`
proporciona múltiples manejadores propietarios sobre la misma asignación. Una
referencia toma prestado el acceso y no se convierte en propietaria al copiarse.

### Profundidad de copia {#copy-depth}

El
**[Contrato de copia de valores](/es/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
sigue la propiedad declarada. Una copia tipada soportada duplica los componentes
en propiedad mientras preserva el préstamo y el uso compartido explícitos:

| Valor que se copia | Contrato de profundidad de copia |
|--------------------|----------------------------------|
| Escalar o texto inmutable | Preserva el valor. |
| Registro, variante o tupla | Almacenamiento independiente, con campos en propiedad copiados según sus declaraciones. |
| Arreglo fijo | Elementos independientes, cada uno copiado según su tipo declarado. |
| Almacenamiento de colección soportado (`List<T>`, `Map<K, V>`, `Deque<T>`) | Almacenamiento de respaldo independiente con copias de los elementos en propiedad inicializados. |
| Referencia (`&T`, `&mut T`, …) | Otra referencia al mismo referente; copiarla no extiende el tiempo de vida del referente. |
| `Shared<T>` | Otro manejador propietario sobre la misma asignación, con incremento del conteo fuerte de referencias. |

Por ejemplo, un registro copiado posee su registro anidado de forma
independiente:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

Un campo en propiedad declarado como `P.Output` toma sus reglas de copia y
limpieza de la implementación seleccionada para `P`. Si `Output` es un registro,
sus campos obtienen almacenamiento independiente cuando se copia el valor
envolvente. Si `Output` es afín, el valor envolvente también requiere una
transferencia. La falta o ambigüedad en la información de tipos asociados impide
que el entorno de ejecución autorice una copia.

Un campo de referencia o manejador compartido mantiene su límite explícito de
compartición. Por lo tanto, copiar un grafo arbitrario de objetos no constituye
una instantánea profundamente aislada. El entorno de ejecución rechaza ciclos a
través de almacenamiento en propiedad y aplica límites de trabajo y asignación.
No recorre punteros sin procesar arbitrarios ni acepta silenciosamente
declaraciones de propiedad ausentes.

Los recursos de un solo uso siguen la
**[disciplina afín o lineal](/es/docs/language/linearity)** del tipo. Estas
reglas no autorizan duplicar un recurso exclusivo ni crear una segunda
obligación de destrucción. Los límites de código fuente soportados y las
limitaciones actuales se describen [más abajo](#move-vs-copy).

## Referencias: los tres niveles {#references-the-three-tiers}

### `&T` — gestionada (Nivel 0, predeterminada) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **Qué es**: una referencia verificada por CBGR.
- **Tamaño**: 16 bytes (`ThinRef<T>`) para tipos con tamaño conocido; 32 bytes
  (`FatRef<T>`) para tipos sin tamaño fijo (porciones, `dyn`) y préstamos
  interiores.
- **Costo objetivo**: una validación de generación/época por desreferencia, con
  un presupuesto de diseño de `< 15 ns` (elidida a `0 ns` siempre que el
  análisis de escape la promueva a Nivel 1).
- **Seguridad**: el uso tras liberación y la doble liberación se detectan en
  tiempo de ejecución.

Esta es la opción predeterminada. Recurrimos primero a `&T` y dejamos que el
compilador promueva automáticamente las referencias que no escapan.

### `&checked T` — verificada por el compilador, costo cero (Nivel 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **Qué es**: una referencia de la cual el compilador ha demostrado
  estáticamente que no puede quedar colgante.
- **Tamaño**: 8 bytes (ancho de puntero).
- **Costo en ejecución**: `0 ns`.
- **Cómo se obtiene**: el análisis de escape promueve `&T` a `&checked T`
  automáticamente dondequiera que pueda demostrar seguridad. También puedes
  escribir `&checked T` explícitamente cuando desees que el compilador exija esa
  prueba o rechace el código.

### `&unsafe T` — sin comprobar, costo cero (Nivel 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **Qué es**: una referencia sin comprobar respaldada por una prueba manual de
  seguridad.
- **Tamaño**: 8 bytes.
- **Costo en ejecución**: `0 ns`.
- **Seguridad**: garantizada por el programador — desreferenciarla requiere un
  bloque `unsafe`.

Se utiliza para FFI, asignadores y bucles internos donde el invariante se cumple
por razones fuera del análisis de escape.

### Elegir un nivel {#choosing-a-tier}

```text
seguridad por defecto:        usa &T
crítico en velocidad:         usa &T, deja que el análisis de escape promueva a &checked T (o escribe &checked T para fijarlo)
FFI / pruebas manuales:       usa &unsafe T dentro de unsafe, con un comentario // SAFETY:
```

Consulta **[Referencias](/es/docs/language/references)** y
**[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)** para las
reglas completas de coerción entre niveles, los opcodes de VBC y los detalles
del análisis de escape.

## Mutabilidad {#mutability}

Las referencias son inmutables por defecto. Variantes mutables:

```verum
&mut T            // referencia gestionada mutable (Nivel 0)
&checked mut T    // referencia verificada mutable (Nivel 1)
&unsafe mut T     // referencia insegura mutable (Nivel 2)
```

**Reglas de aliasing**:

- Pueden coexistir múltiples referencias `&T` — las lecturas se comparten
  libremente.
- Una referencia `&mut T` es exclusiva — mientras exista, no puede existir ninguna
  otra referencia al mismo valor.

Estos son requisitos de aliasing. Una verificación de generación establece la
vitalidad para el acceso que valida; por sí sola no establece acceso exclusivo ni
una limpieza correcta de recursos. Consulta
**[Referencias → Tiempo de vida de recursos](/es/docs/language/references#resource-lifetime)**
para las limitaciones actuales de tiempo de vida.

## Punteros sin procesar {#raw-pointers}

```verum
*const T        // puntero sin procesar inmutable
*mut T          // puntero sin procesar mutable
*volatile T     // lectura volátil (MMIO)
*volatile mut T // escritura volátil (MMIO)
```

Los punteros sin procesar son direcciones puras — sin metadatos de tamaño, sin
tiempo de vida y sin verificación de generación. Interoperan con C mediante
bloques `extern "C"` y `ffi`; desreferenciarlos requiere `unsafe`.

Un puntero de elemento devuelto por un auxiliar conserva su posición en un
arreglo de registros. Para un registro multicampo `Reading`, leer o escribir un
campo a través de `*mut Reading` alcanza ese campo del elemento seleccionado, y
`*const Reading` permite leer los campos.

En compilaciones nativas de macOS, `ptr_write` genérico puede dejar un registro
multicampo parcialmente inicializado cuando su destino proviene de
`base.offset(i)`. Las asignaciones individuales de campos sobre el elemento
asignado inicializan el registro de forma fiable en ambos niveles de ejecución.

## Asignación en el montón {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // incrementa el conteo atómico de referencias
```

- **`Heap<T>`** — asignación única en el montón en propiedad.
- **`Shared<T>`** — asignación compartida con conteo atómico de referencias y
  seguimiento por CBGR.

Tanto `Heap<T>` como `Shared<T>` funcionan tanto en el intérprete VBC como en la
ejecución nativa AOT.

## Destrucción y destructores {#drops-and-destructors}

El protocolo `Drop` define la limpieza para un valor en propiedad:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

La propiedad correcta de los recursos determina qué ámbito o llamada
consumidora es responsable de la limpieza. Copiar un valor o pasar un argumento
por valor no establece por sí solo un nuevo propietario con un destructor
independiente. El compilador de bytecode admite retornos afines explícitos
desde una variable local directa demostrada y desde constructores agregados
frescos soportados. Una transferencia de propiedad hacia un argumento de función
o método no demuestra propiedad de su resultado: devolver ese resultado, incluso
dentro de otro constructor, se rechaza hasta que se establezca el productor de
resultado portador del recurso. Un resultado sin restricciones puede seguir
devolviéndose mientras el llamador limpia sus variables locales restantes. La
limpieza diferida o que escapa también restringe estas rutas de retorno. La
destrucción general nativa de objetos en propiedad sigue sujeta a las
**[limitaciones de tiempo de vida de recursos](/es/docs/language/references#resource-lifetime)**.

## Movimiento frente a copia {#move-vs-copy}

Para valores copiables ordinarios, una copia soportada desde un lugar con nombre
deja el origen disponible: `let b = a` da a `b` su propio valor externo. Un
temporal fresco se transfiere directamente sin una copia adicional. Esta
distinción es independiente del protocolo `Copy` y de la transferencia de
recursos `affine` o `linear`; la ausencia de `Copy` no significa que toda
asignación o argumento mueva automáticamente la propiedad.

Asignar a través de una referencia mutable reemplaza el valor en la ranura del
llamador. En `*slot = next`, el reemplazo se hace visible antes de que se
ejecute el destructor del propietario anterior, y el nuevo propietario se
destruye cuando termina su propio tiempo de vida. Esto también se aplica cuando
otra función reenvía la referencia. Sobrescribir un valor `linear` vivo perdería
su obligación pendiente, por lo que el verificador rechaza esa asignación,
incluso a través de un campo.

Un `.clone()` explícito sigue el contrato de clonación del tipo seleccionado.
Para un registro ordinario sin un método `clone` declarado, el verificador
inspecciona los tipos de sus campos antes de permitir que la VM copie el
registro externo. Una referencia exclusiva, un recurso afín o un registro
anidado con almacenamiento escribible impiden esta clonación implícita. Para dar
a un valor anidado un propietario independiente, define un método `clone` que
construya el valor externo y copie sus campos en propiedad. Un método declarado
con receptor mutable requiere acceso exclusivo. La clonación campo por campo
sigue preservando los límites explícitos de compartición: clonar `Shared<T>`
conserva la misma celda, y copiar una referencia conserva el mismo referente.
Consulta **[Derivaciones → Clone](/es/docs/language/meta/derives#clone)** para
las reglas separadas del generador de derivaciones.

Las llamadas de código fuente síncronas con declaraciones completas de
parámetros establecen un propietario en la frontera del argumento. Los lugares
copiables conservan el propietario de su llamador mediante una copia de valor
declarada; los valores afines transfieren la propiedad y los temporales frescos
se pasan directamente. Tanto los parámetros de valor inmutables como los mutables
se limpian al retornar. Un parámetro devuelto conserva su obligación, mientras
que un campo o elemento devuelto se copia antes de que se limpie su parámetro
envolvente. Las referencias y direcciones sin procesar no transfieren la
propiedad de su referente.

El intérprete copia funciones y clausuras vacías, incluidas las almacenadas en
registros y variantes, únicamente después de comprobar el productor real, la
signatura semántica y el recibo de entorno vivo; un tipo función por sí solo es
insuficiente. Las copias y llamadas locales nativas también requieren el
productor exacto de entorno vacío; las sobrescrituras de registros, las uniones
de flujo de control y las operaciones intermedias que invalidan esta
información no pueden reutilizarla. Los cuerpos de clausura declaran
explícitamente su entorno y sus parámetros de usuario, independientemente de sus
nombres generados.

**Límites de implementación:** algunos argumentos de colección interceptados
por el entorno de ejecución y algunas rutas de inicialización repetida aún
utilizan productores de copia anteriores. Copiar un invocable dentro de un
agregado nativo sigue sin estar soportado porque su carga útil aún no conserva la
evidencia de productor requerida. Los entornos capturados de invocables sin un
ciclo de vida de propiedad demostrado se rechazan durante la copia y la limpieza
de parámetros en propiedad. La limpieza nativa de invocables todavía requiere un
recibo de propiedad del entorno. Las convenciones de llamada incompatibles de
archivos se rechazan antes de que se ejecute el cuerpo seleccionado; una
declaración por sí sola no certifica la limpieza. Estos límites no califican
todas las APIs de colección, ciclos de vida de clausuras ni destrucción nativa.

La limpieza de parámetros tampoco demuestra los tiempos de vida de las
referencias. El verificador puede aceptar una referencia a un parámetro por
valor almacenada en estado propiedad del llamador; esto no extiende el tiempo de
vida del parámetro. Una API que prometa aislamiento de instantánea debe indicar
cómo se tratan las referencias, los manejadores compartidos y los componentes
anidados mutables; ni un `.clone()` genérico ni una copia externa exitosa
establecen esa promesa.

Para la especificación completa de descenso entre VBC y LLVM, consulta el
**[Contrato de copia de valores](/es/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
y el
**[Contrato de referencias devueltas](/es/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Resumen {#summary}

| Concepto | Sintaxis | Propiedad / costo en tiempo de ejecución |
|---------|--------|--------------------------|
| Valor ordinario | `let b = a;` | Copia por valor (almacenamiento en propiedad independiente) |
| Tipo afín / lineal | `type affine T`, `type linear T` | Solo movible / debe consumirse en tiempo de compilación (`0 ns`) |
| Referencia gestionada (Nivel 0) | `&T`, `&mut T` | Objetivo de verificación CBGR `< 15 ns` (`0 ns` si se promueve) |
| Referencia verificada (Nivel 1) | `&checked T`, `&checked mut T` | `0 ns` (segura demostrada por el compilador) |
| Referencia insegura (Nivel 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (prueba manual dentro de `unsafe`) |
| Puntero sin procesar | `*const T`, `*mut T` | `0 ns`, requiere `unsafe` |
| Asignación única en el montón | `Heap<T>` | 1 asignación en el montón + encabezado CBGR |
| Manejador compartido en el montón | `Shared<T>` | 1 asignación en el montón + conteo atómico de referencias |

## Aspectos internos de asignación {#allocation-internals}

El diseño de asignación nativo utiliza un **asignador inspirado en mimalloc**
con tres escalas jerárquicas para `Heap<T>`, `Shared<T>` y el almacenamiento de
respaldo de colecciones. La asignación AOT generada sigue la
**[arquitectura sin libc](/es/docs/architecture/no-libc-architecture)**
(llamadas al sistema directas del SO en Linux/FreeBSD, `libSystem` en macOS,
`kernel32`/`ntdll` en Windows). El intérprete anfitrión puede usar bibliotecas
del anfitrión manteniendo la misma semántica de valores y tiempos de vida. La
estructura siguiente describe el modelo de asignación más que una ABI de
representación estable.

### Jerarquía de tres niveles {#three-tier-hierarchy}

```text
Heap (local al hilo)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — por hilo, almacenado en una ranura de contexto TLS. Posee 73 colas
  de páginas más un arreglo de acceso directo para asignaciones ≤ 1 KiB. Sin
  bloqueos en la ruta rápida.
- **Segment** — un bloque de 32 MiB respaldado por un `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Rastrea cuáles de sus
  512 porciones de 64 KiB están comprometidas y cuáles están programadas para
  purgarse.
- **Page** — una única clase de tamaño por página. Tres listas libres: local al
  hilo (`free`), local diferida (`local_free`) y entre hilos (`xthread_free`,
  atómica).

### 73 clases de tamaño (4 subcontenedores por octava) {#73-size-classes-12-5-spacing}

| Rango            | Clases | Espaciado |
|------------------|--------|---------|
| 8 – 64 B         | 8      | contenedores exactos de 8 bytes |
| 80 – 1 024 B     | 16     | logarítmico, 4 contenedores por octava |
| 1 280 B – 64 KiB | 24     | logarítmico, 4 contenedores por octava |
| 80 KiB – 4 MiB   | 24     | logarítmico, 4 contenedores por octava |
| 5 MiB            | 1      | contenedor regular superior (`5 242 880` B) |
| > 5 MiB          | —      | contenedor `huge` — segmento dedicado |

Clases de asignación:

| Clase  | Tamaño    | Tamaño de página |
|--------|-----------|------------------|
| small  | ≤ 8 KiB   | 64 KiB |
| medium | ≤ 64 KiB  | 512 KiB |
| large  | ≤ 5 MiB   | dedicado |
| huge   | > 5 MiB   | segmento dedicado |

### Ruta rápida (~7 instrucciones) {#fast-path-7-instructions}

Para una asignación pequeña la secuencia es: cargar `CURRENT_HEAP` desde TLS,
indexar el arreglo de acceso directo por tamaño en palabras, extraer la cabeza
de la lista libre local al hilo e incrementar `used`. Sin atómicos, sin
bloqueos, sin llamadas al sistema.

### Liberaciones entre hilos {#cross-thread-frees}

Liberar un bloque cuyo hilo propietario no es el actual empuja el bloque en
`page.xthread_free` con un único CAS. El hilo propietario drena esa lista de
forma perezosa la próxima vez que asigna desde esa página. Esto mantiene
simétricas las rutas de liberación sin hacer rebotar una línea de caché en cada
liberación.

### Abandono de segmentos {#segment-abandonment}

Cuando un hilo termina, sus segmentos se **abandonan** en lugar de liberarse de
inmediato: su `thread_id` se establece en 0. Otro hilo que desasigna un bloque
en un segmento abandonado puede reclamar la propiedad mediante CAS y recuperar
las páginas vivas del segmento en su propio heap.

### Purga perezosa {#lazy-purging}

Cuando una página queda vacía, sus porciones se añaden a una `purge_mask` con
una marca de tiempo. Una pasada de purga emite `madvise(MADV_FREE)` (Linux),
`MADV_FREE` (macOS) o `VirtualFree(MEM_DECOMMIT)` (Windows) una vez transcurrida
la ventana de gracia de 10 ms, manteniendo residente la memoria del conjunto de
trabajo ante picos transitorios de asignación.

### Integración con CBGR {#cbgr-integration}

La asignación devuelve una terna `(ptr, generation, epoch)`:

- **`ptr`** identifica la ranura,
- **`generation`** es la generación base de la página más el contador de
  generación del bloque,
- **`epoch`** es la época almacenada cuando se inicializa la página (una
  asignación `huge` dedicada usa la generación y la época en el encabezado de su
  segmento).

Un `ThinRef<T>` almacena `(ptr, generation, epoch_caps)` en 16 bytes
(`FatRef<T>` ocupa 32 bytes para referencias sin tamaño conocido e interiores).
Al desreferenciar, la ruta de validación carga atómicamente la palabra combinada
de `generation` y `epoch` del encabezado de asignación y atrapa si cualquiera
ha avanzado. Liberar un bloque incrementa la generación de su ranura, de modo
que cualquier referencia pendiente detecta el desajuste en su siguiente
desreferencia.

### Objetivos de rendimiento {#performance-targets}

| Operación                             | Presupuesto objetivo |
|---------------------------------------|----------------------|
| Asignación pequeña, ruta caliente     | `< 20 ns` |
| Asignación pequeña, fría (página nueva) | `< 100 ns` |
| Asignación grande                     | `< 5 µs` |
| Liberación local al hilo              | `< 15 ns` |
| Liberación entre hilos                | `< 50 ns` |
| Validación de desreferencia CBGR      | `< 15 ns` (`0 ns` cuando se promueve a `&checked T`) |
| Sobrecarga de memoria                 | `< 5 %` |

Escalabilidad: las rutas rápidas locales al hilo se ejecutan sin contención
hasta ~32 núcleos; más allá de eso, domina la recuperación de segmentos
abandonados.

## Véase también {#see-also}

- **[Modelo mental y piedra de Rosetta](/es/docs/getting-started/mental-model)** — valores predeterminados de copia por valor y referencias de tres niveles de un vistazo.
- **[Referencias](/es/docs/language/references)** y **[CBGR](/es/docs/language/cbgr)** — guías orientadas al usuario sobre referencias y CBGR.
- **[Linealidad](/es/docs/language/linearity)** — tipos de recursos subestructurales `affine` y `linear`.
- **[Aspectos internos de CBGR](/es/docs/architecture/cbgr-internals)** — encabezados, bits de capacidad, pasadas de análisis de escape y opcodes VBC.
- **[Contratos de intrínsecos, copia de valores y ABI](/es/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — contratos VBC/LLVM de copia de valores y referencias devueltas.
- **[Niveles de ejecución → costos de memoria](/es/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — contabilidad de costos del asignador entre niveles de ejecución.
