---
sidebar_position: 30
title: "core.cli — marco declarativo de CLI"
description: "Construya herramientas de línea de comandos al estilo Verum: protocolos de argumentos tipados (FromArg / ValueEnum), constructor fluido AppBuilder.new, analizador basado en combinadores, diagnósticos «quizás quiso decir», códigos de salida alineados con sysexits y sintaxis declarativa @command."
status: regression-only
slug: "/es/docs/stdlib/cli"
locale: "es"
canonicalId: "stdlib/cli"
canonicalSha256: "d8f296fb2ace661d"
---

# `core.cli` — marco declarativo de CLI {#core-cli-declarative-cli-framework}

`core.cli` es el conjunto de herramientas de primera clase de Verum para construir herramientas
de línea de comandos. Trata la CLI como una superficie tipada — cada bandera, argumento
y subcomando es una especificación declarativa que el entorno de ejecución resuelve en un
valor analizado con diagnósticos estructurados — y deja el análisis ad hoc estilo Rust con
`args.next()` en el rincón de las pruebas del compilador, donde pertenece.

> **Punto de entrada en una línea.** `mount core.cli.*;` importa todo
> lo que necesita un script: tipos, constructor, entorno de ejecución, modelo de errores y
> renderizador de ayuda. Sin un segundo cog ni malabarismos con macros procedurales.

## 1. El modelo mental {#1-the-mental-model}

Un programa CLI es un árbol de comandos. Cada comando contiene:

- **Banderas** — opciones largas (`--verbose`) y/o cortas (`-v`)
  que pueden tomar valores (`--output FILE`).
- **Argumentos posicionales** — obligatorios u opcionales, con una
  **aridad** opcional (único, repetido, todo lo restante).
- **Subcomandos** — comandos hijos en los que el analizador desciende recursivamente.
- **Un manejador** — una función de Verum que recibe el registro de
  argumentos analizados y un contexto, y devuelve un `ExitCode`.

Todo lo demás (texto de ayuda, completado automático, páginas de manual, descripción
en esquema JSON, modo de ejecución en seco) se deriva de esta especificación por el
entorno de ejecución.

### Leer argumentos en `main` {#read-arguments-in-main}

En el intérprete y en los ejecutables nativos de macOS, `fn main()` puede leer
`core.base.env.args()`. Su primer elemento es el nombre del programa.

En ambos entornos, `fn main(args: List<Text>) -> Int` recibe una lista propia de
argumentos de usuario en orden. El primer argumento de usuario es `args[0]`. Si no se
pasan argumentos, se obtiene una lista vacía. Una cadena vacía sigue contando como un
argumento. El entero devuelto establece el código de salida.

Un ejecutable nativo de macOS rechaza UTF-8 no válido antes de invocar este punto de
entrada. Las compilaciones nativas de Windows rechazan esta firma porque el código de
inicio no puede suministrar la lista de argumentos. Utilice `fn main()` para ese destino.

### Verificar un árbol de comandos {#verify-a-command-tree}

`core.cli.verify.verify(&command)` comprueba la raíz y cada subcomando en
orden de declaración. `VerificationReport.is_clean()` informa si encontró algún
error. `to_text()` incluye la ruta completa del comando, como
`error [tool > stage]: group 'one' references unknown flag '--missing'`.

`core.cli.smt_verify.verify_smt(&command, &properties)` recorre el mismo
árbol. `Property.RequiredReachable` comprueba si cada bandera obligatoria puede
participar en una invocación válida.

El diagnóstico para una bandera larga duplicada incluye la ruta del comando y el
nombre de la bandera repetida. En macOS, la ejecución nativa de un cliente de verificación
anidado puede detenerse antes de devolver un informe.

### Consultar una restricción booleana {#query-a-boolean-constraint}

Una `BoolFormula` posee sus operandos. Use `iff` para equivalencia y
`imply_` para implicación. El evaluador toma prestada una fórmula, por lo que puede
formular varias preguntas sobre el mismo árbol. Bajo una asignación parcial,
`evaluate` devuelve `EvalResult.Unknown` cuando cualquiera de los lados de una
equivalencia permanece indeterminado.

```verum
mount core.cli.sat.{iff, var, not_, is_sat, is_unsat, is_valid};

let same = iff(var("p"), var("p"));
let opposite = iff(var("p"), not_(var("p")));
assert(is_valid(&same));
assert(is_sat(&same));
assert(is_unsat(&opposite));
```

`find_model(&formula)` devuelve una asignación que satisface la fórmula cuando existe alguna.
`is_valid(&formula)` busca un contraejemplo y devuelve verdadero
cuando toda asignación satisface la restricción.

## 2. API declarativa — derive `@command` (Fase 1) {#2-declarative-api-command-derive-phase-1}

