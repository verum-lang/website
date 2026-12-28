---
sidebar_position: 19
title: FFI
description: "Documentación de Verum: FFI."
locale: "es"
canonicalId: "language/ffi"
canonicalSha256: "6f0d9ad132fe5ddd"
slug: "/es/docs/language/ffi"
---

# Interfaz de funciones externas (FFI) {#foreign-function-interface}

Verum habla C. Cada frontera FFI utiliza la ABI de C — ni C++, ni
el `extern "Rust"` de Rust, ni un enlace de nivel superior que oculte
el serializado de datos (*marshalling*). Esto es **honestidad semántica**
aplicada a la interoperabilidad: la frontera es un contrato a nivel de sistema,
y Verum se niega a fingir lo contrario.

## Inicio rápido {#quick-start}

Define un registro `@repr(C)` compatible con la ABI de C (`CMetrics`) y con
campos FFI de ancho fijo (`Int64`, `Float64`) listos para cruzar una frontera
`extern "C"`:

```verum
@repr(C)
type CMetrics is {
    samples: Int64,
    sum: Float64,
};

fn mean_c(m: &CMetrics) -> Float64 {
    if m.samples == 0 { 0.0 } else { m.sum / (m.samples as Float64) }
}

fn main() {
    let m = CMetrics { samples: 4, sum: 10.0 };
    assert_eq(mean_c(&m), 2.5);
    print(f"ffi-lang ok: mean={mean_c(&m)}");
}
```

## Bloques `extern "C"` {#extern-c-blocks}

```verum
extern "C" {
    fn malloc(size: Int) -> *mut Byte;
    fn free(ptr: *mut Byte);
    fn printf(fmt: *const Byte, ...) -> Int;
}
```

Declara funciones de C disponibles para Verum. Estas declaraciones no
generan código — describen la firma del símbolo externo.

:::caution{title="Un Text no es una cadena de C"}

Una llamada variádica funciona — `snprintf(buf, 32, fmt, 42)` devuelve 2 y
escribe `42` en ambos niveles —, pero el argumento de formato anterior es un
`const char *` de C, y `Text.as_ptr()` no le proporciona uno. `Text` tiene
prefijo de longitud sin terminador, por lo que la función llamada lee más allá
del final hasta encontrar un byte cero en algún lugar del montículo (*heap*).

El fallo depende de la memoria adyacente del montículo, lo que lo hace
fácil de pasar por alto. Cadenas de idéntica longitud pueden comportarse de
forma distinta según el byte que casualmente les siga en memoria:

```
"%ld"      funciona si le sigue un 0      "%d"       funciona si le sigue un 0
"%ld-x"    funciona si le sigue un 0      "abcde"    funciona si le sigue un 0
"%ld-%ld"  lee más allá del final en los bytes adyacentes
```

Construya usted mismo la cadena de C con un byte `0` explícito,
o pase una porción de bytes (*byte slice*) junto con su longitud cuando la
función llamada acepte una.

:::

:::note{title="Anchos en la cola variádica"}

Los argumentos de la cola no tienen tipos declarados, por lo que viajan con
los anchos propios de Verum: `Int` como 64 bits y `Float` como 64 bits. Eso
coincide con lo que leen `%ld`, `%lld`, `%f` y `%p`. **No** coincide con
`%d`, que lee 32 bits — y el truncamiento es silencioso:

```
%d   con 4294967338   imprime 42
%ld  con 4294967338   imprime 4294967338
```

Use el especificador de 64 bits, o reduzca usted mismo el valor antes de la
llamada.

:::

## Convención de llamada {#calling-convention}

```verum
@extern("C", calling_convention = "stdcall")
fn win_api_call(x: Int) -> Int;
```

Convenciones de llamada: `C`, `stdcall`, `fastcall`, `sysv64`, `system`,
`interrupt` y `naked` (para interoperabilidad con ensamblador).

## Exponer Verum a C {#exposing-verum-to-c}

```verum
@extern("C")
public fn verum_add(a: Int, b: Int) -> Int {
    a + b
}
```

Una `public fn` anotada con `@extern("C")` se emite con enlace de C. Su nombre
debe ser un identificador de C válido.

## Contratos de frontera {#boundary-contracts}

Toda frontera FFI debe declarar un contrato de frontera — no solo tipos,
sino garantías:

```verum
ffi MyLib {
    @extern("C")
    fn my_lib_process(
        input: *const Byte,
        len:   Int,
        out:   *mut Byte,
    ) -> Int;

    requires      len >= 0 && len <= 1024;
    requires      !out.is_null();
    ensures       result >= 0 => bytes_written_up_to(out, result);
    memory_effects = Reads(input);
    memory_effects = Writes(out);
    thread_safe   = true;
    errors_via    = ReturnCode(result < 0);
    @ownership(transfer_to = "caller")
}
```

