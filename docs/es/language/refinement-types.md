---
sidebar_position: 4
title: Tipos de refinamiento
description: "Documentación de Verum: Tipos de refinamiento."
locale: "es"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/es/docs/language/refinement-types"
---

# Tipos de refinamiento {#refinement-types}

Un **tipo de refinamiento** es un tipo junto con un predicado que todo valor
de ese tipo debe satisfacer. Los predicados se escriben en el fragmento de
refinamiento de Verum —un subconjunto decidible sobre el cual la capa SMT
puede razonar directamente.

## Inicio rápido {#quick-start}

Codifica precondiciones de positividad y división distinta de cero directamente
como tipos de refinamiento (`Positive`, `NonZero`) verificados en tiempo de
compilación:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## Sintaxis {#syntax}

Tres formas equivalentes:

```verum
// 1. En línea, en una definición de tipo
type Positive is Int { self > 0 };

// 2. En una expresión de tipo
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. En un campo
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

Las tres se desazucaran hacia la misma construcción central: un tipo base `B`
más un predicado `P(x)`, escrito en la literatura como `{x: B | P(x)}`.

## Qué puede ir en un predicado {#what-can-go-in-a-predicate}

El lenguaje de refinamiento es intencionalmente pequeño y decidible:

- **Comparaciones**: `==`, `!=`, `<`, `<=`, `>`, `>=`.
- **Conectivos booleanos**: `&&`, `||`, `!`.
- **Aritmética**: `+`, `-`, `*`, `/`, `%` (enrutando la no linealidad hacia el backend con el núcleo no lineal más sólido).
- **Operaciones bit a bit**: `&`, `|`, `^`, `<<`, `>>`.

:::info{title="Qué nombra al valor, y qué ocurre ante un error tipográfico"}
La forma del predicado determina qué nombres enlazan al valor:

- Un refinamiento en línea acepta `self` o `it`, como en `Int{ it >= 0 }`.
- Un dominio meta en línea también acepta su nombre de parámetro:
  `N: meta USize {N > 0}`.
- Un ligador explícito, como `T where |x| x > 0`, enlaza únicamente a `x`.
  No enlaza además a `it` ni a `self`.

**Cualquier otro nombre en un predicado debe estar en el ámbito.** Un nombre
desconocido produce `error<E100>: unbound variable in refinement predicate`.
Por ejemplo, `type P is Int { slef > 0 };` es rechazado porque `slef` no
nombra al valor bajo refinamiento.

La comprobación se aplica al predicado **propio de una declaración de
tipo**. Un refinamiento en un parámetro puede nombrar un parámetro hermano
—`fn combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` es correcto— y esos
nombres son locales a la función, por lo que esa posición se deja sin juzgar
en lugar de adivinar.
:::

- **Acceso a campos**: `self.field`, `self.field.subfield`.
- **Indexación**: `xs[i]`, `xs[i..j]`.
- **Llamadas a funciones reflejadas**: una función de usuario pura y de una
  sola expresión se refleja en el solucionador como una definición (véase
  [Reflexión de refinamientos](/es/docs/verification/refinement-reflection)).
- **Cuantificadores** (acotados): `forall i in 0..n. P(i)`, `exists i in xs. P(i)`.
- **Predicados integrados**: `self.is_sorted()`, `self.is_empty()`,
  `self.contains(x)`, etc.

Las llamadas generales a funciones, la recursión, la mutación y la E/S **no**
están permitidas en los predicados.

### Las llamadas dependientes preservan el ámbito léxico {#dependent-calls-preserve-lexical-scope}

Un predicado puede depender de parámetros anteriores de la función. En una
llamada, esos parámetros se sustituyen simultáneamente: una expresión del
invocador conserva su significado incluso si sus nombres de variables también
aparecen en la función invocada. El sujeto propio del predicado permanece
enlazado por separado. Los enlaces locales de `let`, clausuras, `match` y
cuantificadores no pueden capturar variables del invocador; un ligador
interno puede renombrarse para preservar esa distinción.

Una construcción que requiera un ámbito no admitido o una regla de transporte
de tipos dependientes no admitida produce un error del compilador. La
preservación del ámbito por sí sola no establece que el predicado sea
verdadero. En particular, `W0500` significa que la obligación no fue
verificada y no se hace cumplir en ese sitio; la compilación exitosa con esa
advertencia no es una prueba ni una promesa de comprobación en tiempo de
ejecución.

## Dónde se comprueban los refinamientos {#where-refinements-get-checked}

En cualquier lugar donde un valor fluye de un tipo sin refinar a uno
refinado.

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // un divisor concreto distinto de cero
    if x != 0 {
        divide(10, x);  // OK: el refinamiento sensible al flujo fortalece a x
    }
}
```

