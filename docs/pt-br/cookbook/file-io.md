---
title: E/S de arquivos
description: Leia, escreva, faça streaming, inspecione metadados e percorra arquivos — de forma síncrona e assíncrona.
locale: "pt-br"
canonicalId: "cookbook/file-io"
canonicalSha256: "0b93d94d240b426c"
slug: "/pt-br/docs/cookbook/file-io"
---

# E/S de arquivos {#file-i-o}

Verum divide as operações de arquivo entre dois módulos complementares em `core.io`:

- `core.io.file` (`File`, `OpenOptions`, `AsyncFile` e funções utilitárias
  como `read`, `read_to_string`, `write`, `write_bytes`,
  `read_async`, `read_to_string_async`, `write_async`,
  `write_bytes_async`) aceita caminhos como `&Text`.
- `core.io.fs` (`read`, `read_to_string`, `write`, `write_str`,
  `copy`, `rename`, `remove_file`, `remove_dir`, `remove_dir_all`,
  `read_dir`, `walk_dir`, `metadata`, `symlink`, `symlink_metadata`,
  `read_link`, `set_permissions`) aceita caminhos como `&Path`.

Consulte [`stdlib/io`](/pt-br/docs/stdlib/io) para obter a referência completa da API.

## Início rápido {#quick-start}

Escreva texto UTF-8 com `core.io.file.write`, leia-o de volta com
`read_to_string`, verifique o conteúdo e remova o arquivo temporário via
`core.io.fs.remove_file`:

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

## Ler um arquivo linha por linha {#read-a-file-line-by-line}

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

:::caution{title="Limitação conhecida — BufReader.lines() em AOT"}
O interpretador lê todas as linhas, enquanto um binário AOT falha dentro de
`BufReader.read_until` na primeira iteração ao percorrer
`reader.lines()`. A iteração orientada a linhas com `BufReader.lines()` é
atualmente suportada apenas no interpretador. `fs.read_to_string` seguido por
`Text.lines()` funciona em ambos os níveis, e `reader.next_line()` evita o
caminho de iteração por fatias de `BufRead.read_until`.
:::

`BufReader.new(file)` envolve o leitor em um buffer de 8 KiB por padrão;
para cargas sequenciais grandes, aloque um buffer maior:

```verum
mount core.io.file.File;
mount core.io.buffer.BufReader;
mount core.io.IoResult;

fn open_large_reader(path: &Text) -> IoResult<BufReader<File>> {
    let file = File.open(path)?;
    Result.Ok(BufReader.with_capacity(64 * 1024, file))
}
```

## Ler o arquivo inteiro de uma vez {#read-the-whole-file-at-once}

Quando um arquivo cabe confortavelmente na memória, use os auxiliares diretos em
`core.io.fs` (que recebem `&Path`) ou `core.io.file` (que recebem `&Text`):

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn read_all_forms(path: &Path) -> IoResult<List<Text>> {
    // Bytes:
    let _bytes: List<Byte> = fs.read(path)?;

    // Texto (valida UTF-8 — retorna InvalidData se inválido):
    let text: Text = fs.read_to_string(path)?;

    // Linhas — materializadas avidamente:
    let lines: List<Text> = text.lines().collect();
    Result.Ok(lines)
}
```

Para arquivos maiores que a memória disponível, faça streaming de blocos com `BufReader`
em vez de carregar o arquivo inteiro na memória.

## Escrever um arquivo {#write-a-file}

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
    w.flush()?;                                         // descarrega explicitamente
    Result.Ok(())
}
```

### Escritas atômicas {#atomic-writes}

Uma falha entre `File.create` e `flush` deixa um arquivo parcial. Para
dados críticos, escreva em um arquivo irmão, descarregue e sincronize-o em disco e
renomeie-o para o destino final — o POSIX garante que a renomeação é atômica dentro do mesmo
sistema de arquivos:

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
        w.flush()?;                                     // buffer -> File
        w.get_ref().sync_data()?;                       // File -> disco
    }
    fs.rename(&tmp.as_path(), path)?;                   // atômico
    Result.Ok(())
}
```

`sync_data` solicita ao sistema operacional que descarregue os dados do arquivo para o armazenamento estável; sem
ele, os bytes podem permanecer apenas no cache de páginas do sistema operacional depois que `flush` retorna.

## Anexar a um arquivo {#append-to-a-file}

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

## Armadilha — esquecer de descarregar o buffer (flush) {#pitfall-forgetting-to-flush}

A implementação de `Drop` de `BufWriter` realiza uma descarga de melhor esforço,
descartando qualquer erro de E/S (`let _ = self.flush_buf()`). Para escritas
críticas, sempre chame `.flush()?` antes de o escritor sair de escopo para que os
erros sejam propagados:

```verum
mount core.io.file.File;
mount core.io.buffer.BufWriter;
mount core.io.IoResult;

