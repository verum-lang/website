---
sidebar_position: 11
title: Referencias
description: "Documentación de Verum: Referencias."
locale: "es"
canonicalId: "language/references"
canonicalSha256: "f3a3dc96fcdeb90b"
slug: "/es/docs/language/references"
---

# Referencias {#references}

Verum tiene tres niveles de referencia además de punteros sin procesar. La
sintaxis de referencia selecciona una obligación de seguridad; no selecciona el
backend de ejecución ni transfiere la propiedad del valor referenciado.

| Forma | ¿Quién establece la validez? |
|---|---|
| `&T` / `&mut T` | Las referencias gestionadas usan validación CBGR en tiempo de ejecución cuando es necesario. |
| `&checked T` / `&checked mut T` | El compilador debe establecer la prueba requerida. |
| `&unsafe T` / `&unsafe mut T` | El programador es responsable de la validez. |

Estos niveles son independientes de los [modos de ejecución](/es/docs/architecture/runtime-tiers)
intérprete/nativo. Las disposiciones descritas abajo corresponden a las
estructuras en tiempo de ejecución de CBGR, no a una ABI estable de función
externa para toda referencia descendida.

## Propiedad y préstamo de un vistazo {#ownership-and-borrowing-at-a-glance}

| Forma | Propiedad | Comprobación de seguridad | Uso habitual |
|---|---|---|---|
| `T` | Valor en propiedad (copia por valor / movimiento para `affine`) | Tiempo de compilación | Paso de datos por defecto y valores locales |
| `&T` / `&mut T` | Referencia gestionada prestada | Comprobación de cabecera CBGR (~1.2–1.7 ns; presupuesto `< 15 ns`) | Préstamo por defecto en todas partes |
| `&checked T` / `&checked mut T` | Referencia estática prestada | Prueba de escape del compilador (0 ns) | Bucles críticos demostrablemente locales |
| `&unsafe T` / `&unsafe mut T` | Referencia sin comprobación prestada | Prueba de seguridad del programador (0 ns) | Internos `unsafe` auditados y núcleos |
| `Heap<T>` | Asignación única en el montículo | Cabecera CBGR + liberación determinista | Tipos recursivos, direcciones estables fijadas |
| `Shared<T>` | Propietario en el montículo con conteo atómico de referencias | Conteo atómico + CBGR | Estado compartido inmutable / con mutabilidad interior entre tareas |
| `*const T` / `*mut T` | Puntero sin procesar de ABI de C | Requiere `unsafe` para desreferenciar | Fronteras FFI (`extern "C"`) y MMIO |

## Nivel 0 — `&T` (gestionado) {#tier-0-t-managed}

El predeterminado. Una referencia de 16 bytes (`ThinRef<T>`) compuesta por:

- un puntero de 8 bytes al objeto;
- una etiqueta de generación de 4 bytes;
- 4 bytes de metadatos de época/capacidad.

Para tipos sin tamaño estático (slices, `dyn Protocol`), la referencia es un
`FatRef<T>` de 32 bytes que lleva una longitud adicional o un puntero de tabla
virtual.

**Cada desreferencia** realiza una comprobación CBGR frente a la cabecera del
objeto, con un presupuesto objetivo de diseño de `< 15 ns` (elidido a `0 ns`
cuando el análisis de escape promueve la referencia a `&checked T`). Si la
generación ha avanzado, la comprobación aborta con un `UseAfterFreeError`.

```verum
fn first<T>(xs: &List<T>) -> &T { &xs[0] }
```

**Cuando el compilador puede demostrar que la referencia no puede quedar
colgando**, el análisis de escape puede seleccionar el nivel comprobado para sus
usos y eliminar la validación en tiempo de ejecución. La promoción es una
decisión en tiempo de compilación basada en el flujo real de la referencia; un
ejemplo corto por sí solo no prueba que haya promoción.

Un registro por valor puede contener una referencia mutable. Por ejemplo, si el
campo de registro `entry.current` tiene tipo `&mut Cell`, un método que tome
`self` puede asignar a `self.current.value`. Reemplazar la referencia en
`self.current` requiere acceso mutable al registro. Tomar prestado el registro
mediante `&Entry` concede acceso de lectura a lo largo de ese camino.

## Nivel 1 — `&checked T` (sin coste) {#tier-1-checked-t-zero-cost}

