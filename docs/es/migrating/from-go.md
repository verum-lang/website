---
sidebar_position: 3
title: Desde Go
description: Para desarrolladores de Go — mapeo de modismos a Verum.
locale: "es"
canonicalId: "migrating/from-go"
canonicalSha256: "db85ac330a147445"
slug: "/es/docs/migrating/from-go"
---

# Migración desde Go {#migrating-from-go}

Go y Verum comparten el gusto por los núcleos pequeños y las dependencias explícitas.
Verum va más allá en el eje del sistema de tipos (los genéricos son de primera clase,
los tipos suma son reales, los errores son valores pero mejores).

:::tip{title="Los 5 primeros errores de compilación que encuentran los desarrolladores de Go"}
1. **Literales de cadena frente a `&Text` (`E400`):** `"hello"` tiene tipo `Text`; pasa `&"hello"` cuando una función espere `&Text`.
2. **Sin valores cero implícitos ni `nil`:** inicializa cada campo de registro explícitamente y modela los valores ausentes con `Maybe<T>` (`Maybe.Some(v)` / `Maybe.None`).
3. **Palabras cortas reservadas (`E071`):** nombres como `view`, `checked`, `is` y `match` no pueden usarse como identificadores de variables locales.
4. **Firmas explícitas de error y dependencia:** propaga errores con `?` sobre `Result<T, E>` y declara dependencias en tiempo de ejecución mediante `using [Logger, Database]` en lugar de globales ocultos.
5. **Pruebas y verificación:** coloca funciones `@test` en `tests/*.vr` (`verum test`) y ejecuta `verum verify` para demostrar cláusulas de refinamiento y contrato.
:::

## Inicio rápido {#quick-start}

Ejecuta este ejemplo para comparar los tipos suma de Verum, `Result<T, E>` y el `match` exhaustivo frente a los retornos `(T, error)` de Go:

```verum
/// Sum types, `Result`, and pattern matching replacing Go's `(T, error)` pairs and sentinel errors.
type ParseErr is Empty | OutOfRange(Int);

fn validate_port(port: Int) -> Result<Int, ParseErr> {
    if port == 0 {
        return Result.Err(ParseErr.Empty);
    }
    if port < 1 || port > 65535 {
        return Result.Err(ParseErr.OutOfRange(port));
    }
    Result.Ok(port)
}

fn main() {
    let ok = validate_port(8080);
    let bad = validate_port(70000);
    assert(bad is Result.Err(ParseErr.OutOfRange(70000)));
    match ok {
        Result.Ok(port) => {
            assert_eq(port, 8080);
            print(f"validated port={port}");
        }
        Result.Err(_) => panic("unexpected error"),
    }
}
```

## Referencia rápida {#quick-reference}

| Go | Verum |
|---|---|
| `type Foo struct { X int }` | `type Foo is { x: Int };` |
| `type Foo interface { Bar() }` | `type Foo is protocol { fn bar(&self); };` |
| `type MyInt int` (tipo con nombre) | `type MyInt is (Int);` (newtype) |
| `[]T`, slice | `List<T>` — dinámico; `&[T]` slice prestado |
| `[N]T`, arreglo | `[T; N]` |
| `map[K]V` | `Map<K, V>` |
| `chan T` (con búfer) | `let (tx, rx) = bounded<T>(N)` |
| `chan T` (sin búfer) | lo más cercano es `bounded<T>(1)` — la capacidad debe ser positiva |
| `go f()` | `spawn f()` |
| `select { case ... }` | `select { v = arm.await => ... }` (expresión de palabra clave) |
| `sync.Mutex`, `sync.RWMutex` | `Mutex<T>`, `RwLock<T>` |
| `sync.WaitGroup` | `WaitGroup` |
| `sync.Once` | `Once`, `OnceLock<T>` |
| `ctx.Done()` | cancelación de tareas mediante `nursery` |
| `defer` | `defer` (igual); + `errdefer` para limpieza solo en caso de error |
| `panic` / `recover` | bloque `panic` / `recover` dentro de `try` |
| `func f() (int, error)` | `fn f() -> Result<Int, Error>` |
| `if err != nil { return err }` | operador `?` |
| `errors.Is` / `errors.As` | coincidencia de patrones sobre tipos suma de error |
| `fmt.Printf("x=%d", x)` | `print(f"x={x}")` |
| `fmt.Sprintf(...)` | literal de formato `f"..."` |
| `import "foo/bar"` | `mount foo.bar` |
| `package foo` | ruta del módulo determinada por la estructura de directorios |
| `unsafe.Pointer` | `&unsafe T` o `*const Byte` |

