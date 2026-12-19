---
title: Arenas para árboles de análisis sintáctico
description: Asignación en bloque y liberación en bloque. Omite el CBGR por objeto en tareas delimitadas por petición.
locale: "es"
canonicalId: "cookbook/arenas"
canonicalSha256: "e34d83948c19ae0f"
slug: "/es/docs/cookbook/arenas"
---

# Arenas {#arenas}

Una arena es un bloque de memoria que asigna en O(1), nunca libera
elementos individuales e invalida todos los objetos a la vez en una sola llamada.

`GenerationalArena` **no** implementa `Drop`: el búfer se libera
mediante un `destroy()` explícito, y `reset()` conserva el búfer mientras incrementa
la generación. Ninguna de las dos cosas ocurre al salir del ámbito.

**Cuándo recurrir a una arena:**

- Árboles de análisis sintáctico dentro de un único análisis.
- Objetos del bucle de juego dentro de un único fotograma.
- Asignación delimitada por petición dentro de una única petición HTTP.
- Cualquier cosa con un «tiempo de vida por lotes» bien definido.

---

## `GenerationalArena` {#generationalarena}

:::caution{title="Es una arena de bytes, no un slotmap"}
`GenerationalArena` **no es genérica**, y no existen `ArenaHandle<T>`,
`insert`, `get`, `get_mut` ni `remove`; una versión anterior de esta página
los describía a todos. Lo que se distribuye es un asignador lineal (bump allocator) sobre un búfer de
bytes: devuelve una **dirección** (`Int`), y un único contador de generación
compartido invalida de golpe todas las referencias pendientes.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

let mut arena = GenerationalArena.new(4096);       // capacidad en BYTES

let addr = arena.alloc(64);                        // 0 cuando no cabe
let aligned = arena.alloc_aligned(64, 32);         // sin crecimiento automático en esta ruta

arena.used()        // bytes entregados          arena.capacity()
arena.remaining()   // capacity - used           arena.alloc_count()
arena.generation()  // el sello para un ThinRef hacia esta arena
arena.contains_ptr(addr)                           // ¿esta dirección es nuestra?
```

`alloc` amplía el búfer cuando la configuración lo permite; `alloc_aligned` no lo hace,
porque ampliar mueve la dirección base y la nueva base no tiene por qué
cumplir la alineación que solicitó el invocador. Dimensiona de antemano una arena que necesite
alineación:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

La generación es lo que hace que un puntero obsoleto sea *detectable* en lugar de
quedar colgando. `arena.generation()` es el valor que se sella en un `ThinRef`
construido sobre memoria de la arena, de modo que tras un `reset()` la comprobación CBGR sobre
esa referencia falle con `UseAfterFreeError` en lugar de leer
bytes reciclados.

```verum
arena.reset();      // O(1): incrementa la generación y rebobina `used` a 0
                    // el búfer en sí se conserva y se reutiliza
arena.destroy();    // devuelve el búfer al asignador
```

---

## Asignación delimitada por contexto {#context-scoped-allocation}

`GenerationalArena` **no** implementa `Allocator`, así que no puede proveerse con
`provide`. El asignador lineal que sí lo hace es `MemStackAllocator`: los
cuatro implementadores de `Allocator` son `GlobalAllocator`, `TieredAllocator`,
`SimpleAllocator` y `MemStackAllocator`.

```verum
mount core.mem.MemStackAllocator;

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` es una SENTENCIA, no una expresión: el bloque no tiene valor,
    // así que el resultado sale mediante un enlace declarado fuera de él.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide Allocator = bump in {
        ast = Maybe.Some(parse_body(source));   // cada Heap.new dentro avanza el puntero lineal
    }
    bump.reset();                      // rebobinado O(1) para el siguiente análisis
    Result.Ok(ast.unwrap())
}
```

Dentro del bloque `provide`, cada asignación `Heap.new(...)` se enruta
a través del asignador lineal. Fuera del bloque, se reanuda la asignación CBGR
normal. `bump.used()` y `bump.peak()` informan cuánto de la
reserva necesitó realmente el lote.

---

## Ámbitos anidados: `snapshot` / `restore` {#nested-scopes-snapshot-restore}

:::caution{title="`new_region` no existe"}
No existe `core.security.new_region` ni `Region<'_, T>`. La
forma delimitada por clausura que describía esta sección nunca se implementó.
:::

El ámbito de la arena es explícito en lugar de léxico, y el anidamiento proviene
de una posición lineal guardada:

```verum
type ArenaSnapshot is { used: Int, alloc_count: Int, generation: Int };

let mut arena = GenerationalArena.new(64 * 1024);
let mark = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

arena.restore(mark);      // todo lo asignado desde `mark` desaparece
```