Un puntero sin procesar de 8 bytes con una **prueba en tiempo de compilación**
de que el puntero permanece vivo durante el tiempo que se usa.

```verum
fn tight_loop(data: &checked List<Int>) -> Int {
    data.iter().fold(0, |acc, x| acc + x)
}
```

`&checked T` expresa el requisito de una referencia demostrada por el
compilador. Es útil en fronteras donde los hechos de tiempo de vida y de alias
están disponibles para el análisis. No es una conversión que vuelva segura una
memoria arbitraria, ni elimina las obligaciones del llamador cuando el puntero
se originó en código inseguro.

`&checked T` se usa normalmente:
- en rutas calientes donde incluso una comprobación CBGR por desreferencia se
  acumula en sobrecarga medible (miles de millones de iteraciones por fotograma);
- en fronteras de función donde el llamador proporciona de forma natural una
  referencia de corta vida;
- en código numérico o de iteradores genérico donde el análisis de escape del
  compilador es robusto.

## Nivel 2 — `&unsafe T` (usted lo demuestra) {#tier-2-unsafe-t-you-prove-it}

```verum
fn fast_copy(dst: &unsafe mut Byte, src: &unsafe Byte, n: Int) {
    unsafe { memcpy(dst, src, n); }
}
```

`&unsafe T` tiene la misma disposición de 8 bytes que `&checked T`, pero no
requiere prueba del compilador. Crearla, pasarla y almacenarla es seguro;
**desreferenciarla** requiere un bloque `unsafe { ... }`.

Se usa `&unsafe T` cuando:
- se interactúa con código C;
- el compilador genuinamente no puede verificar una propiedad que usted sabe que
  se cumple (p. ej., un puntero procedente de una región mapeada en memoria);
- se escriben primitivas dentro de `core.mem`.

En código de aplicación, `&unsafe T` debería ser poco frecuente —típicamente
confinado a una sola función con un comentario que explique la obligación—.

## Niveles como receptores de método {#tiers-as-method-receivers}

El receptor de un método toma un nivel igual que cualquier otra referencia:

```verum
implement Counter {
    fn read(&self) -> Int { self.value }              // Nivel 0
    fn read_fast(&checked self) -> Int { self.value } // Nivel 1
    fn read_raw(&unsafe self) -> Int { self.value }   // Nivel 2
}
```

Los tres son métodos, invocados de la misma manera: `c.read_fast()`. El nivel
cambia la obligación de seguridad de referencia. La búsqueda de método sigue
usando el tipo declarado del receptor.
Un receptor con propiedad (`%self`) y un receptor por valor (`self`) también son
métodos; solo una función sin receptor alguno es una función asociada, invocada
como `Counter.new()`.

## Reglas de coerción {#coercion-rules}

```
&checked T   ≤   &T             (ensanchamiento automático)
&unsafe T    ≤   &checked T     (requiere `unsafe`)
&T           ↛   &checked T     (requiere prueba)
&T           ↛   &unsafe T      (requiere `unsafe`)
```

## Alcanzar a través de un envoltorio — `Deref` {#reaching-through-a-wrapper-deref}

`Deref` asocia un envoltorio con un `Target` y proporciona una referencia a ese
objetivo. El acceso a campos, la indexación y la búsqueda de métodos pueden
seguir esta relación. La grafía explícita `(*wrapper).method()` hace visible la
desreferencia intermedia en el código fuente.

```verum
mount core.base.protocols.{Deref};

type Item is { answer: Int };
type Boxy<T> is { inner: T };

implement<T> Deref for Boxy<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.inner }
}
```

En esta declaración, `Boxy<Item>` tiene `Target = Item`. No se convierte en
`Item`: el envoltorio conserva su propio tipo y cualquier método declarado sobre
él. Los métodos propios del receptor tienen prioridad sobre la búsqueda a través
de una cadena `Deref`. Una operación mutable también necesita la referencia
mutable apropiada y el contrato `DerefMut`; `Deref` por sí solo no concede
mutación.

Use `&*guard` para tomar prestado el objetivo de una implementación de `Deref`.
Si el enlace es mutable y su tipo implementa `DerefMut`, `&mut *guard` toma
prestado el mismo objetivo de forma exclusiva. Las escrituras a través de esa
referencia siguen siendo visibles a través del guarda después de que termine el
préstamo.

