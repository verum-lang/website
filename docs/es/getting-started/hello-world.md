---
sidebar_position: 4
title: Hola, mundo
description: "Tu primer programa en Verum: el print canónico, un tipo de refinamiento y SMT en acción."
locale: "es"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/es/docs/getting-started/hello-world"
---

# Hola, mundo {#hello-world}

Este es un ejercicio de cinco minutos. Al finalizar, habrás:

- Creado un proyecto.
- Ejecutado un programa en Verum.
- Visto tipos de refinamiento y el solucionador SMT en acción.
- Comprendido la estructura de un archivo típico de Verum.

**Requisito previo:** [Instalación](/es/docs/getting-started/installation) —
necesitas que `verum --version` funcione.

## Crear un proyecto {#create-a-project}

`verum new` pregunta qué perfil de lenguaje usar: Verum tiene tres
(`application`, `systems`, `research`) que seleccionan distintos valores
predeterminados de verificación y seguridad. Pasa `--profile` para
responder de antemano:

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

La plantilla inicial te ofrece:

- **`verum.toml`** — el manifiesto del paquete (también aceptado como
  `Verum.toml`). Nombre del cog, versión, dependencias, valores
  predeterminados de verificación, perfiles de compilación y ajustes de
  tiempo de ejecución.
- **`src/main.vr`** — el punto de entrada (para binarios) o
  `src/lib.vr` (para bibliotecas).
- **`tests/`**, **`benches/`**, **`examples/`** — subárboles estándar
  que el sistema de compilación detecta automáticamente.

Elige el perfil que mejor se adapte al proyecto:

| Perfil         | Valores predeterminados                               |
|----------------|-------------------------------------------------------|
| `application`  | sin bloques `unsafe`, refinamientos + comprobaciones en tiempo de ejecución, seguro por defecto (recomendado) |
| `systems`      | bloques `unsafe` y `&unsafe T` permitidos, control manual de memoria, FFI habilitado |
| `research`     | tipos dependientes + demostraciones formales + verificación SMT |

Consulta [Estructura del proyecto](/es/docs/getting-started/project-structure)
para ver el esquema completo del manifiesto.

## El programa predeterminado {#the-default-program}

`src/main.vr` (tal como lo genera el perfil `application`):

```verum
// hello — aplicación Verum
// Perfil: application (seguro por defecto, sin @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Tipos semánticos: List (no Vec), Text (no String), Maybe (no Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

Conviene notar dos aspectos:

1. **`print` es una función**, no una macro. Sin `!`, sin `println!`.
   La salida estándar forma parte de un conjunto reducido de operaciones
   integradas que no requieren un contexto explícito; consulta
   [reference/builtins](/es/docs/reference/builtins) para ver la lista
   completa.
2. **Las dependencias de contexto son explícitas.** Cuando tu función
   necesita una base de datos, un registrador de logs, un reloj o cualquier
   otro recurso más allá de las primitivas integradas, lo declaras:
   `fn handle(...) using [Database, Logger, Clock]`. Sin variables
   globales ni `@Autowired`. El capítulo sobre el
   [sistema de contextos](/es/docs/language/context-system) cubre las
   reglas completas de propagación.

## Compilar y ejecutar {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp` (abreviatura de `--tier interpret`) compila a VBC (Verum Bytecode) y
lo ejecuta de inmediato sin enlazar un ejecutable nativo. Aunque `verum new`
enumera `verum build` y `verum run` como pasos siguientes, empezar con
`--interp` omite la compilación inicial LLVM AOT cuando solo buscas
retroalimentación rápida. La CLI también informa el tiempo de ejecución, que
depende de tu máquina y del programa.

Sin un modo explícito, la ejecución del proyecto sigue `[codegen].tier`
en el manifiesto; su valor predeterminado es `"aot"`. Usa `verum run --aot`
para compilar y ejecutar un binario nativo, o compila uno para
ejecutarlo después:

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

El perfil release habilita la optimización y desactiva las aserciones
de depuración de forma predeterminada. Para eliminar símbolos del
ejecutable, solicita el stripping explícitamente:

```bash
verum build --release --strip
```

El tamaño del binario y el tiempo de ejecución dependen de tu programa,
del objetivo y de la configuración de compilación. Mide las cargas de
trabajo que planeas desplegar.

## Probar una cadena de formato {#play-with-a-format-string}

Las cadenas de formato usan `f"..."`:

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

Salida:

```
Hello, Verum v1!
```

La interpolación dentro de `f"..."` ejecuta comprobación de tipos en cada
expresión; tanto `{name}` como `{version}` se infieren y se convierten
mediante sus implementaciones de `Display`. Consulta
[language/tagged-literals](/es/docs/language/tagged-literals) para ver
la gramática completa de literales de formato, incluidas las
especificaciones de formato al estilo de `{value:04}`.

## Añadir un tipo de refinamiento {#adding-a-refinement-type}

Los tipos de refinamiento adjuntan un predicado a un tipo. Todo valor
debe satisfacerlo, y se comprueba en tiempo de compilación.

