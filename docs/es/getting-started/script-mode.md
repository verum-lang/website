---
sidebar_position: 5
title: Modo script
description: "Scripts de Verum en un solo archivo mediante shebang, con sentencias de nivel superior, propagación de códigos de salida y ejecución en intérprete o nativa."
locale: "es"
canonicalId: "getting-started/script-mode"
canonicalSha256: "bd7ef26b67c5fdb9"
slug: "/es/docs/getting-started/script-mode"
---

# Modo script {#script-mode}

Los scripts de Verum son archivos `.vr` individuales con sentencias de nivel superior.
Utilizan el sistema de tipos, el modelo de memoria y la biblioteca estándar del lenguaje
sin necesidad de un `verum.toml` ni de una función `fn main()` explícita.

Esta página es la fuente de verdad sobre lo que hace el modo script, cómo
escribir un script de Verum hoy y el contrato preciso que
exigen el analizador sintáctico, la CLI y el tiempo de ejecución.

---

## Forma del código fuente y backend de ejecución {#two-execution-roles-three-invocation-modes}

Verum traza una línea estricta entre dos **roles** que puede desempeñar un archivo
fuente `.vr`. El rol viene determinado por lo que hay en el archivo:

- Una **aplicación de Verum** declara `fn main()`. Puede ejecutarse
  mediante el intérprete o compilarse a un binario nativo por AOT — ambas
  rutas usan el mismo punto de entrada `main`. Sin shebang.

- Un **script de Verum** comienza con un shebang `#!` en el byte 0 y **no
  tiene `fn main()`** — las sentencias de nivel superior constituyen el programa. Una
  función `fn main` escrita dentro de un script es una función ordinaria, no el
  punto de entrada. El envoltorio sintetizado alrededor de las sentencias de
  nivel superior es siempre el punto de entrada.

La forma del código fuente selecciona el punto de entrada. El backend de ejecución selecciona
si esa entrada se ejecuta en el intérprete o en un binario nativo:

| Backend | Forma del fuente | Invocación | Señal requerida en el fuente |
|---|---|---|---|
| **Intérprete** | Aplicación | `verum run file.vr [-- args…]` | `fn main()` (síncrona o asíncrona) |
| **AOT** | Aplicación | `verum run --aot file.vr` | `fn main()` |
| **Intérprete** | Script | `verum file.vr [args…]` *o* `./file.vr` | shebang `#!` en el byte 0 |
| **Intérprete** | Script | `verum run --interp file.vr [-- args…]` | shebang `#!` en el byte 0 |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | shebang `#!` en el byte 0 |

La línea shebang es **la** señal que distingue a un script
de un código fuente de biblioteca o binario. Un archivo `.vr` sin shebang debe
invocarse mediante `verum run`; intentar usar el atajo directo sobre él
muestra un aviso preciso:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

El aviso se dispara antes de cualquier despacho de subcomando, de modo que una
invocación mal escrita recibe una solución en una línea en lugar de un error confuso
de «subcomando desconocido».

---

## Su primer script {#your-first-script}

Guarde esto como `hello.vr` y hágalo ejecutable:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr            # mediante ejecución shebang del SO
verum hello.vr        # invocación directa
verum run hello.vr    # forma explícita, también funciona
```

Las tres formas producen una salida idéntica. La ejecución shebang a nivel de núcleo
en Unix y el atajo directo `verum hello.vr` terminan ambos
en la misma entrada de script dentro del compilador.

### Qué ocurre entre bastidores {#what-happens-behind-the-scenes}

Cuando el código fuente comienza con `#!` (con tolerancia a BOM — se aceptan editores que
anteponen un BOM UTF-8), el compilador acepta sentencias de nivel superior
junto con las declaraciones habituales y las envuelve en una
función de entrada implícita. Todas las fases posteriores — comprobación de tipos,
verificación de refinamientos, análisis de memoria y generación de código — tratan el
script de forma idéntica a un programa regular con `fn main()`. El modo script
es una única señal al principio del archivo; todo lo que sigue aguas abajo
pasa por el mismo compilador que construye sus binarios.

---

## Sentencias de nivel superior {#top-level-statements}

