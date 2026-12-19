---
sidebar_position: 3
title: Recorrido por el lenguaje
description: "Documentación de Verum: Recorrido por el lenguaje."
locale: "es"
canonicalId: "getting-started/tour"
canonicalSha256: "ba56cf3486f03693"
slug: "/es/docs/getting-started/tour"
---

# Recorrido por el lenguaje {#language-tour}

Doce minutos. Doce características. Sin relleno. Un repaso rápido de la sintaxis:
cada fragmento es código Verum real, no pseudocódigo, aunque varios están
deliberadamente abreviados para mantener el foco en la característica (por ejemplo,
un ejemplo asíncrono que omite sus propios tipos auxiliares). Considere esta
página como un mapa, no como una fuente para copiar y pegar; siga el capítulo
enlazado en cada sección para ver la versión completa y desarrollada.

## 1. Tipos y funciones {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` declara un tipo registro.
- Los cuerpos de función son expresiones; se devuelve la última expresión.
- No hay punto y coma final en la expresión de retorno.

## 2. Tipos suma {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` declara un tipo suma.
- `Heap<T>` es una asignación en el heap con propiedad exclusiva. `Tree<T>` es autorreferencial
  y, por lo tanto, indirecto.
- `match` sobre un tipo suma con vinculación comodín de campos `..`.

## 3. Genéricos y protocolos {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` define una interfaz (protocolo).
- `implement<T: Bound> P for X { ... }` proporciona la implementación.
- `&Self` es el tipo del receptor; sin ruido sintáctico de `self:`.

## 4. Tipos de refinamiento {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // El SMT descarga el refinamiento sobre el resultado
}
```

Los predicados de refinamiento forman parte del tipo. Se comprueban en las
fronteras donde los valores fluyen de lo no restringido a lo refinado, y se borran
en tiempo de ejecución cuando la prueba tiene éxito. El enrutador de capacidades SMT
(`verum_smt.BackendSwitcher`) elige el backend —un adaptador único o
un portafolio— según la combinación de teorías del predicado.

## 5. Referencias de tres niveles {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* comprobación CBGR de 1.2–1.7 ns (medida) */ }
fn proven (x: &checked T) { /* 0 ns — verificado por el compilador */ }
fn escape (x: &unsafe T)  { /* 0 ns — bajo su responsabilidad */ }
```

Comience con `&T`. Perfile. Cuando el análisis de escape demuestre que una referencia
no puede quedar colgante, promuévala a `&checked T`. Use `&unsafe T` solo cuando
tenga una obligación que el compilador no pueda verificar y esté dispuesto a
descargarla mediante inspección. La comprobación CBGR (referencias generacionales basadas en capacidades) reside en `verum_cbgr`
y mide actualmente entre 1.2 y 1.7 ns frente a un objetivo de diseño de 15 ns.

## 6. Contextos explícitos {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response;
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Sin variables globales. Sin `@Autowired`. Los contextos se declaran en la firma,
se propagan a través del grafo de llamadas y se borran cuando se resuelven estáticamente.

## 7. Asincronía + concurrencia estructurada {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        handles.iter().map(|h| h.await).collect()
    }
}
```

- `async fn` y `.await`.
- `nursery { ... }` es un ámbito de concurrencia estructurada: todas las tareas
  lanzadas con `spawn` se esperan (`join`) o se cancelan antes de que `nursery` retorne.
- Los contextos fluyen automáticamente a través de `spawn`.

## 8. Verificación {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` es una poscondición.
- `invariant` y `decreases` hacen que el bucle se descargue automáticamente.
- `@verify(formal)` solicita verificación a nivel SMT.

## 9. Tipos dependientes y HoTT cúbica {#9-dependent-types-and-cubical-hott}

```verum
/// Par dependiente: una lista indexada por longitud.
type Vec is n: Int, data: [Int; n];

/// Función dependiente: el tipo de retorno depende del valor del argumento.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

/// Tipo Path de HoTT cúbica — la igualdad proposicional es un tipo.
mount core.math.hott.{ HottPath, refl, I };

fn same_value<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}
```

Los tipos Σ (`n: Int, data: [Int; n]`), los tipos Π (`[Int; n]` donde `n` es
un valor) y los tipos Path (`HottPath<T>(x, y)` —el tipo de caminos de
`x` a `y`—) coexisten con los tipos de refinamiento y el resto del lenguaje
superficial. La capa HoTT del núcleo (`Transport`, `HComp`, `Glue`) está
conectada a sus reglas de reducción en `verum_smt.cubical_tactic`.

:::caution{title="La mitad correspondiente al tipo Path aún no compila"}

El bloque `HottPath` / `refl` / `I` anterior representa la superficie prevista, no un
ejemplo funcional. Si se copia literalmente en un archivo y se ejecuta, se detiene en el
verificador de tipos:

```
error<E400>: Type mismatch: expected '@builtin_path', found 'Unit'
  --> main.vr:8:5
 7 │ fn same_value<T>(x: T) -> HottPath<T>(x, x) {
 8 │     refl(x)
   │     ^^^^^^^
```

**Se trata de la biblioteca estándar distribuida, no de la característica del lenguaje.** La misma forma
escrita en su propio archivo compila y se ejecuta:

```verum
public type MyPath<A>(a: A, b: A) is @builtin_path;
public fn myrefl<A>(x: A) -> MyPath<A>(x, x) { @builtin_refl(x) }
```