:::caution{title="Sintaxis declarativa"}
El compilador no genera un analizador de comandos a partir de `@command`.
El siguiente ejemplo ilustra la sintaxis. Un manejador que reciba un registro
`Args` personalizado no puede servir como punto de entrada del programa.

La declaración en `core/cli/derive_example.vr` usa `=` para los argumentos de
atributo y un manejador nombrado que recibe `&HandlerContext`.
:::

```verum
mount core.cli.*;

@command(
    name: "wave",
    about: "Greet a value, the Verum way.",
    version: "0.1.0",
)
type Args is {
    /// A quién saludar.
    @arg(positional, required) name: Text,

    /// Repetir el saludo N veces.
    @flag(short: 'n', long: "count", default: 1)
    count: Int { self > 0 },

    /// Suprimir el salto de línea final.
    @flag(long: "no-newline")
    no_newline: Bool,
};

fn main(args: Args) -> ExitCode {
    for _ in 0 .. args.count {
        if args.no_newline {
            print(&f"hello, {args.name}");
        } else {
            print(&f"hello, {args.name}\n");
        }
    }
    ExitCode.Ok
}
```

El atributo `@command` ilustra la superficie declarativa planificada, que
corresponde a una cadena `AppBuilder` productora de `CommandSpec` y `App` para
`core.cli.runtime`.

## 3. API de constructor — `AppBuilder.new` {#3-builder-api-app-new-phase-0}

Cuando necesite control total — generación programática de especificaciones, registro
dinámico de subcomandos, lógica de completado personalizada — construya el árbol
de comandos directamente con `AppBuilder`:

El constructor es `AppBuilder`, y toma juntos el nombre Y la descripción de una
línea: no existe un paso `.about(…)`. El carácter de valor o interruptor de una
bandera se elige mediante su CONSTRUCTOR (`FlagSpec.value` frente a
`FlagSpec.switch`), no mediante un constructor `.takes_value()`, y cada constructor
de especificación recibe su texto de ayuda como segundo argumento.

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.{ArgSpec, FlagSpec, CommandSpec};
mount core.cli.runtime.{App};

let spec: CommandSpec = AppBuilder.new("wave", "Greet a value, the Verum way.")
    .version("0.1.0")
    .arg(ArgSpec.required("name", "Who to greet."))
    .flag(FlagBuilder.value("count", "Repeat the greeting N times.")
        .short('n')
        .default("1")
        .build())
    .flag(FlagSpec.switch("no-newline", "Suppress trailing newline."))
    .build();

let app = App.from_spec(spec);
```

`AppBuilder.build()` devuelve un **`CommandSpec`** — la descripción del
comando — y `App.from_spec` lo convierte en la `App` ejecutable.
`App` no es genérica: es `{ spec, registry, style }`, y los manejadores
se adjuntan con `.register(name, handler)`.

Los constructores por argumento son `ArgBuilder` y `FlagBuilder`; cada uno termina
en `.build()` y produce la especificación correspondiente. Use los constructores de
`ArgSpec` / `FlagSpec` directamente cuando no necesite pasos adicionales:

    ArgSpec.required(name, help)   ArgSpec.optional(name, help)
    ArgSpec.variadic(name, help)
    FlagSpec.switch(long, help)    FlagSpec.value(long, help)

Una `App` puede invocarse de varias maneras:

```verum
// Estándar: analiza argv desde `env`, despacha y finaliza el proceso.
// `run_or_exit` devuelve `!` — no retorna. Internamente lee
// `env.args()`, llama a `try_run` y pasa `code.code()` a
// `env.exit`.
app.run_or_exit();

// Modo de prueba: analiza un vector argv fabricado y devuelve el código de salida
// en lugar de finalizar. Se usa en `@test` y entornos de pruebas golden.
let outcome: Result<ExitCode, ParseError> =
    app.try_run(List.from(["wave", "Maxim", "-n", "3"]));

