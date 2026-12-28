---
sidebar_position: 8
title: Tipos de datos algebraicos
description: "Documentación de Verum: Tipos de datos algebraicos."
locale: "es"
canonicalId: "verification/adt-encoding"
canonicalSha256: "24bfc98ec70b2be0"
slug: "/es/docs/verification/adt-encoding"
---

# Tipos de datos algebraicos {#algebraic-data-types}

La capa de verificación de Verum codifica los tipos de variante
declarados (`type T is A | B | C;`) mediante dos familias complementarias
de axiomas SMT: **disyunción por pares** y **exhaustividad**. En
conjunto, proporcionan a la capa SMT información completa sobre los
habitantes de la especie de variante sin introducir un tipo de datos
ADT dedicado en el contexto del solucionador — la codificación se apoya
íntegramente en constantes enteras no interpretadas, manteniendo cada
consulta SMT en una combinación de teorías que los motores manejan bien.

Esta página describe la codificación, las afirmaciones que soporta y
los axiomas que el verificador emite en su nombre.

## Inicio rápido {#quick-start}

Defina un tipo suma (`Shape`) y una función pura de coincidencia exhaustiva
(`shape_weight`) cuyos constructores y proyecciones se traducen limpiamente a
tipos de datos algebraicos SMT:

```verum
type Shape is Circle(Int) | Rect(Int, Int);

pure fn shape_weight(s: &Shape) -> Int {
    match s {
        Shape.Circle(r) => r * r,
        Shape.Rect(w, h) => w * h,
    }
}

fn main() {
    let c = Shape.Circle(5);
    let r = Shape.Rect(4, 6);
    assert_eq(shape_weight(&c), 25);
    assert_eq(shape_weight(&r), 24);
    print(f"adt-encoding ok: c={shape_weight(&c)}, r={shape_weight(&r)}");
}
```

## El contrato de codificación {#the-encoding-contract}

Para cada declaración de variante de alcance de módulo

```verum
public type Color is Red | Green | Blue;
```

el verificador emite —antes de comprobar cualquier teorema del módulo—
dos familias de hechos:

### 1. Disyunción por pares {#1-pairwise-disjointness}

Un axioma por cada par distinto de constructores:

```
Color.Red   != Color.Green
Color.Red   != Color.Blue
Color.Green != Color.Blue
```

*N* constructores producen *N·(N−1)/2* axiomas. Estos se afirman en el
solucionador dentro de `ProofSearchEngine::try_smt_discharge` junto con
las cláusulas `requires` de usuario y los invariantes de la biblioteca
estándar.

### 2. Exhaustividad {#2-exhaustiveness}

Para cada parámetro de teorema `p: Color`, la hipótesis

```
p == Color.Red || p == Color.Green || p == Color.Blue
```

se añade al conjunto de hipótesis de la obligación antes de enviar el
objetivo al solucionador. Combinado con la disyunción por pares, esto
significa que el solucionador sabe que:

* `p` toma exactamente uno de los valores de constructor declarados, y
* esos valores son mutuamente distintos.

La exhaustividad se emite por parámetro — los parámetros tipados con
tipos que no son variantes no reciben nada adicional.

## Qué puede demostrar {#what-you-can-prove}

La codificación soporta toda afirmación expresable sobre variantes
nularias (enumeraciones):

### Reflexividad e identidad {#reflexivity-and-identity}

```verum
theorem ctor_reflex(): Color.Red == Color.Red { proof by auto }
```

### Distinción {#distinctness}

```verum
theorem red_ne_green(): Color.Red != Color.Green { proof by auto }
```

Utiliza un axioma de disyunción.

### Exhaustividad {#exhaustiveness}

```verum
theorem color_enum(c: Color):
    c == Color.Red || c == Color.Green || c == Color.Blue
{ proof by auto }
```

Utiliza la hipótesis de exhaustividad para `c`.

### Eliminación de casos basada en negación {#negation-based-case-elimination}

```verum
theorem non_red_implies(c: Color) requires c != Color.Red:
    c == Color.Green || c == Color.Blue
{ proof by auto }
```

Se deriva de la exhaustividad más el `requires`.

### Concordancia de patrones sobre variantes {#pattern-matching-over-variants}

```verum
fn color_to_int(c: Color) -> Int
    ensures result == 1 || result == 2 || result == 3
{
    match c {
        Color.Red => 1,
        Color.Green => 2,
        Color.Blue => 3,
    }
}
```

El traductor de `match` reduce la expresión a una cadena `ite` usando
los axiomas de disyunción para propagar la identidad del constructor a
través de cada rama.

## Alcance y límites {#scope-and-limits}

**Dentro del alcance** (automatización completa):

* Variantes nularias — `type T is A | B | C;` sin carga útil.
* Afirmaciones de igualdad / distinción por pares.
* Afirmaciones de exhaustividad sobre los constructores declarados.
* Expresiones `match` con discriminadores literales o de referencia a
  constructor.
