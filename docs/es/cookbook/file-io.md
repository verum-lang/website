---
title: E/S de archivos
description: Lee, escribe, procesa mediante flujos, inspecciona metadatos y recorre archivos — de forma síncrona y asíncrona.
locale: "es"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/es/docs/cookbook/file-io"
---

# E/S de archivos {#file-i-o}

Verum divide las operaciones de archivos entre dos módulos complementarios bajo
`core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` y funciones de conveniencia
  como `read`, `read_to_string`, `write`, `write_bytes`, `read_async`,
  `read_to_string_async`, `write_async`, `write_bytes_async`) acepta rutas como
  `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`, `copy`,
  `rename`, `remove_file`, `remove_dir`, `remove_dir_all`, `read_dir`,
  `walk_dir`, `metadata`, `symlink`, `symlink_metadata`, `read_link`,
  `set_permissions`) acepta rutas como `&Path`.

Consulta [`stdlib/io`](/es/docs/stdlib/io) para ver la referencia completa de
la API.

## Inicio rápido {#quick-start}

Escribe texto UTF-8 con `core.io.file.write`, léelo de vuelta con `read_to_string`,
verifica el contenido y elimina el archivo temporal mediante `core.io.fs.remove_file`:

```verum
mount core.io.file.{read_to_string, write};
mount core.io.fs.{remove_file};
mount core.io.path.{Path};

fn main() {
    let path = "/tmp/verum_cookbook_file_io_demo.txt";
    let payload = "alpha\nbeta\ngamma\n";
    write(&path, &payload).unwrap();

    let loaded = read_to_string(&path).unwrap();
    assert_eq(loaded, payload);
    assert(loaded.contains(&"beta"));

    let _ = remove_file(&Path.from_str(&path));
    print("file-io ok");
}
```