// Exportación a esquema JSON: una especificación se serializa a un esquema estable para
// editores / intérpretes de órdenes / motores de completado. Es una función libre sobre
// la ESPECIFICACIÓN, no un método en la app —
// `core.cli.json_schema.{render, render_compact}`.
let schema = json_schema.render(&spec);
```

Una bandera larga que acepta valor admite tanto `--mode value` como `--mode=value`.
Solo el primer signo igual separa el nombre del valor. Por ejemplo,
`--mode=λ=x` suministra `λ=x`, y `--mode=` suministra un valor vacío.
El analizador de comandos y el combinador de banderas usan la misma regla.

Un combinador de análisis lee un fragmento compartido de tokens argv. Llame a
`parser.parse(tokens, at)` con posición 0 para la lista pasada a
`main(args: List<Text>)` o posición 1 para omitir el nombre del programa en
`env.args()`. El resultado es un
`core.cli.parser.ParseStep<A>` con tres variantes.

| Resultado | Significado |
| --- | --- |
| `Matched { value, next }` | El analizador produjo un valor. Continúe en `next`, que puede ser igual a la longitud del fragmento. Un valor puede tomarse prestado de la entrada. |
| `Mismatch(error)` | El analizador rechazó la entrada en la posición inicial. Otro analizador puede intentar esa posición. |
| `Failed(error)` | El analizador informa un error definitivo, como una bandera larga coincidente a la que le falta su valor. |

Por ejemplo, `many<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
recoge valores consecutivos de `--mode` y se detiene en el primer token
distinto. Cada repetición exitosa debe avanzar dentro del fragmento. Una
posición no válida o una coincidencia que no avanza produce `Failed`.

Use `optional<Text, FlagParser>(flag(FlagSpec.value("mode", "Mode")))`
para leer como máximo una ocurrencia. Cuando la bandera está ausente, el resultado
contiene `Maybe.None` y la posición original. Una bandera presente a la que le
falta su valor informa su error a través de ambos combinadores.

## 4. El modelo de errores {#4-the-error-model}

`App.try_run` devuelve un `ParseError` cuando falla el análisis de argumentos. Use
`message()` para tomar prestado su resumen y `diagnostics()` para tomar prestado el
fragmento ordenado de pistas. Cada pista puede renderizarse con `to_text()`. El tipo de
error determina el estado de salida mediante `exit_code()`. Por ejemplo, una
bandera desconocida se asigna a `ExitCode.Usage`, cuyo código numérico es 2.

```verum
mount core.cli.error.{ExitCode, ParseDiagnostic, ParseError, ParseErrorKind};

fn main() {
    let error = ParseError.bare(ParseErrorKind.UnknownFlag, "unknown --colour")
        .with_diagnostic(ParseDiagnostic.Note("try --color"));

    print(error.message());
    for hint in error.diagnostics() {
        print(hint.to_text());
    }
    assert(error.exit_code() is ExitCode.Usage);
}
```

## 5. Módulos en capas {#5-layered-modules}

Cuando desee importar solo lo que necesita, el marco expone
cada componente como un submódulo de `core.cli`:

| Módulo | Propósito |
|---|---|
| `core.cli.spec`         | `CommandSpec`, `ArgSpec`, `FlagSpec`, `ArgGroup`, `Arity` |
| `core.cli.types`        | protocolos `FromArg`, `ValueEnum`, `ArgKind` |
| `core.cli.error`        | `ParseError`, `ParseDiagnostic`, `ExitCode` |
| `core.cli.parser`       | analizador de argv basado en combinadores (`Parser<A>`, `parse_argv`) |
| `core.cli.help`         | renderizador de ayuda adaptativo (usa `core.term.style`) |
| `core.cli.builder`      | cadena fluida `AppBuilder.new(…)` |
| `core.cli.runtime`      | entorno de ejecución `App` + despachador `HandlerContext` |
| `core.cli.derive`       | soporte de metadatos derive `@command` |
| `core.cli.completion`   | generación de scripts de completado de shell (bash, zsh, fish, powershell) |
| `core.cli.manpage`      | renderizador en formato `man(1)` |
| `core.cli.config`       | resolución de archivos de configuración estilo XDG |
| `core.cli.frontmatter`  | analizador de bloques de metadatos `//! ---` (subconjunto TOML) para CLIs de biblioteca |
| `core.cli.permissions`  | comprobaciones de comando `Permission` / `PermissionPolicy` de grano grueso |
| `core.cli.repl`         | anfitrión de REPL interactivo |
| `core.cli.plugin`       | modelo explícito `PluginManifest` / `PluginRegistry` |
| `core.cli.json_schema`  | exportación a esquema JSON de cualquier especificación `CommandSpec` |
| `core.cli.refinement`   | validadores de argumentos con tipos de refinamiento (`Int { self > 0 }`, etc.) |
| `core.cli.testing`      | utilidades de análisis, fuzzing e instantáneas para `@test` |

## 6. Disciplina de códigos de salida {#6-exit-code-discipline}

Las CLI de Verum siguen la familia `sysexits.h` de BSD. `ExitCode` contiene
el catálogo canónico:

| Variante | Código | Cuándo |
|---|---:|---|
| `Ok` | 0 | éxito |
| `GenericError` | 1 | error genérico |
| `Usage` | 2 | argv incorrecto / error de análisis |
| `DataErr` | 65 | datos de entrada no válidos |
| `NoInput` | 66 | archivo de entrada ilegible |
| `NoUser` | 67 | destinatario desconocido |
| `NoHost` | 68 | anfitrión desconocido |
| `Unavailable` | 69 | servicio no disponible |
| `Software` | 70 | error interno de software |
| `OsErr` | 71 | error a nivel de sistema operativo |
| `CantCreate` | 73 | no se puede crear la salida |
| `IoErr` | 74 | fallo genérico de E/S |
| `TempFail` | 75 | fallo temporal (inténtelo de nuevo) |
| `NoPerm` | 77 | permiso denegado |
| `ConfigErr` | 78 | error de configuración |
| `SigInt` | 130 | interrumpido (Ctrl-C) |
| `SigTerm` | 143 | terminado |
| `Custom(Int)` | *n* | cualquier código que el catálogo anterior no nombre |

`ExitCode` convierte en una sola dirección: `code(&self) -> Int` devuelve
el número POSIX (`Ok` → 0, `Usage` → 2, `DataErr` → 65, …). No existe
`from_raw`; para salir con un número que la enumeración no nombre, llame a
`env.exit(n)` directamente.

## 7. Integración de permisos {#7-permissions-integration}

`core.cli.permissions` define capacidades `Permission` de grano grueso
(`FilesystemRead`, `FilesystemWrite`, `NetworkOutbound`, `NetworkInbound`,
`ProcessSpawn`, `EnvRead`, `EnvWrite`, `RawSyscall(Text)`, `NoPerm`), un
contenedor `PermissionPolicy` (`unrestricted()`, `empty()`, `grant(...)`,
`allows(...)`) y `check_command(&spec, &required, &policy)`:

```verum
mount core.cli.permissions.{Permission, PermissionPolicy, check_command};
mount core.cli.spec.CommandSpec;

let cmd = CommandSpec.new("fetch", "Fetch remote data");
let policy = PermissionPolicy.empty().grant(Permission.NetworkOutbound);
assert(check_command(&cmd, &List.from([Permission.NetworkOutbound]), &policy).is_ok());
assert(check_command(&cmd, &List.from([Permission.FilesystemWrite]), &policy).is_err());
```

`check_command` devuelve `Result.Err(ParseError)` indicando el primer permiso
faltante; las aplicaciones que asignan las denegaciones directamente a un código
de salida utilizan `ExitCode.NoPerm` (`77`). Para el aislamiento de scripts
aplicado por la CLI mediante `--allow=<scope>[=<targets>]` y `--deny-all`,
véase [Permisos del modo script](../getting-started/script-mode.md).

## 8. Pruebas {#8-testing}

`core.cli.testing` ofrece utilidades en proceso para análisis de argv, fuzzing
y comprobación de instantáneas (`try_parse`, `argv_of`, `fuzz_one`,
`snapshot_help`, `snapshot_text`, `SimResult`):

```verum
mount core.cli.builder.{AppBuilder, FlagBuilder};
mount core.cli.spec.ArgSpec;
mount core.cli.testing.{try_parse, argv_of, fuzz_one};

@test
fn parses_count_flag() {
    let spec = AppBuilder.new("wave", "Greet")
        .arg(ArgSpec.required("name", "Who to greet"))
        .flag(FlagBuilder.value("count", "Repeat count").short('n').default("1").build())
        .build();
    let argv = argv_of(List.from(["Maxim", "--count", "3"]));
    assert(try_parse(&spec, argv.clone()).is_ok());
    let sim = fuzz_one(&spec, argv);
    assert(sim.ok());
}
```

Use `snapshot_help(&spec, &expected)` o
`snapshot_text(&actual, &expected, &label)` para comparar la salida renderizada
de ayuda, completado o página de manual con una cadena esperada.

## 9. Descubrimiento de plugins {#9-plugin-discovery}

La biblioteca estándar proporciona un registro explícito de plugins para aplicaciones
que ensamblan su propia superficie de comandos.

`core.cli.plugin` modela los plugins en lugar de buscarlos:
`PluginManifest.new(name, version)`, y un `PluginRegistry` en el cual puede
ejecutar `install`, consultar `count` y llamar a `attach_to` sobre un `CommandSpec`.
Enumerar lo que se encuentra realmente en `PATH` no forma parte de ello — no existe
`discover()`, y el registro lo puebla el invocador.

## 10. Véase también {#10-see-also}

- [Modo script](../getting-started/script-mode.md) — el modo de archivo único
  compatible con shebang de Verum que usa `core.cli` por debajo.
- [`core.term`](./term.md) — estilo de terminal, la base para el
  renderizado de `core.cli.help`.
- [Recetario: construir una herramienta CLI](../cookbook/cli-tool.md) — un
  ejemplo completo paso a paso.
