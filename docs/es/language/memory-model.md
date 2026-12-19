---
sidebar_position: 10
title: Modelo de memoria
description: "Documentación de Verum: Modelo de memoria."
locale: "es"
canonicalId: "language/memory-model"
canonicalSha256: "c79ca7129b4f8088"
slug: "/es/docs/language/memory-model"
---

# Modelo de memoria {#memory-model}

El modelo de memoria de Verum está diseñado en torno a una pregunta: **¿cómo se logra
seguridad garantizada sin malabares con tiempos de vida?**

La respuesta tiene tres partes:

1. Un **modelo de referencias de tres niveles** que te permite elegir la relación
   entre seguridad y rendimiento por cada referencia.
2. **CBGR** — referencias generacionales basadas en capacidades — una comprobación
   rápida en tiempo de ejecución que evita el uso después de liberar (*use-after-free*). Medida en
   **1.2–1.7 ns** en el benchmark `production_targets`, muy por debajo del
   objetivo de diseño de ≤ 15 ns.
3. **Análisis de escape** que promueve referencias CBGR a referencias verificadas
   de costo cero siempre que puede demostrar que la comprobación es innecesaria.

## Propiedad y valores {#ownership-and-values}

Copiar un valor, prestarlo y transferir un recurso tienen contratos
distintos. `Heap<T>` declara la propiedad única de una asignación;
`Shared<T>` proporciona múltiples manejadores propietarios hacia la misma asignación.
Una referencia toma prestado el acceso y no se convierte en propietaria al copiarse.

### Profundidad de copia {#copy-depth}