---

## Estructuras e interfaces {#structs-interfaces}

```go
// Go
type User struct {
    ID    int
    Name  string
    Email string
}

type Stringer interface {
    String() string
}

func (u User) String() string {
    return fmt.Sprintf("User(%d, %s)", u.ID, u.Name)
}
```

```verum
// Verum
type User is { id: Int, name: Text, email: Text };

type Stringer is protocol { fn to_string(&self) -> Text; };

implement Stringer for User {
    fn to_string(&self) -> Text {
        f"User({self.id}, {self.name})"
    }
}
```

**`implement` explícito** — Verum no satisface interfaces automáticamente según la
forma del conjunto de métodos. Esto detecta errores tipográficos, documenta la
intención y hace que las herramientas sean drásticamente más rápidas.

---

## Tipos suma (lo que le falta a Go) {#sum-types-the-thing-go-lacks}

En Go, las uniones etiquetadas se simulan con interfaces o cargas útiles
`interface{}`. En Verum, son ciudadanos de primera clase:

```verum
type Shape is
    | Circle { radius: Float }
    | Rectangle { w: Float, h: Float };

fn area(s: Shape) -> Float {
    match s {
        Shape.Circle { radius }     => 3.14 * radius * radius,
        Shape.Rectangle { w, h }    => w * h,
    }
}
```

`match` es **exhaustivo** — el compilador rechaza cualquier `match` no exhaustivo.

---

## Goroutines → tareas {#goroutines-tasks}

```go
go func() { work() }()
```

```verum
spawn async { work() };
```

`spawn` devuelve un `JoinHandle<T>` (como un canal acotado de Go de 1
valor) sobre el cual puedes hacer `.await`, recuperando tanto el valor como la información de pánico.

### Concurrencia estructurada {#structured-concurrency}

Esta es la mayor mejora. El `go f()` de Go tiene semántica de «disparar y
olvidar»; `nursery` en Verum delimita el tiempo de vida de las tareas:

```verum
async fn do_all(items: &List<T>) -> List<U> {
    nursery {
        let handles = items.iter()
            .map(|x| spawn process(x.clone()))
            .collect();
        join_all(handles).await
    }
    // ^ garantizado: toda tarea lanzada habrá finalizado en este punto.
}
```

Sin «fontanería de contexto» — la cancelación se propaga por el ámbito
`nursery` automáticamente.

---

## Canales {#channels}

```go
ch := make(chan int, 10)
go func() { ch <- 42 }()
val := <-ch
```

```verum
let (tx, mut rx) = bounded<Int>(10);
spawn { tx.send(42).unwrap(); };
let val = rx.recv().unwrap();
```

A diferencia de Go, la forma bloqueante y la forma suspensiva son MÉTODOS DIFERENTES —
nada es asíncrono implícitamente. `send` / `recv` bloquean el hilo del mismo modo
que una operación de canal en Go bloquea una goroutine; `send_async(v).await` y
`recv_fut().await` son las formas que ceden el control al ejecutor:

```verum
spawn async move { tx.send_async(42).await.unwrap(); };
let val = rx.recv_fut().await.unwrap();
```

Los constructores:

- MPSC — `bounded<T>(N)` acotado, `channel<T>()` no acotado. Ambos devuelven
  `(Sender<T>, Receiver<T>)`; `bounded_channel` y `unbounded_channel`
  son alias.
- Difusión (fan-out) — `broadcast_channel<T>(N)` proporciona
  `(BroadcastSender<T>, BroadcastReceiver<T>)`; `tx.subscribe()` entrega
  receptores adicionales.
- Uso único — `oneshot<T>()` proporciona
  `(OneshotSender<T>, OneshotReceiver<T>)`.

### `select` {#select}

