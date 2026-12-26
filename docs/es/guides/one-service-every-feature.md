---
sidebar_position: 8
title: Un servicio, cada característica
description: "Un registro de paquetes construido con las características que Verum tiene y la mayoría de los lenguajes no: cada una se gana su lugar mediante una regla real."
locale: "es"
canonicalId: "guides/one-service-every-feature"
canonicalSha256: "2a47cf1b54d0705f"
slug: "/es/docs/guides/one-service-every-feature"
---

# Un servicio, cada característica {#one-service-every-feature}

Un registro de paquetes es un buen lugar para ver para qué sirve Verum. Tiene reglas
que importan y son fáciles de enunciar: una versión publicada nunca
retrocede, un token de subida se gasta una sola vez, toda firma debe quedar registrada y
el tiempo es una entrada en lugar de un hecho ambiental. Cada regla siguiente se
expresa en el sistema de tipos o la demuestra el compilador, y cada sección
indica qué habría costado la alternativa.

Nada aquí es aspiracional: los fragmentos siguientes son extractos focalizados de
un servicio de registro de paquetes compilado y ejecutable, omitiendo el código
repetitivo de almacenamiento y auxiliares cuando no guarda relación con la
característica mostrada.

## El invariante vive en el tipo {#the-invariant-lives-in-the-type}

```verum
type Component is n: Int where n >= 0;

type Version is {
    major: Component,
    minor: Component,
    patch: Component,
};
```

Un *tipo de refinamiento* lleva consigo su predicado. `Component` no es «un `Int`
que validamos en el constructor», sino los enteros que no son
negativos, y el compilador sabe eso en cada lugar donde aparece el tipo.

La alternativa es un constructor inteligente acompañado de un comentario, y el invariante
tiene que volver a establecerse en cada punto de uso porque el tipo lo ha
olvidado.

## La regla central se demuestra, no se prueba {#the-central-rule-is-proved-not-tested}

```verum
pure fn rank(v: Version) -> Int
    ensures result >= 0
{
    v.major * 1000000 + v.minor * 1000 + v.patch
}

pure fn bump_patch(v: Version) -> Version
    ensures result.patch > v.patch
{
    Version { major: v.major, minor: v.minor, patch: v.patch + 1 }
}
```

`ensures` es descargado por el motor de verificación formal para **todas** las
entradas. Una batería de pruebas toma muestras; esto no.

Ambas funciones transportan hechos a nivel de registro a través de la frontera de
prueba:

- `rank` recibe un registro cuyos *campos* portan refinamientos (`v.major >= 0`,
  `v.minor >= 0`, `v.patch >= 0`). El verificador propaga cada refinamiento de
  campo al contexto de prueba de modo que se demuestra que la combinación lineal es
  no negativa sin repetir las restricciones en `requires`.
- `bump_patch` devuelve un literal de registro y enuncia su poscondición sobre un
  campo de `result`. Los inicializadores explícitos `campo: valor` en un literal de
  registro devuelto ligan directamente cada campo de `result`, por lo que
  `result.patch > v.patch` también se descarga de forma estática.

Cuando una poscondición no se cumple, el compilador no se limita a rechazarla:
devuelve los valores que la rompen:

```
✗ bump: Failed
   Counterexample:
     major = 0
     result = 1
   Violates: postcondition violation
```

Esa es la diferencia entre «tu prueba falló» y «aquí tienes tu
contraejemplo».

## Gastar un token es una propiedad en tiempo de compilación {#spending-a-token-is-a-compile-time-property}

```verum
type affine UploadToken is { nonce: Int };

fn publish(store: &mut MemStore, name: Text, next: Version, token: UploadToken) -> Bool {
    let spent = token.nonce;
    // …
}
```

Reproducir un token de publicación es un ataque a la cadena de suministro. `affine` convierte el
segundo uso en un **error de compilación**, detectado donde se escribe la equivocación,
en lugar de una restricción de unicidad descubierta al otro lado de una
llamada de red, cuando la segunda solicitud ya fue aceptada.

## Perder un registro de auditoría también es un error de compilación {#losing-an-audit-record-is-also-a-compile-error}

