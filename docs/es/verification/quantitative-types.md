---
sidebar_position: 22
title: Tipos cuantitativos (Atkey QTT)
description: "Documentación de Verum: Tipos cuantitativos (Atkey QTT)."
locale: "es"
canonicalId: "verification/quantitative-types"
canonicalSha256: "1d5cce058c71187d"
slug: "/es/docs/verification/quantitative-types"
---

# Tipos cuantitativos — Atkey QTT en Verum {#quantitative-types-atkey-qtt-in-verum}

> Cada ligador en Verum puede declarar una **cantidad** `q ∈ {0, 1, ω}`
> que controla cuántas veces su cuerpo puede usar la variable ligada.
> Los tres niveles — *borrado* (0), *lineal* (1), *sin restricciones* (ω) —
> ofrecen un único sistema de tipos que subsume índices fantasma, seguimiento de
> capacidades, linealidad de descriptores de archivo y estado fantasma de costo cero.


---

## Inicio rápido {#quick-start}

Modele la propiedad de recursos de consumo único moviendo un valor hacia una función consumidora que devuelve un recibo nuevo:

```verum
/// Linear-style single-consumption token: consuming `Ticket` yields a receipt once.
type Ticket is { id: Int };
type Receipt is { ticket_id: Int };

fn redeem(ticket: Ticket) -> Receipt {
    Receipt { ticket_id: ticket.id }
}

fn main() {
    let t = Ticket { id: 701 };
    let r = redeem(t);
    assert_eq(r.ticket_id, 701);
    print(f"quantitative token redeemed: receipt #{r.ticket_id}");
}
```

## 1. Las tres cantidades {#1-the-three-quantities}

La Teoría de Tipos Cuantitativos (Atkey 2018 / McBride 2016) particiona los
ligadores en tres **clases de recursos**:

| Cantidad | Superficie | Conteo de usos | Presencia en tiempo de ejecución | Caso de uso |
|---|:-:|:-:|:-:|---|
| `Zero` | `@quantity(0)` | exactamente 0 | borrado | índices fantasma, estado fantasma, parámetros solo de especificación |
| `One` | `@quantity(1)` | exactamente 1 | presente en tiempo de ejecución | descriptores de archivo, mutexes, capacidades, transacciones |
| `Many` | `@quantity(omega)` | cualquiera (≥0) | presente en tiempo de ejecución | valor predeterminado estándar de programación funcional |

El valor predeterminado del núcleo de Verum es `Many`: sin una anotación de cantidad
explícita un ligador no tiene restricciones, por lo que todo el código existente sigue
funcionando. La cantidad es *opcional*; los usuarios que no necesitan linealidad pagan
cero impuesto ergonómico.

---

## 2. Formas superficiales {#2-surface-forms}

### 2.1 Atributo tipado `@quantity(...)` {#2-1-quantity-typed-attribute}

La forma canónica es el atributo `@quantity(...)`, adjunto
antes de un parámetro:

```verum
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes, IoError>;
public fn fixed_width(@quantity(0) width: Int, value: Int) -> List<Int>;
public fn read_freely(@quantity(omega) x: Int) -> Int;
```

Tres formas superficiales aceptadas por el analizador sintáctico del atributo `@quantity`:

| Forma | Ejemplo | Descenso |
|---|---|---|
| Literal entero | `@quantity(0)` / `@quantity(1)` | `Quantity.Zero` / `Quantity.One` |
| Identificador de ruta | `@quantity(omega)`, `@quantity(linear)`, `@quantity(erased)` | analizado mediante `Quantity.parse` |
| Literal de cadena | `@quantity("omega")` | analizado mediante `Quantity.parse` |

Alias reconocidos por `Quantity.parse`:

| Escritura | Se resuelve a |
|---|---|
| `0`, `Zero`, `zero`, `erased` | `Quantity.Zero` |
| `1`, `One`, `one`, `linear` | `Quantity.One` |
| `omega`, `ω`, `Many`, `many`, `unrestricted` | `Quantity.Many` |