`restore` devuelve `Bool`, y devuelve **false** cuando la instantánea está
obsoleta, es decir, cuando intervino un `reset()` e incrementó la generación.
Compruébalo en lugar de descartarlo: un false allí significa que el retroceso no
ocurrió y que el puntero lineal quedó donde `reset` lo dejó.

:::warning{title="`restore` es más débil que `reset`"}
`restore` retrocede el puntero lineal **sin** incrementar la
generación. Por tanto, las referencias hacia el tramo revertido pasan a ser
inválidas por dirección, pero siguen siendo **válidas** por generación: la comprobación CBGR pasa y
lee bytes que la arena ha entregado entretanto a otro usuario. `reset()` es el
que hace detectables las referencias obsoletas. Usa `restore` solo cuando puedas
ver que nada conservó una referencia más allá de la marca.
:::

---

## Patrón: analizador sintáctico con arena {#pattern-parser-with-arena}

Como la arena opera con bytes y direcciones, un árbol tipado sobre ella se
construye igual que cualquier árbol basado en índices: los nodos viven en una `List`, y la
arena respalda el tiempo de vida del lote en lugar de los nodos individuales. La
identidad de nodo que pasa un analizador es un índice, no un manejador de arena.

```verum
type NodeId is (Int);

type Node is
    | Num(Float)
    | Add { lhs: NodeId, rhs: NodeId }
    | Mul { lhs: NodeId, rhs: NodeId };

type ParseCtx is {
    nodes: List<Node>,
};

implement ParseCtx {
    fn alloc(&mut self, n: Node) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(n);
        id
    }
    fn get(&self, id: NodeId) -> &Node {
        &self.nodes[id.0]
    }
}

fn parse_expr(ctx: &mut ParseCtx, tokens: &mut List<Token>) -> Result<NodeId, ParseError> {
    let lhs = parse_term(ctx, tokens)?;
    if peek(tokens) == Token.Plus {
        consume(tokens);
        let rhs = parse_expr(ctx, tokens)?;
        Result.Ok(ctx.alloc(Node.Add { lhs, rhs }))
    } else {
        Result.Ok(lhs)
    }
}
```

Envolver ese análisis en `provide Allocator = bump` es lo que hace que el
perfil de asignación tenga forma de arena: una reserva inicial en lugar de una
asignación CBGR por cada crecimiento de `List`, y un rebobinado O(1) al final.
`NodeId` sigue siendo `Copy`, por lo que el árbol no arrastra tiempos de vida en ningún caso.

---

## Rendimiento {#performance}

Esta página solía incluir una tabla: `Heap<Node>` por nodo a 145 ms /
88 MB frente a `GenerationalArena` a 82 ms / 42 MB en un M3 Max, y
antes de eso también una fila de `new_region`. Cada fila medía una API que no
existe, así que todas se eliminaron en lugar de corregirse. Aquí no se cita
ninguna cifra de reemplazo hasta que alguien ejecute la comparación sobre
la arena que se distribuye.

La esencia del argumento sobrevive a los números: una arena supera a la
asignación en el montón por objeto cuando los objetos son pequeños y el tiempo de vida
está bien acotado, porque intercambia N asignaciones y N sellos CBGR por
una reserva y un incremento de generación.

---

## Errores comunes {#pitfalls}

- **No conserves una dirección tras un `reset()` o `destroy()`.** Una
  referencia sellada con la generación anterior falla la comprobación CBGR en la
  siguiente desreferencia: eso es la arena funcionando, no un error que esquivar.
- **`alloc` devuelve `0` al fallar**; no devuelve un `Result`.
  Compruébalo. `alloc_aligned` además rechaza en lugar de crecer.
- **`restore` devuelve `false`** cuando un `reset()` ha invalidado la
  instantánea. No descartes ese Bool.
- **Las arenas no son seguras entre hilos por defecto.** Usa
  `Shared<Mutex<GenerationalArena>>` si varias tareas asignan en la
  misma arena.
- **No uses una arena para datos que sobrevivan al lote.** Los resultados
  que escapen deben copiarse a almacenamiento normal `Heap`/`Shared`
  antes de que termine la arena.

---

## Véase también {#see-also}

- **[mem → arena](/es/docs/stdlib/mem#generationalarena)**
- **[mem → el protocolo del asignador](/es/docs/stdlib/mem#allocator-protocol)** —
  qué requiere realmente `provide Allocator`.
- **[mem → capacidades](/es/docs/stdlib/mem#capabilities)** — los
  bits de capacidad sellados junto con la generación.
- **[Rendimiento](/es/docs/guides/performance)** — cuándo usar arenas.