* Combinaciones de lo anterior — cadenas `requires`/`ensures`,
  conjunciones, disyunciones, implicaciones.

**Limitaciones actuales** (no gestionadas por la codificación de constructores nulares):

* Variantes con argumentos de carga útil — `Maybe.Some(T)`, `Cons(T, List<T>)`.
  La codificación actual puede afirmar `Maybe.None != Maybe.Some` porque las
  referencias a constructores son símbolos SMT distintos, pero no puede
  descomponer un término `Maybe.Some(v)` ni razonar sobre `v`.
* Igualdad estructural módulo argumentos de constructor — dos términos
  `Cons(1, [2,3])` que son iguales porque sus componentes lo son.
* Principios de recursión inductiva — `∀c: T. P(c)` reducido a
  razonamiento caso por caso.

Para esas afirmaciones utilice la estrategia `@verify(certified)` o un
cuerpo `proof by induction` con cuerpos de caso explícitos; la capa del
solucionador subyacente tiene soporte nativo de tipos de datos ADT
(activado mediante la ruta SyGuS en `@verify(synthesize)`). Verum
también emite tipos de datos SMT reales para `Type::Variant` mediante el
traductor de tipos — cada variante se convierte en un constructor con
campos tipados según su carga útil, y los tipos de variante
estructuralmente idénticos se almacenan en caché bajo la misma especie.

## Cómo se puebla el registro {#how-the-registry-is-populated}

Al inicio de cada pasada de verificación de pruebas,
`proof_verification::variants::ProofVariants::collect` recorre las
declaraciones locales y montadas públicamente de `ItemKind::Type` con un
cuerpo `TypeDeclBody::Variant`, y luego `ProofVariants::register_theorems`
puebla el `ProofSearchEngine`:

1. **Variantes nularias finitas locales** (`FiniteVariant::from_declaration`
   con `constructors.len() > 1`) se registran mediante
   `engine.register_local_variant(finite)`, proporcionando disyunción por
   pares entre constructores y exhaustividad cerrada en cada contexto de
   solucionador `try_smt_discharge`.
2. **Otros tipos de variante** se registran mediante
   `engine.register_variant_type(name, constructors)` y son consultados
   por la pasada de elaboración de hipótesis cuando un parámetro de
   teorema está tipado como variante.

Sin codificación rígida de la biblioteca estándar — la misma maquinaria
se aplica indistintamente a tipos definidos por el usuario, tipos de la
biblioteca estándar (`Maybe`, `Result`) y tipos de corpus externos.

## Solidez {#soundness}

La codificación es conservadora por construcción:

* Los axiomas de disyunción establecen `T.A != T.B` — esto es sólido
  para cualquier interpretación que utilice valores distintos para
  constructores sintácticos distintos, que es la semántica declarada del
  lenguaje.
* Los axiomas de exhaustividad establecen una disyunción sobre los
  constructores declarados — sólido para cualquier tipo de variante
  cerrado. Verum no dispone de variantes abiertas/extensibles en esta
  capa.
* Las afirmaciones falsas fallan:
  `theorem missing_blue(c: Color): c == Color.Red || c == Color.Green { proof by auto }`
  (omitiendo `Color.Blue`) informa correctamente un contraejemplo `c = Color.Blue`.

Las pruebas de regresión de solidez con teoremas falsos verifican que omitir
cualquier constructor declarado hace que la obligación sea rechazada con la
variante faltante como contraejemplo.

## Punteros de implementación {#implementation-pointers}

* Módulo `proof_verification::variants` (`crates/verum_compiler/src/phases/proof_verification/variants.rs`):
  * `ProofVariants::collect(module, mounted)` — recopila declaraciones de variantes locales y montadas.
  * `ProofVariants::register_theorems(engine)` — registra variantes finitas locales y tipos de variante en el motor de búsqueda de pruebas.
  * `ProofVariants::register_reflection(registry)` — registra nombres de tipos de variante para la reflexión de refinamiento.
* Módulo `proof_search`:
  * `ProofSearchEngine::register_local_variant` — registro de disyunción y exhaustividad de variantes finitas.
  * `ProofSearchEngine::register_variant_type` — registro de variantes.
  * `try_smt_discharge` — sitio de aserción.
* Módulo `translate`:
  * La rama de acceso a campo desambigua `Type.Variant` (receptor en
    mayúscula) del acceso a campo de registro, de modo que ambos lados
    de `c == Color.Red` denotan el mismo símbolo SMT.

## Lecturas adicionales {#further-reading}

* [Enrutamiento SMT](smt-routing.md) — cómo se despachan los
  adaptadores de solucionadores.
* [Reflexión de refinamiento](refinement-reflection.md) — despliegue de
  funciones de usuario a nivel del solucionador.
* [Demostraciones](proofs.md) — superficie de tácticas y formas de
  cuerpo de prueba.
