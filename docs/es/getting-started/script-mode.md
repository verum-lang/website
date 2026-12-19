---
sidebar_position: 5
title: Modo script
description: "Scripts en Verum de un solo archivo mediante un shebang, con sentencias de nivel superior, propagación de códigos de salida y ejecución mediante intérprete o código nativo."
locale: "es"
canonicalId: "getting-started/script-mode"
canonicalSha256: "1f23e3bcf6dbfbe5"
slug: "/es/docs/getting-started/script-mode"
---

# Modo script {#script-mode}

Los scripts en Verum son archivos `.vr` únicos con sentencias de nivel
superior. Utilizan el sistema de tipos, el modelo de memoria y la biblioteca
estándar del lenguaje sin un `verum.toml` ni un `fn main()` explícito.

Esta página es la fuente de verdad sobre lo que hace el modo script, cómo
escribir hoy un script en Verum y el contrato preciso que hacen cumplir el
analizador sintáctico, la CLI y el tiempo de ejecución.

---

## Forma del código fuente y backend de ejecución {#two-execution-roles-three-invocation-modes}

Verum traza una línea estricta entre dos **roles** que puede desempeñar un
archivo fuente `.vr`. El rol viene determinado por el contenido del archivo:

- Una **aplicación Verum** declara `fn main()`. Puede ejecutarse mediante el
  intérprete o compilarse a un binario nativo mediante AOT — ambas rutas
  usan la misma entrada `main`. Sin shebang.

- Un **script Verum** comienza con un shebang `#!` en el byte 0 y **no tiene
  `fn main()`** — las sentencias de nivel superior son el programa. Un `fn main`
  escrito dentro de un script es una función normal, no el punto de entrada.
  El envoltorio sintetizado alrededor de las sentencias de nivel superior es
  siempre la entrada.

La forma del código fuente selecciona el punto de entrada. El backend de
ejecución selecciona si esa entrada se ejecuta en el intérprete o en un binario
nativo:

| Backend | Forma del código fuente | Invocación | Señal requerida en el código |
|---|---|---|---|
| **Intérprete** | Aplicación | `verum run file.vr [-- args…]` | `fn main()` (síncrona o asíncrona) |
| **AOT** | Aplicación | `verum run --aot file.vr` | `fn main()` |
| **Intérprete** | Script | `verum file.vr [args…]` *o* `./file.vr` | shebang `#!` en el byte 0 |
| **Intérprete** | Script | `verum run --interp file.vr [-- args…]` | shebang `#!` en el byte 0 |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | shebang `#!` en el byte 0 |

La línea shebang es **la** señal que distingue un script de un archivo fuente
de biblioteca o binario. Un archivo `.vr` sin shebang debe invocarse mediante
`verum run`; intentar la forma abreviada directa sobre él muestra un aviso
preciso:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

El aviso se dispara antes de cualquier despacho de subcomandos, de modo que una
invocación mal escrita recibe una corrección de una línea en lugar de un error
confuso de «subcomando desconocido».

---

## Tu primer script {#your-first-script}

Guarda esto como `hello.vr` y hazlo ejecutable:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # mediante exec de shebang del SO
verum hello.vr        # invocación directa
verum run hello.vr    # forma explícita, también funciona
```

Las tres formas producen una salida idéntica. Tanto el exec de shebang a nivel
de kernel en Unix como el atajo directo `verum hello.vr` terminan en la misma
entrada de script dentro del compilador.

### Qué ocurre entre bastidores {#what-happens-behind-the-scenes}

Cuando el código fuente empieza con `#!` (tolerante con BOM — se aceptan
editores que anteponen un BOM UTF-8), el compilador acepta sentencias de nivel
superior junto con las declaraciones habituales y las envuelve en una función de
entrada implícita. Todas las fases posteriores — comprobación de tipos,
verificación de refinamientos, análisis de memoria, generación de código —
tratan el script de manera idéntica a un programa normal con `fn main()`. El
modo script es una única señal al comienzo del archivo; todo lo que sigue pasa
por el mismo compilador que construye tus binarios.

---

## Sentencias de nivel superior {#top-level-statements}

