---
sidebar_position: 8
title: Tipos lineales y afines
description: Recursos de exactamente una vez y de a lo sumo una vez a nivel de tipos, aplicados en tiempo de compilación sin costo en tiempo de ejecución.
locale: "es"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/es/docs/language/linearity"
---

# Linealidad — tipos lineales y afines {#linearity-linear-and-affine-types}

> **En resumen.** Un valor *lineal* debe consumirse **exactamente una vez**. Un
> valor *afín* puede consumirse **a lo sumo una vez**. Un valor ordinario
> es **irrestricto** (usado cero o más veces). La linealidad es una
> propiedad de tiempo de compilación; desaparece en tiempo de ejecución.

```verum
type affine FileHandle is { fd: Int };   // puede descartarse, no puede duplicarse
type linear Promise<T> is { pending: Shared<Cell<T>> }; // debe resolverse
type Point is { x: Int, y: Int };        // ordinario — duplicable/descartable libremente
```

:::caution{title="Limpieza de recursos"}
Los modificadores de recursos restringen cómo puede usarse un valor; no
establecen, por sí mismos, que su destructor se ejecute correctamente en cada
ruta de ejecución. Tanto el intérprete como AOT nativo admiten la
desestructuración de tuplas afines y lineales con propiedad
(`let (key, value) = entry;`, incluido el patrón parcial `(key, _)`), y el
intérprete admite transferencias desde variables locales afines resueltas hacia
registros y variantes. Las llamadas genéricas, la propiedad en pools y la
destrucción automática general en programas nativos siguen siendo incompletas.
Consulta el contrato de limpieza de la API afectada antes de depender de la
salida de ámbito para cerrar un descriptor o liberar un bloqueo.
Consulta el [estado de implementación](#implementation-status).
:::

## Inicio rápido {#quick-start}

Declara un recurso `affine` (retirado de forma segura al salir del ámbito) junto
con un recurso `linear` (`OneTimeTicket`) que debe consumirse exactamente una
vez mediante `redeem`:

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## ¿Por qué linealidad? {#why-linearity}

La mayoría de los sistemas de tipos rastrean **qué** es un valor. La linealidad añade
una pregunta ortogonal: **cuántas veces** puedes usarlo. Esa es
exactamente la pregunta que te haces cuando un valor representa un *recurso*:

| Recurso | Problema sin linealidad | Contrato de recurso deseado |
|---|---|---|
| Descriptor de archivo | Doble cierre / fuga | El cierre se ejecuta **exactamente** (lineal) o **a lo sumo** (afín) una vez |
| Guarda de bloqueo | Desbloquear dos veces / nunca | `MutexGuard` no puede escapar de la región que tomó el bloqueo |
| Conexión de red | Fuga de sockets | Cada `Connection` termina en `.close()` — estáticamente |
| Transacción de base de datos | Doble confirmación accidental | `Tx` consumido por `commit()` o `rollback()`, nunca ambos |
| Nonce criptográfico | Reutilización de nonce | `Nonce` es lineal — reutilizarlo es un error de tipo |
| Capacidad física | Duplicación accidental | `AdminToken` usado una vez por operación |
| Búfer de GPU | Liberación tras desmapeo | El mapeo consume el búfer, el desmapeo lo restaura |
| Emisor de un solo disparo | Enviar dos veces | `oneshot.Sender<T>` se mueve a `.send(v)` y desaparece |

La respuesta de Verum — inspirada en la **teoría de tipos subestructurales** (Girard,
Wadler) y en **Linear Haskell** — es un atributo de primera clase en la
definición del tipo. El compilador entonces se niega a permitirte duplicar o
descartar valores que no deben duplicarse ni descartarse.

### Comparación con alternativas {#compared-with-alternatives}

| Enfoque | Límites | Verum |
|---|---|---|
| Movimiento/préstamo de Rust | La linealidad es implícita: todo tipo que no es `Copy` es afín, no hay forma de prohibir descartes. El trait `Drop` se ejecuta al salir del ámbito. | `linear` explícito fuerza el consumo; `affine` coincide con el predeterminado de Rust. |
| `unique_ptr` de C++ | Sin duplicación, pero los destructores insertados por el compilador implican que **siempre** se descarta — no hay comprobación de «debe consumirse». | `linear` demuestra estáticamente el consumo. |
| `LinearTypes` de Haskell | La linealidad está en la flecha (`a %1 -> b`), no en el tipo. Verboso de propagar. | Linealidad en el **tipo** — se propaga automáticamente a través de registros y variantes. |
| Tipos de sesión (p. ej. `session-haskell`) | DSL separado, difícil de mezclar con código normal. | Los tipos de sesión se convierten en valores lineales ordinarios — un solo modelo. |
| Gestores de recursos en tiempo de ejecución | El doble cierre se detecta en tiempo de ejecución, si acaso. | Detectado por el verificador de tipos antes de que el programa se ejecute. |

## Las tres clases de recurso {#the-three-resource-kinds}

Cada tipo en Verum tiene una **clase de recurso** (*resource kind*) — una clasificación que el
compilador deriva a partir de la definición del tipo.

```
ResourceKind = Copy      // uso irrestricto
             | Affine    // a lo sumo una vez
             | Linear    // exactamente una vez
```

Reglas:

- Un valor ordinario tiene uso **irrestricto**. Para una restricción `T: Copy`,
  el verificador comprueba la implementación canónica de `Copy` frente a los
  campos almacenados y las cargas útiles de variantes. Una referencia inmutable puede
  duplicarse. Se rechazan las referencias exclusivas y las cargas útiles afines o
  lineales. Un campo genérico de tipo `T` requiere evidencia de que `T: Copy`.
  Una especialización de `Drop` puede coexistir cuando sus argumentos de tipo excluyen
  todos los casos cubiertos por `Copy`.
- Un tipo es **Afín** si se declara `affine` **o** algún campo
  es Afín.
- Un tipo es **Lineal** si se declara `linear` **o** algún campo
  es Lineal.

Esta es la *regla de contagio*: los contenedores estructurales **heredan** la
disciplina de recursos más estricta de cualquiera de sus cargas útiles. Es lo que hace que
la linealidad sea componible sin anotaciones.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile es automáticamente Affine — la carga útil de Some es Affine
```

## Sintaxis {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Aunque Verum designa únicamente a `let`, `fn` e `is` como palabras clave de su
vocabulario central, tanto `linear` como `affine` son tokens reservados en el
analizador léxico y se rechazan en posición de enlace de variable (`E071`).

### Sintaxis aplicada {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// genérico con contenido consciente de linealidad
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> es automáticamente Linear por contagio.
```

## Un primer ejemplo — archivos que no pueden quedar sin cerrar {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f se ha movido a esta llamada; queda consumido.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

Al usarlo:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // préstamo, no consume
    close(f);                    // consume exactamente aquí
    // close(f); // ERROR: f ya ha sido consumido
}
```

Si olvidas `close(f)`, `f` simplemente se *descarta* — lo cual `affine`
permite. Si quieres hacer que el cierre sea **obligatorio**, decláralo
lineal:

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // ERROR al final del ámbito: f es un valor lineal y no ha sido consumido
}
```

