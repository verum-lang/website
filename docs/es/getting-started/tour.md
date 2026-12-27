---
sidebar_position: 5
title: Recorrido por el lenguaje
description: "Un recorrido de diez minutos por Verum: tipos, protocolos, refinamientos, referencias, contextos, concurrencia, verificación y metaprogramación."
locale: "es"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/es/docs/getting-started/tour"
---

# Recorrido por el lenguaje {#language-tour}

Diez minutos. Once características fundamentales. Sin relleno. Un repaso rápido de sintaxis —
cada fragmento es Verum real, no pseudocódigo, aunque varias secciones
posteriores están abreviadas para mantener el foco en una sola característica.

## Pruébelo en 30 segundos {#try-it-in-30-seconds}

Copie este programa autocontenido en `tour.vr` y ejecute `verum run --interp tour.vr`:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Tome las once secciones siguientes como un mapa; siga el capítulo enlazado
al final de la página para ver la versión completa y funcional de cada característica.

## 1. Tipos y funciones {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` declara un tipo registro.
- Los cuerpos de función son expresiones; la última expresión se devuelve.
- Sin punto y coma final en la expresión de retorno.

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
- `Heap<T>` es una asignación en el montón con propiedad exclusiva. `Tree<T>` es autorreferencial
  y, por tanto, indirecto.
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

- `type P is protocol { ... }` es una interfaz.
- `implement<T: Bound> P for X { ... }` proporciona la implementación.
- `&Self` es el tipo del receptor; sin ruido de `self:`.

## 4. Tipos de refinamiento {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // SMT descarga el refinamiento sobre el resultado
}
```

Los predicados de refinamiento forman parte del tipo. Se comprueban en las
fronteras donde los valores fluyen desde sin restricciones hacia refinados, y se borran
en tiempo de ejecución cuando la prueba tiene éxito. El enrutador de capacidades SMT
(`verum_smt::SmtBackendSwitcher`) elige el backend — un adaptador único o
un portafolio — según la mezcla de teorías del predicado.

## 5. Referencias de tres niveles {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* comprobación CBGR objetivo < 15 ns */ }
fn proven (x: &checked T) { /* 0 ns — verificado por el compilador */ }
fn escape (x: &unsafe T)  { /* 0 ns — requiere prueba manual de seguridad */ }
```

Comience con `&T`. Perfile. Cuando el análisis de escape demuestre que una referencia
no puede quedar colgante, promuévala a `&checked T`. Use `&unsafe T` solo cuando
tenga una obligación que el compilador no pueda verificar y esté dispuesto
a descargarla por inspección. La comprobación CBGR reside en `verum_cbgr`
con un presupuesto de diseño `< 15 ns`.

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

fn handle(req: Request) -> Response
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

## 7. Asincronía y concurrencia estructurada {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` y `.await`.
- `nursery { ... }` es un ámbito de concurrencia estructurada: todas las tareas
  lanzadas se esperan o se cancelan antes de que `nursery` retorne.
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
- `@verify(formal)` solicita verificación a nivel SMT. Verum ofrece
  **13 estrategias de verificación** a lo largo de una escalera monótona — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent` y `synthesize` — además de la vía de escape auditada `assume`
  (inspeccione los inventarios de pruebas y axiomas con
  `verum audit --proof-honesty` y los postulados externos con
  `verum audit --framework-axioms`). Consulte
  [Verificación gradual](/es/docs/verification/gradual-verification).

## 9. Tipos dependientes y teoremas {#9-dependent-types-and-theorems}

Los tipos dependientes permiten que los tipos dependan de valores, y las declaraciones `theorem`
permiten enunciar y comprobar propiedades algebraicas junto al código ordinario:

```verum
/// Par dependiente (tipo Σ): un vector indexado por longitud.
type SizedVec is n: Int, data: [Int; n];

/// Función dependiente (tipo Π): el tipo de retorno depende del valor del argumento.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Los tipos Σ (`n: Int, data: [Int; n]`) y los tipos Π (`[Int; n]`) coexisten
  con los tipos de refinamiento y los genéricos ordinarios.
- `requires` / `ensures` adjuntan contratos verificados directamente a funciones
  y teoremas.