Dentro del modo script se aceptan sentencias que serían errores de análisis
sintáctico a nivel de módulo en una biblioteca. El conjunto completo:

```verum
#!/usr/bin/env verum

// 1. Vinculaciones let — variables locales al estilo Python con ámbito en el envoltorio.
let greeting = "hello";
let target = "world";

// 2. Sentencias de expresión — llamar a cualquier función, imprimir, etc.
print(f"{greeting}, {target}!");

// 3. defer / errdefer — limpieza RAII al finalizar el script.
defer print("(cleanup ran)");

// 4. Mezcladas con declaraciones de nivel superior — declaradas aquí, llamadas abajo.
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

El orden del código fuente se conserva literalmente: los elementos aparecen antes
del envoltorio en el AST, pero el cuerpo del envoltorio contiene las sentencias
en el orden exacto en que las escribiste, de modo que un `let x = …` hace
referencia al `fn` declarado arriba sin ninguna ceremonia adicional.

Un archivo `.vr` que no es un script (sin shebang) **no** acepta estas formas
de nivel superior — `let user = "x"` se analizaría como la forma abreviada de
constante en modo biblioteca, y `print(user); defer cleanup()` fallaría porque
no son declaraciones. El requisito estricto del shebang mantiene ambas gramáticas
sin ambigüedades, de modo que un mismo archivo nunca cambie silenciosamente de
modo.

---

## Códigos de salida {#exit-codes}

La ventaja singular de que el modo script se encuentre con el sistema de tipos
de Verum es que **el valor de un script es su código de salida**. Tres reglas
cubren todos los casos:

### Regla 1 — la expresión final pasa a ser el código de salida {#rule-1-tail-expression-becomes-the-exit-code}

Si la última sentencia de nivel superior es una expresión *sin* punto y coma
final, el analizador la eleva a la posición final del envoltorio y devuelve su
valor. Un valor `Int` es el estado de salida del proceso:

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

Es la semántica estándar de bloque como expresión de Verum — la misma regla que
hace que `fn f() -> Int { print("x"); 7 }` devuelva 7 — aplicada al envoltorio
implícito del script. Sin sintaxis nueva, sin malabarismos con `return`, sin
heurísticas especiales para el «último valor».

### Regla 2 — `Bool` sigue la convención de Unix {#rule-2-bool-follows-unix-convention}

Un valor final `Bool` se asigna según la convención de códigos de salida de
Unix: `true` → 0 (éxito), `false` → 1 (fallo):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // sale con 0 si check_thing() devolvió true, 1 en caso contrario
```

### Regla 3 — cualquier otro valor es éxito {#rule-3-anything-else-is-success}

`Unit` (`()`), `Nil`, `Float`, `Text`, objetos, punteros — ninguno tiene
semántica de código de salida. El script sale con 0 salvo que algo entre en
pánico o devuelva un `Int` distinto de cero / `false`. Así que un script que
solo imprime cosas termina con éxito:

```verum
#!/usr/bin/env verum
print("done");        // salida 0
```

### Paridad entre niveles con `fn main()` {#tier-parity-with-fn-main}

La misma propagación entra en acción cuando un `fn main() -> Int` explícito se
ejecuta bajo el intérprete — su valor de retorno pasa a ser el código de salida,
coincidiendo con lo que produce la compilación AOT (donde el tiempo de ejecución
en C toma el valor de retorno de `main` como argumento de `_exit`). Por ejemplo:

```verum
fn main() -> Int {
    print("checking…");
    if check_failed() { return 2; }
    return 0;
}
```

```bash
$ verum run main.vr; echo "exit=$?"
checking…
exit=2
```

Las rutas de intérprete y AOT producen códigos de salida idénticos — una
divergencia entre el Nivel 0 y el Nivel 1 es una violación estricta del contrato.

---

## Argumentos {#arguments}