El análisis sensible al flujo del compilador restringe `x` dentro de la rama
`if` de `Int` a `Int { self != 0 }`, de modo que la segunda llamada tiene
éxito.

### Qué posiciones llevan una comprobación {#which-positions-carry-a-check}

«En cualquier lugar donde un valor fluye hacia un tipo refinado» es la
intención. Las posiciones que la ejecutan hoy son estas:

| Dónde se escribe el refinamiento | Comprobado |
|---|---|
| El tipo de un parámetro | sí |
| Un tipo de retorno | sí |
| El tipo de un campo de registro | sí |
| Una anotación `let`, incluida la desestructuración | sí |
| Una carga útil de variante — `Consistent(Int{it >= 0})` | sí |
| Detrás de un **tipo nombrado** — `type Positive is Int{it > 0}` | sí |
| Dentro de un **argumento genérico** — `Result<Int{it >= 0}, E>`, `List<Int{it > 0}>` | **no** |

La fila de los tipos nombrados merece indicarse explícitamente porque es la
forma que los programas usan en la práctica —se nombra el tipo de dominio
una vez (`Positive`, `Port`, `NonEmpty`) y se escribe el nombre en todas
partes a partir de ahí. Un valor que el compilador puede refutar es
rechazado en tiempo de compilación (`error<E500>: refinement constraint failed`),
mientras que una obligación no resuelta requiere inspeccionar el diagnóstico
y el modo de verificación; no debe asumirse que tenga una comprobación en
tiempo de ejecución.

Un archivo de biblioteca conserva tanto la representación base declarada como
el predicado original de un refinamiento nombrado. La disposición en memoria
y la propiedad usan la base; el tipado y las comprobaciones generadas en
tiempo de ejecución usan el predicado de la declaración seleccionada. Las
importaciones calificadas y renombradas preservan ese propietario, incluso
cuando otro módulo declara el mismo nombre de tipo. La representación base
ni demuestra el predicado ni establece igualdad semántica con el tipo base.
Las consultas de identidad de tipo de VBC rechazan portadores refinados
cuando su predicado no puede representarse, en lugar de devolver la identidad
del tipo base.

Una vez que la generación de bytecode selecciona un predicado en tiempo de
ejecución, un fallo al resolverlo o compilarlo es un error; el compilador
no puede omitir silenciosamente su aserción. Asimismo, las comprobaciones de
carga útil de variantes requieren la declaración del tipo seleccionado: un
nombre de constructor y una etiqueta por sí solos son insuficientes. Las
comprobaciones en tiempo de ejecución preservan ambos nombres implícitos de
sujeto (`it` y `self`), o únicamente el ligador explícito cuando se declara
uno.

Para anotaciones nombradas de parámetros, retornos y enlaces, el descenso a
tiempo de ejecución sigue la cadena de alias declarada y comprueba cada
predicado en su propio módulo, bajo sus argumentos de tipo y de valor
declarados. Las variables locales del consumidor y las funciones auxiliares o
constantes con el mismo nombre no pueden reemplazar esos enlaces. Un
predicado compilado debe producir `Bool`; un entero o un iterador no es un
valor de verdad. Los predicados de carga útil de variantes no genéricas
también conservan su módulo declarante.

La construcción de registros y la asignación a campos, incluida la asignación
compuesta, seleccionan el campo a partir de la aplicación completa del
registro declarado. Sus comprobaciones en tiempo de ejecución siguen los
alias de campos refinados en el módulo propietario. Las bibliotecas
compiladas conservan las declaraciones y las dependencias auxiliares
necesarias para realizar esas comprobaciones en un nuevo consumidor; una
declaración o predicado no disponible impide la generación de bytecode.

Los predicados dependientes de otros valores de campos almacenados y las
cargas útiles de variantes genéricas completamente instanciadas aún carecen
de transporte completo del ámbito de declaración. El soporte para
anotaciones nombradas no establece esas garantías.