El mismo programa ahora se niega a compilar hasta que llames a `close(f)`
en cada ruta de flujo de control.

## Mover, prestar, consumir {#moving-borrowing-consuming}

Existen tres operaciones sobre cualquier valor; la linealidad cambia cuáles están
permitidas.

| Operación | Copy | Affine | Linear |
|---|---|---|---|
| Copia implícita `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Movimiento `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Descarte (fin de ámbito, sin consumidor) | ✓ | ✓ | ✗ |
| Préstamo `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Coincidencia de patrones sin enlace | ✓ | ✓ | ✗ |

Prestar está **siempre** permitido sin importar la linealidad. Una
referencia nunca consume su destino:

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` toma una referencia compartida; el llamador sigue siendo propietario de la conexión
lineal después de que la llamada retorna.

## Consumo por coincidencia de patrones {#consuming-by-pattern-matching}

Desestructurar un registro lineal lo consume y entrega los campos
individualmente, cada uno con su propia clase de recurso:

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o es consumido; slot es Linear
    slot.take().unwrap()         // slot es consumido aquí
}
```

Para un tipo *variante* lineal, cada brazo del `match` debe consumir la
carga útil:

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // consume sock
    Live(conn)      => conn.shutdown(),  // consume conn
    Closed          => {},                // nada que consumir
}
```