Componentes del contrato:

- **`requires`** — precondiciones que quien llama debe garantizar.
- **`ensures`** — poscondiciones que la biblioteca promete.
- **`memory_effects`** — qué lee, escribe, asigna o libera la llamada.
  Opciones:
  - `Pure` — sin efectos secundarios de memoria (lecturas, escrituras, asignaciones o liberaciones).
  - `Reads(path, ...)` — lee de las regiones de memoria indicadas (el analizador sintáctico actual acepta rutas separadas por comas; `grammar/verum.ebnf` recoge la forma base de una sola ruta).
  - `Writes(path, ...)` — escribe en las regiones de memoria indicadas.
  - `Allocates` — asigna nueva memoria en el montículo (quien llama asume la propiedad).
  - `Deallocates(path)` — libera la memoria en `path`.
  - Combinado con `+`: `Reads(input) + Writes(out) + Allocates`.
- **`thread_safe`** — booleano. Si la llamada es segura para invocarse
  de forma concurrente sin sincronización externa.
- **`errors_via`** — cómo se notifican los errores:
  - `None` — infalible.
  - `Errno` — `errno` local al hilo.
  - `ReturnCode(pattern)` — valor de retorno centinela. El analizador sintáctico actual también acepta expresiones de comparación como `ReturnCode(result < 0)` («los valores de retorno negativos son errores») junto con las formas de patrón de `grammar/verum.ebnf`.
  - `ReturnValue(expr)` — la llamada devuelve un valor distinguido; si es
    igual a `expr`, se ha señalado un error. El sufijo opcional `with Errno`
    indica que `errno` contiene el código de error:
    `ReturnValue(0) with Errno` (o comprobar `result.is_null()` para retornos de puntero).
  - `Exception` — frontera de desenrollado/excepción externa en la gramática del protocolo de errores FFI (`extern "C++"` en sí no está soportado; envuelva las bibliotecas de C++ en una capa intermedia `extern "C"`).
- **`@ownership(...)`** — declara un único modo de propiedad para la frontera:
  - `transfer_to = "caller"` — la llamada devuelve un recurso en propiedad;
    quien llama debe liberarlo.
  - `transfer_from = "caller"` — la llamada toma la propiedad de un argumento;
    quien llama no debe volver a usarlo.
  - `borrow` — sin cambio de propiedad; quien llama conserva la propiedad.
  - `shared` — ambos lados mantienen una vista con conteo de referencias.

Estos contratos se convierten en obligaciones SMT en cada punto de llamada.

## Punteros sin procesar {#raw-pointers}

```verum
*const T            // puntero inmutable sin procesar
*mut T              // puntero mutable sin procesar
*volatile T         // lectura volátil
*volatile mut T     // escritura volátil
```

- Desreferenciar requiere `unsafe`.
- Un puntero sin procesar puede ser nulo — construye uno con `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` y compruébalo con `ptr.is_null()` (Verum no tiene palabra clave `null`).
- Sin protección CBGR — son direcciones puras.
- **Parámetros de salida mutables en alias de punteros**: tomar
  `&mut handle as *mut Handle` sobre una variable local o parámetro mutable cuyo
  tipo es un alias de puntero crudo (como `type Handle is *mut Byte;` o
  `PthreadT`) direcciona la ranura de pila del enlace y no el valor de puntero
  almacenado. Las funciones de C que rellenan un parámetro de salida
  (`*mut Handle`) escriben el nuevo manejador directamente en el enlace del
  invocador tanto en Nivel 0 como en Nivel 1 AOT, mientras que los préstamos
  inmutables (`&ptr`) siguen haciendo cumplir el acceso de solo lectura.

## Disposición en memoria {#layout}

Los tipos que cruzan la frontera FFI deben tener una disposición estable. Use
`@repr(C)`:

```verum
@repr(C)
type CStruct is {
    id:      Int32,
    name:    *const Byte,   // UTF-8 terminado en nulo
    padding: [UInt8; 4],
};
```

Los campos de arreglo de tamaño fijo en línea `[T; N]` dentro de registros
`@repr(C)` y registros referenciados externamente conservan con exactitud la
extensión, alineación y almacenamiento de elementos de la ABI de C tanto en la
compilación desde fuente como en el formato de transmisión VBC serializado,
incluidos los arreglos de registros y los arreglos anidados. La resolución de
disposición se expande a través de alias de tipo declarados (como
`type CcBytes is [Byte; 20];`), nuevos tipos (*newtypes*) transparentes de un
solo campo (`type Handle is (*mut Byte);`), enumeraciones unitarias con una
representación entera explícita (`@repr(UInt8)`, `@repr(Int32)` y otras
representaciones enteras de ancho fijo), módulos en línea anidados y
declaraciones de función única `@ffi("...") extern fn`, además de bloques
`extern "C"` y `ffi`.

