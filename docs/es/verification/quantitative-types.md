---
sidebar_position: 22
title: Tipos cuantitativos (Atkey QTT)
description: "Documentación de Verum: Tipos cuantitativos (Atkey QTT)."
locale: "es"
canonicalId: "verification/quantitative-types"
canonicalSha256: "a7c364a6b345e8b0"
slug: "/es/docs/verification/quantitative-types"
---

# Tipos cuantitativos — Atkey QTT en Verum {#quantitative-types-atkey-qtt-in-verum}

> Cada ligador en Verum puede declarar una **cantidad** `q ∈ {0, 1, ω}`
> que controla cuántas veces su cuerpo puede usar la variable ligada.
> Los tres niveles — *borrado* (0), *lineal* (1), *sin restricciones* (ω) —
> ofrecen un único sistema de tipos que subsume índices fantasma, seguimiento de
> capacidades, linealidad de descriptores de archivo y estado fantasma de costo cero.


---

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
public fn consume_handle(@quantity(1) handle: FileHandle) -> Result<Bytes>;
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
`@quantity(infinity)`) son **rechazadas** en tiempo de análisis sintáctico: la aceptación
silenciosa de un error tipográfico sería un agujero de solidez.

### 2.2 Rutas de rechazo {#2-2-reject-paths}

| Entrada | Resultado |
|---|---|
| `@quantity(2)` | rechazado — `2` no está en `{0, 1, omega}` |
| `@quantity(affine)` | rechazado — `affine` es un modificador *a nivel de tipo* (véase §6), pero no una cantidad de ligador en Atkey QTT |
| `@quantity` (sin argumentos) | rechazado — falta el argumento obligatorio |
| `@quantity(0, 1)` | rechazado — se requiere exactamente un argumento |
| `@inline(0)` | inerte — `from_attribute` devuelve `None` porque el nombre del atributo no es `quantity` |

Cada ruta de rechazo anterior está cubierta por casos de prueba de análisis sintáctico en la
suite de pruebas de manejo de atributos del compilador, por lo que añadir un nuevo alias
(o aceptar una nueva forma) requiere tanto un cambio de código como una
prueba complementaria.

---

## 3. Ejemplos prácticos {#3-worked-examples}

### 3.1 Linealidad de descriptores de archivo (q=1) {#3-1-file-handle-linearity-q-1}

```verum
@quantity(1)
public fn consume_file(@quantity(1) f: FileHandle) -> Bytes {
    let bytes = read_all(f);   // f usado exactamente una vez — VÁLIDO
    bytes
}

// RECHAZADO por la aplicación V2:
public fn double_use(@quantity(1) f: FileHandle) -> (Bytes, Bytes) {
    let a = read_all(f.clone());
    let b = read_all(f);          // E_LINEAR_DOUBLE_USE — f usado dos veces
    (a, b)
}

// RECHAZADO por la aplicación V2:
public fn never_use(@quantity(1) f: FileHandle) -> Int {
    42                            // E_LINEAR_NEVER_USED — f nunca referenciado
}
```

### 3.2 Anchura fantasma (q=0) {#3-2-phantom-width-q-0}

