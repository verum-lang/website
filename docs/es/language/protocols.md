---
sidebar_position: 6
title: Protocolos
description: "Documentación de Verum: Protocolos."
locale: "es"
canonicalId: "language/protocols"
canonicalSha256: "e097cbd2bddff74a"
slug: "/es/docs/language/protocols"
---

# Protocolos {#protocols}

Un **protocolo** es el mecanismo de interfaz de Verum: un conjunto de signaturas
de métodos y de tipos asociados que un tipo puede implementar. Los protocolos
son el puente entre el polimorfismo estático que usted solicita y el despacho que
el compilador organiza.

## Formas de despacho de un vistazo {#dispatch-forms-at-a-glance}

| Forma | Sintaxis | Despacho | Ideal para |
|---|---|---|---|
| **Restricción genérica estática** | `fn f<T: Display>(x: &T)` | Monomorfizado (0 ns) | Rutas críticas, colecciones y abstracciones sin sobrecosto |
| **Retorno existencial** | `fn items() -> some I: Iterator<Item = Int>` | Tipo concreto estático oculto tras un protocolo | Devolver adaptadores complejos de iteradores o futuros con limpieza |
| **Objeto de protocolo dinámico** | `&dyn Widget`, `Heap<dyn Shape>` | Indirección mediante vtable | Colecciones heterogéneas, complementos y extensibilidad en tiempo de ejecución |
| **Protocolo de contexto** | `context type Logger is protocol { ... }` | DI local a la tarea (`using [Logger]` / `provide`) | Servicios intercambiables (DB, Clock, Logger, HTTP) a través de árboles de llamadas |

## Definir un protocolo {#defining-a-protocol}

```verum
type Display is protocol {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Debug is protocol {
    fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError>;
};

type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
};
```

- `type P is protocol { ... }` declara el protocolo.
- Las signaturas de método usan `fn name(...) -> ReturnType` sin cuerpo.
- Los **tipos asociados** (`type Item;`) permiten que las implementaciones
  proporcionen parámetros a nivel de tipos.
- `Self` se refiere al tipo que implementa; `Self.Item`, a su tipo asociado.

:::warning{title="protocol P { ... } por sí solo no forma parte de la gramática"}

La gramática llega a `protocol` únicamente a través de una definición de tipo,
por lo que `type P is protocol { ... };` es la superficie canónica. Escribir

```verum
public protocol P {           // no forma parte de la gramática
    fn f(&self) -> Int;
}
```

sigue siendo aceptado por el analizador sintáctico y puede pasar la comprobación
de tipos dentro de su propio archivo, pero las declaraciones desnudas de
`protocol` no se exportan de forma fiable entre importaciones de módulos.

Use siempre la forma `type P is protocol { ... };`.

:::

## Implementar {#implementing}

```verum
implement Display for User {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"User({self.id})")
    }
}

implement<T: Numeric + One + Ord> Iterator for Range<T> {
    type Item = T;
    fn next(&mut self) -> Maybe<T> {
        if self.current < self.end {
            let v = self.current;
            self.current = self.current + T.one();
            Maybe.Some(v)
        } else {
            Maybe.None
        }
    }
}
```

Cuando un receptor concreto tiene un método inherente aplicable, una llamada
como `g.reading()` selecciona ese método aunque un protocolo defina un miembro
con el mismo nombre. El orden de las dos implementaciones no afecta a la
selección. En una función genérica con `T: Sample`, el comprobador utiliza la
signatura declarada por `Sample` para comprobar las llamadas sobre `T`.

Una implementación concreta preserva los tipos suma declarados de sus
parámetros y resultados. Sus métodos de instancia y asociados pueden intercambiar
valores del mismo tipo suma. Dos declaraciones separadas siguen siendo distintas
incluso cuando enumeran las mismas variantes con los mismos tipos de carga útil.

