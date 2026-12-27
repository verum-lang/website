---
sidebar_position: 9
title: Universos y comprobación de niveles
description: La jerarquía Type(n), los universos de proposiciones, las restricciones de nivel y los límites del polimorfismo de universos.
locale: "es"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/es/docs/language/universes"
---

# Universos {#universes}

Un universo clasifica tipos. Los tipos de valores ordinarios como `Int` y
`Bool` pertenecen a `Type(0)`, también escrito `Type`. El propio universo
`Type(0)` pertenece a `Type(1)`; `Type(1)` pertenece a `Type(2)`, y así
sucesivamente.

La mayoría de los programas no necesitan anotaciones de universo:

```verum
fn identity<A>(value: A) -> A { value }
```

Los niveles de universo cobran relevancia cuando una API acepta tipos o cuando
una prueba cuantifica sobre tipos. Distinguen un tipo del universo que lo
contiene; un universo no es su propio habitante.

## Inicio rápido {#quick-start}

Parametriza un registro a nivel de `Type` (`Identity<T>`) y un constructor
genérico (`wrap<T>`) sobre valores ordinarios de `Type 0` en un programa
ejecutable:

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## La jerarquía {#the-hierarchy}

| Expresión | Universo que la contiene |
|---|---|
| `Int`, `Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

En notación matemática, `Type(n) : Type(n + 1)`. Esta es una regla de
formación, distinta de la **cumulatividad**: un tipo que pertenece a un
universo inferior puede considerarse en uno superior cuando se establece la
desigualdad de niveles requerida. Ninguna de las dos reglas permite identificar
un nivel con su sucesor.

Las anotaciones concretas utilizan niveles enteros no negativos:

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

Este ejemplo comprueba una firma a nivel de tipos. No introduce una
representación en tiempo de ejecución para tipos arbitrarios ni una operación
para inspeccionar pruebas.

## Expresiones de nivel y restricciones {#level-expressions-and-constraints}

La representación interna de niveles contiene constantes, variables, sucesor
y máximo. El sucesor y el máximo conservan sus operandos completos, incluidas
las expresiones anidadas. Una variable tiene una identidad opaca: su
identificador nunca se utiliza como su nivel numérico.

Las siguientes ecuaciones describen el álgebra de niveles; son notación
matemática, no sintaxis adicional del código fuente:

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

Una comparación de niveles y una resolución de restricciones responden a
preguntas distintas:

- **Comparación universal:** ¿se cumple la relación para toda asignación de
  números naturales? Por ejemplo, `u ≤ max(u, v)` es válida, mientras que
  `u ≤ v` no está justificada para parámetros independientes.
- **Resolución existencial de restricciones:** ¿existe una asignación a las
  metavariables de inferencia que satisfaga cada restricción recopilada? La
  asignación debe comprobarse frente a las restricciones originales antes de ser
  aceptada.

Encontrar una asignación no constituye una prueba de que una relación se
cumpla para toda instanciación. Las comprobaciones de subtipado e igualdad no
tratan una variable sin resolver como evidencia de una relación.

La implementación acota el tamaño de la expresión, el trabajo de búsqueda y los
resultados representables del solucionador. El agotamiento, las asignaciones
faltantes, los ciclos y el desbordamiento aritmético no pueden producir una
comprobación de nivel exitosa. Una búsqueda acotada fallida no significa
necesariamente que el problema matemático no acotado correspondiente carezca de
solución.

## Polimorfismo de universos explícito {#explicit-universe-polymorphism}

Las anotaciones concretas `Type` y `Type(n)` están disponibles sin habilitar
el polimorfismo de universos. Las anotaciones simbólicas como `Type(u)`
requieren `universe_polymorphism` en la configuración del sistema de tipos del
proyecto:

```toml
[types]
universe_polymorphism = true
```

Activar `universe_polymorphism` requiere `[types].dependent = true` (activado
por defecto). La API del comprobador de tipos y la fase de análisis semántico
respetan esta opción; las invocaciones independientes de CLI `verum check` y
`verum build` actualmente dejan `universe_polymorphism` desactivado aunque se
configure en `Verum.toml` o se pase mediante `--universe-poly`.

Una declaración introduce un nombre de nivel; las anotaciones lo resuelven en
ese ámbito léxico:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

La grafía alternativa del ligador es `u: Level`. Un parámetro de nivel no es ni
un valor en tiempo de ejecución ni un tipo ordinario. Un nivel no declarado es
un error, y dos declaraciones no relacionadas que usan el nombre `u` tienen
identidades distintas. Cada llamada recibe variables de inferencia nuevas para
los parámetros de nivel de la declaración. Las apariciones repetidas de un
parámetro comparten la sustitución de esa llamada; las llamadas independientes
no comparten un nivel inferido:

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

El parámetro permanece rígido mientras se comprueba el cuerpo de su función.
Un cuerpo no puede equiparar niveles declarados independientes por el mero
hecho de que una llamada pudiera asignarles el mismo valor. De igual modo,
pasar un valor de `Type(2)` a través de `retain_at` no justifica devolverlo
como `Type(1)`.

Una cota sobre un invocable puede referirse al mismo nivel que su función
envolvente:

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

Aquí `F: fn() -> Type(u)` restringe el resultado de invocar un invocable; no es
una cota de formación `F: Type(u)`. El cuerpo de la función y sus cotas sobre
invocables comparten una única sustitución de nivel en cada llamada. Tanto las
funciones nombradas como las clausuras deben satisfacer la cota, y una
anotación explícita de retorno en una clausura no puede reemplazar el resultado
requerido. Un alias inmutable de una función polimórfica conserva los
cuantificadores y las cotas de su declaración. Los valores de función tipados y
los argumentos de orden superior conservan las obligaciones pendientes hasta que
se hayan inferido sus tipos circundantes.

Las importaciones de funciones libres preservan los cuantificadores de nivel a
través de los módulos fuente y los metadatos tipados de biblioteca. Una firma
en metadatos se elabora en su módulo propietario aplicando las reglas de
comprobación del código fuente. Los esquemas de archivo obsoletos y los
ligadores de nivel mal formados requieren reconstruir o corregir la
biblioteca; no se interpretan como tipos sin restricciones. La publicación de
metadatos de biblioteca comprueba una firma de función libre transportada
frente a su fuente declarante, incluidas las anotaciones de nivel y los
contratos. Un nombre corto y su grafía exacta cualificada por el propietario
identifican la misma declaración; un sufijo coincidente en otro módulo no lo
hace. Hacer coincidir únicamente el nombre y la cantidad de parámetros es
insuficiente.

La inferencia de llamadas gestiona igualdades estructurales de nivel, con
composición comprobada de sustituciones y detección de ciclos. Las ecuaciones
que requieran una búsqueda más general sobre expresiones de máximo pueden
rechazarse. Las cotas de especie de universo como `A: Type(u)`, las firmas de
rango superior portadoras de universos y los metadatos independientes de
métodos portadores de universos se rechazan hasta que sus reglas de formación y
ligadores se trasladen por completo a lo largo de la comprobación. Los
parámetros nominales de universo, incluidos los ligadores de nivel locales a un
método en una declaración nominal, siguen sin estar admitidos en los metadatos
de biblioteca. Las constantes y las variables estáticas con anotaciones de
universo también requieren un portador de declaración compatible.

Los metadatos de biblioteca preservan las anotaciones concretas de universo en
campos de registros nominales y firmas de protocolos. Las anotaciones de campos
y métodos transportadas se elaboran en su módulo propietario; los argumentos de
tipo ordinarios permanecen distintos de los niveles de universo. Los
consumidores del compilador y del servicio de lenguaje utilizan el mismo
cargador de declaraciones. Por ejemplo:

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

Al importar esta declaración se conservan tanto el nivel de `value` como el
argumento de `extra`. Cambiar `read` para que devuelva `Type(0)` se rechaza.
Las anotaciones de resultado en protocolos reciben las mismas comprobaciones de
nivel, incluidas las llamadas a través de cotas de protocolo cualificadas. El
lector de archivos comprueba la declaración transportada frente a la
disposición estructural del descriptor y rechaza declaraciones en conflicto
para un mismo propietario. Las importaciones nombradas, las importaciones con
comodín y las cadenas de reexportación conservan el tipo declarante canónico en
los metadatos de biblioteca. Las importaciones privadas de tipos y las
vinculaciones renombradas permanecen locales al módulo de la declaración: un
tipo no relacionado con el mismo nombre no puede suplir una importación
faltante. Los metadatos de declaración en conflicto o un entorno de importación
modificado deben rechazarse antes de que pueda reutilizarse un tipo en caché.
Una carga de declaración fallida no puede certificar su tipo provisional ni sus
constructores de variantes para una búsqueda posterior. Estas comprobaciones no
establecen el transporte y la aplicación completos de cotas genéricas de
protocolo o de igualdad de tipos asociados a través de todas las rutas de
archivo, ni demuestran toda disposición en tiempo de ejecución ni un compilador
completo.

### Registros con un campo con valor de tipo {#records-with-a-type-valued-field}

Un campo anterior de tipo `Type` puede determinar el tipo de un campo
posterior. En este ejemplo, elegir `Int` para `carrier` exige un valor de tipo
`Witness<Int>` para `witness`.

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

La declaración establece la dependencia. Los argumentos nombrados pueden
aparecer en cualquier orden. En `repack`, ambas proyecciones provienen de la
misma vinculación inmutable. Dado un segundo parámetro `y: &Pack`, reemplazar
`x.witness` por `y.witness` falla porque los dos portadores no tienen ninguna
igualdad establecida.

En `repack_alias`, el comprobador puede rastrear el cuerpo de `forward` de
vuelta hasta su entrada. Un alias local inmutable preserva esa identidad. Si
una función auxiliar selecciona entre dos referencias, su tipo de retorno por sí
solo no puede identificar qué portador suministró el testigo. El comprobador
rechaza una proyección dependiente a través de ese resultado.

Para cambiar un portador, construya el reemplazo completo junto con un testigo
para el nuevo portador. Una propagación que hereda un testigo antiguo debe
satisfacer la misma comprobación. Las escrituras directas sobre el portador y
los préstamos mutables de ese campo se rechazan. Para proyecciones dependientes,
use un valor local inmutable o una referencia compartida. Una vinculación
mutable puede recibir un reemplazo completo. Una vez que una proyección
identifica al receptor en el tipo de un testigo, invocar un método con
`&mut self` sobre ese receptor también se rechaza. Un método declarado con
`&self` aún puede inspeccionarlo. La misma regla se aplica cuando el receptor
es un campo o el método proviene de una cota de protocolo.

La biblioteca estándar utiliza esta relación en `core.math.hott.NType`. Su
campo `truncation` tiene tipo `IsTrunc<carrier, N>`, por lo que importan tanto
el portador del receptor como su índice entero de truncamiento. Los campos
tienen visibilidad de módulo.

Los archivos VBC conservan el registro declarante del portador y la posición del
campo, y preservan el índice `meta` `N` en el orden de parámetros genéricos.
Esto preserva la declaración; no proporciona ejecución completa de tipos
dependientes. El código ejecutable con una proyección de campo a tipo sin
sustituir es rechazado por el intérprete y por AOT. Los argumentos genéricos
ambiguos que pudieran ocultar una dependencia de portador también se rechazan
hasta que sus roles de tipo o valor queden establecidos a partir de la
declaración de destino.

Una firma comprobada no suministra una representación en tiempo de ejecución
para tipos arbitrarios. El álgebra de niveles tampoco implica soporte para
`imax`, niveles infinitos ni aritmética arbitraria dentro de `Type(...)`.

## Proposiciones y cómputo {#propositions-and-computation}

`Prop` clasifica proposiciones; `Bool` es un tipo de datos con valores
distinguibles `true` y `false`. Comprobar una expresión booleana y construir
una prueba de una proposición son operaciones distintas.

La estratificación de universos por sí sola no establece ni la irrelevancia de
pruebas ni el borrado seguro de pruebas. Estos dependen de las reglas de
igualdad y eliminación del comprobador de pruebas y del backend de ejecución.
Por lo tanto, sería incorrecto derivar una igualdad arbitraria entre términos de
prueba, o el permiso para eliminar una prueba en datos en tiempo de ejecución,
a partir de una comprobación de universo exitosa.

Véase el [DSL de pruebas](./proof-dsl.md) para la construcción comprobada de
pruebas y [tipos de refinamiento](./refinement-types.md) para obligaciones
sobre valores ordinarios.

## Límite de verificación {#verification-boundary}

La implementación de niveles utiliza una forma normal finita que consta de una
constante y términos de variable más desplazamiento. Pruebas independientes en
Lean establecen la semántica de normalización y la corrección de su regla de
ordenamiento universal. Las comprobaciones mediante reproducción de pruebas
vinculan una forma normal producida con su expresión fuente exacta, incluidas las
identidades de variables y los operandos anidados, antes de derivar una
desigualdad de niveles. Un testigo no relacionado no puede certificar una
expresión diferente.

La reproducción de pruebas independiente también comprueba el mapa exacto de
declaración a metavariable y las expresiones de nivel resueltas producidas por
la instanciación nativa. El teorema de sustitución preserva la denotación bajo
concordancia explícita de valoración; las metavariables sin resolver permanecen
cuantificadas universalmente. Para ejemplos resueltos, la asignación
suministrada se comprueba frente a cada vinculación antes de certificar una
ecuación. Esto distingue una sustitución válida de un indicador de éxito de un
solucionador.

Este resultado concierne al álgebra de niveles y a sus testigos comprobados. No
es una prueba de todo el compilador, el tiempo de ejecución, el elaborador
polimórfico ni la consistencia del lenguaje. De manera similar, un estado de
éxito de un solucionador SMT por sí solo no certifica una asignación de
universos: la implementación reevalúa las restricciones originales y la
sustitución resultante.

## Véase también {#see-also}

- [Tipos dependientes](./dependent-types.md)
- [Tipos de refinamiento](./refinement-types.md)
- [DSL de pruebas](./proof-dsl.md)
- [Referencia de la gramática — Tipos](../reference/grammar-ebnf.md#2-7-types)