El [contrato de copia de valores](https://github.com/verum-lang/verum/blob/main/docs/architecture/value-copy-contract.md)
sigue la propiedad declarada. Una copia tipada soportada duplica los componentes
propios preservando el préstamo y la compartición explícitos.

| Valor que se copia | Contrato de profundidad de copia |
|---|---|
| Escalar o texto inmutable | Preservar el valor. |
| Registro, variante o tupla | Almacenamiento independiente, con los campos propios copiados según sus declaraciones. |
| Arreglo fijo | Elementos independientes, cada uno copiado según su tipo declarado. |
| Almacenamiento de colección soportado | Almacenamiento de respaldo independiente con copias de los elementos propios inicializados. |
| Referencia | Otra referencia al mismo referente; copiarla no extiende el tiempo de vida del referente. |
| `Shared<T>` | Otro manejador propietario hacia la misma asignación, con un incremento del conteo de referencias fuertes. |

Por ejemplo, un registro copiado posee su registro anidado de forma independiente:

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() -> Int {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    copied.leaf.value // 73
}
```

Un campo propio declarado como `P.Output` toma sus reglas de copia y limpieza de
la implementación seleccionada para `P`. Si `Output` es un registro, sus campos obtienen
almacenamiento independiente cuando se copia el valor contenedor. Si `Output` es afín,
el valor contenedor también requiere una transferencia. La información de tipo asociado
faltante o ambigua impide que el tiempo de ejecución autorice una copia.

Un campo de referencia o un manejador compartido mantiene su frontera explícita de compartición.
Por tanto, copiar un grafo arbitrario de objetos no es una instantánea profundamente aislada.
El tiempo de ejecución rechaza los ciclos a través de almacenamiento propio y aplica límites de trabajo y
asignación. No recorre punteros crudos arbitrarios ni acepta en silencio
declaraciones de propiedad faltantes.

El uso de recursos sigue la [disciplina afín o lineal](/es/docs/language/linearity) del tipo.
Estas reglas no autorizan duplicar un recurso exclusivo ni crear una
segunda obligación de destrucción. Las fronteras de origen soportadas y las limitaciones
restantes se describen [más abajo](#move-vs-copy).

## Referencias: los tres niveles {#references-the-three-tiers}

### `&T` — gestionada (predeterminada) {#t-managed-default}

```verum
fn process(x: &User) { ... }
```

- **Qué es**: una referencia comprobada por CBGR.
- **Tamaño**: 16 bytes (`ThinRef`) para tipos con tamaño conocido, 32 bytes (`FatRef`) para tipos sin tamaño fijo.
- **Costo en tiempo de ejecución**: una comprobación de generación por desreferencia — **1.2–1.7 ns**
  en `cargo bench -p verum_cbgr --bench production_targets`, frente a un objetivo de diseño de ≤ 15 ns.
- **Seguridad**: el uso después de liberar y la doble liberación se detectan en tiempo de ejecución.

Es la opción predeterminada. Úsala salvo que tengas un motivo para no hacerlo.

### `&checked T` — verificada por el compilador, costo cero {#checked-t-compiler-verified-zero-cost}

```verum
fn process(x: &checked User) { ... }
```

- **Qué es**: el compilador ha demostrado que esta referencia no puede quedar colgante.
- **Tamaño**: 8 bytes (puntero crudo).
- **Costo en tiempo de ejecución**: cero.
- **Cómo obtenerla**: el análisis de escape promueve `&T` a `&checked T`
  automáticamente donde puede demostrar seguridad. También puedes pedir
  `&checked` explícitamente, en cuyo caso el compilador _debe_ demostrarlo
  o rechazar el código.

### `&unsafe T` — sin comprobación, costo cero {#unsafe-t-unchecked-zero-cost}

```verum
fn process(x: &unsafe User) { ... }
```

- **Qué es**: una referencia que juras que es segura.
- **Tamaño**: 8 bytes.
- **Costo en tiempo de ejecución**: cero.
- **Seguridad**: ninguna — afirmas que la referencia está viva.

Se usa para FFI, gestión manual de memoria y código crítico en rendimiento
donde el compilador no puede demostrar lo que tú sabes. Requiere un bloque `unsafe`
para desreferenciarse.

### Elección {#choosing}

```
segura por defecto:          usa &T
crítica en velocidad:        usa &T, deja que el análisis de escape promueva a &checked
FFI / punteros crudos:       usa &unsafe T, justifícalo con un comentario
```

## Mutabilidad {#mutability}

Las referencias son inmutables por defecto. Variantes mutables:

```verum
&mut T            // referencia gestionada mutable
&checked mut T    // referencia verificada mutable
&unsafe mut T     // referencia insegura mutable
```

**Reglas de aliasing**:
- Múltiples `&T` pueden coexistir — las lecturas se comparten libremente.
- Una `&mut T` es exclusiva — mientras exista, ninguna otra referencia al
  mismo valor puede existir.

Estos son requisitos de aliasing. Una comprobación de generación establece la vigencia
para el acceso que valida; por sí sola no establece acceso exclusivo
ni limpieza correcta de recursos. Consulta
[referencias](/es/docs/language/references#resource-lifetime) para las limitaciones
actuales de tiempo de vida.

## Punteros crudos {#raw-pointers}

```verum
*const T        // puntero crudo inmutable
*mut T          // puntero crudo mutable
*volatile T     // lectura volátil
*volatile mut T // escritura volátil
```

Los punteros crudos son direcciones puras — sin tamaño, sin tiempo de vida, sin generación.
Interoperan con C mediante `extern "C"`. Desreferenciarlos requiere
`unsafe`.

Un puntero a elemento devuelto por un auxiliar conserva su posición en un arreglo de
registros. Para un registro de tres campos `Reading`, leer o escribir un campo
a través de `*mut Reading` alcanza ese campo del elemento seleccionado. Un puntero
de tipo `*const Reading` permite leer los campos.

En compilaciones nativas de macOS, la llamada genérica `ptr_write` puede dejar un registro
de múltiples campos parcialmente inicializado cuando su destino proviene de `base.offset(i)`.
Las asignaciones individuales de campos sobre el elemento asignado inicializan el registro
en ambos niveles de ejecución.

## Asignación en el heap {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // incrementa el conteo de referencias
```

- `Heap<T>` — asignación única y propia en el heap.
- `Shared<T>` — con conteo atómico de referencias, rastreada por CBGR.

:::note{title="Estado (0.1.0)"}

La construcción en tiempo de ejecución de `Shared<T>` funciona tanto en el intérprete
de Nivel 0 como en AOT, incluyendo `Shared<Int>.new(42)`, `Shared<Bool>.new(true)`
y `Shared<Text>.new("hello")`. El fallo previo de arranque en el intérprete
se rastreó hasta dos errores combinados de generación de código (propiedad de diseño de
`TypeExpr` + despacho de métodos estáticos en receptores `Foo<T>.method(...)`)
y está corregido.

:::

## Descartes y destructores {#drops-and-destructors}

El protocolo `Drop` define la limpieza para un valor propio:

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

La propiedad correcta de recursos debe determinar qué ámbito o llamada consumidora
es responsable de la limpieza. Copiar un valor o pasar un argumento por
valor no establece por sí mismo un nuevo propietario con un destructor
independiente. El compilador de bytecode admite retornos afines explícitos desde una
variable local directa demostrada y desde constructores agregados frescos soportados. Una
transferencia de propiedad hacia un argumento de función o método no demuestra la propiedad
de su resultado: devolver ese resultado, incluso dentro de otro constructor,
se rechaza hasta que se establezca el productor del resultado portador del recurso. Un
resultado irrestricto aún puede devolverse mientras el llamador limpia sus
variables locales restantes. La limpieza diferida o que escapa
también restringe estas rutas de retorno. La destrucción general de objetos propios nativos
sigue sujeta a las
[limitaciones de tiempo de vida de recursos](/es/docs/language/references#resource-lifetime).

## Movimiento frente a copia {#move-vs-copy}

Para valores ordinarios copiables, una copia soportada desde un lugar nombrado deja
el origen disponible: `let b = a` otorga a `b` su propio valor externo. Un
temporal puede usarse directamente sin una copia adicional. Esta distinción
es independiente del protocolo `Copy` y de la transferencia de recursos afín o
lineal; la ausencia de `Copy` no significa que toda asignación o argumento
mueva automáticamente la propiedad.

Asignar a través de una referencia mutable reemplaza el valor en la ranura del
llamador. En `*slot = next`, el reemplazo se vuelve visible antes de que se ejecute el
destructor del propietario anterior. El nuevo propietario se destruye cuando termina su propio
tiempo de vida. Esto también se aplica cuando otra función reenvía la referencia.
Sobrescribir un valor lineal vivo perdería su obligación pendiente, por lo que
el verificador rechaza esa asignación, incluso a través de un campo.

Un `.clone()` explícito sigue el contrato de clonación del tipo seleccionado.
Para un registro ordinario sin un método `clone` declarado, el verificador inspecciona los
tipos de sus campos antes de permitir que la VM copie el registro externo. Una referencia
exclusiva, un recurso afín o un registro anidado con almacenamiento escribible
impide esta clonación implícita. Para dar a un valor anidado un propietario independiente,
define un método `clone` que construya el valor externo y copie sus campos
propios. Un método declarado con receptor mutable requiere acceso exclusivo.
La clonación campo por campo sigue preservando cualquier compartición especificada por esos
campos: un clon de `Shared<T>` conserva la misma celda, y una referencia copiada
conserva el mismo referente. Consulta [derivaciones](/es/docs/language/meta/derives#clone)
para el estado y la semántica separados del generador.

Las llamadas de origen síncronas con declaraciones completas de parámetros establecen un
propietario en la frontera del argumento. Los lugares copiables conservan al propietario de su llamador
mediante una copia de valor declarada; los valores afines transfieren la propiedad, y los
temporales frescos pasan directamente. Tanto los parámetros de valor inmutables como los mutables se
limpian al retornar. Un parámetro devuelto conserva su obligación, mientras que un campo
o elemento devuelto se copia antes de que su parámetro contenedor se limpie.
Las referencias y las direcciones crudas no transfieren la propiedad de su referente.

El intérprete copia funciones y clausuras vacías, incluidas las almacenadas en
registros y variantes, solo después de verificar el productor real, la firma
semántica y el recibo de entorno vivo. Un tipo de función por sí solo es insuficiente.
Las copias locales y llamadas nativas también requieren el productor exacto de entorno vacío;
las sobrescrituras de registros, los puntos de unión de flujo de control y las operaciones intermedias que invalidan
esta información no pueden reutilizarla. Los cuerpos de clausuras declaran explícitamente su
entorno y parámetros de usuario, independientemente de sus nombres generados.

**Límites de implementación:** algunos argumentos de colección interceptados en tiempo de ejecución y
rutas de inicialización repetida aún usan productores de copia más antiguos. Copiar un invocable
dentro de un agregado nativo sigue sin estar soportado porque su carga útil aún no
conserva la evidencia de productor requerida. Los entornos de invocables capturados sin
un ciclo de vida de propiedad demostrado se rechazan durante la copia y la limpieza de parámetros
propios. La limpieza de invocables nativos aún requiere un recibo de propiedad de entorno.
Las convenciones de llamada de archivo incompatibles se rechazan antes de que el cuerpo seleccionado
se ejecute; una declaración por sí sola no certifica la limpieza. Estas fronteras no
califican todas las APIs de colección, ciclos de vida de clausuras ni destrucción nativa.

La limpieza de parámetros tampoco demuestra tiempos de vida de referencias. El verificador puede
aceptar una referencia a un parámetro por valor almacenada en estado propiedad del llamador; esto
no extiende el tiempo de vida del parámetro. Una API que promete aislamiento de
instantánea debe indicar cómo se tratan las referencias, los manejadores compartidos y los componentes
anidados mutables; ni un `.clone()` genérico ni una copia externa exitosa
establecen esa promesa.

## Resumen {#summary}

| Concepto | Sintaxis | Costo |
|---|---|---|
| Referencia gestionada | `&T` | Comprobación CBGR de 1.2–1.7 ns (objetivo ≤ 15 ns) |
| Referencia verificada | `&checked T` | 0 ns |
| Referencia insegura | `&unsafe T` | 0 ns |
| Variantes mutables | `&mut T`, `&checked mut T`, ... | igual que arriba |
| Puntero crudo | `*const T`, `*mut T` | 0 ns, requiere `unsafe` |
| Heap | `Heap<T>` | 1 asignación, encabezado CBGR |
| Shared | `Shared<T>` | 1 asignación, conteo atómico de referencias |

## Detalles internos de asignación {#allocation-internals}

El diseño de asignación nativa usa un **asignador inspirado en mimalloc** con
tres escalas jerárquicas para `Heap<T>`, `Shared<T>` y almacenamiento de respaldo
de colecciones. La asignación AOT generada debe cumplir el
[contrato sin libc](/es/docs/architecture/no-libc-architecture), que aún
requiere comprobar el ejecutable nativo completo. El intérprete anfitrión
puede usar bibliotecas del anfitrión preservando la misma semántica de valores y tiempos
de vida. La estructura siguiente describe el modelo de asignación más que
una ABI de representación estable.

### Jerarquía de tres niveles {#three-tier-hierarchy}

```
Heap (local al hilo)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — por hilo, almacenado en una ranura de contexto TLS. Posee 73 colas
  de páginas más un arreglo de acceso directo para asignaciones ≤ 1 KiB. Sin bloqueos
  en la ruta rápida.
- **Segment** — un bloque de 32 MiB respaldado por un `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Rastrea cuáles
  de sus 512 porciones de 64 KiB están confirmadas y cuáles están programadas
  para purga.
- **Page** — una única clase de tamaño por página. Tres listas libres:
  local al hilo (`free`), local diferida (`local_free`) y
  entre hilos (`xthread_free`, atómica).

### 73 clases de tamaño (espaciado del 12.5 %) {#73-size-classes-12-5-spacing}

| Rango            | Clases | Espaciado |
|---|---|---|
| 8 – 64 B         | 8       | cubos exactos de 8 bytes |
| 80 – 1 024 B     | 16      | logarítmico, 12.5 % |
| 1 280 B – 64 KiB | 32      | logarítmico |
| 80 KiB – 4 MiB   | 16      | logarítmico |
| > 5 MiB          | 1       | cubo `huge` — segmento dedicado |

Clases de asignación:

| Clase  | Tamaño      | Tamaño de página |
|---|---|---|
| small  | ≤ 8 KiB     | 64 KiB    |
| medium | ≤ 64 KiB    | 512 KiB   |
| large  | ≤ 16 MiB    | dedicado  |
| huge   | > 16 MiB    | segmento dedicado |

### Ruta rápida (~7 instrucciones) {#fast-path-7-instructions}

Para una asignación pequeña la secuencia es: cargar `CURRENT_HEAP` desde TLS,
indexar el arreglo de acceso directo por tamaño en palabras, extraer la cabeza de la
lista libre local al hilo e incrementar `used`. Sin atómicos, sin bloqueos, sin
llamadas al sistema.

### Liberaciones entre hilos {#cross-thread-frees}

Liberar un bloque cuyo hilo propietario no es el actual empuja el
bloque a `page.xthread_free` con un único CAS. El hilo propietario
drena esa lista de forma perezosa la próxima vez que asigna desde esa página. Esto
mantiene las rutas de liberación simétricas sin rebotar una línea de caché en cada liberación.

### Abandono de segmentos {#segment-abandonment}

Cuando un hilo termina, sus segmentos son **abandonados** en lugar de liberados
— su `thread_id` se establece en 0. Otro hilo que desasigna un
bloque en un segmento abandonado puede reclamar la propiedad mediante CAS y recuperar
las páginas vivas del segmento en su propio heap.

### Purga perezosa {#lazy-purging}

Cuando una página queda vacía, sus porciones se añaden a una `purge_mask` con una
marca de tiempo. Una pasada de purga emite `madvise(MADV_FREE)` (Linux), `MADV_FREE`
(macOS) o `VirtualFree(MEM_DECOMMIT)` (Windows) una vez transcurrida la ventana de
gracia de 10 ms. Esto mantiene el conjunto de trabajo de memoria en RAM
durante picos transitorios de asignación.

### Integración con CBGR {#cbgr-integration}

La asignación devuelve una terna `(ptr, generation, epoch)`:

- el **ptr** identifica la ranura,
- la **generation** es la generación base de la página más el byte de generación del bloque,
- el **epoch** es el valor almacenado cuando se inicializa la página. Una asignación `huge` dedicada usa la generación y la época en su encabezado de segmento.

Un `ThinRef<T>` almacena `(ptr, generation, epoch_caps)` en 16 bytes; al
desreferenciar, vuelve a leer los tres atómicos y falla la comprobación si alguno
ha avanzado. Liberar un bloque incrementa la generación de su ranura, por lo que cualquier
referencia pendiente hacia él ve la discrepancia en su siguiente desreferencia.

### Objetivos de rendimiento {#performance-targets}

| Operación                       | Objetivo |
|---|---|
| asignación pequeña, ruta caliente | < 20 ns |
| asignación pequeña, fría (página nueva) | < 100 ns |
| asignación grande               | < 5 µs |
| liberación local al hilo        | < 15 ns |
| liberación entre hilos          | < 50 ns |
| validación de desreferencia CBGR | < 5 ns |
| sobrecarga de memoria           | < 5 % |

Escalabilidad: rutas rápidas locales al hilo sin contención hasta ~32
núcleos; más allá de eso, domina la recuperación de segmentos abandonados.

Para los detalles internos de CBGR, consulta **[CBGR](/es/docs/language/cbgr)** y
**[Detalles internos de CBGR](/es/docs/architecture/cbgr-internals)**. Para la
contabilidad de costos a nivel de asignador entre niveles de ejecución, consulta
**[Niveles de ejecución → costos de memoria](/es/docs/architecture/runtime-tiers#memory-costs-across-tiers)**.