Varios protocolos pueden heredar el mismo método para un receptor concreto.
Cuando se refieren a una sola declaración y el receptor tiene una sola
implementación, esa implementación determina adónde apunta una referencia
devuelta. Por ejemplo, `ListIter<Int>.next()` puede devolver una referencia al
interior de la lista original. La lista debe permanecer viva mientras se use su
elemento.

La limpieza automática utiliza una implementación de la declaración canónica
`core.base.protocols.Drop`; los montajes cualificados y renombrados preservan
esa identidad. Un protocolo no relacionado llamado `Drop` o un método inherente
llamado `drop` no registra limpieza automática.

## Herencia de protocolos {#protocol-inheritance}

Los protocolos pueden extender a otros:

```verum
type Clone is protocol {
    fn clone(&self) -> Self;
};

type Copy  is protocol extends Clone {
    // Marcador: los tipos son trivialmente copiables. Sin métodos nuevos.
};
```

## Métodos por defecto {#default-methods}

`PartialEq` declara métodos de comparación. `Eq` añade el contrato de reflexividad.

```verum
type PartialEq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

type Eq is protocol extends PartialEq {};

type Ord is protocol extends Eq {
    fn cmp(&self, other: &Self) -> Ordering;

    // Métodos por defecto — sobrescribibles en las implementaciones.
    fn lt(&self, other: &Self) -> Bool { self.cmp(other) is Less }
    fn le(&self, other: &Self) -> Bool { !(self.cmp(other) is Greater) }
    fn gt(&self, other: &Self) -> Bool { self.cmp(other) is Greater }
    fn ge(&self, other: &Self) -> Bool { !(self.cmp(other) is Less) }
    fn max(self, other: Self) -> Self { if self.ge(&other) { self } else { other } }
    fn min(self, other: Self) -> Self { if self.le(&other) { self } else { other } }
    fn clamp(self, min_val: Self, max_val: Self) -> Self {
        assert(min_val.le(&max_val), "min must be <= max");
        if self.lt(&min_val) { min_val }
        else if self.gt(&max_val) { max_val }
        else { self }
    }
};
```

Un método con cuerpo suministra un valor por defecto que las implementaciones
pueden sobrescribir. Un método sin cuerpo es obligatorio. Implemente `eq` en
`PartialEq` y `cmp` en `Ord`. Una implementación de `Eq` también debe satisfacer
`PartialEq`, y una implementación de `Ord` debe satisfacer `Eq`. Cada obligación
padre se comprueba con los argumentos de tipo declarados y los enlaces asociados.

Dentro de un método por defecto, `Self.number()` llama al método sin receptor
`number` suministrado por el tipo que implementa. El protocolo puede declarar
ese método por sí mismo o heredarlo de un padre. La llamada comprueba los
argumentos de tipo aplicados del padre y cualquier contexto `using` requerido. Si
dos padres declaran métodos independientes con el mismo nombre, la llamada es
ambigua.

Por ejemplo, una clave entera puede proporcionar su comparación y luego declarar
igualdad reflexiva.

```verum
type Key is { value: Int };
implement PartialEq for Key {
    fn eq(&self, other: &Key) -> Bool { self.value == other.value }
}
implement Eq for Key {}
```

`Key.ne` utiliza el cuerpo de comparación por defecto. Colocar `eq` dentro de
la implementación marcadora produce un diagnóstico de implementación de
`PartialEq` faltante.

## Especialización {#specialisation}

Una implementación genérica puede tener una anulación más específica:

```verum
implement<T: Clone> List<T> {
    fn copy(&self) -> List<T> { /* ... */ }        // genérico
}

@specialize
implement List<UInt8> {
    fn copy(&self) -> List<UInt8> {
        // ruta rápida con memcpy
        /* ... */
    }
}
```

El compilador ejecuta una fase de coherencia en cada compilación, regida por
`[protocols].coherence` en `Verum.toml` (`strict` por defecto, con `lenient` y
`unchecked` disponibles). Comprueba tres reglas:

- **Solapamiento** — dos implementaciones no pueden aplicarse al mismo par
  `(protocol, type)` sin `@specialize`. En el modo `strict` por defecto, las
  implementaciones solapadas se rechazan con `error<E405>` (y se degradan a
  advertencias en modo `lenient`).
- **Suscripción explícita** — una especialización solapada debe llevar `@specialize`.
- **Regla de huérfanos** — una implementación debe residir donde esté definido
  el protocolo o el tipo (actualmente notificada como una advertencia
  `[coherence]`; véase [Coherencia (regla de huérfanos)](#coherence-orphan-rule)).

Lo que **no** comprueba es la equivalencia de contratos. Nada verifica que el
cuerpo especializado satisfaga los mismos contratos que el genérico: una
anulación `@specialize` que se comporte de manera distinta a la implementación
genérica es aceptada; mantener ambas intercambiables queda bajo su garantía.

## Proyecciones de tipos asociados — `Self.Item` {#associated-type-projections-self-item}

Un tipo asociado pertenece al protocolo que lo declara. En este ejemplo,
`Samples` declara `Item`. Su hijo `Readable` usa ese mismo tipo como resultado
de `read`.

```verum
type Sensor is protocol {};
type Samples is protocol { type Item; };
type Readable is protocol extends Samples {
    fn read(self) -> Self.Item;
};
type Sample<T> is { value: T };

implement<T: Sensor> Samples for Sample<T> { type Item = T; }
implement<T: Sensor> Readable for Sample<T> {
    fn read(self) -> T { self.value }
}
```

La cláusula `where` de un método usa el tipo asociado de su protocolo declarante.
Si tanto `Supplier` como `Sibling` definen `Item` para un tipo concreto, un
método de `Supplier` con `where Self.Item: Enabled` comprueba el tipo seleccionado
por `Supplier`. La misma regla se aplica cuando el protocolo proviene de un módulo
importado.

Cuando una implementación declara `S: Source` y `P: fn(&S.Item) -> Bool`, la
restricción `Source` determina el argumento de `P`. Para un tipo con
`Source.Item = Int` y `Alternate.Item = Bool`, el predicado recibe `&Int`. Una
igualdad de tipo asociado puede suministrar el tipo concreto de `S` antes de
que el compilador compruebe el predicado.

Un método puede desestructurar un elemento cuya forma viene fijada por una
igualdad de tipo asociado. Con `where Self.Piece = (Int, Int)`, un método que
lee un `Self.Piece` puede desempaquetarlo con `let (left, right) = self.read();`.
Con `where Self.Piece = Choice<Int>`, puede emparejar `Choice.Value(value)` y
`Choice.Empty`. La visibilidad de los campos sigue al tipo suma declarado.

Un método por defecto puede pasar su elemento a una función genérica acotada.
Para una función declarada como `fn identity<T: Mark>(value: T) -> T`, tanto
`identity(value)` como `identity<Self.Item>(value)` usan la restricción
`Self.Item: Mark` del método.

Un método de protocolo puede usar un tipo asociado como argumento de un registro
restringido. Por ejemplo, el `Pool` de base de datos declara `type Conn: Connection`.
Esa restricción permite que su método `acquire` devuelva `PoolHandle<Self.Conn>`
dentro de un `Result`, ya que `PoolHandle<C>` requiere `C: Connection`.
[Protocolo de pool de base de datos](https://github.com/verum-lang/verum/blob/main/core/database/common/pool.vr)

Para `Sample<T>`, la implementación de `Samples` fija `Item = T` siempre que
`T: Sensor`. La misma restricción en la implementación de `Readable` establece
que su método `read` devuelve el tipo requerido. Eliminar esa restricción deja la
implementación padre sin demostrar.

Una implementación debe preservar cada signatura de método aplicable, incluidas
las signaturas heredadas, tras sustituir sus argumentos de protocolo y tipos
asociados. Elegir `Item = Bool` no puede satisfacer un método que devuelve
`Self.Item` con un método que devuelve `Int`. La propiedad del receptor y el modo
asíncrono también deben coincidir. Los nombres genéricos locales del método
pueden diferir, pero una implementación no puede exigir restricciones más
fuertes de las que deben proporcionar quienes llaman al protocolo. Esto
comprueba la conformidad de tipos; las leyes de comportamiento siguen necesitando
sus propias pruebas.

Para refinamientos sobre enteros, la conformidad de métodos exige el mismo tipo
base y una implicación comprobada en ambas direcciones. Repetir `Int{>=0}` en
declaraciones separadas preserva el dominio; reemplazarlo por `Int{>0}` no lo
hace. Los predicados fuera del fragmento de prueba soportado necesitan una
identidad común establecida, como el mismo alias declarado; la coincidencia de
texto por sí sola es insuficiente. Véase
[comprobaciones automáticas de implicación](/es/docs/language/refinement-types#automatic-implication-checks)
para los predicados soportados y los casos de rechazo.

Una restricción sobre un tipo asociado suministra sus métodos a quienes llaman de
forma genérica. Si `Source` declara `type Failure: Render;` e
`issue(&self) -> Self.Failure`, un llamador restringido por `S: Source` puede
llamar a `sample.issue().status()` cuando `Render` declara `status`. La
implementación seleccionada pertenece al tipo de fallo real. Una restricción
heredada `Source<Int>` también preserva el argumento `Int` de `Render<Int>`. Si
dos restricciones declaran el mismo método, la llamada sin cualificar es ambigua.

### Genéricos locales de método bajo proyección {#method-local-generics-under-projection}

Un método de protocolo puede introducir sus propios genéricos, que se
componen con los tipos asociados del protocolo en la misma signatura:

```verum
type Iterator is protocol {
    type Item;
    fn fold<U>(self, init: U, f: fn(U, Self.Item) -> U) -> U;
};
```

`Self.Item` proviene de la implementación del iterador. Cada llamada elige `U`.
La comprobación de signaturas preserva ambos ámbitos. El descenso a VBC todavía
rechaza una llamada como `self.iter.rfold(init, f)` en `Rev.fold` de la
biblioteca estándar, donde el receptor se conoce a través de una restricción de
protocolo y el método seleccionado tiene sus propios parámetros de tipo.

### Cuerpos de métodos por defecto {#default-method-bodies}

Los cuerpos de métodos por defecto se comprueban contra la superficie de
proyección que declaran, no contra el refinamiento posterior del implementador.
Un cuerpo por defecto que devuelve `Maybe<Self.Item>` se comprueba en tipos una
sola vez en el momento de declarar el protocolo y se vuelve a instanciar por
implementación; el cuerpo no puede depender de la elección concreta de `Item` de
un implementador específico.

## Tipos asociados genéricos (GAT) {#generic-associated-types-gats}

Un tipo asociado puede aceptar parámetros de tipo o de valor. Los GAT están
habilitados por defecto (`[protocols].generic_associated_types = true` en
`Verum.toml`, requiriendo `associated_types = true`); los proyectos que
deshabiliten la opción rechazan las declaraciones de tipos asociados genéricos.
El siguiente protocolo asigna a cada tipo de entrada un tipo de salida.

```verum
type Mapper is protocol {
    type Out<T>;
    fn run<T>(&self, x: T) -> Self.Out<T>;
};

type Box is { v: Int };

implement Mapper for Box {
    type Out<T> = T;

    public fn run<T>(&self, x: T) -> T { x }
}
```

La implementación debe enlazar el tipo asociado con el **mismo número** de
parámetros que declaró el protocolo. Enlazar `type Out = Int` frente a un
`type Out<T>` declarado es un error de conformidad (`E405`), notificado en el
enlace.

Los valores por defecto de tipos asociados pueden incluir refinamientos:
`type Size = Int{it > 0};` coloca el predicado sobre el tipo por defecto. Las
restricciones después de `:` nombran protocolos; un refinamiento escalar no es
una restricción de protocolo. Una declaración asociada puede colocar su cláusula
`where` antes o después del valor por defecto, pero no en ambas posiciones.

### Restricciones sobre familias asociadas {#bounds-on-associated-families}

Para familias parametrizadas por tipos ordinarios, el comprobador de código
fuente verifica las restricciones de protocolo y las igualdades de tipos
asociados para todo argumento admitido. Una declaración como
`type Rows<R>: Stream<Item = R>;` promete que la familia seleccionada implementa
`Stream` y que su `Item` es exactamente `R`. Una implementación no puede
satisfacer esta promesa con un flujo de `Text` para un `R` arbitrario, ni con
una implementación condicional que necesite una suposición no declarada
`R: Row`. Declare ese requisito en la familia del protocolo cuando forme parte
de la API. Una implementación no puede fortalecer ese requisito ni siquiera
cuando la familia no tenga restricciones de resultado.

Los parámetros del propietario, los parámetros de familia y los parámetros de
método tienen ámbitos separados. Las restricciones heredadas y los valores por
defecto de tipos asociados se comprueban usando sus ámbitos de declaración. Una
posible implementación especializada debe preservar las igualdades de tipos
asociados prometidas por la familia. La evidencia faltante, conflictiva o no
soportada produce un diagnóstico de conformidad.

**Límite de implementación:** Las familias con parámetros de tipo ordinarios
conservan ámbitos separados para el receptor y para los parámetros locales a lo
largo de la comprobación de código fuente y de los archivos VBC. La aplicación
sustituye los parámetros locales propios de la implementación, incluidos los
parámetros renombrados o sombreados, sin reemplazar tipos fijos en el resultado.
Los parámetros de receptor reordenados conservan su identidad. Cada aplicación
comprueba su número de argumentos y el dominio declarado; las condiciones de
implementación, incluidos los contratos invocables, también deben cumplirse. Las
familias heredadas conservan los argumentos reales de su protocolo declarante.

Los metadatos del archivo conservan la cabecera de la implementación y los
parámetros locales y la expresión de resultado de la familia. La publicación y
la importación elaboran esta signatura en su módulo declarante y comprueban la
propiedad del protocolo y del receptor, el dominio declarado y las restricciones
de resultado. Se rechaza la evidencia de declaración faltante o inconsistente.
Estas comprobaciones validan las signaturas y las aplicaciones de tipos; la
correspondencia con la implementación en tiempo de ejecución requiere una
verificación aparte.

Un parámetro de valor como `type Cell<N: meta Int{>= 0}>;` indexa el resultado
mediante un entero no negativo concreto. Si una implementación define `Cell<M>`
como `Indexed<M>`, entonces `Owner.Cell<3>` tiene tipo `Indexed<3>`. Un llamador
que solicite `Indexed<4>` recibe un desajuste de tipos. La misma regla se aplica
a índices simbólicos y a parámetros booleanos declarados con `meta Bool`. Una
implementación debe aceptar todo valor del dominio declarado del protocolo. El
compilador comprueba estas reglas al publicar una biblioteca y al resolver una
aplicación desde su archivo.

Los parámetros de familia de orden superior y de tiempo de vida siguen sin estar
soportados. Se rechazan las aplicaciones de familia cualificadas explícitamente
con un protocolo y los refinamientos de resultado asociados sin prueba
comprobada. Las referencias a familias heredadas mediante `Self` dentro de la
propia declaración de un protocolo no están completamente soportadas.

### Los tiempos de vida no parametrizan un GAT {#lifetimes-do-not-parameterise-a-gat}

El analizador sintáctico acepta `type Item<'a>`, pero la comprobación de código
fuente rechaza ese parámetro de familia asociada con `E405`. No es una lista de
parámetros vacía y no proporciona cuantificación de tiempos de vida al estilo
de Rust. Use un parámetro de tipo para una familia cuyo resultado varíe con un
tipo.

## Despacho estático frente a despacho dinámico {#static-vs-dynamic-dispatch}

Con un receptor concreto, una llamada genérica conserva el tipo de ese receptor.
Un objeto `dyn` permite a los llamadores elegir entre distintos tipos de
receptor en tiempo de ejecución. Las igualdades de tipos asociados mantienen
visible la signatura del método a través de esa frontera.

```verum
type Reading is protocol {
    type Item;
    fn read(&self) -> Self.Item;
};

type SensorCounter is { value: Int };

implement Reading for SensorCounter {
    type Item = Int;
    fn read(&self) -> Int { self.value }
}

fn read_static<R: Reading<Item = Int>>(source: &R) -> Int {
    source.read()
}

fn read_dynamic(source: &dyn Reading<Item = Int>) -> Int {
    source.read()
}

fn main() {
    let sensor = SensorCounter { value: 21 };
    assert_eq(read_static(&sensor) + read_dynamic(&sensor), 42);
}
```

`read_static` comprueba la llamada usando la restricción sobre `R`. En
`read_dynamic`, el llamador sabe que `read()` devuelve un `Int` y el objeto
selecciona el método que implementa. Una implementación con `Item = Bool` no
puede pasarse a ninguna de las dos funciones.

Cuando un método devuelve `Self.Item`, enlace `Item` explícitamente en el objeto.
Esto también se aplica cuando el resultado contiene la proyección dentro de una
tupla u otro tipo. Un valor por defecto de tipo asociado proporciona una opción
para los implementadores, que pueden sobrescribirla. Un método que devuelve el
propio tipo receptor `Self` requiere un receptor concreto.

Una referencia a objeto conserva su evidencia de protocolo declarada en las
llamadas genéricas. Un receptor de tipo `&dyn Reading<Item = Int>` también puede
pasarse a `read_static`. La evidencia incluye el protocolo definitorio, sus
igualdades asociadas exactas y las restricciones heredadas con sus argumentos
declarados. El compilador preserva estos requisitos al cargar una biblioteca
compilada.

Los argumentos posicionales de protocolo en una anotación de objeto, como
`dyn Policy<Int>`, actualmente producen `E405`. Las igualdades de tipos
asociados con nombre, como `dyn Reading<Item = Int>`, describen el contrato de
tipo asociado soportado.

El descenso a VBC preserva la aplicación completa del protocolo al resolver un
receptor mediante una implementación de `Deref` declarada o un alias. El `Self`
oculto del objeto permanece circunscrito a ese objeto; no puede convertirse en
un parámetro genérico del llamador. La limitación de la interfaz de análisis
descrita arriba sigue vigente. La apertura existencial general y los resultados
arbitrarios de tipos asociados requieren sus propios testigos de declaración
soportados.

Las cargas útiles dinámicas con propiedad requieren un descriptor de recurso
concreto en tiempo de ejecución. El intérprete rechaza un testigo de declaración
faltante o sin resolver con `generic ownership requires a resolved declaration
witness`. Las restricciones de protocolo describen las operaciones disponibles;
no establecen una disposición de asignación ni un plan de destrucción. Un
portador envolvente debe conservar su propio contrato de recursos declarado. Las
llamadas a métodos de objetos prestados, incluidos los métodos que devuelven un
tipo asociado enlazado, se ejecutan a través de VBC y conservan su contrato tras
la serialización.

Un `Heap<dyn P>` con propiedad conserva el tipo concreto usado por `Heap.new`.
Cuando el propietario sale de ámbito, el intérprete y el código nativo ejecutan
el destructor para ese valor concreto, incluidos sus campos en propiedad. Pasar
el montón a otra función transfiere el mismo propietario.

### Referencias dinámicas mutables {#mutable-dynamic-references}

Una referencia dinámica mutable directa admite métodos declarados con
`&mut self`. La implementación seleccionada opera sobre el almacenamiento del
receptor concreto. Un método como `fn measure(&mut self, q: &Quota) -> Int64`
puede actualizar el receptor y leer `q.amount` del registro suministrado por
cada llamada. Una referencia mutable a objeto también puede reenviarse a un
parámetro genérico `&mut T` cuya restricción declare los métodos invocados.

Las referencias mutables a contenedores nominales conservan sus argumentos de
tipo exactos. Para un registro `type Carrier<T> is { value: T };`, un
`&mut Carrier<Counter>` no puede convertirse en `&mut Carrier<dyn Reading<Item = Int>>`.
Tal referencia permitiría reemplazar el `Counter` almacenado por una
implementación diferente. Los alias, las conversiones explícitas y las
conversiones de valores de función preservan esta regla. Se aplica a los niveles
de referencia gestionado, comprobado e inseguro.

La copia de valor completo a través de una referencia borrada aún tiene una
limitación sin resolver de comprobación de almacenamiento. Una función genérica
que asigna `*destination = *source` puede aceptar receptores borrados de forma
independiente cuyos tipos concretos difieran. Las comprobaciones de despacho de
métodos y la invarianza de contenedores no establecen la corrección de esa
operación. Conserve el tipo concreto del punto apuntado al copiar o reemplazar
un valor completo a través de una referencia.

## Restricciones negativas {#negative-bounds}

```verum
fn send_to<T: Send + !Sync>(x: T) { /* ... */ }
```

Se lee «`T` debe ser `Send` pero _no_ debe ser `Sync`». Útil para API de un
solo propietario por hilo.

## Protocolos de contexto {#context-protocols}

Un protocolo puede declararse como un contexto:

```verum
context protocol Logger {
    fn info(&self, msg: Text);
    fn error(&self, msg: Text);
}
```

Los protocolos de contexto pueden ser tanto **requeridos** por funciones
(`using [Logger]`) como **implementados** por tipos que actúan como backends de
registro. Véase **[Sistema de contextos](/es/docs/language/context-system)**.

## Coherencia (regla de huérfanos) {#coherence-orphan-rule}

Una implementación `implement P for T` es coherente solo si ocurre alguna de las
dos condiciones:
- El cog que proporciona la implementación define el protocolo `P`, o
- El cog que proporciona la implementación define el tipo `T`.

Que dos cogs proporcionen un `implement P for T` deja ambiguas las llamadas
aguas abajo, que es precisamente lo que la regla pretende evitar.

Las implementaciones solapadas del mismo protocolo para el mismo tipo concreto
sin `@specialize` se rechazan con `error<E405>` en el modo `strict` por defecto.
Una implementación huérfana no solapada emite actualmente una advertencia
`[coherence]` que nombra los cogs implicados y sugiere un envoltorio newtype:

```text
warning: [coherence] Orphan implementation: `implement Display for Text`
Protocol 'Display' is defined in cog 'Display'
Type 'Text' is defined in cog 'external'
Implementation is in cog 'private'
```

Escriba el código como si la regla de huérfanos se hiciera cumplir
estrictamente: el envoltorio newtype es la forma portable.

## Protocolos marcadores {#marker-protocols}

Protocolos sin métodos que comunican un hecho al comprobador de tipos. De
`core/base/protocols.vr`:

```verum
type Send  is protocol {};                  // seguro de mover entre hilos
type Sync  is protocol {};                  // seguro de compartir entre hilos
type Copy  is protocol extends Clone {};    // semántica de copia trivial
type Sized is protocol {};                  // tamaño estático conocido
type Unpin is protocol {};                  // puede moverse estando anclado
```

El compilador los deriva automáticamente donde puede demostrarlos; usted puede
excluirse con `!Send`, `!Sync`, etc.