Un script lee los argumentos de línea de comandos mediante la biblioteca
estándar — `core.base.env.args()` los devuelve como un `List<Text>` con el
nombre del programa en el índice 0:

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print("hello, ");
    print(args[1]);
    0
}
```

```bash
$ ./greet.vr Alice
hello, Alice!
$ ./greet.vr; echo "exit=$?"
usage: greet.vr <name>
exit=2
```

Un script no debe declarar `fn main`. Si te ves recurriendo a `fn main`, tu
archivo no es un script — es una aplicación; elimina el shebang y ejecútalo
mediante `verum run file.vr`.

---

## Por qué scripts en un lenguaje verificado {#why-scripts-in-a-verified-language}

La mayoría de los lenguajes «de scripting» son dinámicos por una razón:
priorizan la velocidad de iteración sobre la corrección. La apuesta de Verum es
que ambas cosas no están realmente en tensión si el sistema de tipos se infiere
lo suficiente, la latencia de arranque en frío es suficientemente baja y el
compilador es lo bastante incremental.

En concreto, un script en Verum obtiene:

- **Tipos de refinamiento.** `let port: Int{1024..=65535} = …` se comprueba al
  cargar el script. Un literal incorrecto falla antes de que el proceso realice
  cualquier operación de E/S.
- **Seguridad de memoria.** CBGR de tres niveles (referencias generacionales
  basadas en capacidades que rompen ciclos). El `&T` predeterminado cuesta
  **1.2–1.7 ns** por desreferencia; `&checked T` está demostrado seguro en
  tiempo de compilación y tiene coste cero. Un script que reemplaza código de
  shell obtiene la misma garantía `O(1)` sin fugas que un servicio de larga
  duración.
- **Propiedades computacionales.** El tipo de retorno de la función ya indica
  si puede fallar, asignar memoria o realizar E/S. Un script que cruza una
  frontera de propiedades inesperada falla en tiempo de compilación, no a los
  tres minutos de un despliegue.
- **La biblioteca estándar completa.** Clientes HTTP, SQLite, JSON, guarderías
  de concurrencia — las primitivas que hacen que merezca la pena distribuir un
  binario también son las que hacen que merezca la pena conservar un script de
  30 líneas.
- **El mismo solucionador SMT.** Añade `@verify(formal)` a una función dentro
  de un script y el mismo enrutamiento SMT que audita una biblioteca de
  protocolos comprueba los contratos del script.

El coste del modo script para los usuarios que no lo usan es **cero**. Un
archivo `.vr` sin shebang se compila exactamente igual que antes de que
existiera el modo script, y una fuente en modo script que solo contenga
declaraciones no genera ningún envoltorio.

---

## Aislamiento de scripts con permisos {#sandboxing-scripts-with-permissions}

La CLI acepta concesiones explícitas de permisos y las aplica en las puertas
de permisos nativas y de tiempo de ejecución compatibles. Este es un mecanismo
de aplicación parcial, no un aislamiento completo para código no confiable.
Una fuente sin declaraciones de permisos ni banderas del ejecutor conserva el
modo heredado sin restricciones. `permissions = []`, `default-permissions = []`
o `--deny-all` explícitos instalan una política sin concesiones; una política
vacía nunca selecciona la ejecución sin restricciones.

### Declaración de concesiones {#declaring-grants}

Los permisos viven en el frontmatter del script, el bloque de metadatos en
línea delimitado por líneas `// /// script`. El frontmatter se sitúa
inmediatamente después del shebang:

```verum
// /// script
// permissions = []
// ///
fn main() -> Int { 42 }
```

Cada concesión tiene un **tipo** (*kind*) y un **objetivo** (*target*)
opcional:

| Tipo         | Significado                                     | Admite objetivo          |
|--------------|-------------------------------------------------|--------------------------|
| `fs:read`    | Leer archivos                                   | Sí (`fs:read=./data`)    |
| `fs:write`   | Escribir/crear/desenlazar archivos              | Sí                       |
| `net`        | Tráfico saliente TCP/UDP/HTTP y escucha         | Sí (`net=host:port`)     |
| `run`        | Lanzar subprocesos, enviar señales, salir != 0  | Sí (ruta del programa)   |
| `ffi`        | FFI sin procesar / ensamblador en línea         | Sí (nombre del símbolo)  |
| `time`       | Lecturas de reloj de pared / reloj monotónico   | No                       |
| `random`     | Inicialización de CSPRNG del host               | No                       |
| `env`        | Leer/escribir el entorno del proceso            | No                       |