Las restricciones genéricas del llamador determinan si una implementación
condicional está disponible en el envoltorio. Para `value: &Maybe<T>` en una
función con `T: Clone`, `value.clone()` devuelve `Maybe<T>`. Un valor presente
clona su carga útil una vez. Un valor vacío devuelve `None`.

Un objetivo de `Deref` se toma prestado incluso cuando el propio envoltorio es
poseído en propiedad. Llamar a un método que toma por valor un objetivo afín o
lineal requiere por tanto una propiedad que `Deref` no suministra. Los métodos
que toman `&self` pueden inspeccionar el objetivo repetidamente. Esta distinción
también se aplica a través de alias de referencia y desreferencias anidadas.

`Heap<T>` y `Shared<T>` declaran esta relación en la biblioteca estándar. Cuando
un guarda afín implementa `Drop`, una referencia obtenida a través de su
implementación de `Deref` o `DerefMut` solo puede usarse mientras el guarda esté
vivo. Esto también se aplica cuando el guarda almacena una referencia a datos
que le sobreviven. Lea o actualice el valor protegido antes de que el guarda
salga de ámbito.

**Limitación conocida:** los receptores envoltorio cualificados, los resultados
de métodos encadenados y los campos anidados a través de `Deref` aún presentan
lagunas del compilador en algunas compilaciones. En particular, que un acceso
directo funcione en el intérprete no demuestra que una cadena genérica importada
conserve su tipo en la compilación nativa. Las correcciones bajo validación no
constituyen una garantía general de compatibilidad.

## Identidad de tipo cualificada {#qualified-type-identity}

Un nombre cualificado identifica tanto al módulo declarante como al tipo. Montar
el tipo introduce una grafía local para esa identidad:

```verum
mount core.base.memory.{Shared};
mount core.sync.atomic.{AtomicBool};

type StopFlag is Shared<core.sync.atomic.AtomicBool>;
```

Aquí `Shared<AtomicBool>` se refiere al mismo argumento de tipo que la grafía
cualificada, porque el montaje explícito resuelve `AtomicBool` a esa declaración.
`Shared<Int>` es una instanciación diferente. Que dos módulos no relacionados
declaren un tipo con el mismo nombre corto no hace que esos tipos sean
intercambiables.

La misma regla de identidad se aplica dentro de referencias y argumentos
genéricos anidados. Use montajes explícitos o nombres cualificados en los
límites de módulo para dejar clara la declaración prevista; la cualificación no
realiza una conversión. Véase [módulos](/es/docs/language/modules).

**Limitación conocida:** las signaturas importadas y los parámetros de referencia
cualificados en el código fuente todavía tienen una propagación incompleta de la
identidad de tipos en algunas rutas del compilador. No acorte un nombre de tipo
para hacer aceptable un tipo no relacionado, ni trate un diagnóstico de
adivinación de campo como prueba de que el compilador seleccionó la disposición
de registro correcta.

## Tiempo de vida de los recursos {#resource-lifetime}

Cuando un parámetro o resultado de función requiere un `Int`, puede recibir un
entero prestado. Por ejemplo, una función declarada `fn slot(n: &Int) -> Int`
puede devolver `n`, y el llamador puede usar su resultado como índice de arreglo.
Un registro sin restricciones pasado de esta forma suministra una copia
independiente. Un parámetro cuyo tipo seleccionado es `&T` conserva la
referencia y sus permisos de acceso.

Un registro puede contener un slice sobre almacenamiento propiedad de su
llamador. Para un campo `data: &[Int]`, `&cursor.data[i]` toma prestado un
elemento de ese almacenamiento. `&cursor.data[start..end]` toma prestado un rango
con la misma cota de tiempo de vida. Un cursor local puede devolver cualquiera de
los dos valores mientras el almacenamiento subyacente siga vivo. Tomar
`&cursor.data` toma prestado el campo descriptor dentro del propio cursor. Un
método con varios retornos debe satisfacer la cota de tiempo de vida en cada
rama de retorno.

Un método puede tomar prestado un campo de un elemento almacenado en una lista.
Por ejemplo, cuando `row = &rows[i]`, el método `clone` sobre `row.0` puede
devolver un valor que contiene una referencia a su propio campo. La lista de
origen debe permanecer viva mientras la copia mantenga esa referencia.