Las escrituras desconocidas (`@quantity(2)`, `@quantity(affine)`,
`@quantity(infinity)`) son **rechazadas** por `QuantityAttr::from_attribute`
(devolviendo `Maybe.None`) en lugar de convertirse silenciosamente en otra cantidad.

### 2.2 Rutas de rechazo {#2-2-reject-paths}

| Entrada | Resultado |
|---|---|
| `@quantity(2)` | rechazado — `2` no está en `{0, 1, omega}` |
| `@quantity(affine)` | rechazado — `affine` es un modificador *a nivel de tipo* (véase §6), pero no una cantidad de ligador en Atkey QTT |
| `@quantity` (sin argumentos) | rechazado — falta el argumento obligatorio |
| `@quantity(0, 1)` | rechazado — se requiere exactamente un argumento |
| `@inline(0)` | inerte — `from_attribute` devuelve `Maybe.None` porque el nombre del atributo no es `quantity` |

Cada ruta de rechazo anterior está cubierta por casos de prueba de análisis sintáctico en la
suite de pruebas de manejo de atributos del compilador, por lo que añadir un nuevo alias
(o aceptar una nueva forma) requiere tanto un cambio de código como una
prueba complementaria.

---

## 3. Ejemplos prácticos {#3-worked-examples}

### 3.1 Linealidad de descriptores de archivo (q=1) {#3-1-file-handle-linearity-q-1}

```verum
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f usado exactamente una vez — VÁLIDO
    bytes
}

// Señalado por el comprobador de uso QTT (`ViolationKind::OverUse`):
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // OverUse — f usado dos veces
    (a, b)
}

// Señalado por el comprobador de uso QTT (`ViolationKind::UnderUse`):
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // UnderUse — f nunca referenciado
}
```

### 3.2 Anchura fantasma (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<Width: meta Int>(buf: [Byte; Width]) -> Hash {
    // Width es un parámetro `meta` en tiempo de compilación (automáticamente Quantity::Zero) —
    // usado en el tipo, borrado por completo del código generado.
    sha256_of(buf)
}

// Señalado por el comprobador de uso QTT (`ViolationKind::ErasedUsedAtRuntime`):
public fn leak_width<Width: meta Int>(buf: [Byte; Width]) -> Int {
    Width                          // ErasedUsedAtRuntime — Width tiene q=0
                                   // y no puede aparecer en una posición a nivel
                                   // de valor (computacional).
}
```

### 3.3 Predeterminado (q=ω) {#3-3-default-q-ω}

```verum
// Sin restricciones — equivalente a no poner ninguna anotación.
public fn add_self(@quantity(omega) x: Int) -> Int { x + x }