Un tipo sin objetivo concede el **comodín** para ese ámbito:
`permissions = ["net"]` permite cualquier combinación de host:puerto, mientras
que `permissions = ["net=internal.svc:5432"]` declara el objetivo listado. La
aplicación real del objetivo depende de que la puerta porte esa identidad de
objetivo; consulta las limitaciones más abajo. Múltiples objetivos en una
misma declaración se combinan de forma aditiva (`["net=a:80", "net=b:80"]`
permite ambos).

### Sobrescrituras desde la CLI {#cli-overrides}

También puedes seleccionar permisos desde la línea de comandos:

```bash
$ verum run --allow=fs:read=./logs script.vr  # añadir una concesión del sistema de archivos
$ verum run --deny-all script.vr            # denegar toda concesión
$ verum run --allow-all script.vr           # conceder todos los ámbitos
$ verum script.vr                          # usar la política del frontmatter
```

Las banderas de la CLI **aumentan** las concesiones del frontmatter: un
frontmatter que declara `["net"]` junto con `--allow=fs:read=./tmp` termina con
ambas. `--deny-all` es el conjunto vacío; `--allow-all` es el conjunto
universal. Estas dos banderas son mutuamente excluyentes y anulan las
concesiones individuales de `--allow`. Cualquiera de las dos banderas instala
una política de permisos incluso si el código fuente no tiene frontmatter,
incluidos los archivos `.vr` ordinarios.

Usa `verum run` para las opciones del ejecutor. La invocación directa
`verum script.vr ...` reenvía los argumentos posteriores al archivo hacia el
script, incluidos los argumentos que parecen banderas de permisos.

El modo de permisos y las concesiones del ejecutor contribuyen a las
identidades de caché tanto de VBC como de AOT junto con el código fuente, el
compilador y otras banderas de ejecución. Una solicitud restringida no puede
reutilizar un binario en caché generado bajo ejecución sin restricciones.

### Aplicación: la misma puerta en ambos niveles {#enforcement-same-gate-both-tiers}

Ambos constructores de políticas usan las mismas concesiones resueltas de la CLI
y el mismo mapeo de ámbitos. Esto alinea las decisiones en las puertas
coincidentes; no establece que toda operación en ambos niveles de ejecución
alcance una puerta. El mecanismo es:

* **Intérprete (Nivel 0).** Un `PermissionRouter` en tiempo de ejecución vive
  dentro del bucle de despacho. Cada llamada FFI protegida (`open`, `connect`,
  `socket`, `_exit`, `mmap`, …) y cada puerta de llamada al sistema sin procesar
  comprueba el enrutador. Una llamada denegada entra en pánico con
  `permission denied: <scope>(<target>)` y termina con código 143 (al estilo
  SIGTERM, distinto del código de salida 1 de un pánico lógico).

* **AOT (Nivel 1).** La CLI entrega la política resuelta al generador de nivel
  bajo de LLVM, que **incorpora las concesiones en el binario generado en
  tiempo de compilación**. Cada código de operación `PermissionAssert` en el
  bytecode se reduce a una de cuatro formas — elegida por sitio de llamada en
  tiempo de compilación, no en tiempo de ejecución:

  | Estado de la política para este ámbito    | IR emitido                                       |
  |-------------------------------------------|--------------------------------------------------|
  | Permitido incondicionalmente (comodín / siempre permitido) | **Sin código** (la aserción se elide por completo; LLVM ve sobrecarga cero) |
  | Totalmente denegado (sin concesiones de ningún tipo) | Incondicional `puts("permission denied …") + _exit(143) + unreachable` (LLVM elimina el cuerpo intrínseco protegido mediante DCE) |
  | Objetivos específicos listados            | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }` (LLVM compila el switch a secuencias compactas de salto por igualdad) |
  | Sin política de modo script instalada (ruta de aplicación confiable) | **Sin código** (toda puerta se elide; coincide con el valor predeterminado permitir-todo del intérprete) |

  La rama de denegación se emite en cada sitio de aserción de permisos, lo que
  permite a LLVM fusionar ramas equivalentes. Esto no proporciona aislamiento
  del sistema operativo ni protege operaciones que no tengan aserción de
  permisos.

* **Sellado en tiempo de compilación.** La clave de caché AOT incluye el modo
  de permisos y las concesiones, de modo que un binario almacenado en caché
  para una política nunca se reutiliza para otra. El `.bin` compilado de un
  script siempre refleja la política activa cuando se compiló.

### Límites de aplicación {#enforcement-limits}

La CLI actualmente asigna las concesiones de lectura y escritura del sistema de
archivos a un único ámbito de tiempo de ejecución. Algunas fronteras FFI llevan
un objetivo de marcador de posición en lugar de una ruta o un host, por lo que
las concesiones de objetivo de grano fino no son aplicables de manera uniforme.
Los símbolos FFI no clasificados omiten la tabla de fronteras actual. La
memoria y la criptografía siguen permitidas independientemente de las
concesiones declaradas.

`Engine` embebido, `Session` compilada y la ejecución anidada de `World` también
tienen rutas de herencia de capacidades diferentes. No trates una política de
CLI ni `Engine.sandboxed()` como un confinamiento completo de código de
terceros. Las fronteras de implementación relevantes son
[`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs),
[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)
y [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs).