- `proof by ...` invoca tácticas integradas — entre ellas `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt`, y tácticas de dominio de mayor nivel
  (`cubical`, `category_simp`, `category_law`, `descent_check`). Consulte el
  [Catálogo de tácticas](/es/docs/reference/tactics).

## 10. Metaprogramación {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` genera implementaciones deterministas de protocolos para
  `Clone`, `PartialEq`, `Eq`, `Hash` y (para registros no vacíos) `Ord`
  y `Default`. Consulte [Implementaciones derivadas](/es/docs/language/meta/derives).
- `meta fn` se ejecuta en tiempo de compilación con la misma sintaxis y sistema de tipos
  de Verum; `quote { ... }` construye fragmentos de AST de forma higiénica.
- Las metafunciones integradas en tiempo de compilación (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) utilizan todas el prefijo `@`
  — nunca `!` al estilo de Rust.

## 11. El núcleo confiable {#11-the-trusted-kernel}

Todo trabajo de prueba — tácticas, descarga SMT, reducciones cúbicas y
axiomas `@framework(id, "citation")` citados explícitamente — produce términos de prueba
comprobados por `verum_kernel`, el núcleo de estilo LCF que es el
**único** verificador confiable en la pila de Verum. Se mantiene dentro de un
presupuesto de auditoría de un único revisor / una única sesión e incluye un extenso
conjunto de pruebas de biblioteca que fija cada regla de tipado.

```bash
$ verum audit --framework-axioms    # enumera cualquier axioma externo postulado
$ cargo test -p verum_kernel        # vuelve a ejecutar el conjunto de pruebas del núcleo confiable
```

Un error en cualquier lugar fuera del núcleo se manifiesta como «se rechazó un programa
válido» o «falló la reproducción del certificado», nunca como «se aceptó un teorema
falso». Consulte **[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**.

## Profundizando: pruebas formales y HoTT cúbica {#going-deeper-formal-proofs-cubical-hott}

Una vez que se sienta cómodo con el Verum cotidiano (registros, protocolos,
refinamientos, contextos y contratos `requires` / `ensures`), puede
optar por capas más profundas de verificación formal siempre que un dominio lo
amerite:

- **[Pruebas formales](/es/docs/verification/proofs)** — inducción
  estructurada, cadenas calculacionales (`calc`), pasos `have` / `show` y
  tácticas personalizadas.
- **[Teoría cúbica y HoTT](/es/docs/verification/cubical-hott)** — tipos de camino
  (`HottPath<T>(a, b)`), `transport`, `hcomp` y univalencia
  computacional para razonamiento ecuacional superior.
- **[Axiomas de marco](/es/docs/verification/framework-axioms)** —
  postulados matemáticos externos etiquetados con citas y auditados con
  `verum audit --framework-axioms`.

## Próximos pasos {#where-to-next}

Cada característica anterior tiene un capítulo dedicado:

- **Modelo mental y piedra de Rosetta**: [/docs/getting-started/mental-model](/es/docs/getting-started/mental-model)
- **Tipos**: [/docs/language/types](/es/docs/language/types)
- **Tipos de refinamiento**: [/docs/language/refinement-types](/es/docs/language/refinement-types)
- **Tipos dependientes**: [/docs/language/dependent-types](/es/docs/language/dependent-types)
- **Referencias y memoria**: [/docs/language/memory-model](/es/docs/language/memory-model)
- **Sistema de contextos**: [/docs/language/context-system](/es/docs/language/context-system)
- **Asincronía**: [/docs/language/async-concurrency](/es/docs/language/async-concurrency)
- **Verificación gradual** (13 estrategias + `assume`, despacho en 2 capas): [/docs/verification/gradual-verification](/es/docs/verification/gradual-verification)
- **Pruebas formales**: [/docs/verification/proofs](/es/docs/verification/proofs)
- **Teoría cúbica y HoTT**: [/docs/verification/cubical-hott](/es/docs/verification/cubical-hott)
- **Axiomas de marco** (frontera de confianza): [/docs/verification/framework-axioms](/es/docs/verification/framework-axioms)
- **Núcleo confiable** (TCB de estilo LCF): [/docs/architecture/trusted-kernel](/es/docs/architecture/trusted-kernel)
- **Metaprogramación**: [/docs/language/meta/overview](/es/docs/language/meta/overview)