El intérprete realiza el serializado (*marshalling*) en ambas direcciones entre
la disposición de C declarada y el almacenamiento vivo de elementos de Verum; un
arreglo fijo en línea se dispone directamente dentro del registro en lugar de
sustituirse por un puntero.

La validación de disposición falla de forma segura en tiempo de compilación en
lugar de fabricar silenciosamente campos del tamaño de un puntero:

- Las extensiones de los arreglos deben resolverse a constantes positivas dentro
  del límite de tamaño de disposición, y el anidamiento de agregados y la
  expansión de alias están acotados en profundidad (como máximo 8 niveles).
- Los tipos de campo no compatibles con C —`Tuple`, `Slice` sin tamaño fijo,
  `Text`, tipos genéricos, rutas de tipo sin resolver, tipos suma sin un
  `@repr(...)` entero explícito, alias de tipo cíclicos o demasiado profundos y
  registros recursivos por valor— producen errores en tiempo de compilación.
- Los arreglos fijos `[T; N]` (directamente o a través de un alias de tipo) no
  pueden pasarse ni devolverse por valor en firmas de funciones externas. Pase
  en su lugar un puntero o una referencia: `&[T; N]`, `&mut [T; N]`,
  `&unsafe [T; N]`, `*const [T; N]` y `*mut [T; N]` siguen siendo parámetros de
  puntero válidos.

En objetivos ARM y x86 de 64 bits, un llamador AOT puede prestar un registro
`@repr(C)` plano construido localmente, compuesto por campos booleanos y enteros,
a una función externa de firma fija. El compilador dispone cada campo en su
desplazamiento de C declarado. Para un parámetro mutable copia los campos de
vuelta tras la llamada. Por ejemplo, `kevent` en Darwin informa cuatro bytes
disponibles para una tubería que contiene cuatro bytes. Su filtro con signo y
el valor de usuario completo de tamaño de puntero llegan a quien llama.

El backend nativo AOT debe poder identificar la asignación del registro y hacer
coincidir sus nombres y tipos de campo declarados. La reducción nativa falla de
forma segura —en lugar de pasar cabeceras de objeto de Verum sin procesar— en
retornos de agregados por valor, parámetros de agregados por valor que requieran
adaptación de campos, llamadas a agregados variádicas o indirectas sin adaptar,
registros con almacenamiento desconocido y disposiciones con arreglos en línea o
registros anidados que requieran conversión.

`@repr(transparent)` para envoltorios de nuevo tipo (*newtype*):

```verum
@repr(transparent)
type Handle is (*mut Byte);
```

## Interoperabilidad de cadenas {#string-interop}

Las cadenas de C son `*const Byte` (terminadas en nulo). Verum no tiene
`from_c_str`: un puntero no es una porción (*slice*), así que usted suministra
la longitud y decodifica explícitamente.

```verum
mount core.intrinsics.memory.{slice_from_raw_parts};

let c: *const Byte = ...;
let bytes          = unsafe { slice_from_raw_parts(c, len) };
let text: Text     = Text.from_utf8(bytes)?;
```

`Text.from_utf8` devuelve `Result<Text, Utf8Error>` — la validación es un
valor que usted maneja, no algo que ocurra de forma invisible durante una
conversión. `Text.from_utf8_lossy` sustituye en su lugar con caracteres de
reemplazo. Las secuencias de bytes sin procesar no terminadas en nulo usan
`&unsafe [Byte]`.

## Retrollamadas {#callbacks}

Pase una función de Verum con nombre a un parámetro de tipo función de una
declaración `extern "C"`. El compilador nativo utiliza los tipos de parámetro y
de resultado para generar el punto de entrada de C. El siguiente comparador
recibe dos punteros a bytes vivos y devuelve un `Int32` negativo, cero o
positivo.

```verum
extern "C" {
    fn bsearch(key: *const Byte, base: *const Byte, count: USize, width: USize,
               compare: fn(*const Byte, *const Byte) -> Int32) -> *mut Byte;
}

fn compare_bytes(left: *const Byte, right: *const Byte) -> Int32 {
    let a = @intrinsic("load_byte", left as Int);
    let b = @intrinsic("load_byte", right as Int);
    if a < b { -1 } else if a == b { 0 } else { 1 }
}
```

Una retrollamada (*callback*) puede recibir punteros sin procesar y valores
escalares compatibles. Sus argumentos y valor de retorno deben coincidir con
la firma de C declarada. La entrada nativa tiene tiempo de vida de programa.
Quien llama debe mantener vivos todos los datos alcanzados a través de un
puntero durante cada invocación. El estado capturado, los contextos en tiempo
de ejecución, las funciones asíncronas, las firmas que lanzan errores y los
agregados pasados por valor requieren una interfaz diferente.

