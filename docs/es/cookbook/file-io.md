---
title: E/S de archivos
description: Lee, escribe, transmite mediante flujos y mapea archivos en memoria — síncrona y asíncronamente.
locale: "es"
canonicalId: "cookbook/file-io"
canonicalSha256: "fcc023fcd1b01cbf"
slug: "/es/docs/cookbook/file-io"
---

# E/S de archivos {#file-i-o}

Cada receta a continuación utiliza `core.io.fs` y asume que la función está
en el ámbito para `using [FileSystem, IO]`. Consulta
[`stdlib/io`](/es/docs/stdlib/io) para ver la API completa.

## Leer un archivo línea por línea {#read-a-file-line-by-line}

```verum
mount core.io.fs;
mount core.io.{BufReader};

fn count_errors(path: &Path) -> IoResult<Int>
    using [FileSystem]
{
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

> **Limitación conocida — este bucle falla bajo AOT.** El intérprete imprime cada línea; el binario AOT lee
> el archivo correctamente y luego falla dentro de `BufReader.read_until` en
> la primera iteración, desreferenciando el VALOR del elemento donde espera
> una referencia. La lectura orientada a líneas es solo para el intérprete hasta que eso
> se cierre. `read_to_string` más abajo no se ve afectado en ninguno de los dos niveles, y tampoco
> `Text.lines()` sobre una cadena ya leída — el defecto está en la
> iteración de `BufReader`, no en la división de líneas.

`BufReader.new(file)` envuelve el archivo en un búfer de 8 KiB por defecto;
para cargas de trabajo secuenciales en las que sabes que el archivo es grande, preasigna:

```verum
let reader = BufReader.with_capacity(64 * 1024, file);
```

## Leer todo el archivo de una vez {#read-the-whole-file-at-once}

Cuando el archivo cabe cómodamente en memoria (por ejemplo, menos de 10 MiB) y lo
necesitas entero, prefiere las API de una sola llamada:

```verum
// Bytes:
let bytes: List<Byte> = fs.read(path)?;

// Texto (valida UTF-8 — devuelve error si es inválido):
let text: Text = fs.read_to_string(path)?;

// Líneas — materializadas de forma ansiosa:
let lines: List<Text> = fs.read_to_string(path)?
    .lines()
    .collect();
```

Para archivos mayores que la memoria disponible, **nunca** uses `read_to_string` —
usa flujos basados en `BufReader` como se muestra arriba.

## Escribir un archivo {#write-a-file}

```verum
fn write_summary(path: &Path, summary: &Summary) -> IoResult<()>
    using [FileSystem]
{
    let mut w = BufWriter.new(File.create(path)?);
    for record in &summary.records {
        w.write_all(record.to_text().as_bytes())?;
        w.write_all(b"\n")?;
    }
    w.flush()?;                                         // ¡no lo olvides!
    Result.Ok(())
}
```

### Escrituras atómicas {#atomic-writes}

Un fallo entre `File.create` y `flush` deja un archivo parcial. Para
datos críticos, escribe en un archivo hermano y **renómbralo** a su ubicación final —
POSIX garantiza que el renombrado es atómico dentro de un sistema de archivos:

```verum
fn write_atomic(path: &Path, contents: &[Byte]) -> IoResult<()>
    using [FileSystem]
{
    let tmp = path.with_extension("tmp");
    {
        let mut w = BufWriter.new(File.create(&tmp)?);
        w.write_all(contents)?;
        w.flush()?;                                     // búfer -> Archivo
        w.get_ref().sync_data()?;                       // Archivo -> disco
    }
    fs.rename(&tmp, path)?;                            // atómico
    Result.Ok(())
}
```

`sync_data` fuerza al sistema operativo a enviar los datos al almacenamiento estable; sin
ello, los datos pueden vivir solo en la caché de páginas durante algún tiempo después de que
`flush` retorne.

## Añadir al final de un archivo {#append-to-a-file}

```verum
let mut f = File.options()
    .append(true)
    .create(true)
    .open(path)?;