El compilador verifica que **cada** brazo dé cuenta de la carga útil.
Continuar sin consumir la carga útil es un error de tipo
(lineal) o una advertencia (afín + `@must_use`).

## Dividir un valor lineal {#splitting-a-linear-value}

A veces un valor lineal necesita convertirse en dos, por ejemplo al dividir
una conexión dúplex completa en un lector y un escritor:

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Ambas mitades devueltas heredan la linealidad, por lo que el llamador aún debe
consumir cada una.

La desestructuración de una tupla afín o lineal con nombre y propiedad
(`let (key, value) = entry;`, incluidos patrones parciales como
`let (key, _) = entry;` y alias de tipo transparentes) transfiere directamente
la propiedad de cada componente enlazado sin clonar y retira los componentes
omitidos al salir del ámbito tanto en Nivel 0 como en AOT de Nivel 1. Mover un
componente afín o lineal desde un préstamo desreferenciado o mediante un
movimiento de campo no autorizado sigue rechazándose.

## Prestar un valor lineal {#borrowing-a-linear-value}

La linealidad **no** rompe las referencias. Un `&T` o `&mut T` hacia un
`T` lineal sigue siendo un préstamo libremente copiable durante su tiempo de vida:

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db sigue vivo y lineal; debe consumirse abajo
    db.close();
}
```

Regla práctica: **la linealidad gobierna la propiedad; las referencias gobiernan
el tiempo de vida.** Se componen ortogonalmente, y CBGR (referencias
generacionales basadas en capacidades) hace seguro el lado del tiempo de vida
sin GC.

## Flechas de función lineales {#linear-function-arrows}

Verum usa linealidad a nivel de tipo, no a nivel de flecha. Pero hay un
caso en el que una flecha importa: los **consumidores de orden superior**. Una clausura
que consume un argumento lineal no puede duplicarse a sí misma o su
único argumento se consumiría dos veces. El compilador infiere esto
automáticamente:

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// La clausura pasada se trata como capturadora-lineal si mueve
// un valor lineal a su entorno.
```

Rara vez necesitas pensar en esto explícitamente; las reglas de captura de clausuras
hacen que surja la clase correcta por sí sola.

## Linealidad y `async` {#linearity-and-async}

Una `async fn` que toma un parámetro lineal lo consume una vez al ser llamada.
Lanzar una tarea que captura datos lineales produce un identificador de tarea
que no puede esperarse ni duplicarse más de una vez:

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // ERROR: task captura datos lineales y ya fue esperada con await
}
```

Una tarea o `Future<T>` que captura datos lineales hereda la linealidad y debe
consumirse una sola vez.

## Patrones: APIs lineales canónicas {#patterns-canonical-linear-apis}

### Typestate mediante parámetros `self` lineales {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

Cada transición **consume** el estado anterior y **produce** el
nuevo. El compilador demuestra que nunca puedes enviar sobre una
conexión cerrada ni cerrar dos veces.

### Constructor (*builder*) con completitud en tiempo de compilación {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()` solo se puede llamar después de `.host(..)` y `.auth(..)`.
Los constructores intermedios son lineales, así que no puedes descartarlos
a mitad de camino.

### Canales de un solo disparo {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // consume Sender, no puede enviar dos veces
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Tokens de capacidad {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n consumido; imposible reutilizarlo
    ...
}
```

La reutilización de nonce — la clásica trampa criptográfica — se convierte en un *error de
tipo*. Sin comprobación en tiempo de ejecución, sin disciplina de revisión de código.

## Interacción con otras características {#interaction-with-other-features}

### Con tipos de refinamiento {#with-refinement-types}

La linealidad y los refinamientos son ortogonales. Puedes tener un tipo
lineal refinado:

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

El refinamiento se verifica mediante SMT; la linealidad se verifica mediante el
rastreador de recursos. Ninguno subsume al otro.

### Con el sistema de contextos {#with-context-system}

Un valor lineal que fluye a través de una frontera de contexto sigue siendo lineal:

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx consumido por action, o action falla
}
```