fn write_checked(path: &Text, data: &[Byte]) -> IoResult<()> {
    let mut w = BufWriter.new(File.create(path)?);
    w.write_all(data)?;
    w.flush()?;                                         // propaga erros
    Result.Ok(())
}
```

## Copiar, renomear, remover {#copy-rename-remove}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn manage_files(src: &Path, dst: &Path, dir: &Path) -> IoResult<()> {
    let _copied_bytes = fs.copy(src, dst)?;
    fs.rename(src, dst)?;                               // atômico dentro do mesmo fs
    fs.remove_file(dst)?;
    fs.remove_dir(dir)?;                                // falha se não estiver vazio
    fs.remove_dir_all(dir)?;                            // recursivo
    Result.Ok(())
}
```

## Listar um diretório {#list-a-directory}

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

`read_dir` retorna um iterador em streaming `ReadDir` em vez de
materializar uma `List`. Chame `entry.path()` para obter seu `Path`,
`entry.file_name()` para `&Text`, `entry.file_type()` para `FileType` e
`entry.metadata()?` para `Metadata`.

### Percurso recursivo {#recursive-walk}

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

`DirEntry.file_type()` retorna `FileType` diretamente (não um `IoResult`).

## Metadados de arquivo {#file-metadata}

```verum
mount core.io.fs;
mount core.io.path.Path;
mount core.io.IoResult;

fn inspect_file(path: &Path) -> IoResult<()> {
    let md = fs.metadata(path)?;
    // `modified_secs` / `accessed_secs` / `created_secs` retornam segundos Unix como `Int`.
    // `permissions()` retorna `Permissions`; chame `.mode()` para obter os bits numéricos de modo.
    print(f"size={md.len()} modified={md.modified_secs()} mode={md.permissions().mode():o}");

    let t = md.file_type();
    if t.is_file()    { print("regular file"); }
    if t.is_dir()     { print("directory"); }
    if t.is_symlink() { print("symlink"); }
    Result.Ok(())
}
```

## Links simbólicos {#symbolic-links}

```verum
mount core.io.fs;
mount core.io.path.{Path, PathBuf};
mount core.io.IoResult;

fn inspect_symlink(target: &Path, link_path: &Path) -> IoResult<PathBuf> {
    fs.symlink(target, link_path)?;                     // cria link simbólico
    let _meta = fs.symlink_metadata(link_path)?;        // não segue o link
    fs.read_link(link_path)                             // retorna IoResult<PathBuf>
}
```

## Permissões {#permissions}

```verum
mount core.io.fs;
mount core.io.fs.Permissions;
mount core.io.path.Path;
mount core.io.IoResult;

fn make_executable(path: &Path) -> IoResult<()> {
    // Construa `Permissions` via `Permissions.from_mode(mode)`.
    fs.set_permissions(path, Permissions.from_mode(0o644))?;

    // Leia o modo atual, ative os bits de execução e grave de volta:
    let mode = fs.metadata(path)?.permissions().mode();
    fs.set_permissions(path, Permissions.from_mode(mode | 0o111))
}
```

## Arquivos mapeados em memória {#memory-mapped-files}

:::caution{title="Não disponível"}
`core.io` não inclui um módulo de mapeamento em memória (`core.io.mmap`,
`Mmap` e `MmapMut` não existem). Para percorrer arquivos grandes sem carregá-los
todos de uma vez, leia blocos de tamanho fixo através de `BufReader`:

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
        // Passe uma subfatia de bytes `&mut chunk[..]` para `read`.
        let n = reader.read(&mut chunk[..])?;
        if n == 0 { break; }
        total += n;
    }
    Result.Ok(total)
}
```
:::

## E/S assíncrona {#async-i-o}

`core.io.file` expõe `AsyncFile` como um tipo de handle dedicado ao lado de
quatro funções livres assíncronas diretas (`read_to_string_async`,
`read_async`, `write_async`, `write_bytes_async`), todas recebendo `&Text`:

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
    // `BufReader<R: Read>` envolve um handle `Read` como `File` e
    // fornece `next_line_async()`.
    let file = File.open(path)?;
    let mut reader = BufReader.new(file);
    let mut count = 0;
    while let Maybe.Some(line) = reader.next_line_async().await? {
        if line.starts_with("ERROR") { count += 1; }
    }
    Result.Ok(count)
}
```