Dentro del modo script, se aceptan sentencias que serían errores de análisis sintáctico a
nivel de módulo en una biblioteca. El conjunto completo:

```verum
#!/usr/bin/env verum

// 1. Vinculaciones let — variables locales al estilo Python con ámbito en el envoltorio.
let greeting = "hello";
let target = "world";

// 2. Sentencias de expresión — llamar a cualquier función, print, etc.
print(f"{greeting}, {target}!");

// 3. defer / errdefer — limpieza RAII al finalizar el script.
defer print("(cleanup ran)");

// 4. Mezclado con declaraciones de nivel superior — declarado aquí, llamado abajo.
fn shout(s: Text) -> Text {
    return s.to_uppercase();
}

print(shout("done"));
```

El orden del código fuente se conserva textualmente: los elementos aparecen antes del
envoltorio en el AST, pero el cuerpo del envoltorio mantiene las sentencias en
el orden exacto en que las escribió, de modo que un `let x = …` referencia a la
función `fn` declarada arriba sin ninguna ceremonia adicional.

Un archivo `.vr` que no sea script (sin shebang) **no** acepta estas
formas de nivel superior — `let user = "x"` se analizaría como la forma abreviada de
constante en modo biblioteca, y `print(user); defer cleanup()` fallaría porque no son
declaraciones. El requisito estricto del shebang mantiene ambas gramáticas sin ambigüedades para que
el mismo archivo nunca cambie de modo silenciosamente.

---

## Códigos de salida {#exit-codes}

La ventaja singular de que el modo script se una al sistema de tipos de Verum es
que **el valor de un script es su código de salida**. Tres reglas cubren
todos los casos:

### Regla 1 — la expresión final se convierte en el código de salida {#rule-1-tail-expression-becomes-the-exit-code}

Si la última sentencia de nivel superior es una expresión *sin*
punto y coma final, el analizador la eleva a la posición final del
envoltorio y devuelve su valor. Un valor `Int` es el
estado de salida del proceso:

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

Semántica estándar de Verum de bloque como expresión — la misma regla
que hace que `fn f() -> Int { print("x"); 7 }` devuelva 7 — aplicada
al envoltorio implícito del script. Sin nueva sintaxis, sin acrobacias con `return`
y sin heurísticas especiales para el «último valor».

### Regla 2 — `Bool` sigue la convención de Unix {#rule-2-bool-follows-unix-convention}

Un valor final `Bool` se asigna según la convención de códigos de salida de Unix: `true` →
0 (éxito), `false` → 1 (fallo):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok    // salida 0 si check_thing() devolvió true, 1 en caso contrario
```

### Regla 3 — cualquier otra cosa es éxito {#rule-3-anything-else-is-success}

`Unit` (`()`), `Nil`, `Float`, `Text`, objetos, punteros — ninguno
tiene semántica de código de salida. El script termina con código 0 salvo que algo
entre en pánico o devuelva un `Int` distinto de cero o `false`. Así, un script que
simplemente imprime cosas finaliza con éxito:

```verum
#!/usr/bin/env verum
print("done");        // salida 0
```

### Paridad entre niveles con `fn main()` {#tier-parity-with-fn-main}

La misma propagación entra en acción cuando una `fn main() -> Int` explícita
se ejecuta bajo el intérprete — su valor de retorno pasa a ser el código de
salida, coincidiendo con lo que produce la compilación AOT (donde el tiempo de ejecución
toma el valor de retorno de `main` como argumento de `_exit`). Por ejemplo:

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

Las rutas de intérprete y AOT producen códigos de salida idénticos —
una divergencia entre el Nivel 0 y el Nivel 1 constituye una violación grave del
contrato.

---

## Argumentos {#arguments}

Un script lee los argumentos de línea de comandos mediante la biblioteca estándar —
`core.base.env.args()` los devuelve como un `List<Text>` con el
nombre del programa en el índice 0:

```verum
#!/usr/bin/env verum
mount core.base.env;