```verum
public fn fixed_width<@quantity(0) Width: Int>(buf: [Byte; Width]) -> Hash {
    // Width es un índice en tiempo de compilación — usado en el tipo, nunca en tiempo de ejecución.
    // Se borra por completo del código generado.
    sha256_of(buf)
}

// RECHAZADO por la aplicación V2:
public fn leak_width<@quantity(0) Width: Int>(buf: [Byte; Width]) -> Int {
    Width                          // E_ERASED_AT_RUNTIME — Width tiene q=0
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

## 4. Aplicación: qué ocurre hoy y qué se pretende {#4-enforcement-what-happens-today-and-what-is-intended}

:::warning{title="Qué hace hoy el compilador con `@quantity`"}

Comprobado frente al compilador distribuido. `@quantity` no está en la
tabla de atributos del analizador sintáctico, por lo que cada uso de él —legal o no— recibe la
misma respuesta y la comprobación finaliza:

```verum
fn consume(@quantity(1) handle: Int) -> Int { handle }
// warning<W0400>: unknown attribute `@quantity`
// …y el programa se ejecuta, imprimiendo 3 para consume(3).
```

- **No se comprueba la ubicación.** `@quantity(1)` sobre una *función* —una ubicación
  ilegal según las propias reglas de esta página— produce la misma advertencia, y nada
  más.
- **No se comprueba el argumento.** `@quantity(zzz_not_a_quantity)` se acepta de
  forma idéntica; ningún diagnóstico menciona la escritura.
- **Las formas simples no se analizan.** `@1` produce
  `error<E013>: invalid attribute: missing attribute name after @`.
- **Ninguno de los tres diagnósticos de conteo de usos se dispara.** Un parámetro `@quantity(1)`
  usado dos veces, uno nunca usado y un parámetro `@quantity(0)` leído en
  tiempo de ejecución producen cada uno la advertencia W0400 y nada más. Eso es coherente
  con la puesta en marcha escalonada que se describe a continuación —se indica aquí para que el lector no lo pruebe
  y concluya que su anotación fue aceptada.

El lado del sistema de tipos es real y separado: `verum_types` contiene `Quantity`
y un recorrido de uso QTT, y la inferencia sí lee el atributo. Lo que falta
es el registro en el front-end que convertiría `@quantity` en una superficie comprobada.
Todo lo que sigue describe la disciplina prevista.
:::

La disciplina prevista es **consultiva a nivel de ligador y aplicada a nivel
superficial**:

- La gramática completa de §3 — `@0` / `@1` / `@ω` simples, la forma
  larga `@quantity(...)` y cada ubicación legal frente a ilegal —
  es analizada por el front-end, validada y expuesta mediante
  diagnósticos sobre formas ilegales.
- La anotación se conserva hasta el IR, de modo que la información cuantitativa
  esté disponible para los consumidores posteriores (núcleo, generación de código)
  incluso cuando el paso de linealidad a nivel de cuerpo aún no se ejecuta.
- `verum check src/` acepta toda anotación `@quantity(...)` legal
  en posiciones de parámetro y rechaza ubicaciones ilegales.

Los diagnósticos de *conteo de usos* a nivel de cuerpo (`E_LINEAR_DOUBLE_USE`,
`E_LINEAR_NEVER_USED`, `E_ERASED_AT_RUNTIME`) son calculados por un
paso de seguimiento de linealidad que recorre el cuerpo de la función tras la comprobación de
tipos. El recorrido sigue McBride 2016 §3: contando ocurrencias sintácticas
de cada variable ligada, sumando según las reglas estructurales
y exigiendo que la coincidencia de patrones consuma el ligador lineal
*exactamente una vez a lo largo de cada ruta*. El paso está escalonado detrás de la
disciplina superficial para que los programas anotados con `@quantity(...)`
sigan siendo válidos durante el despliegue.

---

## 5. Interacción con otras características del sistema de tipos {#5-interaction-with-other-type-system-features}

### 5.1 Subtipos de refinamiento {#5-1-refinement-subtypes}

La cantidad se compone ortogonalmente con los subtipos de refinamiento: la
cantidad rastrea el *conteo de usos*, mientras que el refinamiento rastrea el *predicado
de valor*. Ambos pueden decorar el mismo ligador:

```verum
public fn read_bounded(@quantity(1) buf: Vec<Byte>{len(it) <= 4096}) -> Bytes;
```

La regla K-Refine del núcleo (§7.3) y el paso de seguimiento de linealidad
(§4.2 anterior) operan sobre el mismo nodo AST sin interacción.

### 5.2 Refinamiento de la capacidad lineal {#5-2-refinement-of-the-linear-capability}

Una capacidad `q=1` con un refinamiento restringe aún más el sitio
de uso:

```verum
public fn debit_account(
    @quantity(1) tx: Transaction{state == Open},
    amount: Int,
) -> Transaction{state == Closed};
```

La disciplina lineal garantiza que la transacción se consuma *exactamente
una vez* (sin doble gasto); el refinamiento garantiza que el estado sea `Open`
a la entrada y `Closed` a la salida. La combinación de Verum ofrece lo que
F\* / Liquid Haskell hacen por separado.

### 5.3 Seguridad de memoria CBGR {#5-3-cbgr-memory-safety}

Los tipos cuantitativos complementan a CBGR (referencias generacionales basadas en capacidades) (§15.1) en una capa diferente:
CBGR impone seguridad de memoria *temporal* (sin uso después de liberación); la cantidad
impone disciplina de *recursos* (usar exactamente una vez). Una función puede
recibir tanto una referencia CBGR como un valor lineal:

```verum
public fn write_through(
    @quantity(1) handle: FileHandle,
    buf: &checked [u8],
) -> Result<()>;
```

### 5.4 Sistema de efectos / contextos {#5-4-effect-context-system}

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
| `affine type Foo { ... }` (o `linear`) | declaración de tipo | por tipo | los valores de tipo Foo son consumibles como máximo una vez / exactamente una vez |
| `fn f(@quantity(1) x: T)` | por ligador | por parámetro | este enlace específico de `x` es exactamente una vez |

El modificador a nivel de tipo (`affine type Foo` o `linear type Foo`)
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
verum check src/                     # analiza sintácticamente + valida cada @quantity(...)
verum verify src/                    # diagnósticos de linealidad a nivel de cuerpo
verum audit --epsilon                # @enact (Actic) es independiente de la cantidad
```

`verum audit --kernel-rules` enumera las reglas del núcleo actualmente en
vigor; la regla de linealidad (`K-Quant`) se suma a esa lista una vez que el paso
a nivel de cuerpo la habilita para un módulo.

---

## 8. Lista de lectura {#8-reading-list}

- Atkey, R. 2018. *Syntax and Semantics of Quantitative Type Theory.*
  LICS 2018. — el cálculo QTT que sigue la superficie de Verum.
- McBride, C. 2016. *I Got Plenty o' Nuttin'.* — el tratamiento operacional
  de `q ∈ {0, 1, ω}` más las reglas de enlace de patrones usadas por
  la aplicación V2.
- Atkey & Krishnaswami 2015. *Combining Linearity and Dependency.*
  — interacción con tipos dependientes.
- Mai, Y. 2017. *On Strict Linearity.* — la disciplina de linealidad
  (q=1 estrictamente, sin relajación a afín) que Verum adopta por defecto.

---

## 9. Lecturas adicionales de Verum {#9-further-verum-reading}

- [Núcleo confiable](trusted-kernel.md) — la capa de invariantes a nivel de núcleo
  con la que se integrará la comprobación de cantidades V2.
- [Reflexión de refinamientos](refinement-reflection.md) — los subtipos de refinamiento
  se emparejan ortogonalmente con la cantidad.
- [CBGR](../language/cbgr.md) — seguridad de memoria en tiempo de ejecución; complementa
  la cantidad en una capa diferente.
- 
  — la fuente normativa de esta página.
