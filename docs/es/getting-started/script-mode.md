---
sidebar_position: 7
title: Modo script
description: Scripts Verum de un solo archivo sin código repetitivo, con evaluación en línea, preludio bajo demanda, propagación de códigos de salida, permisos granulares y ejecución interpretada o nativa AOT.
locale: "es"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/es/docs/getting-started/script-mode"
---

# Modo script {#script-mode}

Los scripts de Verum son archivos `.vr` individuales con sentencias de nivel
superior. Aprovechan todo el sistema de tipos, el modelo de memoria y la
biblioteca estándar del lenguaje sin necesidad de `verum.toml`, `fn main()`
explícito ni declaraciones `mount` repetitivas.

Esta página describe las capacidades del modo script, cómo escribir y ejecutar
scripts en Verum y el contrato exacto aplicado por el analizador, la CLI y el
entorno de ejecución.

---

## Inicio rápido {#quick-start}

Guarda este archivo independiente como `squares.vr` y ejecútalo directamente con `verum run squares.vr` — no se requiere ningún manifiesto `Verum.toml`:

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## Forma del código fuente y backend de ejecución {#two-execution-roles-three-invocation-modes}

Verum distingue dos **roles** posibles para un archivo `.vr`:

- Una **aplicación Verum** declara `fn main()` y carece de cabecera de script.
  Se ejecuta en el intérprete (`verum run file.vr`) o se compila a un binario
  nativo (`verum run --aot file.vr` / `verum build file.vr`).

- Un **script Verum** comienza con un shebang `#!` en el byte 0 (tolerante a
  UTF-8 BOM) o con un bloque de metadatos integrado estilo PEP-723 `// /// script`.
  Las sentencias de nivel superior se ejecutan en el orden del archivo mediante un
  envoltorio de entrada sintetizado. Un script con `#!` también puede declarar
  `fn main()` sin sentencias sueltas cuando prefiere un punto de entrada explícito.

El backend decide si esa entrada corre en el intérprete VBC (Tier 0) o como
binario nativo compilado (Tier 1 AOT):

| Backend | Forma fuente | Invocación | Señal |
|---|---|---|---|
| **Intérprete** | Aplicación | `verum run file.vr [-- args…]` | `fn main()` (sync o async) |
| **AOT** | Aplicación | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **Intérprete** | Script | `verum file.vr [args…]` *o* `./file.vr` | `#!` en el byte 0 |
| **Intérprete** | Script | `verum run [--interp] file.vr [-- args…]` | `#!` o `// /// script` |
| **AOT** | Script | `verum run --aot file.vr [-- args…]` | `#!` o `// /// script` |
| **Binario independiente** | Script | `verum build file.vr` | `#!` o `// /// script` |
| **En línea / Stdin** | Script | `verum -e '<code_or_expr>'` / `verum -` | Modo script implícito |
| **Observación** | Script | `verum watch file.vr [--aot] [--clear] [-- args…]` | Re-ejecuta al guardar |

Un archivo `.vr` sin shebang no acepta la forma directa `verum file.vr` e
informa inmediatamente cómo corregirlo:

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## Tu primer script {#your-first-script}