Tómelo como una forma de *ver funcionar los códigos de operación*, no como un tipo
de camino funcional: `let x: Int = myrefl(7);` también se acepta y se ejecuta, imprimiendo
`nil`, no `7`. (Un tipo normal rechaza esa misma línea: `let x: Int =
wrap(7);` sobre un registro `Wrapped` produce `expected 'Int', found 'Wrapped'`.)
La inferencia
no tiene una rama para estos nombres, por lo que el tipo de retorno declarado nunca se
comprueba contra el cuerpo —que es la misma pieza faltante por la que falla la versión
montada, solo que falla silenciosamente en lugar de hacerlo de forma explícita.

(Eso compila con `warning<E0410>: unknown meta-function` en cada
`@builtin_*` —el registro de metafunciones conocidas del analizador sintáctico aún no ha sido
informado sobre ellas— y se ejecuta de todos modos.)

Lo que falla es la función archivada `core.math.hott.refl`, cuyo tipo de retorno
registrado vuelve como `Unit`: si se solicita directamente con `let x: Int =
refl(7);`, la respuesta es `expected 'Int', found 'Unit'`. El resto de la
maquinaria está presente: la generación de código vincula las llamadas `@builtin_*`
a suboperaciones VBC `CubicalExtended`, el intérprete implementa doce de
ellas y `verum_smt.cubical_tactic` razona sobre los tipos.

Los tipos Σ, los tipos Π, `Vec` y `replicate` en el mismo bloque no se ven afectados
y se ejecutan normalmente.

Esta limitación concierne a la firma archivada de `core.math.hott.refl`;
la declaración fuente por sí sola no establece que el tipo de retorno importado
se preserve.

:::

## 10. Axiomas de marco {#10-framework-axioms}

```verum
mount core.math.frameworks.lurie_htt.{ Site, sheafification_is_infinity_topos };
//                                            ^ NO DECLARADO en ningún lugar de
//                                              core/. `Site` es real; el
//                                              nombre del axioma no lo es.

/// Un teorema que invoca Lurie HTT 6.2.2.7 como postulado confiable.
/// La dependencia aparece automáticamente en `verum audit --framework-axioms`.
theorem sheaf_topos_on_bures<C: Site>(c: C) -> Bool
    requires c.is_presentable()
{
    proof by {
        apply sheafification_is_infinity_topos;
    }
}
```

`@framework(identifier, "citation")` marca axiomas cuya justificación
proviene de matemáticas externas (Lurie HTT, Schreiber DCCT, reconstrucción de Connes,
clasificación de Petz, catástrofe de Arnold–Mather,
coherencia de Baez–Dolan). Seis paquetes de la biblioteca estándar distribuyen 36 axiomas
etiquetados con citas. Ejecute `verum audit --framework-axioms` para enumerar la
frontera confiable de cualquier corpus de pruebas —sin postulados ocultos.

## 11. Metaprogramación {#11-metaprogramming}

```verum
@derive(Eq, Ord, Hash, Debug, Clone)
type Version is { major: Int, minor: Int, patch: Int };

meta fn repeat(n: Int, body: TokenStream) -> TokenStream {
    quote { for _ in 0..${n} { ${body} } }
}

fn warmup() {
    @repeat(3, { print("warming"); })
}
```

- `@derive(...)` genera instancias con una expansión visible y determinista.
- `meta fn` se ejecuta en tiempo de compilación; `quote { ... }` construye ASTs
  de manera higiénica.

## 12. El núcleo confiable {#12-the-trusted-kernel}

Todo lo anterior —tácticas, descarga SMT, reducciones cúbicas,
axiomas de marco, código generado por derive— produce finalmente un
término de prueba. Ese término de prueba es comprobado nuevamente por `verum_kernel`, el
núcleo de estilo LCF que es el **único** verificador confiable en la pila de Verum.
Se mantiene sujeto a un presupuesto de auditoría de un solo revisor / una sola sesión
y distribuye una extensa suite de pruebas de biblioteca que fija cada
regla de tipado.

```bash
$ verum audit --framework-axioms    # enumerar la frontera confiable
$ cargo test -p verum_kernel        # volver a ejecutar la suite de pruebas de la TCB
```

Un error en cualquier lugar fuera del núcleo se manifiesta como «se rechazó un programa
válido» o «falló la reproducción de certificados», nunca como «se aceptó un teorema
falso». Véase **[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**.

## Siguientes pasos {#where-to-next}

Cada característica anterior tiene un capítulo dedicado:

- **Tipos**: [/docs/language/types](/es/docs/language/types)
- **Tipos de refinamiento**: [/docs/language/refinement-types](/es/docs/language/refinement-types)
- **Tipos dependientes**: [/docs/language/dependent-types](/es/docs/language/dependent-types)
- **Referencias y memoria**: [/docs/language/memory-model](/es/docs/language/memory-model)
- **Sistema de contextos**: [/docs/language/context-system](/es/docs/language/context-system)
- **Asincronía**: [/docs/language/async-concurrency](/es/docs/language/async-concurrency)
- **Verificación gradual** (9 estrategias, despacho en 2 capas): [/docs/verification/gradual-verification](/es/docs/verification/gradual-verification)
- **Cúbica y HoTT**: [/docs/verification/cubical-hott](/es/docs/verification/cubical-hott)
- **Axiomas de marco** (frontera confiable): [/docs/verification/framework-axioms](/es/docs/verification/framework-axioms)
- **Núcleo confiable** (TCB de estilo LCF): [/docs/architecture/trusted-kernel](/es/docs/architecture/trusted-kernel)
- **Metaprogramación**: [/docs/language/meta/overview](/es/docs/language/meta/overview)