Un método que toma `@noescape &mut self` y `@noescape other: &Holder<T>` puede
devolver una referencia ya almacenada en cualquiera de los dos contenedores.
Ambos préstamos terminan cuando la llamada retorna. El llamador puede volver a
tomar prestado el receptor mientras usa el resultado, siempre que el valor
referenciado permanezca vivo.

Un marco de sondeo puede mantener un trabajador mediante referencia exclusiva y
pasar un campo borrador separado al método del trabajador. Si el trabajador
devuelve un `&Int` que ya posee, el llamador puede conservar esa referencia
después de que el marco sea consumido. El entero original debe permanecer vivo.
Un trabajador que almacenara en su propio estado una referencia al borrador
sobreviviría al marco que posee el borrador. El compilador rechaza esa llamada
incluso cuando el método devuelve un entero con propiedad. Un llamador genérico
comprueba la implementación de trabajador seleccionada, incluso cuando importa el
protocolo y el marco desde un archivo compilado.

Una clausura devuelta dentro de una variante retiene cada valor capturado. Un
método de protocolo concreto declarado como `fn command(&self) -> Job` puede
copiar un campo `Int` con `let n = self.n` y devolver `Job.Run(move || n)`. El
comando puede ejecutarse después de que el modelo salga de ámbito. Si `n` es un
campo de tipo `&Int`, copiar el campo conserva la referencia original. Su
referente debe permanecer vivo hasta el último uso del comando. Tomar `&self.n`
para un campo `Int` toma prestado el propio modelo e impide mutar ese campo
mientras el comando mantiene el préstamo. Estas comprobaciones de tiempo de vida
también se aplican cuando el llamador importa la implementación desde un archivo
compilado.

Una referencia toma prestado el acceso a un valor; el propietario del recurso
decide cómo se destruye ese valor. Pasar `&T`, desreferenciar un envoltorio o
convertir una dirección no establece un nuevo propietario. Por lo tanto, las
comprobaciones de validez de referencia no pueden sustituir a un comportamiento
correcto de `Drop`.

La disciplina de recursos pertenece al valor, no a la referencia que apunta a
él. Emparejar o volver a tomar prestada una referencia a un valor afín o lineal
no consume al propietario. Leer un recurso por valor desde almacenamiento
prestado se rechaza, incluso a través de campos, elementos de tupla, indexación
y conversión implícita de argumentos. Los niveles de referencia no eliminan este
requisito de propiedad.

**Limitación conocida:** la destrucción general de objetos en propiedad en
código nativo y la liberación de guardas de cerrojo están incompletas. Las
comprobaciones de mutex en el intérprete también pueden informar de un cerrojo
liberado mientras su guarda sigue en ámbito. El acceso prestado puede funcionar
mientras el tiempo de vida del propietario sea incorrecto; valide la propiedad
durante todo el uso y la limpieza del guarda en cada backend.