f.write_all(line.as_bytes())?;
```

## Error frecuente — olvidar vaciar el búfer (`flush`) {#pitfall-forgetting-to-flush}

Los `drop` de `BufWriter` *sí* vacían el búfer, pero **silencian el error**. Para escrituras
críticas, llama explícitamente a `.flush()?` para que cualquier fallo se propague:

```verum
{
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // propaga errores
}  // drop aquí: reintento silencioso de flush, cualquier error se pierde
```

## Copiar, renombrar, eliminar {#copy-rename-remove}

```verum
fs.copy(src, dst)?;                                   // devuelve los bytes copiados
fs.rename(old_path, new_path)?;                       // atómico dentro del sistema de archivos
fs.remove_file(path)?;
fs.remove_dir(path)?;                                 // falla si no está vacío
fs.remove_dir_all(path)?;                             // recursivo
```

## Listar un directorio {#list-a-directory}

```verum
for entry in fs.read_dir(path)? {
    let entry = entry?;                                 // IoResult<DirEntry>
    print(f"{entry.path}  {entry.metadata()?.len()}B");
}
```

`read_dir` devuelve un iterador en flujo; no materializa una
lista. Para listados en bloque, envuélvelo en `.collect<List<_>>()`.

### Recorrido recursivo {#recursive-walk}

```verum
for entry in fs.walk_dir(path)? {
    let entry = entry?;
    if entry.file_type()?.is_file() {
        process_file(&entry.path).await?;
    }
}
```

## Metadatos de archivo {#file-metadata}

:::note{title="`md.len()` solía requerir `Metadata` en el ámbito — ya no es necesario"}

Esto ya está corregido, y la nota permanece porque la solución alternativa que describe
estaba en esta página y los lectores aún podrían conservarla.

Con solo `mount core.io.fs;` — la importación con la que abre esta página —
`md.len()` no alcanzaba a `Metadata.len`. El tipo del receptor no era
resoluble en el sitio de llamada, por lo que la llamada se compilaba al código de operación
incorporado de longitud de contenedor: respondía **1**, el número de campos en
`Metadata` (`{ raw: FsMetadataRaw }`), sin ningún error.

Comprobado en un compilador recompilado, ambas escrituras, sobre el
mismo archivo:

```
verum run bare.vr     # mount core.io.fs;                    -> size=10
verum run named.vr    # mount core.io.fs.{metadata, Metadata} -> size=10
```

y con el archivo de prueba reescrito a tres bytes, ambas responden `size=3`,
de modo que el número sigue al archivo y no a la forma del registro.

La regresión está fijada mediante
`vcs/specs/L2-standard/stdlib/io/metadata/metadata_len_without_naming_the_type.vr`,
que valida ambas escrituras contra un archivo de diez bytes. Diez se elige
deliberadamente: un archivo de prueba de un byte haría idénticas la respuesta correcta
y la antigua incorrecta, y la especificación pasaría en ambos mundos.

Aún puedes preferir nombrar el tipo en el `mount` — documenta lo que
usa el archivo — pero ya nada depende de ello.

:::

```verum
let md = fs.metadata(path)?;
// `modified_secs` / `accessed_secs` / `created_secs` devuelven segundos como
// un Int — no existe `modified()`. `permissions()` devuelve un
// `Permissions`, no un número, así que pídele su `mode()` antes de
// formatearlo en octal.
print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

let t = md.file_type();
if t.is_file()    { ... }
if t.is_dir()     { ... }
if t.is_symlink() { ... }
```

## Enlaces simbólicos {#symbolic-links}

```verum
fs.symlink(target, link_path)?;                       // crear

let metadata = fs.symlink_metadata(path)?;           // no sigue el enlace
let target   = fs.read_link(path)?;                  // → Path
```

## Permisos {#permissions}

```verum
// `Permissions` se construye A PARTIR DE un modo, no se muta hacia uno: su superficie
// es `from_mode`, `mode`, `readonly`, `set_readonly`. No existe
// `set_mode` en él, ni tampoco un auxiliar `fs.set_mode`.
fs.set_permissions(path, Permissions.from_mode(0o644))?;