```verum
type linear Receipt is { entry: Int };
```

Verum separa dos obligaciones que la mayoría de los lenguajes fusionan:

| Modificador | Obligación | Descartarlo |
|---|---|---|
| `affine` | como máximo una vez | permitido — el cliente desistió |
| `linear` | exactamente una vez | **rechazado** — el registro se perdería |

```
error<E303>: linear value `r` must be consumed exactly once
```

La semántica de movimiento de Rust te da la primera fila. La segunda —un valor que
no puede descartarse silenciosamente— es lo que necesita un registro de transparencia, y es
una garantía distinta.

## El compilador decide qué es puro {#the-compiler-decides-what-is-pure}

```verum
pure fn name_is_valid(n: PackageName) -> Bool {
    let len = n.text.len();
    len > 0 && len <= 64
}
```

Las propiedades computacionales —incluidas `Pure`, `IO`, `Async`, `Fallible`,
`Mutates`, `Spawns`, `Divergent` y `FFI`— se **infieren a partir del cuerpo**.
`pure` no es una promesa que el compilador acepte por fe; es una afirmación que
comprueba:

```
pure fn a() -> Int { print("x"); 1 }         E503 … side effects: IO
pure fn b() -> Int { impure_helper() }       E503 … side effects: IO
pure fn c() -> Int { spawn { 1 }; 2 }        E503 … side effects: Spawns
pure fn d(x: &mut Int) -> Int { *x = 1; 1 }  E503 … side effects: Mutates
```

Fíjate en lo que *no* se rechaza: una `pure fn` puede asignar a sus propias variables locales. Un
bucle que acumula en `let mut acc` es tan puro como el `fold` del que
proviene, porque ningún llamador puede observarlo. Las propiedades
computacionales rastrean efectos secundarios observables, no mutabilidad
sintáctica.

En Haskell esta estratificación se hace a mano con transformadores de mónadas. Aquí
se infiere, y la anotación se contrasta con la inferencia.

## El tiempo es una entrada, no un hecho ambiental {#time-is-an-input-not-an-ambient-fact}

```verum
context Clock {
    fn now(&self) -> Int;
}

fn stamp(version: Int) -> Stamped using [Clock] {
    Stamped { version: version, at: Clock.now() }
}

fn main() {
    provide Clock = FixedClock { at: 1700000000 };
    let s = stamp(3);
}
```

La cláusula `using [Clock]` forma parte de la signatura: el lector ve qué
capacidades ambientales necesita una función, y una prueba proporciona un reloj fijo
sin tocar el código bajo prueba.

Esto es inyección de dependencias como construcción del lenguaje en lugar de un
framework. Sin contenedor, sin globales, sin reflexión — y el requisito
es visible en el tipo.

## El tamaño forma parte del tipo {#a-size-is-part-of-the-type}

Un registro almacena resúmenes (*digests*). Un resumen completo tiene 32 bytes y una vista previa
de visualización tiene 8, y mezclarlos es la clase de error que termina con dos
paquetes compartiendo dirección.

```verum
type Digest<const N: Int> is { bytes: List<Int> };

pure fn address_of(d: Digest<32>) -> Int { 32 }
pure fn preview_width(d: Digest<8>) -> Int { 8 }
```

Pasar el corto donde se espera el largo es un error de compilación,
y el compilador indica qué longitudes intervienen:

```
error<E400>: Type mismatch: expected '32', found '8'
```

Ni un `assert` en tiempo de ejecución, ni un comentario sobre la constante, ni una
convención de revisión. C++ llega a esto con plantillas y lo paga en diagnósticos;
la mayoría de los lenguajes ni siquiera llegan.

## Una afirmación sobre el diseño es una declaración {#a-claim-about-the-design-is-a-declaration}

`requires` y `ensures` describen lo que promete una sola función. No
pueden describir lo que el diseño garantiza en conjunto: «una republicación nunca
puede hacer retroceder un paquete» es una afirmación sobre la *relación*
entre dos operaciones, y no hay una única función donde colgarla.

