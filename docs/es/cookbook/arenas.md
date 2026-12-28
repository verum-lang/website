---
title: Arenas para árboles de análisis sintáctico
description: Asignación en bloque y liberación en bloque. Omite el CBGR por objeto en tareas delimitadas por petición.
locale: "es"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/es/docs/cookbook/arenas"
---

# Arenas {#arenas}

Una arena asigna en O(1) avanzando un puntero lineal (*bump pointer*), nunca
libera elementos individuales e invalida todos los objetos a la vez con una sola
llamada a `reset()`.

`GenerationalArena` **no** implementa `Drop`: la memoria se libera mediante un
`destroy()` explícito, mientras que `reset()` libera cualquier bloque de
crecimiento retirado, conserva el búfer activo para su reutilización e incrementa
la generación. Ninguna de las dos cosas ocurre automáticamente cuando un enlace
sale de ámbito.

**Cuándo recurrir a una arena:**

- Árboles de análisis sintáctico dentro de un único análisis.
- Objetos del bucle de juego dentro de un único fotograma.
- Asignación delimitada por petición dentro de una única petición HTTP.
- Cualquier cosa con un «tiempo de vida por lotes» bien definido.

---

## Inicio rápido {#quick-start}

Asigna bytes desde una `GenerationalArena` extensible, confirma la propiedad del
puntero y el conteo de asignaciones, invalida todo el lote en O(1) mediante
`reset()` y libera los búferes subyacentes con `destroy()`:

```verum
mount core.mem.{ArenaConfig, GenerationalArena};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.custom(4096, 0, 200));
    let addr = arena.alloc(64);
    assert(addr != 0);
    assert(arena.contains_ptr(addr));
    assert_eq(arena.alloc_count(), 1);
    let gen_before = arena.generation();
    arena.reset();
    assert(arena.generation() > gen_before);
    assert_eq(arena.used(), 0);
    arena.destroy();
    print("arenas ok");
}
```

## `GenerationalArena` {#generationalarena}

:::caution{title="Es una arena de bytes, no un slotmap"}
`GenerationalArena` **no es genérica**, y no existen `ArenaHandle<T>`,
`insert`, `get`, `get_mut` ni `remove`. Es un asignador lineal sobre bloques de
bytes: `alloc` devuelve una **dirección** en crudo (`Int`), y un único contador
de generación compartido invalida de golpe todas las referencias pendientes al
llamar a `reset()`.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Arena de tamaño fijo (sin crecimiento):
let mut fixed = GenerationalArena.new(4096);       // capacidad en BYTES

// Arena extensible con crecimiento por bloques fijos sin límite (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // 0 en caso de fallo
let aligned = arena.alloc_aligned(64, 32);         // sin crecimiento automático en esta ruta

arena.used()        // bytes asignados en todos los bloques vivos
arena.capacity()    // capacidad en bytes en todos los bloques vivos
arena.remaining()   // bytes restantes en el bloque activo antes del crecimiento
arena.alloc_count() // asignaciones individuales desde el último reinicio
arena.generation()  // el sello para un ThinRef hacia esta arena
arena.contains_ptr(addr)                           // comprueba bloque activo + bloques retirados
```

Cuando se llena el bloque activo de una arena extensible, `alloc` usa
**crecimiento por bloques fijos** (*chunked pinning growth*): asigna un nuevo
bloque inicializado a cero y fija el bloque anterior en su lugar en vez de
reubicar o liberar la memoria previa. Por ello, los punteros en crudo existentes
y los manejadores internos de región permanecen válidos en sus direcciones
exactas a través del crecimiento hasta que se reviertan mediante `restore()`, se
invaliden mediante `reset()` o se liberen mediante `destroy()`. Establecer
`max_capacity = 0` en `ArenaConfig.custom` permite crecimiento sin límite;
cualquier `max_capacity` positivo acota la capacidad total combinada entre todos
los bloques vivos.

`alloc_aligned` **no** dispara el crecimiento automático: devuelve `0` si la
asignación alineada supera la capacidad del bloque activo, porque los bloques
recién asignados solo garantizan la alineación base `ARENA_ALIGNMENT` (8 bytes)
y no alineaciones arbitrarias solicitadas por el invocador. Dimensiona de
antemano una arena que requiera mayor alineación:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

La generación es lo que hace que un puntero obsoleto sea *detectable* en lugar de
quedar colgando en silencio. `arena.generation()` es el valor que se sella en un `ThinRef`
construido sobre memoria de la arena, de modo que tras un `reset()` la comprobación CBGR sobre
esa referencia falle con `UseAfterFreeError` en lugar de leer
bytes reciclados.

```verum
arena.reset();      // libera los bloques retirados, rebobina `used` del bloque activo a 0,
                    // conserva el búfer activo para reutilizarlo e incrementa la generación