// Lee el modo actual, activa un bit y vuelve a escribirlo:
let mode = fs.metadata(path)?.permissions().mode();
fs.set_permissions(path, Permissions.from_mode(mode | 0o111))?;   // +x
```

## Archivos mapeados en memoria {#memory-mapped-files}

:::caution{title="No disponible"}
No existe `core.io.mmap`. `core/io/` contiene `buffer`, `engine`, `file`,
`fs`, `mod`, `path`, `process`, `protocols` y `stdio` — el módulo
que esta sección solía indicarte montar nunca ha existido, y tampoco
`Mmap` ni `MmapMut`. El único código de mapeo en el árbol es `MmapPolicy`
del VFS de SQLite, que decide un tamaño y no mapea nada.

Hasta que llegue una API de mapeo, lee archivos grandes mediante `BufReader` y un
bucle por fragmentos. Cuesta las llamadas a `read` que el mapeo habría ahorrado,
y funciona hoy:

```verum
fn scan_chunks(path: &Path) -> IoResult<()> using [FileSystem] {
    let file = File.open(path)?;
    let mut reader = BufReader.with_capacity(64 * 1024, file);
    let mut chunk: [Byte; 4096] = [0; 4096];
    loop {
        // `&mut chunk[..]`, no `&mut chunk` — el slice es lo que toma `read`,
        // y el arreglo desnudo coacciona a uno vacío.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        process(&chunk[..n]);
    }
    Result.Ok(())
}
```
:::

## E/S asíncrona {#async-i-o}

Para servidores de alto rendimiento, usa las variantes `_async`:

La superficie asíncrona es un TIPO SEPARADO — `AsyncFile` — no métodos
`_async` añadidos a `File`:

```verum
mount core.io.file.{AsyncFile};
mount core.io.buffer.{BufReader};

async fn count_errors_async(path: &Text) -> IoResult<Int>
    using [FileSystem]
{
    let file = AsyncFile.open(path).await?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

`AsyncFile.open` / `.create` / `.open_with_options` planifican la llamada al sistema
en el pool de E/S; los métodos de instancia `.read`, `.write`, `.read_to_end`,
`.read_to_string`, `.write_all`, `.flush`, `.sync_all` y `.seek` son
todos `async` y ceden el control cuando los datos no están listos. Para un archivo completo en una sola
llamada existen cuatro funciones libres que omiten el manejador por completo:

```verum
public async fn read_to_string_async(path: &Text) -> IoResult<Text>;
public async fn read_async(path: &Text)           -> IoResult<List<Byte>>;
public async fn write_async(path: &Text, contents: &Text)      -> IoResult<()>;
public async fn write_bytes_async(path: &Text, contents: &[Byte]) -> IoResult<()>;
```

No existe `File.open_async` — el
`File` síncrono tiene `open` / `create` / `create_new` / `options` y
nada asíncrono — y la apertura asíncrona toma un `&Text`, no un `&Path`.

## Manejo de errores {#error-handling}

Variantes comunes de `IoError` para E/S de archivos:

| Variante                | Causa                                                  |
|-------------------------|--------------------------------------------------------|
| `NotFound`              | La ruta no existe.                                     |
| `PermissionDenied`      | Falta bit de lectura/escritura/ejecución.              |
| `AlreadyExists`         | `File.create` con `create_new(true)` en ruta existente.|
| `InvalidData`           | Falló la validación UTF-8 en `read_to_string`.         |
| `IsADirectory`          | `File.open` sobre un directorio.                       |
| `NotADirectory`         | Llamada al sistema de directorio sobre un archivo.     |
| `StorageFull`           | No queda espacio en el dispositivo.                    |
| `QuotaExceeded`         | Cuota de usuario excedida.                             |
| `InvalidFilename`       | Secuencia ilegal de bytes en la ruta.                  |
| `Interrupted`           | Una señal interrumpió la llamada al sistema.           |

`IoError` implementa `Display`, por lo que `f"{e}"` devuelve un mensaje legible.
Consulta [language/error-handling](/es/docs/language/error-handling) para ver la
escala completa.

## Pruebas con un sistema de archivos virtual {#testing-with-a-virtual-filesystem}

El simulacro `MemoryFs` reemplaza al contexto real `FileSystem` en pruebas:

```verum
let fs = MemoryFs.new()
    .with_file("/etc/config.toml", b"key = 1")
    .with_dir("/var/log");

provide FileSystem = fs in {
    let text = fs.read_to_string(path#"/etc/config.toml")?;
    assert_eq(text, "key = 1");
}
```

## Véase también {#see-also}

- **[`stdlib/io`](/es/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  manejadores de archivo asíncronos, mmap.
- **[`stdlib/text`](/es/docs/stdlib/text)** — `Text.from_utf8`, iteración
  de líneas, auxiliares de codificación.
- **[`stdlib/sys`](/es/docs/stdlib/sys)** — rutas, entorno, descriptores
  de archivo.
- **[Tutorial de herramienta CLI](/es/docs/tutorials/cli-tool)** — un proyecto que
  combina E/S de archivos con configuración y generación de informes.