## Integración con el sistema de compilación {#build-system-integration}

`Verum.toml` (`verum.toml` en minúsculas se acepta como respaldo heredado):

```toml
[linker]
library_paths = ["/usr/local/lib"]
libraries = ["ssl", "crypto"]
extra_flags = ["-Wl,--as-needed"]

[linker.linux]
libraries = ["ssl", "crypto"]

[linker.macos]
extra_flags = ["-framework", "Security"]

[linker.windows]
libraries = ["kernel32", "user32"]
```

O utilice un script de compilación para configuraciones complejas. Véase
**[Sistema de compilación](/es/docs/tooling/build-system)**.

## Lo que Verum no hace {#what-verum-does-not-do}

- **Sin bindgen**: Verum no autogenera enlaces FFI a partir de cabeceras de C.
  Enlazar una biblioteca de C es un acto deliberado de redacción de contratos.
- **Sin `extern "C++"`**: C++ y su zoológico de ABIs quedan fuera de alcance.
  Envuelva C++ en una capa intermedia de C.
- **Sin serializado automático**: `Text` no se convierte silenciosamente en
  `char*`. Usted escribe la conversión.

## Ejemplo práctico — un enlace mínimo a `libsodium` {#worked-example-a-minimal-libsodium-binding}

```verum
ffi Sodium {
    @extern("C")
    fn sodium_init() -> Int;

    @extern("C")
    fn randombytes_buf(buf: *mut Byte, size: Int);

    @extern("C")
    fn crypto_secretbox_easy(
        ciphertext: *mut Byte,
        message:    *const Byte,
        message_len: Int,
        nonce:      *const Byte,
        key:        *const Byte,
    ) -> Int;

    requires      message_len >= 0;
    memory_effects = Reads(message, nonce, key);
    memory_effects = Writes(ciphertext);
    thread_safe   = true;
    errors_via    = ReturnCode(result != 0);
    @ownership(borrow)
}

const KEY_BYTES:     Int = 32;
const NONCE_BYTES:   Int = 24;
const MAC_BYTES:     Int = 16;
const MAX_MSG_BYTES: Int = 1024;

// Los búferes de bytes FFI DEBEN cruzar las fronteras de C como arreglos
// empaquetados `[Byte; N]` (o subporciones `&[Byte]` / `&mut [Byte]` respaldadas
// por almacenamiento de bytes empaquetado), nunca `List<Byte>.as_mut_ptr()`,
// porque `List<Byte>` almacena ranuras NaN-boxed de 8 bytes en lugar de bytes
// `uint8_t` contiguos.
public fn seal(message: &[Byte], key: &[Byte; 32]) -> List<Byte> {
    assert(message.len() <= MAX_MSG_BYTES);
    assert(Sodium.sodium_init() >= 0);

    let mut nonce: [Byte; NONCE_BYTES] = [0_u8; NONCE_BYTES];
    unsafe {
        Sodium.randombytes_buf((&mut nonce[..]).as_mut_ptr(), NONCE_BYTES);
    }

    let out_len = message.len() + MAC_BYTES;
    let mut out_buf: [Byte; MAX_MSG_BYTES + MAC_BYTES] = [0_u8; MAX_MSG_BYTES + MAC_BYTES];
    let rc = unsafe {
        Sodium.crypto_secretbox_easy(
            (&mut out_buf[0..out_len]).as_mut_ptr(), message.as_ptr(), message.len(),
            (&nonce[..]).as_ptr(), (&key[..]).as_ptr(),
        )
    };
    assert(rc == 0);

    let mut framed: List<Byte> = List.with_capacity(NONCE_BYTES + out_len);
    let mut i = 0;
    while i < NONCE_BYTES {
        framed.push(nonce[i]);
        i = i + 1;
    }
    let mut j = 0;
    while j < out_len {
        framed.push(out_buf[j]);
        j = j + 1;
    }
    framed
}
```

Cada bloque `unsafe` tiene un alcance acotado, el contrato de frontera fija
qué lee y qué escribe la biblioteca, y el SMT descarga el `requires` en cada
punto de llamada. Véase **[Recetario → FFI](/es/docs/cookbook/ffi)** para un
recorrido completo que incluye traducción de errores.

## Véase también {#see-also}

- **[Recetario → FFI](/es/docs/cookbook/ffi)** — recorrido integral con
  traducción de errores a través de la frontera.
- **[Lenguaje → atributos](/es/docs/language/attributes)** — `@extern`,
  `@repr`.
- **[Biblioteca estándar → sys](/es/docs/stdlib/sys)** — la capa de arranque
  del núcleo V-LLSI, que utiliza la misma maquinaria FFI.
- **[Arquitectura → codegen](/es/docs/architecture/codegen)** — cómo el
  backend LLVM emite trampolines FFI.