Actualiza `src/main.vr`:

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` es un `Text` restringido por un predicado de refinamiento, y
`name` está acotado a `self.len() <= 50`. Acotar el parámetro de entrada
es lo que hace demostrable el contrato de retorno: con un `Text`
arbitrario sin cota, `"Hello, " + name + "!"` podría superar los 100 bytes
y ningún solucionador podría demostrar `Greeting`. Con `name.len() <= 50`,
todo valor devuelto tiene una longitud entre 8 y 58, de modo que
`!self.is_empty() && self.len() < 100` siempre se cumple.

Cuando un refinamiento cae dentro del fragmento decidible del
solucionador, el backend SMT descarga la obligación de forma estática y
**no se emite ninguna comprobación en tiempo de ejecución**. Bajo el perfil
`application`, cualquier comprobación que el solucionador no pueda
descargar estáticamente recurre a una aserción en tiempo de ejecución.

## Ver al compilador rechazar un refinamiento imposible {#seeing-the-compiler-reject-an-impossible-refinement}

Usa `verum verify` para descargar obligaciones de refinamiento mediante
el backend SMT. Prueba un refinamiento que el compilador pueda refutar
claramente:

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // ERROR DE COMPILACIÓN: 0 no satisface {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

`verum build` en el perfil `application` recurre a comprobaciones en
tiempo de ejecución para los refinamientos que la verificación estática
no puede resolver. El punto de entrada independiente `verum verify`
ejecuta el pipeline SMT dedicado —enrutado a través de
`verum_smt::SmtBackendSwitcher`, que selecciona un adaptador o un portafolio
según la combinación de teorías del predicado. Los refinamientos que el
solucionador demuestra se borran en tiempo de ejecución; los que no
puede descargar pasan a aserciones en tiempo de ejecución bajo
`application`.

Para refinamientos sobre entradas sin cota (por ejemplo, acotar
superiormente la longitud de un f-string formado a partir de un parámetro
`Text` arbitrario), la capacidad SMT depende de si el predicado encaja
en el fragmento decidible del solucionador elegido. Consulta
[verification/gradual-verification](/es/docs/verification/gradual-verification)
para ver la matriz de decisión completa.

## Añadir una prueba {#adding-a-test}

`verum new` ya creó `tests/main_test.vr` con dos pruebas iniciales
(`test_example`, `test_semantic_types`) —estas se ejecutan junto con las
que añadas ahora, así que no te sorprenda ver cuatro pruebas en lugar de
dos. Crea `tests/greet_test.vr`. Un archivo de pruebas no necesita `mount`
para el cog al que pertenece; `greet` está en el ámbito porque la prueba
forma parte del mismo cog:

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

Ejecuta las pruebas:

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` compila y ejecuta cada prueba como un binario nativo —el
`tier=aot` en la cabecera—, por lo que la primera ejecución paga una
compilación AOT por prueba. Aquí se omiten las duraciones porque están
dominadas por esa compilación y por tu máquina.

:::note{title="Por qué `let result: Text` en la segunda prueba"}

`greet` devuelve `Greeting`, un refinamiento de `Text`. Llamar a `.contains`
sobre ese valor pasa por el despacho de métodos AOT, que actualmente pierde
el tipo base y aborta —`verum test` se ejecuta en `tier=aot` de forma
predeterminada, por lo que la prueba fallaría allí mientras que pasaría
bajo el intérprete. Vincular mediante el tipo base lo evita. `.len()` y
`.is_empty()` sobre el mismo valor no se ven afectados, razón por la cual
la primera prueba no necesita anotación.

:::

`@test` marca una función como prueba. Las pruebas se ejecutan en paralelo
de forma predeterminada; consulta [tooling/cli](/es/docs/tooling/cli) para
ver opciones y filtrado de pruebas.

## Lo que acabas de hacer {#what-you-just-did}

Has hecho lo siguiente:

- Creado un proyecto con `verum new`.
- Llamado a la primitiva integrada del compilador `print` (que no
  requiere cláusula `using [...]`) y visto cómo las dependencias en
  tiempo de ejecución como `FileSystem`, `Logger` o un contexto `IO`
  personalizado se declaran explícitamente con `using [...]` cuando una
  función las necesita.
- Escrito una función verificada mediante tipos de refinamiento con una
  entrada acotada para que su invariante de retorno sea demostrable.
- Visto cómo `verum verify` rechaza un refinamiento insatisfacible con un
  error en tiempo de compilación.
- Escrito y ejecutado pruebas.

Esa es toda la forma del trabajo diario con Verum. Todo programa:

1. Mantiene concisas las primitivas integradas como `print` mientras
   declara explícitamente las dependencias externas en tiempo de ejecución
   mediante contextos `using [...]` (separados de las propiedades
   computacionales inferidas en tiempo de compilación como `IO` o `Pure`).
2. Adjunta invariantes a los tipos (refinamientos) y a las funciones
   (`requires` / `ensures`).
3. Deja que el compilador verifique lo que el comprobador estático pueda
   demostrar; SMT descarga el resto.
4. Recurre a aserciones en tiempo de ejecución solo donde aún no se han
   escrito demostraciones.

## Siguiente {#next}

- **[Modelo mental y piedra de Rosetta](/es/docs/getting-started/mental-model)** —
  mapa de sintaxis lado a lado desde Rust, TypeScript, Go y C++ más los
  cinco cambios de paradigma principales.
- **[Recorrido por el lenguaje](/es/docs/getting-started/tour)** — el resto
  del lenguaje en diez minutos.
- **[Estructura del proyecto](/es/docs/getting-started/project-structure)** —
  `verum.toml`, módulos, paquetes cog, disposición del espacio de trabajo.
- **[Tutorial de herramienta CLI tipada](/es/docs/tutorials/cli-tool)** —
  construye un programa pequeño y real desde cero (30 min).
- **[Principios de ingeniería](/es/docs/foundations/principles)** — los diez principios de
  ingeniería que dan forma a cada decisión en Verum.