### Contrato de formato binario {#wire-format-contract}

El intérprete y el generador AOT acuerdan una asignación estable de **etiqueta
de ámbito** para el código de operación `PermissionAssert` codificado en el
flujo binario (un solo byte, inmediato después del código de operación):

| Byte | Ámbito        |
|------|---------------|
| 0    | Syscall       |
| 1    | FileSystem    |
| 2    | Network       |
| 3    | Process       |
| 4    | Memory        |
| 5    | Cryptography  |
| 6    | Time          |

Los bytes desconocidos colapsan a **Syscall** — el ámbito más restringido — de
modo que un sitio de llamada malformado o etiquetado en el futuro falla hacia
una restricción más fuerte, nunca más débil.

### Diagnósticos {#diagnostics}

Una llamada denegada muestra un error tipado. El intérprete imprime:

```text
permission denied: Network(0xDEADBEEF)
```

El binario AOT, si se compila con el prólogo de pánico estándar, imprime:

```text
permission denied: script lacks `network` grant for this operation
```

y sale con código 143. Las herramientas (ejecutores de pruebas, paneles de
guardia) pueden distinguir las violaciones de capacidades de los pánicos
lógicos mediante el código de salida: 143 = capacidad, 1 = lógica.

---

## El contrato {#the-contract}

Los invariantes en los que puedes confiar:

1. **El shebang `#!` en el byte 0 es la única señal de script.**
   No la extensión `.vr`, ni una convención de disposición de directorios.
   O bien los dos primeros bytes son `#!` (o el BOM `EF BB BF` seguido de
   `#!`), o el archivo es un código fuente normal de biblioteca o binario.

2. **Los roles no se solapan.** Una aplicación tiene `fn main()` y ningún
   shebang; un script tiene un shebang y ningún `fn main()`. Un `fn main`
   declarado dentro de una fuente marcada como script es una función normal —
   no es la entrada del programa. Para ascender un script a aplicación, elimina
   el shebang y añade `fn main()`; para degradar una aplicación a script, haz
   lo inverso.

3. **Las fuentes de biblioteca pura no se ven afectadas.** Un archivo `.vr` sin
   shebang y sin sentencias de nivel superior se compila exactamente como
   siempre, sin envoltorio adicional ni coste en tiempo de ejecución.

4. **La ausencia de punto de entrada es un error.** Un archivo `.vr` sin
   shebang Y sin `fn main()` produce un diagnóstico claro «No entry point
   found» que enumera ambas rutas de recuperación (añadir un shebang o definir
   `fn main()`).

5. **Los códigos de salida del intérprete y AOT coinciden.** Ya sea que
   ejecutes el script mediante el intérprete o lo compiles anticipadamente
   (`verum run --aot script.vr`), el código de salida del proceso es el mismo:
   el valor de retorno del `Int` final o de `fn main` llega al SO de forma
   idéntica a través de ambos niveles.