arena.destroy();    // libera todos los bloques (retirados + activo)
```

---

## Asignación delimitada por contexto {#context-scoped-allocation}

`GenerationalArena` **no** implementa `Allocator`, así que no puede vincularse a
`AllocationContext`. El asignador lineal que sí implementa `Allocator` es
`MemStackAllocator`: los cuatro implementadores de `Allocator` son
`GlobalAllocator`, `TieredAllocator`, `SimpleAllocator` y `MemStackAllocator`.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` es una SENTENCIA, no una expresión: el bloque no tiene valor,
    // así que el resultado sale mediante un enlace declarado fuera de él.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // rebobinado O(1) para el siguiente análisis
    Result.Ok(ast.unwrap())
}
```

Dentro del bloque `provide`, las funciones que declaran `using [AllocationContext]`
enrutan sus asignaciones a través de `bump`. Fuera del bloque, se reanuda el
proveedor envolvente. `bump.bytes_used()` y `bump.peak()` informan cuánto de la
reserva consumió realmente el lote.

---

## Ámbitos anidados: `snapshot` / `restore` {#nested-scopes-snapshot-restore}

El alcance de la arena es explícito en lugar de léxico, y el anidamiento se logra
guardando y restaurando una instantánea:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // libera los bloques posteriores a `mark` y rebobina el puntero activo
```

`restore` rebobina a través de límites de bloques si la arena creció después de
`mark`: libera el bloque activo actual y cualquier bloque retirado más reciente,
vuelve a activar el bloque de la instantánea y retrocede su puntero lineal y
`alloc_count`. `restore` devuelve `Bool`, y devuelve **`false`** cuando la
instantánea está obsoleta (arena distinta, `reset()` o `destroy()` intermedios,
o una instantánea de una rama de rebobinado descartada). Comprueba el valor de
retorno en lugar de descartarlo: un resultado `false` significa que el retroceso
no se produjo.

:::warning{title="restore es más débil que reset"}
`restore` rebobina **sin** incrementar la generación. Por tanto, las referencias
en crudo hacia el tramo revertido pasan a ser inválidas por dirección (y los
bloques liberados se desmapean), pero siguen siendo **válidas** por generación
para las comprobaciones CBGR. `reset()` es la operación que incrementa la
generación y hace detectables las referencias obsoletas. Usa `restore` solo
cuando ninguna referencia escape más allá de la marca de la instantánea.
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

Envolver ese análisis en `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
otorga a las asignaciones dependientes del contexto un perfil propio de arena:
una reserva inicial en lugar de configuración CBGR por asignación, y un
rebobinado O(1) al final. `NodeId` sigue siendo `Copy`, por lo que el árbol no
lleva anotaciones de tiempo de vida.

---

## Rendimiento {#performance}

Una arena supera a la asignación en el montón por objeto cuando los objetos son
pequeños y comparten un tiempo de vida por lotes bien acotado: intercambia N
asignaciones individuales y N encabezados CBGR por asignación con puntero lineal
en bloques contiguos fijos y un único incremento de generación en `reset()`.
Ejecuta pruebas de rendimiento de tu carga de trabajo en tu nivel objetivo
(`verum bench`) para medir la ganancia frente al almacenamiento con `Heap<T>` y
`List<T>`.

---

## Errores comunes {#pitfalls}

- **No conserves una dirección tras un `reset()` o `destroy()`.** Una
  referencia sellada con la generación anterior falla la comprobación CBGR en la
  siguiente desreferencia: eso es la arena funcionando, no un error que esquivar.
- **`alloc` devuelve `0` al fallar** en lugar de un `Result`. Comprueba siempre
  si el resultado es `0`. Las configuraciones extensibles crecen mediante
  bloques fijos sin mover las asignaciones previas; `alloc_aligned` nunca crece
  y devuelve `0` si el bloque activo no puede alojar la solicitud alineada.
- **`restore` devuelve `false`** cuando una instantánea está obsoleta (por
  ejemplo tras un `reset()` o una rama de rebobinado descartada) y libera los
  bloques asignados después de la instantánea sin incrementar la generación. No
  descartes ese `Bool`.
- **Llama a `destroy()` explícitamente.** `GenerationalArena` no tiene
  implementación de `Drop`.
- **Las arenas no son seguras entre hilos por defecto.** Usa una arena por hilo
  o protege el acceso compartido con `Shared<Mutex<GenerationalArena>>`.
- **No uses una arena para datos que sobrevivan al lote.** Los resultados
  que escapen deben copiarse a almacenamiento normal `Heap`/`Shared`
  antes de que la arena se reinicie o termine.

---

## Véase también {#see-also}

- **[mem → arena](/es/docs/stdlib/mem#generationalarena)**
- **[mem → el protocolo del asignador](/es/docs/stdlib/mem#allocator-protocol)** —
  qué requiere realmente `provide AllocationContext`.
- **[mem → capacidades](/es/docs/stdlib/mem#capabilities)** — los
  bits de capacidad sellados junto con la generación.
- **[Rendimiento](/es/docs/guides/performance)** — cuándo usar arenas.
