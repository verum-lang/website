---
sidebar_position: 31
title: Desestructuración
description: Desestructuración de tuplas, arreglos, registros y estructuras anidadas en let, asignaciones y parámetros.
locale: "es"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/es/docs/language/destructuring"
---

# Desestructuración {#destructuring}

Verum permite patrones en el lado izquierdo de enlaces `let`, asignaciones,
asignaciones compuestas y parámetros de función. Esta página es la referencia
completa de gramática y semántica; para las formas de patrón en sí mismas,
consulta [Patrones](/es/docs/language/patterns).

La propiedad compartida: en cualquier lugar donde un nombre de enlace sea válido,
un patrón estructural es válido.

## Inicio rápido {#quick-start}

Desestructura tuplas, arreglos de tamaño fijo con `..`, variantes con
`let ... else` y registros con nombre en un único programa autocontenido:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## Desestructuración con `let` {#destructuring-let}

### Tuplas {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// Ignorar componentes:
let (first, _, _, fourth) = four_tuple();

// Una tupla de un solo elemento requiere coma final:
let (a,) = (5,);
```

La desestructuración de una tupla afín o lineal con nombre y propiedad
(incluidos parámetros de función, patrones parciales como
`let (key, _) = entry;` y alias de tipo transparentes) transfiere directamente
la propiedad de cada componente enlazado sin clonar, mientras retira los
componentes omitidos al salir del ámbito tanto en Nivel 0 como en AOT de
Nivel 1:

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // mueve `first`; retira el segundo elemento omitido
    first
}
```

Las tuplas sin restricciones siguen copiándose normalmente; intentar mover un
elemento afín o lineal a través de un préstamo desreferenciado se rechaza.

### Arreglos y *slices* {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // descartar el resto
let [.., last] = list;                      // tomar solo el último
let [a, b, .., y, z] = list;                // prefijo y sufijo

// Tamaño exacto — la anotación indica la longitud:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="Comprobación de longitud e inicialización"}
**La longitud se comprueba.** Un patrón cuya longitud discrepa de `[T; N]`
produce `error<E400>: this pattern binds 2 element(s), but the type is [_; 3]`.

Una anotación de arreglo de tamaño fijo preserva el inicializador, incluidos
los valores devueltos por llamadas a funciones.

Un patrón de *slice* es una cota **inferior**, por lo que solo el exceso de
longitud es un error: `[first, ..]`, `[.., last]` y `[a, .., z]` frente a
`[Int; 3]` son todos válidos, mientras que `[a, b, c, d, ..]` es
`error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]`.
:::

`..` puede aparecer **una vez** por patrón. `..tail` enlaza el *slice* restante;
un `..` solo lo descarta.

### Registros {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // enlazar campos con el mismo nombre
let Point { x, y, .. } = origin();           // tomar dos, descartar z
let Point { x: px, y: py, .. } = origin();   // renombrar al enlazar
```

La desestructuración de registros requiere la ruta al tipo:

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### Variantes {#variants}

La desestructuración de variantes combina formas de registro y de tupla. Dado
que un tipo suma con múltiples variantes es **refutable**, un `let` simple se
rechaza — usa `let ... else`, `if let` o `match`:

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // variante de tupla refutable

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

Un `let` simple solo es válido para un tipo irrefutable de una sola variante.

## Asignación con desestructuración {#destructuring-assignment}

Los enlaces existentes a la izquierda pueden **reasignarse** con los mismos
patrones:

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // intercambio en paralelo

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // asignación por posición de arreglo
```

La asignación con desestructuración de registros reasigna variables mutables
existentes nombradas por el patrón:

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // reasigna `timeout` local
cfg.timeout = timeout;
```

### Asignación compuesta con desestructuración {#compound-assignment-with-destructuring}

Los operadores compuestos se aplican componente a componente:

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

Cuando una desestructuración puede fallar —un patrón refutable—, usa `let else`
para forzar una alternativa divergente:

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// El bloque `else` debe divergir (return, continue, break, panic, etc.)
```

Después de `let else`, el enlace queda en el ámbito y con el tipo **acotado**:
`user: User` (no `Maybe<User>`).

Los escrutinios temporales en `let ... else` permanecen en propiedad durante
toda la coincidencia y se liberan limpiamente si la ejecución entra en el bloque
divergente `else` (incluido durante el desenrollado de pila). Cuando un patrón
`let ... else` extrae campos anidados propios, afines, con `Drop` o genéricos de
un temporal que expira o de un escrutinio afín/lineal (como la carga útil de una
variante almacenada dentro de un registro afín), la propiedad se transfiere una
sola vez a los enlaces locales sin doble liberación ni clonación ilegal,
mientras que los campos hermanos no coincidentes u omitidos se liberan una sola
vez al salir del ámbito tanto en el Nivel 0 como en el AOT nativo del Nivel 1.

## Cadenas `if-let` {#if-let-chains}

Varios patrones refutables pueden encadenarse con `&&` en `if`/`while`:

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

Los enlaces se acumulan: `a` está en el ámbito al evaluar el patrón de `b`, y
ambos están en el ámbito en el cuerpo. Una rama `else` no ve **ninguno** de ellos.

`while let` funciona de la misma manera:

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## Desestructuración en `for` {#destructuring-in-for}

Las variables de bucle usan la gramática completa de patrones:

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## Desestructuración en parámetros de función {#destructuring-in-function-parameters}

El patrón de un parámetro puede ser cualquier patrón **irrefutable** (tuplas,
registros, arreglos de longitud fija):

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// Rechazado — una variante de un tipo suma con múltiples variantes es refutable:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

Los patrones en parámetros deben ser **irrefutables**: siempre deben coincidir.
Un patrón refutable (como una variante de un tipo suma con múltiples variantes)
en posición de parámetro es un error de compilación. Usa `match` dentro del
cuerpo cuando necesites una forma refutable.

## Resto e ignorar {#rest-and-ignore}

| Construcción | En tuplas/arreglos       | En registros                  |
|--------------|--------------------------|-------------------------------|
| `_`          | ignorar una posición     | ignorar un campo              |
| `..`         | ignorar parte central    | ignorar campos restantes      |
| `..name`     | enlazar resto como *slice* | — (no válido en registros)  |

```verum
let [_, _, x, ..] = items;             // ignorar los dos primeros, enlazar el tercero
let [a, _, b, _, c] = five_slot();     // omitir posiciones pares
let Point { x, .. } = pt;              // los registros usan .. para omitir
```

## Patrones anidados {#nested-patterns}

Los patrones se anidan a profundidad arbitraria:

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

La desestructuración, la asignación y `let else` admiten todas formas anidadas.

## Atributos en patrones {#attributes-on-patterns}

Los patrones de parámetros de función pueden llevar atributos válidos para
parámetros, como `@unused`, `@noescape` o `@no_alias`:

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

Los atributos dirigidos a funciones o tipos, como `@must_use` y `@cold`, se
adjuntan a la declaración de función o tipo en lugar de a parámetros individuales
(`W0401`) o enlaces `let` (las sentencias `let` no aceptan atributos entre `let`
y el patrón).

## Gramática {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## Véase también {#see-also}

- **[Patrones](/es/docs/language/patterns)** — gramática de patrones y ramas de `match`.
- **[Patrones activos](/es/docs/language/active-patterns)** — comparadores de
  patrones definidos por el usuario.
- **[Sintaxis](/es/docs/language/syntax)** — expresiones y sentencias.