La última fila es la que conviene conocer, porque nada en la declaración la
marca: el refinamiento se acepta, se lee como una garantía y no se emite
ninguna comprobación. Proviene de *instanciar* un genérico cuya propia
declaración (`Result<T, E>`) no lleva ningún refinamiento, por lo que no hay
ningún sitio de declaración que sostenga el predicado.

Si necesita la garantía allí, colóquela donde sí se transporta —un tipo
nombrado con un campo refinado, o un tipo de retorno refinado en la función
que produce el valor:

```verum
// No comprobado: el refinamiento viaja en un argumento de tipo.
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// el refinamiento es el tipo de retorno.
fn count() -> Int{it >= 0} { 0 }
```

### Lectura y reemplazo de valores compuestos {#reading-and-replacing-compound-values}

Un refinamiento preserva la estructura legible de su portador. Las
proyecciones de tuplas como `.0` y `.1` funcionan a través de refinamientos
nombrados, alias y referencias de los tres niveles. El índice y el tipo de
resultado se comprueban contra el portador; un refinamiento de un escalar no
convierte ese escalar en una tupla.

Leer un campo no otorga permiso para cambiar el valor contenedor. La
asignación proyectada y el préstamo mutable de campos se rechazan cuando
expondrían parte de un portador refinado a mutación. En su lugar, reemplace
el valor completo por otro valor que satisfaga su tipo declarado. Esta
restricción también se aplica a través de alias y referencias devueltas por
funciones; el compilador aún no demuestra la preservación de invariantes
para actualizaciones arbitrarias de campos.

Los métodos seleccionados a través de alias conservan sus propiedades
computacionales declaradas y sus obligaciones genéricas. Un invocador puro
no puede adquirir permiso para llamar a un método impuro pasando por un
alias.

## Patrones comunes {#common-patterns}

### Distinto de cero / positivo {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### Intervalos acotados {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### Colecciones refinadas por longitud {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### Ordenación / estructura {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### Forma textual {#textual-shape}