Guarda este contenido como `hello.vr` y dale permisos de ejecución:

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # ejecución shebang del SO
verum hello.vr              # invocación directa (Tier 0, caché VBC)
verum run --aot hello.vr    # binario nativo (Tier 1, caché AOT con execve)
verum build hello.vr        # ejecutable nativo independiente
```

(`-o <FILE>` en `verum build` está reservado para emisiones terminales con
`--emit-obj` o `--emit-asm`; compilar un ejecutable nativo independiente
escribe en la ruta de salida predeterminada impresa por `verum build`.)

El bytecode compilado se almacena en `~/.verum/script-cache/` (comprimido con
LZ4 y política LRU automática) y los binarios nativos en
`~/.verum/script-aot-cache/`. Ambas cachés combinan el código fuente, la
identidad del compilador, las opciones de ejecución, la política de permisos,
las características del lenguaje, el resumen de la biblioteca estándar integrada
y cada dependencia local transitiva.

---

## Evaluación en línea y entrada estándar {#inline-eval-and-stdin}

Para comandos breves y tuberías de consola, pasa código con `-e` / `--eval` o
desde `stdin` mediante `-`:

```bash
verum -e '21 * 2'                        # las expresiones puras se imprimen solas: 42
verum -e 'let x = 21; print(x * 2)'      # bloques con varias sentencias se ejecutan tal cual
echo 'print(f"sum={6 * 7}");' | verum -  # lee un script desde la entrada estándar
```

Las invocaciones `-e` y `-` corren íntegramente en memoria sin archivos
temporales ni contaminación de la caché en disco, informando números de línea
exactos desde la línea 1 bajo `<eval>` o `<stdin>` aunque el directorio actual
contenga un `verum.toml`.

---

## Preludio de scripts bajo demanda {#script-prelude}

Los scripts no necesitan declaraciones `mount` repetitivas para tareas comunes.
Cuando un script referencia cualquiera de estos identificadores no enlazados, el
compilador inyecta únicamente los `mount` selectivos utilizados, con coste nulo
para módulos no usados y sin contaminar `core.prelude`:

- **Proceso y entorno**: `args`, `arg`, `args_count`, `env`, `env_var`,
  `var`, `var_opt`, `set_var`, `remove_var`, `exit`, `die`
- **Archivos y rutas**: `read_file`, `read_to_string`, `write_file`, `read_bytes`,
  `write_bytes`, `File`, `Path`, `PathBuf`, `fs`
- **Datos, texto y shell**: `json`, `JsonValue`, `toml`, `Regex`, `sh`,
  `sh_check`, `ShellCommand`, `Escaper`, `glob`, `glob_files`, `glob_dirs`
- **Tiempo y HTTP**: `Duration`, `Instant`, `Http1Client`

Las declaraciones locales, los `mount` explícitos y los `let` de nivel superior
tienen siempre prioridad y sombrean el preludio sin conflictos.

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## Sentencias de nivel superior, propagación `?` y literales `sh#` {#top-level-statements}

En modo script las sentencias y declaraciones se mezclan libremente en orden:

```verum
#!/usr/bin/env verum

// 1. Enlaces let y propagación de errores `?` (Result o Maybe).
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. Literales de shell con escape POSIX automático en ${expr}.
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. defer / errdefer y bloques unsafe en el nivel superior.
defer print("(cleanup ran)");

// 4. Funciones auxiliares junto a las sentencias.
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **`?` en nivel superior**: funciona sobre `Result<T, E>` y `Maybe<T>` sin
  declarar tipo de retorno. Ante `Err(e)` o `None`, tanto Tier 0 como Tier 1 AOT
  imprimen el error en `stderr` y terminan con código distinto de cero.
- **Detección acotada de `await`**: un script pasa a ser asíncrono solo cuando
  `await` aparece en el nivel superior; un `await` dentro de un bloque
  `async { ... }`, un cierre o una `async fn` no vuelve asíncrono al script.
- **Literales `sh#"..."`**: cada interpolación `${expr}` se escapa mediante
  `Escaper.posix` al construir `ShellCommand`. Usa `$unsafe{expr}` únicamente
  cuando insertes sintaxis de shell confiable de forma intencionada.

---

## Códigos de salida {#exit-codes}

El valor final de un script determina el código de salida de forma idéntica en
Tier 0 y Tier 1 AOT:

### Regla 1 — un `Int` final se convierte en código de salida {#rule-1-tail-int-becomes-the-exit-code}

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

### Regla 2 — un `Bool` final sigue la convención Unix {#rule-2-tail-bool-follows-unix-convention}