let args = env.args();
if args.len() < 2 {
    print("usage: greet.vr <name>");
    2
} else {
    print(f"hello, {args[1]}!");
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

Un script no debe declarar `fn main`. Si descubre que necesita
usar `fn main`, su archivo no es un script — es una aplicación;
elimine el shebang y ejecútelo mediante `verum run file.vr`.

---

## Por qué escribir scripts en un lenguaje verificado {#why-scripts-in-a-verified-language}

La mayoría de los lenguajes «de scripting» son dinámicos por una razón:
priorizan la velocidad de iteración sobre la corrección. La apuesta de Verum es que
ambas cosas no están realmente en tensión si el sistema de tipos tiene suficiente
inferencia, la latencia de arranque en frío es lo bastante pequeña y el
compilador es lo bastante incremental.

En concreto, un script de Verum obtiene:

- **Tipos de refinamiento.** `let port: Int { self >= 1024 && self <= 65535 } = …`
  se comprueba al cargar el script. Un literal erróneo falla antes de que el proceso
  realice ninguna E/S.
- **Seguridad de memoria.** CBGR de tres niveles (**referencias generacionales basadas en
  capacidades**). El valor predeterminado `&T` conlleva un presupuesto objetivo de comprobación `< 15 ns`
  por desreferencia; `&checked T` está demostrado seguro en tiempo de compilación con `0 ns`
  de sobrecarga. Un script que reemplaza a shell obtiene el mismo modelo de seguridad de memoria `O(1)`
  que un servicio de larga duración.
- **Propiedades computacionales y contextos explícitos.** El compilador
  infiere las propiedades computacionales (`Pure`, `IO`, `Async`, `Fallible`,
  `Mutates`) en tiempo de compilación, mientras que las dependencias en tiempo de ejecución atraviesan fronteras
  explícitas de contexto `using [...]`. Un script que infringe una restricción de pureza
  o cruza una frontera de contexto no declarada falla en tiempo de compilación,
  no tres minutos después de un despliegue.
- **La biblioteca estándar completa.** Clientes HTTP, SQLite, JSON,
  `nursery` de concurrencia — las primitivas que hacen que valga la pena distribuir
  un binario también son las que hacen que valga la pena conservar un script de 30 líneas.
- **El mismo resolvedor SMT.** Añada `@verify(formal)` a una función
  dentro de un script y el mismo enrutamiento SMT que audita una
  biblioteca de protocolos comprobará los contratos del script.

El coste del modo script para los usuarios que no lo utilizan es **cero**.
Un archivo `.vr` sin shebang se compila exactamente como lo habría hecho
antes de que existiera el modo script, y un código fuente en modo script que
solo contenga declaraciones no genera ningún envoltorio.

---

## Aislamiento de scripts mediante permisos {#sandboxing-scripts-with-permissions}

La CLI acepta concesiones explícitas de permisos y las aplica en las puertas de permisos
soportadas en tiempo de ejecución y en código nativo. Este es un mecanismo de aplicación parcial,
no un aislamiento completo para código no confiable. Un código fuente sin declaraciones de permisos ni
opciones del ejecutor conserva el modo sin restricciones heredado. Indicar explícitamente `permissions = []`,
`default-permissions = []` o `--deny-all` instala una política sin concesiones;
una política vacía nunca selecciona una ejecución sin restricciones.

### Declaración de concesiones {#declaring-grants}

Los permisos residen en el frontmatter del script, el bloque de metadatos en línea
delimitado por líneas `// /// script`. El frontmatter
se sitúa inmediatamente después del shebang:

```verum
#!/usr/bin/env verum
// /// script
// permissions = []
// ///
print("sandboxed script");
0
```

Cada concesión tiene una **clase** y un **objetivo** opcional:

| Clase        | Significado                                     | Admite objetivo          |
|--------------|-------------------------------------------------|--------------------------|
| `fs:read`    | Leer archivos                                   | Sí (`fs:read=./data`)    |
| `fs:write`   | Escribir/crear/desvincular archivos             | Sí                       |
| `net`        | TCP/UDP/HTTP saliente y escucha                 | Sí (`net=host:port`)     |
| `run`        | Lanzar subprocesos, enviar señales, salir con código distinto de cero | Sí (ruta de programa) |
| `ffi`        | FFI sin procesar / ensamblador en línea         | Sí (nombre de símbolo)   |
| `time`       | Lecturas de reloj de pared / monótono           | No                       |
| `random`     | Siembra de CSPRNG del sistema anfitrión         | No                       |
| `env`        | Leer/escribir entorno del proceso               | No                       |

Una clase sin argumento concede el **comodín** para ese ámbito:
`permissions = ["net"]` permite cualquier combinación `host:port`,
mientras que `permissions = ["net=internal.svc:5432"]` declara el
objetivo indicado. La aplicación efectiva por objetivo depende de que la puerta transporte esa
identidad de objetivo; consulte las limitaciones más abajo. Múltiples objetivos en una misma declaración se combinan
de forma aditiva (`["net=a:80", "net=b:80"]` permite ambos).

### Invalidaciones desde la CLI {#cli-overrides}

También puede seleccionar permisos desde la línea de comandos:

```bash
$ verum run --allow=fs:read=./logs script.vr  # añadir una concesión de sistema de archivos
$ verum run --deny-all script.vr            # denegar todas las concesiones
$ verum run --allow-all script.vr           # conceder todos los ámbitos
$ verum script.vr                          # usar la política del frontmatter
```

Las opciones de la CLI **amplían** las concesiones del frontmatter: un frontmatter que
declara `["net"]` más `--allow=fs:read=./tmp` termina teniendo
ambos. `--deny-all` es el conjunto vacío; `--allow-all` es el
conjunto universal. Estas dos opciones son mutuamente excluyentes e invalidan
las concesiones `--allow` individuales. Cualquiera de ellas instala una política de permisos
incluso si el código fuente no tiene frontmatter, incluidos los archivos `.vr` ordinarios.

Use `verum run` para las opciones del ejecutor. La forma directa `verum script.vr ...` reenvía
los argumentos posteriores al archivo hacia el script, incluidos los argumentos que parezcan
opciones de permisos.

El modo de permisos y las concesiones del ejecutor contribuyen a las identidades de caché tanto de VBC como de AOT
junto con el código fuente, el compilador y otras opciones de ejecución. Una solicitud restringida
no puede reutilizar un binario almacenado en caché bajo una ejecución sin restricciones.

### Aplicación: la misma puerta en ambos niveles {#enforcement-same-gate-both-tiers}

Ambos constructores de políticas usan las mismas concesiones de CLI resueltas y el mismo mapeo de ámbitos.
Esto alinea las decisiones en las puertas coincidentes; no garantiza que toda
operación en ambos niveles de ejecución alcance una puerta. El mecanismo:

* **Intérprete (Nivel 0).** Un `PermissionRouter` en tiempo de ejecución reside
  dentro del bucle de despacho. Cada llamada FFI protegida (`open`,
  `connect`, `socket`, `_exit`, `mmap`, …) y cada puerta de llamada al sistema sin
  procesar consulta al enrutador. Una llamada denegada entra en pánico con
  `permission denied: <scope>(<target>)` y termina con código 143
  (estilo SIGTERM, distinto del código de salida 1 de un pánico lógico).

* **AOT (Nivel 1).** La CLI entrega la política resuelta al
  generador de LLVM, que **incorpora las concesiones en el binario generado
  en tiempo de compilación**. Cada código de operación `PermissionAssert` en
  el bytecode se traduce a una de cuatro formas — elegida por sitio de
  llamada en tiempo de compilación, no en tiempo de ejecución:

  | Estado de la política para este ámbito    | IR emitido                                       |
  |-------------------------------------------|--------------------------------------------------|
  | Permitido incondicionalmente (comodín / siempre permitido) | **Sin código** (la aserción se elide por completo; LLVM ve cero sobrecarga) |
  | Totalmente denegado (sin concesiones de ningún tipo) | Incondicional `puts("permission denied …") + _exit(143) + unreachable` (LLVM elimina mediante DCE el cuerpo de la intrínseca protegida) |
  | Objetivos específicos listados            | `switch i64 %target_id { T1 => ok, T2 => ok, default => panic }` (LLVM compila el `switch` a secuencias compactas de salto por igualdad) |
  | Sin política de modo script instalada (ruta de aplicación confiable) | **Sin código** (cada puerta se elide; coincide con el comportamiento predeterminado del intérprete de permitir todo) |

  La rama de denegación se emite en cada sitio de aserción de permiso, lo que permite a
  LLVM fusionar ramas equivalentes. Esto no proporciona aislamiento del sistema operativo
  ni protege operaciones que carecen de aserción de permiso.

* **Sellado en tiempo de compilación.** La clave de caché AOT incluye el
  modo de permisos y las concesiones, de modo que un binario en caché para una política
  nunca se reutiliza para otra. El `.bin` compilado de un script siempre
  refleja la política que estaba activa cuando se compiló.

### Límites de aplicación {#enforcement-limits}

Actualmente, la CLI asigna las concesiones de lectura y escritura del sistema de archivos a un único ámbito en tiempo de ejecución.
Algunas fronteras FFI transportan un objetivo de marcador de posición en lugar de una ruta o un host, por lo que
las concesiones granulares por objetivo no son uniformemente aplicables. Los símbolos FFI no clasificados
eluden la tabla de fronteras actual. La memoria y la criptografía permanecen
permitidas independientemente de las concesiones declaradas.

La ejecución de `Engine` incrustado, `Session` compilada y `World` anidado también tienen
rutas distintas de herencia de capacidades. No considere una política de CLI o
`Engine.sandboxed()` como un confinamiento completo de código de terceros. Las fronteras de implementación
relevantes son
[`file.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/file.rs),
[`ffi_extended.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/ffi_extended.rs)
y [`script_engine.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/script_engine.rs).

### Contrato de formato de transmisión {#wire-format-contract}

El intérprete y el generador AOT acuerdan un mapeo estable de
**etiquetas de ámbito** para el código de operación codificado `PermissionAssert`
(un solo byte, inmediato después del código de operación):

| Byte | Ámbito        |
|------|---------------|
| 0    | Syscall       |
| 1    | FileSystem    |
| 2    | Network       |
| 3    | Process       |
| 4    | Memory        |
| 5    | Cryptography  |
| 6    | Time          |

Los bytes desconocidos colapsan a **Syscall** — el ámbito más restringido —
de modo que un sitio de llamada malformado o con etiqueta futura falla hacia
una restricción más fuerte, nunca más débil.

### Diagnósticos {#diagnostics}

Una llamada denegada muestra un error tipado. El intérprete imprime:

```text
permission denied: Network(0xDEADBEEF)
```

El binario AOT, si se compila con el prólogo estándar de pánico,
imprime:

```text
permission denied: script lacks `network` grant for this operation
```

y termina con código 143. Las herramientas (ejecutores de pruebas, paneles de guardia) pueden
distinguir las violaciones de capacidades de los pánicos lógicos por el código de
salida: 143 = capacidad, 1 = lógica.

---

## El contrato {#the-contract}

Las invariantes en las que puede confiar:

1. **El shebang `#!` en el byte 0 es la única señal de script.**
   No la extensión `.vr`, ni una convención de disposición de directorios.
   O bien los dos primeros bytes son `#!` (o un BOM `EF BB BF`
   seguido de `#!`), o el archivo es un código fuente regular de biblioteca
   o binario.

2. **Los roles no se solapan.** Una aplicación tiene `fn main()` y ningún
   shebang; un script tiene shebang y ningún `fn main()`. Una función `fn main`
   declarada dentro de un código fuente etiquetado como script es una función regular —
   no es la entrada del programa. Para promover un script a una
   aplicación, elimine el shebang y añada `fn main()`; para degradar
   una aplicación a un script, haga lo inverso.

3. **Los códigos fuente de biblioteca pura no se ven afectados.** Un archivo `.vr`
   sin shebang y sin sentencias de nivel superior se compila
   exactamente como siempre lo ha hecho, sin ningún envoltorio adicional ni coste
   en tiempo de ejecución.

4. **La falta de punto de entrada es un error.** Un archivo `.vr` sin
   shebang Y sin `fn main()` produce un diagnóstico claro de «No entry
   point found» que enumera ambas rutas de recuperación
   (añadir un shebang o definir `fn main()`).

5. **Los códigos de salida del intérprete y de AOT coinciden.** Ya sea que ejecute
   el script mediante el intérprete o lo compile por adelantado
   (`verum run --aot script.vr`), el código de salida del proceso es
   el mismo: el valor de retorno entero final / de `fn main` llega al SO
   de forma idéntica a través de ambos niveles.