```go
select {
case v := <-ch1: handle(v)
case v := <-ch2: handle(v)
case <-time.After(5 * time.Second): timeout()
}
```

```verum
select {
    v = rx1.recv_fut().await => handle(v),
    v = rx2.recv_fut().await => handle(v),
    _ = sleep(5.secs()).await => timeout(),
}
```

---

## Los errores son valores {#errors-are-values}

Sin `err != nil`. Usa `Result<T, E>`:

```go
// Go
file, err := os.Open(path)
if err != nil {
    return err
}
defer file.Close()
```

```verum
// Verum
let file = File.open(path)?;
// file se libera automáticamente (lo que lo cierra) al final del ámbito.
```

El operador `?` hace el trabajo. Para limpieza de recursos que no debe ejecutarse si hay
error: `defer`. Limpieza solo en caso de error: `errdefer`.

---

## Tipos de error {#error-types}

```go
// Go: basado en cadenas o type switch
if errors.Is(err, ErrNotFound) { ... }
```

```verum
// Verum: coincidencia de patrones sobre el tipo suma de errores
match result {
    Result.Err(Error.NotFound(path))   => handle_not_found(path),
    Result.Err(Error.PermissionDenied) => handle_denied(),
    Result.Err(e)                      => handle_other(e),
    Result.Ok(value)                   => use_value(value),
}
```

---

## Genéricos {#generics}

Los genéricos de Go (1.18+) se acercan a los de Verum. Diferencias:

- Sintaxis de restricciones: `T Comparable` → `T: Eq + Ord`.
- Restricciones negativas: `T: Send + !Sync` — sin equivalente en Go.
- De orden superior: `<F<_>: Functor>` — sin equivalente en Go.
- Tipos asociados: de primera clase en Verum.

---

## Paquetes {#packages}

| Go | Verum |
|---|---|
| `package foo` | Implícito — determinado por el directorio |
| `import "foo/bar"` | `mount foo.bar` |
| Funciones `init()` | Función de inicialización explícita llamada desde `main()` (o `OnceLock<T>` diferido) |
| `go.mod` | `Verum.toml` (también acepta `verum.toml`) |
| `go.sum` | `Verum.lock` |
| `go mod tidy` | `verum deps` / resolución del lockfile en `verum build` |
| `go get example.com/pkg` | `verum deps add pkg` |
| `go test` | `verum test` |
| `go build` | `verum build` |

Los cogs (paquetes de Verum) siguen la regla de huérfanos: una implementación
debe residir en el cog que define el protocolo o el tipo implementador. Usa
envoltorios newtype para el código puente entre cogs. Las implementaciones
solapadas sin `@specialize` se rechazan con `error<E405>` bajo la coherencia
`strict` predeterminada; las implementaciones huérfanas no solapadas emiten
actualmente una advertencia `[coherence]`.

---

## Sin `nil` {#no-nil}

`nil` no existe. Usa `Maybe<T>` para valores opcionales:

```verum
type User is { id: Int, name: Text, manager: Maybe<Heap<User>> };

match user.manager {
    Maybe.Some(m) => print(f"manager: {m.name}"),
    Maybe.None    => print("top-level"),
}
```

Sin desreferencias de punteros `nil` por construcción.

---

## Rendimiento {#performance}

- **Referencias CBGR (presupuesto de diseño < 15 ns, normalmente unos pocos
  nanosegundos por comprobación)**: tienen aproximadamente el coste de una
  comprobación de límites en Go — mucho más barato que incrementar un conteo de
  referencias. El análisis de escape elimina la comprobación por completo en las
  referencias que pueden promoverse a `&checked T`.
- **Binarios nativos mediante LLVM** con optimización agresiva — orientados a la
  paridad nativa con C.
- **Sin GC.** Gestión de memoria mediante RAII + CBGR. Sin pausas de recolección de basura.
- **`Mutex<T>` está respaldado por el SO (futex)**: `core.sync.mutex.Mutex<T>`
  bloquea el hilo del sistema operativo en caso de contención, con baja sobrecarga
  sin contención y sin espera activa. Evita mantener un guardia de `Mutex<T>` a través
  de puntos `.await`; usa canales asíncronos (`bounded<T>` / `channel<T>`) para
  coordinación no bloqueante entre tareas.