// El valor predeterminado (sin anotación) también es q=ω. Las funciones existentes siguen siendo legales:
public fn id<T>(x: T) -> T { x }    // x tiene q=ω implícito
```

### 3.4 Cantidades mixtas {#3-4-mixed-quantities}

```verum
public fn protocol_step(
    @quantity(0) state_invariant: Int,        // borrado
    @quantity(1) capability:      Capability, // lineal
    @quantity(omega) message:     Message,    // sin restricciones
) -> NewState {
    consume(capability);                       // lineal: usado una vez
    log(message);                              // ω: cualquier conteo
    log(message);                              // (sigue siendo legal)
    next(message)                              // (y otra vez)
}
```

---

## 4. Aplicación y comportamiento del front-end {#4-enforcement-current-behavior-and-design}

:::warning{title="Registro en el front-end y comprobación consultiva de uso"}

`@quantity` está registrado en la tabla de atributos conocidos del analizador
sintáctico (`crates/verum_fast_parser/src/attr_validation.rs`), por lo que
`@quantity(...)` no dispara una advertencia de atributo desconocido (`W0400`).
Los límites de aplicación son los siguientes:

- **La ubicación de destino no está restringida en `attr_validation.rs`.**
  Colocar `@quantity(...)` en un elemento que no sea un parámetro no es
  rechazado por la validación de atributos.
- **Los argumentos no reconocidos revierten a `Quantity::Omega`.**
  `QuantityAttr::from_attribute` (`crates/verum_ast/src/attr/typed.rs`)
  devuelve `Maybe::None` para escrituras desconocidas o aridad incorrecta;
  cuando la inferencia de tipos invoca `extract_quantity_from_attrs`
  (`crates/verum_types/src/infer/helpers.rs`), un parámetro sin un
  `@quantity(...)` analizado válido toma por defecto la cantidad sin
  restricciones (`Quantity::Omega`) sin detener la compilación.
- **Las formas numéricas simples no se analizan.** `@0` y `@1` fallan en el
  analizador sintáctico con
  `error<E013>: invalid attribute: missing attribute name after @`; utilice la
  forma de atributo `@quantity(...)`.
- **La comprobación de uso en el cuerpo emite advertencias consultivas.** Tras
  la inferencia de tipos del cuerpo de la función
  (`crates/verum_types/src/infer/modules/function_scope.rs`), el compilador registra los
  parámetros genéricos `meta` como `Quantity::Zero` y los parámetros ordinarios
  a partir de `@quantity(...)`, recorre las sentencias y expresiones finales
  (`walk_stmt_for_qtt_usage` y `qtt_walker::walk_expr`) y valida el uso con
  `verum_types::qtt_usage::check_usage`. Las infracciones (`OverUse`,
  `UnderUse`, `BranchDisagreement`, `ErasedUsedAtRuntime`) se emiten como
  advertencias consultivas de trazado en lugar de errores duros de compilación.
:::

Internamente, `verum_types::ty::Quantity` representa `Zero`, `One`, `Omega`,
`AtMost(n)` y `Graded(n)` junto con `Type::Quantified { inner, quantity }`. El
rastreador de uso independiente en `crates/verum_types/src/qtt_usage.rs` sigue
a McBride 2016: la composición secuencial suma los conteos observados en tiempo
de ejecución, la composición condicional (`if` / `match`) toma el máximo del
peor caso entre ramas y `assert_branches_agree` comprueba que los enlaces
lineales (`One`) se consuman con el mismo conteo en cada rama.

---

## 5. Interacción con otras características del sistema de tipos {#5-interaction-with-other-type-system-features}

### 5.1 Subtipos de refinamiento {#5-1-refinement-subtypes}

La cantidad se compone ortogonalmente con los subtipos de refinamiento: la
cantidad rastrea el *conteo de usos*, mientras que el refinamiento rastrea el *predicado
de valor*. Ambos pueden decorar el mismo ligador:

```verum
public fn read_bounded(@quantity(1) buf: List<Byte> { self.len() <= 4096 }) -> Bytes;
```

La comprobación de refinamiento (`K-Refine` en `verum_kernel`) y el recorrido de
uso QTT (`verum_types::qtt_usage`) operan sobre el mismo nodo AST sin interacción.

### 5.2 Refinamiento de la capacidad lineal {#5-2-refinement-of-the-linear-capability}

Una capacidad `q=1` con un refinamiento restringe aún más el sitio
de uso:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction { self.state == TxState.Open },
    amount: Int,
) -> Transaction { self.state == TxState.Closed };
```

La disciplina lineal garantiza que la transacción se consuma *exactamente
una vez* (sin doble gasto); el refinamiento garantiza que el estado sea
`TxState.Open` a la entrada y `TxState.Closed` a la salida. La combinación de
Verum ofrece lo que F\* / Liquid Haskell hacen por separado.

### 5.3 Seguridad de memoria CBGR {#5-3-cbgr-memory-safety}