Use un validador explícito que devuelva `Bool`. `Text.matches` es un
iterador de subcadenas, no un predicado de expresiones regulares, y no puede
establecer un refinamiento de texto. Los [identificadores de
configuración](/es/docs/stdlib/configuration#error-taxonomy) de la biblioteca
estándar usan un validador de bytes para una gramática de nombres ASCII
acotada.

## Demostración del refinamiento en la construcción {#proving-the-refinement-at-construction}

Cuando crea un valor refinado, el solucionador SMT debe demostrar que el
predicado se cumple.

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // seguro: xs.len() > 0, así que xs[0] está bien definido
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // Refinamiento de xs promovido dentro de esta rama.
        let nonempty: &NonEmpty<T> = xs;  // descarga: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## Poscondiciones como refinamientos {#postconditions-as-refinements}

`where ensures P` es un refinamiento sobre el tipo de retorno:

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

`self` en el refinamiento del tipo de retorno se refiere al valor de retorno;
`result` también puede usarse en la cláusula `ensures`.

## Comprobaciones automáticas de implicación {#automatic-implication-checks}

El comprobador de subtipos puede demostrar implicaciones entre refinamientos
directos de `Int` sin invocar un solucionador. Admite literales booleanos,
conjunciones, disyunciones y comparaciones del sujeto del refinamiento con
un literal entero sin sufijo representable por `Int`. Conserva el enlace
registrado: `self` e `it` nombran al sujeto implícito, mientras que un
ligador explícito nombra únicamente a su propio sujeto.

Una comparación inicial puede omitir el sujeto. Se aplica la precedencia de
operadores habitual, de modo que `== 1 || == 2 && > 1` significa
`it == 1 || (it == 2 && it > 1)`. El valor `1` satisface la primera
alternativa.

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

Este comprobador construye una derivación booleana acotada y comprueba su
certificado frente a las expresiones exactas y la dirección de la
implicación. El debilitamiento numérico usa reglas de comparación entera sin
desbordarse en los valores extremos. Las llamadas, variables libres,
aritmética sobre el sujeto, comparaciones personalizadas y predicados de
punto flotante requieren otros mecanismos de verificación; no se vuelven
válidos porque su texto fuente parezca similar.

Una implicación no demostrada o un presupuesto de búsqueda agotado no aporta
evidencia alguna. En particular, saber que un valor tiene tipo `Int` no
establece un refinamiento arbitrario de `Int`. Esta ruta automática es
independiente de las obligaciones respaldadas por SMT y no establece que
todas las posiciones del lenguaje hagan cumplir sus refinamientos; las
limitaciones siguientes siguen aplicándose.

## Evidencia de protocolos {#protocol-evidence}

Una implementación de protocolo pertenece a su tipo receptor exacto. Una
conversión de valor de un refinamiento a su portador no transfiere un testigo
de protocolo. A la inversa, una implementación para el portador no demuestra
que los productores o métodos mutadores preserven un refinamiento. Declare y
compruebe la implementación requerida para el propio tipo refinado.

Las implementaciones del portador y las refinadas pueden tener salidas
asociadas diferentes; una obligación comprueba la salida de la
implementación correspondiente. Un receptor simbólico no puede tomar prestado
un testigo refinado concreto sin evidencia procedente de sus propios límites.

## Relación con SMT {#relation-to-smt}

Los refinamientos son:
- **Escritos** en la sintaxis de expresiones de Verum;
- **Traducidos** a SMT-LIB en tiempo de compilación;
- **Descargados** por la capa SMT (el enrutador de capacidades elige el adaptador);
- **Borrados** del binario final.

Cuando el compilador refuta un refinamiento directo frente a un valor
conocido estáticamente (como pasar `0` a `b: Int { self != 0 }`), `verum
check` rechaza la llamada con `error<E500>: refinement constraint failed`.
Las cláusulas de contrato de función (`requires` / `ensures`) se descargan
mediante `verum verify`, que informa veredictos por función e identifica la
obligación violada en caso de fallo —por ejemplo, llamar a una función con
`requires b != 0` sobre `0` hace fallar `verum verify` con `Violates: call to
'...' requires b != 0 (precondition)`.

## Limitaciones {#limitations}

- **Los predicados fuera del fragmento decidible se notifican, no se
  rechazan.** El compilador analiza sintácticamente el predicado, emite
  `warning<W0500>` para indicar que la restricción no se hace cumplir en ese
  sitio y continúa, en consonancia con el modelo de verificación gradual de
  Verum. A continuación se muestran tanto valores infractores como valores que
  satisfacen el predicado para distinguir las comprobaciones decididas de los
  predicados no decididos:

  | predicado | violado | satisfecho |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | limpio |
  | `Int{it * 2 >= 10}` | `error<E500>` | limpio |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | limpio |
  | `Int{f"{it}" == "…"}` | `error<E500>` | limpio |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  Los cuatro primeros predicados se deciden: rechazan un valor que los viola y
  aceptan uno que los satisface. Los dos últimos no, y advierten en ambas
  polaridades en lugar de adivinar —un predicado que llama a una función que el
  solucionador no puede desplegar, o que indexa una lista, se analiza
  sintácticamente y se deja sin hacer cumplir. La misma advertencia `W0500` se
  emite para valores negativos o entre paréntesis conocidos en tiempo de
  compilación (`-5`, `(5)`) y para nombres de predicado desnudos
  (`Int{is_positive}` o `Int where is_positive`).

  La advertencia nombra al predicado y dice qué hacer:

  > refinement `{… >= 10}` was NOT verified against a value known
  > at compile time (SMT solver returned unknown), so the constraint is
  > not enforced here — express the predicate in terms the solver decides
  > (comparisons, arithmetic, `&&`/`||`/`!`), or check it explicitly in
  > code

  De ello se siguen dos cosas para quien confíe en un refinamiento. Un
  predicado que compila limpio ha sido *comprobado*; un predicado que compila
  con `W0500` ha sido *analizado sintácticamente*. Y la advertencia solo se
  emite donde el valor se conoce en tiempo de compilación —el solucionador
  responde `unknown` para cualquier predicado sobre un valor que aún no ha
  visto, por lo que un refinamiento en un parámetro de función no emite tal
  señal en la declaración.

- **Los predicados recursivos no se reflejan**: no existe una codificación
  recursiva comprobada con `decreases`, por lo que una función que se llama
  a sí misma permanece sin interpretar y sus objetivos permanecen sin
  restringir.
- **La mutación no es expresable**: los predicados de refinamiento son puros;
  `self.is_sorted()` habla de una instantánea, no de un invariante continuo.

Para invariantes que abarcan mutaciones, véase
**[Contratos](/es/docs/verification/contracts)** y los invariantes de bucle
en **[Funciones](/es/docs/language/functions)**.

## Ejemplos desarrollados {#worked-examples}

### Un registro de cuenta bancaria refinado (fronteras del sistema) {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

El solucionador SMT descarga las poscondiciones —siempre que el invocador
establezca `from != to` y `from.balance >= amount`.

### Un invariante de lista ordenada verificado {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

El [Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)
recorre este ejemplo completo con invariantes de bucle y fusión (*merge*).

## Relación con el núcleo confiable {#relation-to-the-trusted-kernel}

Los tipos de refinamiento llegan al núcleo como el constructor
`Refine { base, binder, predicate }` en `verum_kernel::CoreTerm`. La regla
del núcleo es:

> `base` habita algún `Universe(u)`; `predicate` está bien tipado bajo el
> contexto extendido ctx ∪ `binder : base`; el refinamiento habita también
> en `Universe(u)`.

Cuando el predicado no es sintácticamente trivial, la descarga SMT se ejecuta
fuera de la TCB. `SmtCertificate` está definido en `verum_kernel::cert` (con un
registro de certificado complementario en `verum_verification::cert_replay`);
`replay_smt_cert` de `verum_kernel` actualmente falla de forma cerrada
(`Err(KernelError::UnsupportedSmtCertificate)`) en lugar de confiar
silenciosamente en la salida del solucionador o reconstruir un testigo
`CoreTerm` a partir de una prueba SMT externa.

Véase **[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**
para la regla `Refine` y la historia de confianza que la rodea.

## Opciones de configuración del compilador (aspectos internos del crate en Rust) {#configuration-knobs}

En el crate `verum_types` del compilador, `RefinementConfig` (pasado a `RefinementChecker::new`) expone cuatro campos de
configuración, todos los cuales son respetados por el comprobador:

| Campo            | Predeterminado | Qué controla                                            |
|------------------|----------------|---------------------------------------------------------|
| `enable_smt`     | `true`         | Interruptor maestro para la subsunción basada en SMT. Cuando es `false`, solo se ejecuta el comprobador sintáctico; las obligaciones que requieren SMT devuelven `Unknown`. |
| `timeout_ms`     | `100`          | Tiempo límite por consulta SMT, reenviado al backend mediante `SmtBackend::set_timeout_ms(ms)` **antes de cada invocación a `check`**. Los backends propagan el presupuesto de tiempo límite por consulta al solucionador subyacente. |
| `enable_cache`   | `true`         | Memoización de condiciones de verificación. La clave de caché es `hash(predicate, value)`; las obligaciones idénticas hacen cortocircuito. |
| `max_cache_size` | `10000`        | Desaloja la décima parte inferior cuando la caché alcanza este número de entradas (recorte estilo LRU). |

Los adaptadores de solucionador personalizados dentro del compilador implementan el rasgo de Rust `SmtBackend` en `verum_smt` y pueden sobrescribir `set_timeout_ms` para reenviar el presupuesto por consulta (heredando de lo contrario un comportamiento predeterminado sin operación compatible a nivel de código fuente).

## Referencias cruzadas {#cross-references}

- **[Recetario → patrones de refinamiento](/es/docs/cookbook/refinements)** —
  los modismos que realmente usará.
- **[Recetario → validación](/es/docs/cookbook/validation)** — refinamientos
  en las fronteras del sistema.
- **[Recetario → predicados aptos para reflexión](/es/docs/cookbook/logic-functions)**
  — ampliación del vocabulario de refinamiento.
- **[Recetario → depuración SMT](/es/docs/cookbook/smt-debug)** — cuando el
  solucionador no puede demostrar su obligación.
- **[Tutorial de estructura de datos verificada](/es/docs/tutorials/verified-data-structure)**
  — uso de extremo a extremo con invariantes de bucle.
- **[Verificación → verificación gradual](/es/docs/verification/gradual-verification)**
  — las nueve estrategias operacionales (`runtime`, `static`, `formal`,
  `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`)
  y la arquitectura de despacho en dos capas.
- **[Verificación → reflexión de refinamientos](/es/docs/verification/refinement-reflection)**
  — el fragmento que se refleja y la puerta de clausura que evita que una
  hoja defectuosa contamine el módulo.
- **[Verificación → axiomas de marco](/es/docs/verification/framework-axioms)**
  — postulación de resultados relevantes para refinamientos procedentes de
  matemática externa (monotonicidad de la métrica cuántica de Petz, cotas
  de Bures, ...).
- **[Arquitectura → núcleo confiable](/es/docs/architecture/trusted-kernel)**
  — la regla `Refine` y cómo la descarga SMT se mantiene fuera de la TCB.