:::note{title="Modelo de execução para AsyncFile e next_line_async"}
`AsyncFile` (`open`, `create`, `open_with_options`, `read`, `write`,
`read_to_end`, `read_to_string`, `write_all`, `flush`, `sync_all`,
`seek`) e `BufReader.next_line_async` envolvem operações síncronas de `File`
e executam na thread de polling. `AsyncFile` não
implementa `Read`, portanto passe `File` (ou `FdReader`) para `BufReader.new`. Para
polling de E/S não bloqueante da plataforma (`io_uring` no Linux, `kqueue` no
macOS, `IOCP` no Windows), use `core.io.engine` diretamente.
:::

Funções livres assíncronas diretas em `core.io.file`:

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

## Tratamento de erros {#error-handling}

`IoError` é um alias de tipo para `StreamError { kind: IoErrorKind, message: Maybe<Text> }`.
Inspecione `e.kind()` em relação a `core.io.IoErrorKind`:

| Variante de `IoErrorKind` | Causa típica de E/S de arquivo |
|---|---|
| `NotFound` | O caminho não existe (`ENOENT`). |
| `PermissionDenied` | Permissão de leitura, escrita ou execução ausente (`EACCES`). |
| `AlreadyExists` | `create_new(true)` em um caminho já existente (`EEXIST`). |
| `InvalidInput` | Caminho, flag ou argumento inválido (`EINVAL`). |
| `InvalidData` | UTF-8 inválido encontrado em `read_to_string` ou `next_line`. |
| `Interrupted` | Um sinal interrompeu a syscall (`EINTR`). |
| `UnexpectedEof` | Fim de arquivo atingido antes de concluir uma leitura. |
| `WriteZero` | Chamada de escrita concluída com zero bytes gravados. |
| `OutOfMemory` | Esgotamento de alocação ou memória do kernel (`ENOMEM`). |
| `Unsupported` | Operação não suportada no alvo atual. |
| `Other` | Erro de SO ou de E/S não classificado (verifique `e.message()`). |

`IoError` implementa `Display`, portanto `f"{e}"` produz um diagnóstico
legível. Consulte [language/error-handling](/pt-br/docs/language/error-handling)
para padrões de propagação de erros.

## Testando com um sistema de arquivos virtual {#testing-with-a-virtual-filesystem}

`core.io.fs` e `core.io.file` invocam chamadas ao sistema de arquivos do SO diretamente.
Quando você quiser que testes unitários isolem o acesso ao sistema de arquivos sem tocar
no disco, programe contra o contexto padrão `FileSystem` em
`core.context.standard` (`read_text`, `read_bytes`, `write_text`,
`write_bytes`, `exists`, `remove`, `list_dir`, `create_dir`). A
biblioteca padrão não traz um provedor em memória embutido, portanto os testes
fornecem sua própria implementação leve baseada em mapa:

```verum
mount core.context.standard.FileSystem;

type InMemoryFs is {
    files: Map<Text, Text>,
};

fn load_config() -> Result<Text, Text> using [FileSystem] {
    FileSystem.read_text("/etc/config.toml")
}
```

Vincule sua implementação de teste com `provide FileSystem = ... in { ... }`
para que chamadores tipados com `using [FileSystem]` leiam da memória em vez de
acessar o sistema de arquivos do host.

## Veja também {#see-also}

- **[`stdlib/io`](/pt-br/docs/stdlib/io)** — `Read`, `Write`, `BufRead`,
  `BufReader`, `BufWriter` e `AsyncFile`.
- **[`stdlib/text`](/pt-br/docs/stdlib/text)** — `Text.from_utf8`, iteração
  por linhas e auxiliares de codificação.
- **[`stdlib/sys`](/pt-br/docs/stdlib/sys)** — caminhos, ambiente e descritores
  de arquivo.
- **[Tutorial de ferramenta CLI](/pt-br/docs/tutorials/cli-tool)** — um projeto que
  combina E/S de arquivos com configuração e geração de relatórios.