### Con CBGR (referencias de tres niveles) {#with-cbgr-three-tier-references}

Las referencias no consumen, sin importar el nivel:

| Referencia | Interacción con `T` lineal |
|---|---|
| `&T` | Toma prestado un `T` lineal sin consumirlo. Tiempo de vida gestionado por CBGR. |
| `&mut T` | Toma prestado de forma exclusiva; el llamador recupera la propiedad al finalizar el préstamo. |
| `&checked T` | Misma semántica; prueba de tiempo de vida en tiempo de compilación. |
| `&unsafe T` | El llamador debe documentar manualmente por qué el préstamo no viola la linealidad. |

### Con copatrones {#with-copatterns}

Un flujo `cofix` puede producir valores lineales si el consumidor lo impulsa
linealmente. Así es como los generadores `async` preservan la semántica de
un solo disparo.

## Errores comunes {#common-pitfalls}

### «No puedo usar `match` porque cada brazo mueve el valor» {#i-can-t-use-match-because-every-arm-moves-the-value}

Ese es precisamente el objetivo. Si cada brazo saca el valor lineal moviéndolo, el
compilador queda satisfecho. Si algunos brazos no lo consumen, obtienes un
error — y eso es un fallo real: una fuga de recurso en esa ruta.

### «Necesito compartir un valor lineal entre tareas» {#i-need-to-share-a-linear-value-between-tasks}

No puedes — eso violaría el consumo único. Envuélvelo en
`Shared<Cell<T>>` o pásalo a través de un canal a la tarea consumidora.
«Propiedad compartida» y «linealidad» son contradictorias; los valores lineales
pertenecen exactamente a un consumidor.

### «Quiero linealidad, pero mi campo es `Int`, que es `Copy`» {#i-want-linear-but-my-field-is-int-which-is-copy}

La linealidad se propaga **hacia arriba**, no **hacia abajo**. Un registro lineal puede
contener campos `Copy`; leer esos campos mediante coincidencia de patrones consume
el registro y libera las primitivas. Las primitivas quedan entonces
libremente utilizables.

### «`Drop` ejecuta destructores por mí en Rust, ¿por qué Verum es diferente?» {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

El `linear` de Verum prohíbe específicamente esta comodidad porque
**los descartes silenciosos ocultan errores**. Si deseas limpieza automática al salir
del ámbito, usa `affine` junto con un atributo `@must_use` — el compilador
te advertirá pero no te detendrá.

### «Olvidé consumir en una rama de un `if`» {#i-forgot-to-consume-in-one-branch-of-an-if}

El verificador de recursos exige que un valor lineal se consuma a lo largo de
**cada** ruta alcanzable de flujo de control. Si una rama consume `tx` (por
ejemplo, `tx.commit()`) y otra termina sin consumirlo, el compilador rechaza la
función. Consume `tx` en todas las ramas (`tx.commit()` o `tx.rollback()`), o
mueve la llamada que lo consume después de la expresión `if`.

## Linealidad y genéricos {#linearity-and-generics}

Un genérico sobre `T: Any` está permitido independientemente de la clase de recurso
de `T`, pero el compilador propaga las restricciones de clase:

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

Si se llama con `T` lineal, el argumento `v` debe fluir exactamente hacia
un uso — en este caso, dentro de `Some(v)`, que es un uso. Al
código genérico no le importa; a la instanciación sí.

Para exigir explícitamente una clase, usa una **restricción de linealidad**:

```verum
fn drop_silently<T: Affine>(_: T) {}
// invocable solo cuando T es Copy o Affine, nunca Linear
```

Una función que necesite duplicación implícita de un parámetro desconocido puede
exigir `T: Copy`. El llamador debe suministrar la declaración correspondiente.

Las interfaces de declaración compiladas conservan los tipos de parámetro y resultado de origen
por separado de las convenciones de llamada borradas. Por lo tanto, los resultados de constructores y las restricciones
invocables pueden suministrar testigos genéricos de propiedad tras la serialización,
el enlazado y la especialización. La evidencia de declaración faltante permanece desconocida; un
tipo de retorno borrado o una pista textual de tipo no pueden autorizar la transferencia de propiedad.
Esta preservación de metadatos no establece una limpieza genérica completa ni
cobertura nativa de destructores.