Los tipos cuantitativos complementan a CBGR (referencias generacionales basadas en capacidades) en una capa diferente:
CBGR impone seguridad de memoria *temporal* (sin uso después de liberación); la cantidad
impone disciplina de *recursos* (usar exactamente una vez). Una función puede
recibir tanto una referencia CBGR como un valor lineal:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [Byte],
) -> Result<(), IoError>;
```

### 5.4 Sistema de contextos {#5-4-context-system}

La cantidad es **independiente** del sistema de contextos `using [...]`.
Un ligador lineal puede provenir de una llamada a función ligada a un contexto:

```verum
public fn dispense(@quantity(1) cap: SerialCap) -> Bytes
    using [Logger]
{
    log("dispensing");
    consume(cap)
}
```

El grafo de contexto en tiempo de ejecución es completamente independiente del grafo de
linealidad de ligadores.

---

## 6. Diferencia respecto a los modificadores de nivel de tipo `affine` / `linear` {#6-difference-from-affine-linear-type-level-modifiers}

Verum tiene *dos* superficies relacionadas con la linealidad, fáciles de confundir:

| Superficie | Capa | Granularidad | Qué rastrea |
|---|---|---|---|
| `type affine Foo is { ... };` (o `type linear`) | declaración de tipo | por tipo | los valores de tipo `Foo` son consumibles como máximo una vez / exactamente una vez |
| `fn f(@quantity(1) x: T)` | por ligador | por parámetro | este enlace específico de `x` es exactamente una vez |

El modificador a nivel de tipo (`type affine Foo` o `type linear Foo`)
restringe el *contrato de destrucción del tipo*: todo valor de un
tipo afín conlleva la misma regla de «como máximo una vez» a lo largo de su
tiempo de vida.

La cantidad a nivel de ligador (`@quantity(N)` según esta página) restringe
*este sitio de uso específico*: distintos parámetros de la misma
función pueden tener cantidades diferentes aunque sus tipos sean
idénticos.

Ambas superficies son **ortogonales**: una función puede recibir un argumento de tipo
afín con `q=ω` (la función usa el valor libremente; el
*invocador* aún tiene que satisfacer la regla de como máximo una vez globalmente) o un
tipo no afín con `q=1` (esta ocurrencia específica en esta
función es lineal; otros sitios de llamada de valores de ese tipo no están
restringidos).

---

## 7. Flujo de trabajo en la CLI {#7-cli-workflow}

```bash
verum check                          # analiza @quantity(...) y ejecuta el recorrido de uso QTT posterior a la inferencia
verum verify                         # ejecuta verificación formal sobre contratos y refinamientos en el proyecto
verum verify src/main.vr             # verifica un único archivo .vr
verum audit --epsilon                # @enact (Actic) es independiente de la cantidad
```

`verum audit --kernel-rules` enumera las 38 reglas de inferencia implementadas
por `verum_kernel`; la comprobación de uso de cantidades reside en
`verum_types::qtt_usage` como un paso del comprobador de tipos en lugar de una
regla de inferencia separada del núcleo.

---

## 8. Lista de lectura {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — el cálculo QTT que sigue la superficie de Verum.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — el tratamiento operacional
  de `q ∈ {0, 1, ω}` más las reglas de enlace de patrones usadas por
  la comprobación de linealidad a nivel de cuerpo.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interacción con tipos dependientes.
- Mai, Y. 2017. *On Strict Linearity.* — la disciplina de linealidad
  (q=1 estrictamente, sin relajación a afín) que Verum adopta por defecto.

---

## 9. Lecturas adicionales de Verum {#9-further-verum-reading}

- [Núcleo confiable](trusted-kernel.md) — la capa de invariantes a nivel de núcleo
  que se integra con la comprobación de cantidades a nivel de cuerpo.
- [Reflexión de refinamientos](refinement-reflection.md) — los subtipos de refinamiento
  se emparejan ortogonalmente con la cantidad.
- [CBGR](../language/cbgr.md) — seguridad de memoria en tiempo de ejecución; complementa
  la cantidad en una capa diferente.