Usar un resultado nativo prestado a través de accesores de inicialización perezosa
también puede fallar tras una inicialización exitosa. La cadena de acceso
`root_supervisor()` es uno de los casos afectados. Comprobar únicamente el
valor almacenado no valida una referencia devuelta a través de toda la cadena de
llamadas. Véase [cobertura del runtime](/es/docs/stdlib/runtime#submodule-status-overview).

## Copia de valores en propiedad {#copying-owned-values}

Un `.clone()` explícito utiliza el método seleccionado y su contrato declarado.
Un par `(A, B)` implementa el protocolo `Clone` cuando ambos componentes lo
implementan. Clonar un par llama a la implementación de cada componente y
preserva su posición. El código genérico que requiere `T: Clone` comprueba ambos
testigos.

Un arreglo fijo `[T; N]` implementa `Clone` cuando `T` lo implementa. Clonar el
arreglo llama al método del elemento una vez por índice en orden creciente y
coloca cada resultado en un nuevo arreglo de la misma longitud. Un arreglo vacío
no llama a ningún método de elemento y aun así requiere `T: Clone`.

Cuando no se aplica ningún método declarado, el compilador puede admitir una
copia estructural de un valor sin restricciones cuya disposición completa se
conozca. Los registros anidados, las tuplas, las cargas útiles de suma y los
arreglos fijos copian sus componentes en propiedad de forma independiente:

```verum
type Leaf is { value: Int };
type Wrap<T> is { item: T };

fn duplicate(source: &Wrap<Leaf>) -> Wrap<Leaf> {
    source.clone()
}

fn main() {
    let original = Wrap { item: Leaf { value: 0 } };
    let mut copied = duplicate(&original);
    copied.item.value = 73;
    assert_eq(original.item.value + copied.item.value, 73);
}
```

El resultado es `73`: cambiar `copied.item` deja `original.item` sin cambios.
Un campo de referencia conserva su referencia y su tiempo de vida; copiar el
registro envolvente no copia su referente ni permite que escape un préstamo
local.

Un getter puede devolver un registro que contenga una copia retenida de un
identificador compartido. Por ejemplo, consumir el token devuelto por
`CancellationTokenSource.token()` deja el origen disponible para `cancel()`. Las
referencias almacenadas en el identificador conservan sus tiempos de vida
originales. Un identificador que lleve una referencia a un valor local debe
permanecer dentro del tiempo de vida de ese valor.

La copia estructural requiere permiso para cada componente en propiedad. Se
rechazan los recursos afines y lineales, las referencias mutables, las capturas
invocables desconocidas y el almacenamiento opaco. Por tanto, una función
genérica no puede suponer que todo `T` posible admita esta operación. Los métodos
de colecciones y de identificadores compartidos conservan sus propios contratos
de propiedad declarados; la regla estructural no es una instantánea universal de
un grafo de objetos arbitrario.

Una comprobación de propiedad fallida identifica la evidencia necesaria para
copiar un valor o compartir una captura de clausura. Una declaración VBC
faltante nombra el tipo cuyo descriptor necesita el bytecode. Un tipo de campo
faltante señala el registro y el campo declarantes, incluso cuando el valor
externo contiene varios registros. Un diagnóstico de propiedad afín o lineal
nombra el componente que impone esa restricción. Tome prestado ese componente o
transfiera su propietario cuando la duplicación violaría la restricción.

## Referencias mutables {#mutable-references}

Cada nivel tiene una variante mutable.

```verum
&mut T            // exclusiva, comprobada por CBGR
&checked mut T    // exclusiva, sin coste
&unsafe mut T     // exclusiva, usted lo demuestra
```

Las reglas estándar de alias se aplican en cada nivel: mientras existe una
referencia mutable, ninguna otra referencia al mismo valor (de cualquier nivel)
puede coexistir.

Una referencia exclusiva puede viajar dentro de un resultado. La referencia
extraída mantiene prestado a su propietario original. Aquí el bloque interno
libera el primer préstamo antes de que el código vuelva a tomar prestada la misma
asignación en el montón. Mantener vivas ambas referencias provoca un error de
préstamo en la segunda llamada.

```verum
mount core.base.memory.Heap;
mount core.base.result.Result;

fn lend(owner: &mut Heap<Int>) -> Result<&mut Int, ()> {
    Result.Ok(owner.as_mut())
}

fn probe_scopes() -> Int {
    let mut owner = Heap.new(40);
    {
        let first = lend(&mut owner).unwrap();
        *first = *first + 1;
    }
    let next = lend(&mut owner).unwrap();
    *next + 32
}
```

Un registro puede poseer una lista de asignaciones en el montón. Si su campo es
`children: List<Heap<Node<T>>>`, una llamada a `bucket.children[0].as_mut()`
toma prestado el nodo almacenado. El hijo seleccionado permanece prestado
mientras el identificador está vivo. Después de que el identificador sale de
ámbito, el llamador puede actualizar un campo hermano como `bucket.keys`. Una
referencia añadida al nodo a través del identificador debe vivir lo suficiente
para que el nodo la conserve.

El AOT nativo de Nivel 1 preserva el almacenamiento de elementos de tupla
prestados tanto en llamadas a métodos y funciones mutables como compartidas.
Tomar prestado un elemento de una tupla almacenada en una lista (`&mut rows[i].1`
o `&rows[i].1`), tomar prestada una tupla directamente en la pila, devolver una
referencia mutable a un elemento dentro de una variante como `Maybe<&mut T>` y
pasar un préstamo mutable a través de un método de solo lectura `&self` conservan
la identidad de la ranura para actualizaciones de campos, reemplazo de valor
completo y lecturas compartidas atenuadas.

## Mutabilidad interior {#interior-mutability}

A veces se necesita mutación a través de una referencia inmutable (caché,
inicialización perezosa). La biblioteca estándar expone esto mediante:

- `Cell<T>` — mutabilidad interior basada en copia, `!Sync`.
- `RefCell<T>` — comprobación de préstamos en tiempo de ejecución, `!Sync`.
- `OnceCell<T>` — escritura única, `!Sync`.
- `AtomicInt`, `AtomicBool`, `AtomicU8`, `AtomicU16`, `AtomicU32`, `AtomicU64`, `AtomicPtr<T>` — atómicos libres de bloqueos (`core.sync.atomic`), `Sync`.
- `Mutex<T>` / `RwLock<T>` — con cerrojo, `Sync`.

Estos tipos portan la API de mutación; su referencia sigue siendo `&T` desde el
exterior.

## Referencias en estructuras de datos {#references-in-data-structures}

Almacenar una referencia en un registro no extiende el tiempo de vida del
referente. El compilador rechaza escapes conocidos de almacenamiento local,
incluidas las referencias seleccionadas por `match` y las referencias portadas en
datos devueltos. Las referencias gestionadas también reciben comprobaciones CBGR
al desreferenciarse. Use un campo con propiedad cuando la estructura de datos
deba mantener vivo su contenido:

```verum
type Cache is {
    hot: Shared<Map<Key, Value>>,
};
```

Un registro puede tomar prestado otro registro que ya contiene una referencia
compartida. Por ejemplo, si `handle.cell` apunta a un registro local y `cell.loan`
contiene una referencia suministrada por el llamador, leer `handle.cell.loan`
copia esa referencia. Puede sobrevivir a ambos registros. Si el campo
seleccionado contiene una referencia a un entero local, el compilador rechaza
devolverla.

Un campo suma puede contener una referencia compartida suministrada por el
llamador. Para `type Slot is Missing | Held(&Int);`, un setter puede asignar
`self.slot = Slot.Held(input);`. El llamador puede devolver el registro mientras
el referente original siga vivo. Devolverlo con una referencia a una variable
local que sale de ámbito es un error de tiempo de vida.

Use un tipo con propiedad como `Shared<T>` cuando el registro necesite mantener
vivo un valor más allá del ámbito que lo creó. Una referencia prestada, incluso
con un parámetro explícito de tiempo de vida, no transfiere propiedad ni
extiende el tiempo de vida del referente. La limitación de limpieza de recursos
indicada arriba sigue aplicándose a la ejecución nativa.

## Préstamo durante la iteración {#borrowing-during-iteration}

Un préstamo gestionado creado para el iterando de un `for` termina con el bucle
cuando no escapa ninguna referencia. Entonces la colección puede modificarse:

```verum
fn update_after_iteration() -> Int {
    let mut values = [1, 2];
    for item in &values { let _read = *item; }
    values[0] = 7;
    values[0]
}
```

Guardar una referencia a un elemento en una variable externa o estructura de
datos mantiene su origen prestado después del bucle. Pasar la referencia a través
de una función no elimina esa obligación. Una referencia a almacenamiento
temporal de iteración no puede guardarse en un lugar que sobreviva a dicho
almacenamiento.

### Préstamos temporales y tiempo de vida de sentencia {#temporary-borrows-and-statement-lifetime}

Un préstamo de un valor temporal es válido cuando se consume dentro de la misma
sentencia (por ejemplo, pasar `Text.from("hello").as_bytes()` o `&['a', 'e', 'i']`
directamente a una llamada). Mantener un préstamo vivo más allá de la sentencia
que creó a su propietario temporal se rechaza con `E312`; enlace primero el
propietario a una variable con nombre cuando el préstamo deba abarcar sentencias
posteriores:

```verum
// Válido: el préstamo temporal se consume dentro de la misma sentencia.
let len = Text.from("hello").as_bytes().len();

// Válido: el propietario con nombre sobrevive al slice prestado.
let vowels: [Char; 3] = ['a', 'e', 'i'];
let slice: &[Char] = &vowels;
```

## Toma de direcciones {#taking-addresses}

```verum
let x = 42;
let r: &Int         = &x;
let c: &checked Int = &checked x;   // requiere prueba
let u: &unsafe Int  = &unsafe x;    // explícito
```

Los operadores de dirección siguen el nivel del almacenamiento. `&x` sobre una
variable local siempre se toma como `&T`; el compilador puede promoverlo a
`&checked T` si el análisis tiene éxito.

## Punteros sin procesar {#raw-pointers}

| | |
|---|---|
| `*const T` |  |
| `*mut T` |  |
| `*volatile T` |  |
| `*volatile mut T` |  |

Los punteros sin procesar pueden cruzar fronteras FFI y formarse mediante
conversiones explícitas de puntero. No llevan un tiempo de vida gestionado;
desreferenciarlos es `unsafe`. Una conversión no mantiene viva la asignación de
origen.

Use punteros sin procesar para:
- FFI con API de C que aceptan `void*` / `T*`;
- E/S mapeada en memoria (la variante `*volatile` prohíbe reordenamientos del compilador);
- implementación del propio subsistema de memoria.

## Bits de capacidad en referencias {#capability-bits-on-references}

La palabra `epoch_caps` de cada `ThinRef` / `FatRef` porta 8 bits de capacidad
tomados del conjunto de capacidades de CBGR:

| Bit | Nombre | Significado |
|-----|--------|-------------|
| 0 | `READ` | lecturas permitidas |
| 1 | `WRITE` | escrituras permitidas |
| 2 | `EXECUTE` | el objetivo es invocable |
| 3 | `DELEGATE` | puede entregarse a otro contexto |
| 4 | `REVOKE` | el titular puede revocar copias |
| 5 | `BORROWED` | esto es un préstamo, no un propietario |
| 6 | `MUTABLE` | semántica `&mut` |
| 7 | `NO_ESCAPE` | sugerencia de optimización — la referencia no puede escapar |

Las capacidades se atenúan **monótonamente**: una referencia `Database with [READ]`
tiene `WRITE` desactivado y nunca podrá recuperarlo. La atenuación explícita de
referencias en tiempo de ejecución (`r.attenuate(Capability.ReadOnly)` y
`r.attenuate(Capability.ReadWrite)`) codifica una máscara de bits de capacidades
CBGR autoritativa (`READ` o `READ | WRITE`) tanto en el Nivel 0 (intérprete VBC)
como en el Nivel 1 (AOT nativo). Atenuar una referencia mutable a
`Capability.ReadOnly` elimina el permiso de escritura en `ThinRef`, `FatRef`,
ranuras proyectadas y préstamos de campos expuestos, mientras que atenuar una
referencia de solo lectura o ya atenuada con `Capability.ReadWrite` nunca la
amplía de nuevo a escritura. Las capacidades no compatibles (como `WriteOnly`
aislado o capacidades de dominio personalizadas) y las máscaras de bits falsas o
desconocidas se rechazan explícitamente en la generación de código, la
decodificación de bytecode, el despacho de Nivel 0 y el descenso de Nivel 1. Las
comprobaciones de capacidad en tiempo de ejecución cuestan un AND + un salto
(~1 ns).

## Protocolo de punteros de riesgo {#hazard-pointer-protocol}

Entre el momento en que un lector carga la generación desde un `ThinRef` y el
momento en que desreferencia el puntero, el asignador podría liberar el objetivo
e incrementar la generación. CBGR evita esta condición de carrera mediante
**punteros de riesgo** (`core/mem/hazard.vr`) y valores `affine` acotados al
ámbito `ThinRefGuard<T>` devueltos por `ThinRef<T>.try_deref` y `deref_thin`:

1. Tras rechazar punteros nulos y la ausencia de capacidad de lectura, el lector
   publica la dirección objetivo en una ranura de riesgo por hilo con
   ordenamiento `SeqCst` antes de leer los metadatos de la asignación.
2. La validación completa de generación y época CBGR se ejecuta en todos los
   niveles de ejecución incluido AOT (sin atajos que solo comprueben nulidad).
3. En caso de éxito, `try_deref` / `deref_thin` devuelve una guarda `affine`
   acotada al ámbito `ThinRefGuard<T>` (que implementa `Deref<Target = T>`,
   `as_ref`, `as_ptr`, `release` y `Drop`) que conserva la ranura de riesgo
   publicada durante todas las lecturas hasta ser descartada, vinculando
   estáticamente los préstamos derivados al ámbito de la guarda.
4. `Heap<T>.drop` y `cbgr_dealloc` coordinan el retiro mediante
   `core/mem/hazard.vr`: la generación se revoca de inmediato mientras la
   destrucción de la carga útil y la desasignación física se difieren si alguna
   ranura de riesgo protege el objetivo, reclamándose de forma determinista al
   descartarse la última guarda protectora.

## Códigos de operación VBC por nivel {#vbc-opcodes-per-tier}

Cada nivel desciende a una instrucción VBC distinta para que la decisión de
nivel sobreviva todo el trayecto desde el compilador hasta el ejecutor:

| Código de operación | Hex | Nivel | Comportamiento en tiempo de ejecución |
|---------------------|-----|-------|---------------------------------------|
| `Ref` | 0x70 | 0 | crear referencia gestionada de Nivel 0 (`&src`) |
| `RefMut` | 0x71 | 0 | crear referencia gestionada mutable de Nivel 0 (`&mut src`) |
| `Deref` | 0x72 | — | desreferencia con validación CBGR (objetivo `< 15 ns`) |
| `DerefMut` | 0x73 | — | desreferencia mutable con validación CBGR |
| `ChkRef` | 0x74 | — | guarda de validación explícita |
| `RefChecked` | 0x75 | 1 | 0 ns — demostrada segura por el compilador |
| `RefUnsafe` | 0x76 | 2 | 0 ns — insegura, declarada por el usuario |
| `DropRef` | 0x77 | — | soltar una referencia (contabilidad) |

El backend debe preservar el nivel y la dirección del valor referenciado al
descender estas instrucciones. Una referencia a un campo debe seguir
direccionando ese campo cuando se pasa a otra función; su contenido no
sustituye a su dirección. Véase
**[Internos de CBGR → Códigos de operación de nivel en VBC](/es/docs/architecture/cbgr-internals#vbc-tier-opcodes)**.

## Modelo de promoción por análisis de escape {#escape-analysis-promotion-model}

La suite de análisis de escape del compilador (`verum_cbgr`) clasifica cada
referencia en uno de cuatro estados de escape:

| Estado | Significado | Decisión de nivel |
|--------|-------------|-------------------|
| `NoEscape` | la referencia permanece demostrablemente local | → Nivel 1 (`RefChecked`) |
| `MayEscape` | no concluyente | → Nivel 0 (`Ref`) |
| `Escapes` | almacenada en el montón, devuelta, etc. | → Nivel 0 (`Ref`) |
| `Unknown` | fallo del análisis | → Nivel 0 (`Ref`, conservador) |

Solo `NoEscape` califica para la promoción. El análisis de alias por SMT
(`smt_alias_verification.rs`) se invoca cuando los análisis más simples no son
concluyentes. Tasa típica de promoción en código idiomático: 60–95 %.

## Ejemplo completo — los tres niveles {#worked-example-all-three-tiers}

```verum
fn process_batch(data: &List<Record>) -> Result<(), DbError> using [Database, Logger] {
    // Nivel 0 (&T): la referencia `data` puede escapar hacia Logger
    Logger.info(f"processing {data.len()} records");

    for record in data.iter() {
        // Nivel 1 (&checked): el compilador demuestra que `record` no puede
        // escapar del cuerpo del bucle. Sin sobrecarga CBGR aquí.
        let id: &checked Int = &checked record.id;
        insert_record(*id)?;
    }
    Result.Ok(())
}

fn insert_record(id: Int) -> Result<(), DbError> using [Database] {
    // Nivel 2 (&unsafe): puntero sin procesar hacia un búfer mapeado en memoria.
    // Sabemos que el búfer sobrevive a esta llamada porque el llamador
    // mantiene el guarda mmap.
    let buf: &unsafe Byte = unsafe { mmap_region.as_ptr() };
    Database.execute("INSERT INTO log(id) VALUES($1)", [f"{id}"])?;
    Result.Ok(())
}
```

## Véase también {#see-also}

- **[Modelo de memoria](/es/docs/language/memory-model)** — propiedad,
  mutabilidad, destrucciones, internos del asignador.
- **[CBGR](/es/docs/language/cbgr)** — cómo funciona la comprobación generacional.
- **[Internos de CBGR](/es/docs/architecture/cbgr-internals)** — disposición de
  cabecera, sistema de 8 bits de capacidad, suite de análisis en tiempo de compilación.
- **[Cookbook → referencias](/es/docs/cookbook/references)** — cuándo usar
  cada nivel en la práctica.