## Leer un archivo línea por línea {#read-a-file-line-by-line}

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn count_errors(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    for line in reader.lines() {
        let line = line?;                                 // IoResult<Text>
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::caution{title="Limitación conocida — BufReader.lines() bajo AOT"}
El intérprete lee cada línea, mientras que un binario AOT falla dentro de
`BufReader.read_until` en la primera iteración al iterar sobre
`reader.lines()`. La iteración orientada a líneas con `BufReader.lines()` es
actualmente solo para el intérprete. `fs.read_to_string` seguido de
`Text.lines()` funciona en ambos niveles, y `reader.next_line()` evita la ruta
de iteración sobre porciones de `BufRead.read_until`.
:::

`BufReader.new(file)` envuelve el lector en un búfer de 8 KiB por defecto; para
cargas de trabajo secuenciales grandes, asigna un búfer mayor:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Leer todo el archivo de una vez {#read-the-whole-file-at-once}

Cuando un archivo cabe cómodamente en memoria, usa los auxiliares de una sola
llamada en `core.io.fs` (que reciben `&Path`) o `core.io.file` (que reciben
`&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Bytes:
    let _bytes: List<Byte> = fs.read(path)?;

    // Texto (valida UTF-8 — devuelve InvalidData si es inválido):
    let text: Text = fs.read_to_string(path)?;

    // Líneas — materializadas de forma inmediata:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Para archivos mayores que la memoria disponible, procesa fragmentos en flujo con
`BufReader` en lugar de cargar el archivo completo en memoria.

## Escribir un archivo {#write-a-file}

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_lines(path: &Text, records: &List<Text>) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    for record in records {
        w.write_all(record.as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // vaciar explícitamente
    Result.Ok(())
}
```

### Escrituras atómicas {#atomic-writes}

Un fallo entre `File.create` y `flush` deja un archivo parcial. Para datos
críticos, escribe en un archivo hermano, vacíalo y sincronízalo a disco, y
renómbralo a su ubicación final — POSIX garantiza que el renombrado es atómico
dentro del mismo sistema de archivos:

```verum
mount core.io.fs;
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.path.Path;
mount core.io.IoResult;

fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()> {
    let tmp = path.with_extension(&"tmp");
    let tmp_text = tmp.to_text();
    {
        let mut w = BufWriter.new(File.create(&tmp_text)?);
        w.write_all(contents)?;
        w.flush()?;                                     // búfer -> File
        w.get_ref().sync_data()?;                       // File -> disco
    }
    fs.rename(&tmp.as_path(), path)?;                   // atómico
    Result.Ok(())
}
```

`sync_data` solicita al sistema operativo volcar los datos del archivo al
almacenamiento estable; sin ello, los bytes pueden permanecer solo en la caché
de páginas del sistema operativo después de que `flush` retorne.

## Añadir al final de un archivo {#append-to-a-file}

```verum
mount core.io.file.File;
mount core.io.IoResult;

fn append_line(path: &Text, line: &Text) -> IoResult<()> {
    let mut f = File.options()
        .append(true)
        .create(true)
        .open(path)?;
    f.write_all(line.as_bytes())
}
```

## Error frecuente — olvidar vaciar el búfer (`flush`) {#pitfall-forgetting-to-flush}

La implementación de `Drop` de `BufWriter` realiza un vaciado de mejor esfuerzo
descartando cualquier error de E/S (`let _ = self.flush_buf()`). Para escrituras
críticas, llama siempre a `.flush()?` antes de que el escritor salga de ámbito
para que los errores se propaguen:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // propaga errores
    Result.Ok(())
}
```

## Copiar, renombrar, eliminar {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // atómico dentro del sistema de archivos
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // falla si no está vacío
    fs.remove_dir_all(dir)?;                            // recursivo
    Result.Ok(())
}
```

## Listar un directorio {#list-a-directory}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn list_dir(path: &Path) -> IoResult<()> {
    for entry in fs.read_dir(path)? {
        let entry = entry?;                             // IoResult<DirEntry>
        print(f"{entry.path()}  {entry.metadata()?.len()}B");
    }
    Result.Ok(())
}
```

`read_dir` devuelve un iterador en flujo `ReadDir` en lugar de materializar una
`List`. Llama a `entry.path()` para obtener su `Path`, `entry.file_name()` para
`&Text`, `entry.file_type()` para `FileType` y `entry.metadata()?` para
`Metadata`.

### Recorrido recursivo {#recursive-walk}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn count_regular_files(path: &Path) -> IoResult<Int> {
    let mut count = 0;
    for entry in fs.walk_dir(path)? {
        let entry = entry?;
        if entry.file_type().is_file() {
            count += 1;
        }
    }
    Result.Ok(count)
}
```

`DirEntry.file_type()` devuelve `FileType` directamente (no un `IoResult`).

## Metadatos de archivo {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` devuelven segundos Unix como `Int`.
    // `permissions()` devuelve `Permissions`; llama a `.mode()` para obtener los bits numéricos de modo.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Enlaces simbólicos {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // crear enlace simbólico
    let _meta = fs.symlink_metadata(link_path)?;        // no sigue el enlace
    fs.read_link(link_path)                             // devuelve IoResult<PathBuf>
}
```

## Permisos {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Construye `Permissions` mediante `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Lee el modo actual, activa los bits de ejecución y vuelve a escribirlo:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Archivos mapeados en memoria {#memory-mapped-files}

:::caution{title="No disponible"}
`core.io` no incluye un módulo de mapeo en memoria (`core.io.mmap`, `Mmap` y
`MmapMut` no existen). Para recorrer archivos grandes sin cargarlos todos a la
vez, lee fragmentos de tamaño fijo mediante `BufReader`:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn scan_chunks(path: &Text) -> IoResult<Int> {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    let mut total = 0;
    loop {
        // Pasa una subporción de bytes `&mut chunk[..]` a `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## E/S asíncrona {#async-i-o}

`core.io.file` expone `AsyncFile` como tipo de manejador dedicado junto con
cuatro funciones libres asíncronas de una sola llamada (`read_to_string_async`,
`read_async`, `write_async`, `write_bytes_async`), todas recibiendo `&Text`:

```verum
mount core.io.file.{AsyncFile, File};
mount core.io.buffer.BufReader;
mount core.io.IoResult;

async fn read_whole_async(path: &Text) -> IoResult<Text> {
    let mut file = AsyncFile.open(path).await?;
    let mut content = Text.new();
    file.read_to_string(&mut content).await?;
    Result.Ok(content)
}

async fn count_errors_async(path: &Text) -> IoResult<Int> {
    // `BufReader<R: Read>` envuelve un manejador `Read` como `File` y
    // proporciona `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Modelo de ejecución para AsyncFile y next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`, `seek`) y
`BufReader.next_line_async` envuelven operaciones síncronas de `File` y se
ejecutan en el hilo de sondeo. `AsyncFile` no implementa `Read`, así que pasa
`File` (o `FdReader`) a `BufReader.new`. Para sondeo de E/S no bloqueante
específico de plataforma (`io_uring` en Linux, `kqueue` en macOS, `IOCP` en
Windows), utiliza `core.io.engine` directamente.
:::

Funciones libres asíncronas de una sola llamada en `core.io.file`:

```verum
mount core.io.file.{
    read_to_string_async,
    read_async,
    write_async,
    write_bytes_async,
};
```

- `read_to_string_async(path: &Text) -> IoResult<Text>`
- `read_async(path: &Text) -> IoResult<List<Byte>>`
- `write_async(path: &Text, contents: &Text) -> IoResult<()>`
- `write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>`

## Manejo de errores {#error-handling}

`IoError` es un alias de tipo para
`StreamError { kind: IoErrorKind, message: Maybe<Text> }`. Inspecciona
`e.kind()` frente a `core.io.IoErrorKind`:

| Variante de `IoErrorKind` | Causa habitual en E/S de archivos |
|---|---|
| `NotFound` | La ruta no existe (`ENOENT`). |
| `PermissionDenied` | Falta permiso de lectura, escritura o ejecución (`EACCES`). |
| `AlreadyExists` | `create_new(true)` sobre una ruta existente (`EEXIST`). |
| `InvalidInput` | Ruta, indicador o argumento inválido (`EINVAL`). |
| `InvalidData` | UTF-8 inválido encontrado en `read_to_string` o `next_line`. |
| `Interrupted` | Una señal interrumpió la llamada al sistema (`EINTR`). |
| `UnexpectedEof` | Se alcanzó el fin de archivo antes de completar una lectura. |
| `WriteZero` | La llamada de escritura terminó con cero bytes escritos. |
| `OutOfMemory` | Agotamiento de asignación o memoria del núcleo (`ENOMEM`). |
| `Unsupported` | Operación no soportada en el destino actual. |
| `Other` | Error del SO o de E/S sin clasificar (consulta `e.message()`). |

`IoError` implementa `Display`, por lo que `f"{e}"` produce un diagnóstico
legible. Consulta [language/error-handling](/es/docs/language/error-handling)
para patrones de propagación de errores.

## Pruebas con un sistema de archivos virtual {#testing-with-a-virtual-filesystem}

`core.io.fs` y `core.io.file` invocan directamente llamadas del sistema de
archivos del SO. Cuando quieras que las pruebas unitarias aíslen el acceso al
sistema de archivos sin tocar el disco, programa contra el contexto estándar
`FileSystem` en `core.context.standard` (`read_text`, `read_bytes`,
`write_text`, `write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). La
biblioteca estándar no incluye un proveedor en memoria integrado, por lo que las
pruebas proporcionan su propia implementación ligera respaldada por un mapa:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Vincula tu implementación de prueba con `provide FileSystem = ... in { ... }`
para que los invocadores tipados con `using [FileSystem]` lean desde memoria en
lugar del sistema de archivos del anfitrión.

## Véase también {#see-also}

- **[`stdlib/io`](/es/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter` y `AsyncFile`.
- **[`stdlib/text`](/es/docs/stdlib/text)** — `Text.from_utf8`, iteración de
  líneas y auxiliares de codificación.
- **[`stdlib/sys`](/es/docs/stdlib/sys)** — rutas, entorno y descriptores de
  archivo.
- **[Tutorial de herramienta CLI](/es/docs/tutorials/cli-tool)** — un proyecto
  que combina E/S de archivos con configuración y generación de informes.