---

## Herramientas {#tooling}

| Go | Verum |
|---|---|
| `go test ./...` | `verum test` |
| `go build -race` | Prevención estática de carreras de datos mediante CBGR, exclusividad de `&mut` y `Send`/`Sync` (`verum check` / `verum build`) |
| `go fmt` | `verum fmt` |
| `go vet` | `verum lint` |
| `golangci-lint` | `verum lint` (suite de linter) |
| `godoc -http` | `verum doc --open` |
| `pprof` | `verum profile` (tiempos de fases del compilador y modelo estático de costes CBGR) |
| `go test -bench` | `verum bench` |
| `testing/quick`, `gopter` | `@property` (integrado) |
| `go test -coverprofile=cover.out` | `verum test --coverage` (instrumenta contadores de funciones; la exportación a archivo aún no está implementada) |
| `delve` (depurador) | `verum dap` (servidor DAP) |

---

## Pruebas {#testing}

Las primitivas de pruebas de Verum viven en atributos, no en convenciones de
nomenclatura:

```go
// Go
package mypkg

import "testing"

func TestAddCommutes(t *testing.T) {
    if 1+2 != 2+1 { t.Errorf("not commutative") }
}

func BenchmarkParse(b *testing.B) {
    for i := 0; i < b.N; i++ { Parse("foo") }
}
```

```verum
// Verum
@test
fn add_commutes() {
    assert_eq(1 + 2, 2 + 1);
}

@bench
fn parse_short() {
    let mut n: Int = 0;
    while n < 10_000 {
        let _ = parse(&"foo");
        n = n + 1;
    }
}
```

Las pruebas de propiedades son de primera clase — sin código repetitivo de `testing/quick`
ni importación de `gopter`:

```verum
@property
fn add_commutes(a: Int, b: Int) {
    assert_eq(a + b, b + a);
}
```

Diferencias destacables:

- **Sin parámetro `t *testing.T`** — las aserciones entran en pánico y el ejecutor
  captura el pánico. El modelo sigue la forma de libtest, no la de `testing.T`.
- **`@test_case(args…)` en lugar de bucles dirigidos por tablas** — cada fila
  se convierte en su propia entrada de prueba (`name[0]`, `name[1]`, …) para que un fallo
  apunte al caso exacto.
- **Las pruebas viven bajo `tests/`**, no junto al código de producción con el
  sufijo `_test.go`.
- **Salida para CI**: `verum test --format junit | tap | sarif | json`
  viene integrado. Sin adaptadores estilo `gotestsum`.

La referencia completa se encuentra en **[Herramientas → Pruebas](/es/docs/tooling/testing)**;
el recorrido en **[Tutoriales → Recorrido de pruebas](/es/docs/tutorials/testing-walkthrough)**
refleja el ciclo guiado por pruebas que esperaría un desarrollador de Go.

---

## Primeros escollos habituales {#common-first-pain-points}

1. **«¿Por qué protocolos y no duck typing?»** — los bloques `implement` explícitos
   dejan clara la intención y detectan errores tipográficos.
2. **«¿Dónde está `context.Context`?»** — usa el sistema de contextos de Verum:
   `using [Logger, Database, Clock]` en la firma y `provide` en
   el invocador. Sin propagación manual.
3. **«¿Dónde está `error` como segundo valor de retorno?»** — `Result<T, E>`
   es un único valor de retorno; `?` es la fontanería de errores.
4. **«¿Por qué `Sender<T>` es clonable?»** — los canales de Verum son MPSC
   (múltiples productores, un único consumidor); clona el emisor y conserva el
   receptor. Los canales de Go son MPMC por defecto (un compromiso distinto).

---

## Véase también {#see-also}

- **[Recorrido del lenguaje](/es/docs/getting-started/tour)**
- **[Tipos de refinamiento](/es/docs/language/refinement-types)** — tipos que
  hacen el modelado de dominio por ti.
- **[Concurrencia estructurada](/es/docs/language/async-concurrency#nursery-structured-concurrency)**
  — la parte que Go está incorporando mediante propuestas experimentales; Verum ya la tiene.