En la mayoría de los lenguajes una afirmación así vive en un documento de diseño y acaba desfasada.
Aquí es una declaración que el compilador descarga:

```verum
pure fn rank(major: Int, minor: Int, patch: Int) -> Int
    requires major >= 0, minor >= 0, patch >= 0
    ensures result >= 0
{
    major * 1000000 + minor * 1000 + patch
}

theorem minor_outranks_any_patch(major: Int, minor: Int, patch: Int)
    requires major >= 0, minor >= 0, patch >= 0, patch < 1000
    ensures rank(major, minor + 1, 0) > rank(major, minor, patch)
{
    proof by smt
}
```

La segunda es la regla que un registro incumple cuando empaqueta una
versión en un entero con demasiado poco espacio: `1.2.1000` no debe
adelantar a `1.3.0`. Como teorema, el ancho del campo se convierte en una propiedad *demostrada*
de la codificación en lugar de un comentario junto a una constante:
cambia el `1000` en `rank` y la compilación se detiene.

Una prueba que no puede fallar no demuestra nada, así que he aquí el control.
Ampliar la cota a `patch < 2000` admite `patch = 1500`, la afirmación
deja de cumplirse y el teorema es rechazado:

```
✓ theorem patch_bump_moves_forward: Proved
✗ theorem minor_outranks_any_patch: Failed
```

Los teoremas se descargan en tiempo de compilación. Nada los ejecuta; lo que se ejecuta es
código ordinario que descansa sobre lo que establecieron.

## Tres niveles de referencia, elegidos por cada uso {#three-tiers-of-reference-chosen-per-use}

Un espejo del registro entrega los bytes de los paquetes. Copiarlos en cada solicitud es
costoso; entregar un puntero sin procesar es como los espejos acaban con CVEs. La mayoría
de los lenguajes responden a eso una sola vez, para todo el programa:

- un recolector de basura — seguro, y pagas en cada asignación para siempre;
- C — gratuito, y el argumento de seguridad vive en una convención de revisión;
- Rust — gratuito y seguro, pero el tiempo de vida debe ser demostrable en cada paso,
  así que las formas que no puede demostrar no son expresables.

Verum lo convierte en una decisión por cada referencia, con un valor predeterminado seguro:

```verum
type Blob is { name: Text, size: Int };

// Nivel 0 — nada escrito, y la referencia se comprueba por generación
pure fn describe(b: &Blob) -> Text { b.name }

// Nivel 1 — el mismo acceso con la comprobación eliminada POR DEMOSTRACIÓN
pure fn size_of(b: &checked Blob) -> Int { b.size }
```

| Nivel | Sintaxis | Costo | Quién sustenta el argumento |
|---|---|---|---|
| 0 | `&T` | presupuesto `< 15 ns` | el tiempo de ejecución — una comparación de generación al desreferenciar |
| 1 | `&checked T` | 0 | el compilador — el análisis de escape lo demostró |
| 2 | `&unsafe T` | 0 | tú, y queda escrito explícitamente |

`&checked` es una afirmación más fuerte que `&T`, no más débil: una referencia
que el compilador no puede demostrar **no puede escribirse de esa manera**.

```verum
fn leak() -> &checked Blob {
    let local = Blob { name: "pkg", size: 1 };
    &checked local        // error<E312>: `local` does not live long enough
}
```

Además, el conjunto de niveles es cerrado: `&totallyfake T` es un error de análisis sintáctico, no un
modificador desconocido ignorado silenciosamente.

Lo que importa es la dirección de la carga de la prueba. El Nivel 0 es lo que obtienes al
no escribir nada, de modo que el caso no considerado es el seguro, y bajar
a un nivel más económico es deliberado, local y visible para el lector.

## En qué se traduce todo esto {#what-this-adds-up-to}

Cada característica anterior sustituyó a algo: un comentario de validación, una prueba que
toma muestras, una restricción de base de datos, una convención de revisión de código, un framework
de mocking, una variable global. Ese es el punto: no que el lenguaje tenga muchas
características, sino que cada una asume un trabajo que la alternativa estaba haciendo
mal.