`true` sale con `0` (éxito); `false` sale con `1` (fallo):

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### Regla 3 — cualquier otro valor sale con `0` {#rule-3-anything-else-exits-0}

`Unit` (`()`), `Float`, `Text` y valores compuestos salen con `0` salvo que haya
un pánico, un fallo propagado con `?` o una llamada a `exit(code)`.

---

## Metadatos integrados (`// /// script`) y `[profile]` {#frontmatter}

Los scripts pueden incluir metadatos TOML en comentarios `// /// script` …
`// ///` tras el shebang opcional o al inicio de un archivo sin shebang:

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

Campos reconocidos:

- `verum`: versión mínima requerida de la cadena de herramientas Verum (especificación semver, comprobada antes de la ejecución).
- `dependencies`: dependencias cog en formato corto (`"json@1"`) o en tabla larga
  (`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`). `verum lsp`
  resuelve automáticamente las dependencias `path` para documentación emergente,
  autocompletado, diagnósticos e ir a definición.
- `permissions`: concesiones granulares aplicadas en tiempo de ejecución.
- `edition`: cadena de edición del lenguaje (informativa).
- `[profile]`: valores predeterminados por script (`tier = 0 | 1`,
  `opt-level = 0..=3`, `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`).
  Indicar `tier = 1` selecciona automáticamente la ejecución AOT en caché sin
  necesidad de pasar `--aot`.
- `[run]`: valores predeterminados de ejecución, incluido `default-permissions = [...]`,
  combinados con `permissions` y las opciones CLI `--allow`.

---

## Modo observación {#watch-mode}

Usa `verum watch` para re-ejecutar un script independiente cada vez que cambie
su archivo o algún módulo `.vr` cercano:

```bash
verum watch deploy.vr --clear               # intérprete Tier 0
verum watch bench.vr --aot -- --iterations 5 # Tier 1 AOT con argumentos
```

---

## Por qué scripts en un lenguaje verificado {#why-scripts-in-a-verified-language}

Los scripts de Verum heredan las mismas garantías que las aplicaciones compiladas:

- **Tipos de refinamiento**: `let port: Int { self >= 1024 && self <= 65535 } = …`
  se verifica antes de realizar cualquier operación de E/S.
- **Seguridad de memoria**: el modelo CBGR de tres niveles protege las
  referencias `&T` con un presupuesto `< 15 ns`, mientras `&checked T` queda
  verificado estáticamente con `0 ns` de sobrecoste.
- **Propiedades computacionales y contextos explícitos**: propiedades en tiempo
  de compilación (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) y contextos
  `using [...]` operan igual en scripts y binarios.
- **Biblioteca estándar completa**: JSON, TOML, HTTP, SQLite, expresiones
  regulares, glob, DSL de shell y concurrencia estructurada listos de serie.
- **El mismo verificador formal**: añade `@verify(formal)` a una función del
  script para que el mismo flujo de verificación compruebe sus contratos.

---

## Aislamiento de scripts con permisos {#sandboxing-scripts-with-permissions}

La CLI aplica permisos explícitos tanto en el intérprete como en el código
nativo. Un archivo sin `permissions` ni banderas CLI mantiene la ejecución sin
restricciones. Declarar `permissions = []`, `default-permissions = []` o pasar
`--deny-all` instala una política de denegación total con cero concesiones.

### Declaración de permisos {#declaring-grants}

Cada permiso combina un **tipo** y una lista opcional de **destinos** separados por comas:

| Tipo | Significado | Destinos admitidos |
|---|---|---|
| `fs:read` | Lectura de archivos y metadatos | Sí (`fs:read=./data`) — prefijo de ruta con normalización de `..` |
| `fs:write` | Escritura, creación, renombrado o borrado de archivos | Sí (`fs:write=./out`) — separado de `fs:read` |
| `net` | Conexiones TCP/UDP/HTTP salientes y escucha | Sí (`net=api.example.com:443`, `net=*.example.com:443`, `net=:8080`) |
| `env` | Lectura, enumeración (`env.vars()`) y mutación de variables de entorno | Sí (`env=PATH,APP_MODE`) |
| `run` | Creación de subprocesos y comandos de shell | Sí (`run=git`, `run=/usr/bin/env`) |
| `ffi` | Límites FFI y llamadas al sistema | Sí (nombre del símbolo) |
| `time` | Modificación privilegiada del reloj | No (solo global) |
| `random` | Generación criptográfica del sistema | No (solo global) |

Los permisos de archivos separan estrictamente lectura y escritura y normalizan
rutas léxicamente: `fs:read=./data` permite leer `./data/file.txt`, bloquea la
escritura de `./data/file.txt` e impide escapes como `./data/../secret.txt`. Los
permisos de entorno filtran `env.vars()` y restringen lecturas (`var`, `var_opt`)
y escrituras (`set_var`, `remove_var`).

### Opciones de línea de comandos {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # añadir prefijo de solo lectura
verum run --allow=env=APP_MODE script.vr      # autorizar una variable de entorno
verum run --deny-all script.vr                # denegar todos los permisos
verum run --allow-all script.vr               # conceder todos los ámbitos
verum script.vr                               # usar la política del encabezado
```

Las banderas `--allow` amplían los permisos del encabezado. `--deny-all` y
`--allow-all` son mutuamente excluyentes. El modo y las concesiones forman parte
de las claves de caché VBC y AOT, evitando reutilizar entradas sin restricciones.

### Aplicación en ambos niveles {#enforcement-same-policy-model-across-tiers}

* **Intérprete (Tier 0)**: `PermissionRouter` evalúa políticas por hash
  (`PermissionAssert` / syscalls) y destinos estructurados (`check_target`) tras
  una caché rápida `(scope, target_id)`. Las operaciones denegadas de archivos,
  red y shell devuelven errores tipados `PermissionDenied`; las de entorno o
  syscalls lanzan un error de permiso denegado.

* **AOT (Tier 1)**: la política resuelta se integra en el binario nativo durante
  la compilación. Los sitios `PermissionAssert` permitidos se eliminan sin coste;
  los denegados abortan incondicionalmente; los destinos concretos compilan a
  comprobaciones compactas.

### Límites de aplicación {#enforcement-limits}

Los permisos de scripts constituyen una capa de capacidades en el entorno del
lenguaje, no un contenedor ni un aislamiento del núcleo del sistema operativo.
Los símbolos FFI no clasificados fuera de la tabla de fronteras omiten el filtro
FFI, y los ámbitos `Memory` y `Cryptography` permanecen abiertos por defecto.
`Engine`, `Session` y `World` gestionan la herencia de capacidades de forma
independiente. Para código no confiable, combina los permisos de Verum con
aislamiento del sistema operativo (contenedores, seccomp o perfiles de macOS).

### Contrato de formato binario {#wire-format-contract}

El intérprete y el backend nativo comparten una asignación estable de bytes para
`PermissionAssert`:

| Byte | Ámbito |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

Los bytes desconocidos (`>= 11`) se reducen a `Syscall` para fallar siempre de
forma cerrada y restrictiva.

---

## El contrato {#the-contract}

1. **Señal explícita de script**: un shebang `#!` en el byte 0 (con tolerancia a
   BOM), un bloque `// /// script` o la ejecución en línea/stdin (`verum -e` /
   `verum -`) activan el análisis en modo script.
2. **Separación limpia frente a aplicaciones**: los módulos sin cabecera de
   script no generan envoltorio ni sobrecoste alguno.
3. **Paridad entre niveles**: el intérprete (Tier 0) y AOT nativo (Tier 1)
   coinciden en punto de entrada, códigos de salida, propagación `?`, escape de
   `sh#` e invalidación de caché.