## Linealidad y protocolos {#linearity-and-protocols}

Los métodos de protocolo pueden tomar `self`, `&self` o `&mut self`. En un
tipo lineal, `fn(self)` **consume** al receptor:

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // consume
    fn size(&self) -> Int { fs_size(self.fd) } // toma prestado
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

Los protocolos que quieran ser implementables por tipos lineales deben
declarar el receptor con cuidado — de lo contrario los implementadores no pueden
proporcionar el método.

## Estado de implementación {#implementation-status}

| Característica | Estado | Notas |
|---|---|---|
| `type_def` con `linear` / `affine` | **Estable** | declarado a nivel de tipo |
| Seguimiento de clase de recurso | **Estable** | tres clases: Copy / Affine / Linear |
| Regla de contagio (clase determinada por campos) | **Estable** | un registro hereda la clase del campo más estricto |
| Consumo único en `self` lineal | **Estable** | aplicado en la inferencia |
| Comprobación de descarte entre brazos de `if`/`match` | **En maduración** | cada brazo debe consumir / mover de forma equivalente |
| Comprobación de descarte entre bucles | **Experimental** | cubierto por la suite de pruebas de linealidad |
| Restricciones de clase `Linear` / `Affine` en genéricos | **Experimental** | el analizador sintáctico las entiende, inferencia parcial |
| Desestructuración de tuplas afines y lineales | **Soportado** | variables locales y parámetros con propiedad, parcial `(k, _)` y alias transparentes en Nivel 0 y AOT Nivel 1 |
| Transferencia afín hacia registros y variantes | Parcial | declaraciones locales resueltas en el intérprete; la propiedad genérica sigue incompleta |
| Destrucción nativa automática | Incompleto | un modificador de recurso no es garantía de ejecución de destructor nativo |
| Flechas polimórficas en linealidad | No soportado | — |

Los casos de conformidad se encuentran bajo `vcs/specs/L0-critical/memory-safety/`
(incluidos `cbgr-analysis/linear_types.vr` y
`linear_unconsumed_on_one_branch.vr`). Las comprobaciones de uso en tiempo de
compilación y la limpieza en tiempo de ejecución son requisitos separados;
aprobar uno no establece el otro.

## Preguntas frecuentes {#faq}

**¿Se hereda la linealidad por `&T`?** No. Las referencias son siempre
irrestrictas; solo se rastrea al propietario subyacente.

**¿Puedo implementar `Clone` para un tipo lineal?** Sí. Un `clone` explícito
puede construir un recurso nuevo que conlleva su propia obligación de consumo.
Declarar el marcador canónico `Copy` sobre el mismo almacenamiento lineal produce E405.

**¿Afecta la linealidad al rendimiento en tiempo de ejecución?** No. Es una
disciplina de tiempo de compilación. El código generado es idéntico al que un
programador de Rust escribiría a mano.

**¿Qué hay de `Shared<T>` y `Heap<T>`?** `Shared<T>` usa conteo de
referencias y por tanto es duplicable, así que no puede envolver directamente una carga
útil lineal. `Heap<T>` es una caja de propiedad única y transporta libremente
cargas útiles lineales.

**¿Cuál es la diferencia respecto a la propiedad en Rust?** Los tipos no-`Copy` de Rust
ya son afines — solo movibles y descartables. Verum
añade el nivel **lineal** para los tipos que deben consumirse, y hace de
ambos niveles declaraciones de primera clase en el tipo.

**¿Puedo mezclar campos lineales y no lineales?** Sí. La clase del registro
es la más estricta de sus campos. Leer un campo no lineal mediante
coincidencia de patrones consume el registro.

## Véase también {#see-also}

- [Referencias y CBGR](./references.md) — cómo interactúan los préstamos con la linealidad.
- [Modelo de memoria](./memory-model.md) — semántica de movimiento/copia/descarte en Verum.
- [Receta typestate en el recetario](../cookbook/shape-safe.md) — un ejemplo completo de typestate.
- [Sistema de contextos](./context-system.md) — inyección de dependencias compatible con linealidad.
