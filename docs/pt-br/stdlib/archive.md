---
sidebar_position: 5
title: arquivamento
description: "Crie e valide arquivos tar USTAR/GNU/PAX (core.archive.tar), inspecione visualizações ArchiveEntry e TarEntry, imponha leitura estrita limitada e componha com core.compress."
status: partial
status_detail: "Escrita tar USTAR/GNU/PAX, leitura estrita limitada, viagens de ida e volta universais Archive/TarFormat e composição de pipeline gzip são cobertas no interpretador em core-tests/archive/{tar,mod}; paridade AOT nativa e formatos zip/ar/cpio continuam sendo acompanhados."
locale: "pt-br"
canonicalId: "stdlib/archive"
canonicalSha256: "8e784b7f56b96964"
slug: "/pt-br/docs/stdlib/archive"
---

# `core.archive` — Empacotamento de arquivos {#core-archive-file-archive-packaging}

`core.archive` fornece empacotamento de arquivos multiarquivo no **Ring 4 (language-services)**. Ele separa o empacotamento (`List<Entry> -> List<Byte>`) da compressão de fluxo de bytes ([`core.compress`](/pt-br/docs/stdlib/compress)): `core.archive.tar` lê e escreve fluxos tar não comprimidos, e os chamadores encapsulam ou desencapsulam camadas gzip ou zstd explicitamente.

Use `core.archive.tar.read_archive_strict` com `TarReadLimits` explícitos sempre que ler arquivos não confiáveis. Ele valida o enquadramento completo, limites numéricos, extensões e preenchimento com zeros antes de retornar qualquer entrada.

## Estrutura de módulos {#module-layout}

| Módulo | Exportações |
| --- | --- |
| `core.archive` | `public module tar`, protocolo `Archive`, `ArchiveEntry` (e getters), `ArchiveEntryKind`, `ArchiveAlgorithm`, `ArchiveError`, `TarFormat`, `tar_format`, `adapter_for`, `tar_entry_to_universal`, `universal_to_tar_entry`, `archive_algorithm_tag`, `archive_algorithm_extensions`, construtores universais (`entry_for_file`, `entry_for_directory`, `entry_for_symlink`), reexportações sem prefixo `TarEntry`/`EntryType`/`TarError`/`TarReadLimits`/`TarReadLimit`/`TarReadError` e reexportações de funções com prefixo `tar_` (`tar_read_archive`, `tar_read_archive_strict`, `tar_write_archive` e construtores de entradas) de `core.archive.tar`. |
| `core.archive.tar` | `TarEntry` (e getters), `EntryType`, `entry_type_byte`, `TarError`, `TarReadLimits`, `TarReadLimit`, `TarReadError`, `read_archive_strict`, `read_archive`, `write_archive`, `entry_for_file`, `entry_for_directory`, `entry_for_symlink`, `entry_for_symlink_with_mode`, `entry_for_hardlink`. |

## Escolhendo uma API de arquivamento {#choosing-an-archive-api}

| Necessidade | API | Observações de segurança / limites |
| --- | --- | --- |
| Ler arquivos tar não confiáveis ou fornecidos externamente | `read_archive_strict(bytes, &limits)` | Impõe `TarReadLimits` explícitos (bytes de entrada, entradas, conteúdo, extensões PAX, preenchimento final) antes de retornar qualquer entrada |
| Ler buffers tar internos confiáveis | `read_archive(bytes)` | Decodificador de conveniência sem ajuste personalizado de orçamento de recursos |
| Escrever arquivos tar portáteis (incluindo caminhos longos) | `write_archive(&entries)` | Emite cabeçalhos USTAR com dois blocos finais de zeros; antepõe automaticamente cabeçalhos PAX quando os caminhos excedem 155 + 100 bytes |
| Produzir ou desempacotar pacotes `.tar.gz` / `.tar.zst` | `core.archive.tar` + [`core.compress`](/pt-br/docs/stdlib/compress) (`Gzip` / `Zstd`) | Sempre limite a saída da descompressão primeiro (`Gzip.decode_single` / `Zstd.decode`) e depois passe os bytes descomprimidos para `read_archive_strict` |
| Escrever pipelines de arquivamento independentes de formato | Protocolo `Archive` + `TarFormat` / `adapter_for` | Usa abstrações universais `ArchiveEntry`, `ArchiveEntryKind` e `ArchiveAlgorithm` |

## Início rápido: criar e verificar estritamente um arquivo tar {#quick-start}

Este programa completo constrói um arquivo tar contendo uma entrada binária e o valida com `TarReadLimits` explícitos (execute com `verum run --tier interpret`):

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, read_archive_strict, write_archive,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();

    let limits = TarReadLimits {
        max_input_bytes: 4096,
        max_entries: 1,
        max_entry_bytes: 3,
        max_total_content_bytes: 3,
        max_extensions: 0,
        max_extension_bytes: 0,
        max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

## Compondo `core.archive` com `core.compress` (`.tar.gz` / `.tar.zst`) {#composing-core-archive-with-core-compress-tar-gz-tar-zst}

`core.archive` mantém intencionalmente a compressão ortogonal. Para produzir e desempacotar com segurança um pacote `.tar.gz`, codifique os bytes tar com `core.compress.mod_gzip.Gzip.encode` na escrita e decodifique com um `Gzip.decode_single` limitado antes de passar os bytes descomprimidos a `read_archive_strict` na leitura:

```verum
mount core.archive.tar.{
    TarEntry, TarReadError, TarReadLimits, entry_for_file,
    read_archive_strict, write_archive,
};
mount core.compress.mod_gzip.Gzip;

fn pack_tar_gz(entries: &List<TarEntry>) -> List<Byte> {
    let tar_bytes = write_archive(entries).unwrap();
    let mut gz_out: List<Byte> = List.new();
    let _ = Gzip.encode(tar_bytes.as_slice(), 6, &mut gz_out).unwrap();
    gz_out
}

fn unpack_tar_gz(
    gz_bytes: &[Byte],
    max_uncompressed: Int,
    limits: &TarReadLimits,
) -> Result<List<TarEntry>, TarReadError> {
    let mut tar_bytes: List<Byte> = List.new();
    let _ = Gzip.decode_single(gz_bytes, max_uncompressed, &mut tar_bytes).unwrap();
    read_archive_strict(tar_bytes.as_slice(), limits)
}
```

Troque `Gzip.encode` / `Gzip.decode_single` por `core.compress.mod_zstd.Zstd.encode` / `Zstd.decode` para produzir e verificar pacotes `.tar.zst` com a mesma disciplina de limitação em dois estágios.

## `core.archive.tar` — Entradas tar, tipos e escrita {#core-archive-tar-tar-entries-types-and-writing}

### Campos e visualizações emprestadas de `TarEntry` {#tarentry-borrowed-views}

Todos os dez campos de `TarEntry` (`public path: Text`, `public mode: Int`, `public uid: Maybe<Int>`, `public gid: Maybe<Int>`, `public uname: Text`, `public gname: Text`, `public mtime: Int`, `public entry_type: EntryType`, `public content: List<Byte>`, `public size: Int`) são `public`, e `TarEntry` também fornece métodos de visualização emprestada para que chamadores possam inspecionar caminhos, tipos e payloads binários por referência sem copiar:

| Método | Tipo de retorno | Significado |
| --- | --- | --- |
| `path()` | `&Text` | Caminho no arquivo usando separadores `/` (não validado; chamadores devem normalizar/filtrar antes da extração em disco). |
| `entry_type()` | `&EntryType` | Arquivo regular, diretório, symlink/hardlink (carregando destino `&Text`) ou tipo especial tar. |
| `content()` | `&List<Byte>` | Payload binário exato (não vazio apenas para arquivos regulares). |
| `mode()` | `Int` | Bits de modo POSIX (por exemplo `0o644` ou `0o755`). |
| `mtime()` | `Int` | Hora de modificação em segundos Unix. |

### `EntryType` e construtores {#entrytype-and-constructors}

`EntryType` possui nove variantes (`RegularFile`, `Directory`, `Symlink(Text)`, `Hardlink(Text)`, `CharDevice`, `BlockDevice`, `Fifo`, `PaxExtendedHeader`, `PaxGlobalHeader`), mapeadas para bytes ASCII canônicos de typeflag USTAR (`'0'`, `'5'`, `'2'`, `'1'`, `'3'`, `'4'`, `'6'`, `'x'`, `'g'`) via `entry_type_byte(&EntryType) -> Byte`.

| Construtor (`core.archive.tar`) | Assinatura | Observações |
| --- | --- | --- |
| `entry_for_file` | `(path: Text, content: List<Byte>, mode: Int, mtime: Int) -> TarEntry` | Arquivo regular; define `size = content.len()`, `uid/gid = Some(0)`. |
| `entry_for_directory` | `(path: Text, mode: Int, mtime: Int) -> TarEntry` | Entrada de diretório com conteúdo vazio. |
| `entry_for_symlink` | `(path: Text, target: Text, mtime: Int) -> TarEntry` | Symlink usando modo convencional `0o777`. |
| `entry_for_symlink_with_mode` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Symlink preservando um modo POSIX explícito. |
| `entry_for_hardlink` | `(path: Text, target: Text, mode: Int, mtime: Int) -> TarEntry` | Hardlink armazenando `target` sem acesso ao sistema de arquivos. |

`write_archive(entries: &List<TarEntry>) -> Result<List<Byte>, TarError>` emite cabeçalhos USTAR com dois blocos de zeros finais de 512 bytes. Caminhos que não podem ser divididos em um limite `/` em um prefixo de 155 bytes e nome de 100 bytes recebem automaticamente um cabeçalho estendido PAX local precedente carregando `path`.

`TarError` (9 variantes, implementando `Display`, `Debug`, `Clone`, `PartialEq` e `Eq`): `TruncatedArchive`, `BadMagic`, `InvalidNumeric(Text)`, `InvalidChecksum`, `UnsupportedTypeflag(Byte)`, `NameTooLong`, `PaxParseError(Text)`, `InvalidUtf8`, `UnexpectedEof`.

## Leitura estrita de fluxo completo {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits) -> Result<List<TarEntry>, TarReadError>` valida um buffer tar não comprimido inteiro em relação a um perfil explícito e um orçamento de recursos antes de retornar qualquer entrada.

**Perfil aceito:**

- Cabeçalhos exatos USTAR (`"ustar\000"`) e GNU (`"ustar  \0"`) de 512 bytes com checksums verificados e campos numéricos octais não negativos ou binários GNU.
- Arquivos regulares (`'0'` / NUL), diretórios (`'5'`), hard links (`'1'`) e links simbólicos (`'2'`).
- Extensões GNU de caminho longo (`'L'`) e link longo (`'K'`) (devem terminar com um único NUL e não conter nenhum NUL embutido).
- No máximo um cabeçalho PAX local (`'x'`) por entrada, restrito a `path`, `linkpath`, `size`, `uid`, `gid`, `uname`, `gname` e `mtime` inteiro. O `size` PAX rege o payload e o preenchimento da entrada, nunca o corpo do próprio cabeçalho de extensão.

**Entradas rejeitadas:**

- PAX global (`'g'`), arquivos esparsos, dispositivos de caractere/bloco, FIFOs, typeflags desconhecidos e chaves PAX desconhecidas.
- Texto não UTF-8, NUL embutido em extensões, sobrescritas GNU/PAX duplicadas ou conflitantes, extensões órfãs, entradas que não são arquivo com payload não nulo, números negativos ou fracionários e campos binários GNU com o bit de sinal definido.
- Preenchimento de payload não nulo, blocos terminadores de zeros ausentes ou isolados e dados residuais não nulos ou desalinhados em relação ao tamanho de bloco.

### `TarReadLimits`, `TarReadLimit` e `TarReadError` {#tarreadlimits-tarreadlimit-and-tarreaderror}

Todo campo de `TarReadLimits` é público e deve ser não negativo (`0` proíbe aquele recurso; mesmo um arquivo vazio válido requer `max_input_bytes >= 1024` para os dois blocos terminadores de zeros). `TarReadLimits` implementa `Default` (64 MiB de entrada/conteúdo total, 10.000 entradas/extensões, 16 MiB por entrada, 1 MiB de bytes de extensão, 4 KiB de texto, 10 KiB de preenchimento residual), `Clone`, `PartialEq`, `Eq` e `Debug`:

| Campo de `TarReadLimits` | Variante `TarReadLimit` correspondente | Orçamento controlado |
| --- | --- | --- |
| `max_input_bytes` | `InputBytes` | Comprimento total do buffer de entrada não comprimido. |
| `max_entries` | `EntryCount` | Entradas retornadas (excluindo cabeçalhos de extensão). |
| `max_entry_bytes` | `EntryBytes` | Tamanho de payload de qualquer entrada única retornada. |
| `max_total_content_bytes` | `TotalContentBytes` | Bytes de payload combinados entre todas as entradas retornadas. |
| `max_extensions` | `ExtensionCount` | Número de cabeçalhos de extensão PAX / GNU. |
| `max_extension_bytes` | `ExtensionBytes` | Bytes de payload combinados entre todos os cabeçalhos de extensão. |
| `max_text_bytes` | `TextBytes` | Comprimento em bytes de qualquer caminho, destino de link ou string de proprietário decodificada. |
| `max_trailing_padding_bytes` | `TrailingPaddingBytes` | Blocos inteiros de zeros permitidos após os dois blocos finais obrigatórios. |

`TarReadLimit` implementa `Clone`, `PartialEq` e `Eq`. `TarReadError` (11 variantes, implementando `Display`, `Debug`, `Clone`, `PartialEq` e `Eq`): `Format(TarError)`, `InvalidLimits`, `LimitExceeded(TarReadLimit)`, `InvalidPadding`, `MissingTerminator`, `InvalidTerminator`, `TrailingData`, `InvalidExtension(Text)`, `ConflictingExtension(Text)`, `OrphanExtension`, `UnsupportedPaxKey(Text)`.

### Admissão na aplicação e o leitor permissivo {#application-admission-and-the-permissive-reader}

:::caution{title="Validação estrita de formato não é segurança de extração"}
`read_archive_strict` valida apenas o enquadramento de rede e os limites de recursos. Antes de extrair um arquivo não confiável para o disco, as aplicações devem rejeitar de forma independente caminhos absolutos, componentes de travessia `..`, caminhos de arquivo/diretório duplicados ou conflitantes e symlinks ou hardlinks indesejados, além de limitar a expansão comprimida antes da análise tar. Veja [arquivos de código-fonte](/pt-br/docs/tooling/cog-packages#source-archive) para verificações de publicação de Cog.
:::

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` mantém o comportamento permissivo legado de enquadramento (tolerando blocos finais ausentes e cabeçalhos PAX globais sem limites de recursos). `TarFormat.unpack` delega para `read_archive`; chame `read_archive_strict` diretamente sempre que validação estrita de admissão for necessária.

## Protocolo universal `Archive` e `ArchiveEntry` {#universal-archive-protocol-and-archiveentry}

`core.archive` define uma camada neutra em formato sobre `ArchiveEntry` e o protocolo `Archive`:

```verum
public type Archive is protocol {
    fn algorithm(&self) -> ArchiveAlgorithm;
    fn pack(&self, entries: &List<ArchiveEntry>) -> Result<List<Byte>, ArchiveError>;
    fn unpack(&self, bytes: &[Byte]) -> Result<List<ArchiveEntry>, ArchiveError>;
};
```

### Acessores e construtores de `ArchiveEntry` {#archiveentry-accessors-and-constructors}

`ArchiveEntry` armazena seus campos de forma privada e expõe cinco acessores somente leitura:

| Método | Tipo de retorno | Significado |
| --- | --- | --- |
| `path()` | `&Text` | Caminho da entrada dentro do arquivo. |
| `mode()` | `Int` | Bits de modo POSIX (por exemplo `0o644`). |
| `mtime()` | `Int` | Hora de modificação em segundos Unix (`0` se não definida). |
| `kind()` | `&ArchiveEntryKind` | `ArchiveRegularFile`, `ArchiveDirectory`, `ArchiveSymlink(Text)` ou `ArchiveHardlink(Text)`. |
| `content()` | `&List<Byte>` | Bytes de payload do arquivo (não vazio para arquivos regulares). |

Construa entradas universais com `core.archive.{entry_for_file, entry_for_directory, entry_for_symlink}` (a raiz também reexporta os construtores específicos de tar como `tar_entry_for_file`, `tar_entry_for_directory`, `tar_entry_for_symlink`, `tar_entry_for_symlink_with_mode`, `tar_entry_for_hardlink`, `tar_read_archive` e `tar_write_archive`).

### Exemplo prático de `Archive` universal {#universal-archive-worked-example}

```verum
mount core.archive.{
    Archive, ArchiveEntry, ArchiveEntryKind, ArchiveError,
    entry_for_directory, entry_for_file, tar_format,
};

fn roundtrip_universal() -> Result<(), ArchiveError> {
    let entries: List<ArchiveEntry> = [
        entry_for_directory("src", 0o755, 0),
        entry_for_file("src/main.vr", "fn main() {}".as_bytes().to_list(), 0o644, 0),
    ];

    let fmt = tar_format();
    let archive_bytes = fmt.pack(&entries)?;
    let decoded = fmt.unpack(archive_bytes.as_slice())?;

    assert_eq(decoded.len(), 2);
    assert_eq(*decoded[0].path(), "src");
    assert_eq(decoded[0].mode(), 0o755);
    assert(decoded[0].kind() is ArchiveEntryKind.ArchiveDirectory);
    assert_eq(*decoded[1].path(), "src/main.vr");
    assert_eq(decoded[1].mtime(), 0);
    assert(!decoded[1].content().is_empty());
    Result.Ok(())
}
```

### Conversão `TarEntry` ↔ `ArchiveEntry` {#tarentry-archiveentry-conversion}

| Função | Assinatura | Observações |
| --- | --- | --- |
| `tar_entry_to_universal` | `fn tar_entry_to_universal(t: &TarEntry) -> Result<ArchiveEntry, ArchiveError>` | Preserva caminho, modo, mtime, conteúdo e destinos de link suportados. Rejeita tipos de dispositivo, FIFO e PAX com `ArchiveError.InvalidEntry`. Descarta `uid`, `gid`, `uname` e `gname`. |
| `universal_to_tar_entry` | `fn universal_to_tar_entry(e: &ArchiveEntry) -> TarEntry` | Reconstrói um `TarEntry` com metadados padrão de proprietário (`uid/gid = Some(0)`, `uname`/`gname` vazios). |

### Despacho de algoritmo {#algorithm-dispatch}

`tar_format() -> TarFormat` constrói o adaptador tar concreto que implementa `Archive`. `adapter_for(a: ArchiveAlgorithm) -> Result<Heap<dyn Archive>, ArchiveError>` retorna `ArchiveError.UnsupportedAlgorithm` para formatos não implementados; observe que a coerção dinâmica `Heap<dyn Archive>` pode falhar na verificação estrita de código-fonte, portanto prefira `tar_format()` diretamente.

| `ArchiveAlgorithm` | `archive_algorithm_tag` | `archive_algorithm_extensions` | Adaptador concreto |
| --- | --- | --- | --- |
| `Tar` | `"tar"` | `["tar"]` | `TarFormat` |
| `Zip` | `"zip"` | `["zip", "jar"]` | Não implementado (`UnsupportedAlgorithm`) |
| `Ar` | `"ar"` | `["a", "ar"]` | Não implementado (`UnsupportedAlgorithm`) |
| `Cpio` | `"cpio"` | `["cpio"]` | Não implementado (`UnsupportedAlgorithm`) |

`ArchiveEntry`, `ArchiveEntryKind`, `ArchiveAlgorithm` e `ArchiveError` implementam todos `Clone`, `PartialEq` e `Eq`; `TarFormat` implementa `Default`, `Clone` e `Debug`. `ArchiveError` também implementa `Display` e `Debug`: `Format(Text)`, `UnsupportedAlgorithm(ArchiveAlgorithm)`, `InvalidEntry(Text)`.

## Status {#status}

| Arquivo | Status | Observações |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/archive/mod](https://github.com/verum-lang/verum/tree/main/core-tests/archive/mod) — protocolo universal `Archive`, `TarFormat`, `ArchiveEntry`, conversões, `TarReadLimits.default()` e composição `.tar.gz` cobertos no interpretador. |
| `tar.vr` | **partial** | [core-tests/archive/tar](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar) — escritor USTAR/GNU/PAX, leitor estrito limitado, visualizações de entradas e taxonomia de erros cobertos no interpretador. |

## Veja também {#see-also}

- [`core.compress`](/pt-br/docs/stdlib/compress) — codecs gzip, Brotli, Zstd e LZ4 compostos ao redor de fluxos de arquivo.
- [`core.encoding`](/pt-br/docs/stdlib/encoding) — formatos de serialização de dados estruturados.
- [`core.io`](/pt-br/docs/stdlib/io) — primitivas de E/S de fluxo de bytes.
- [Arquivos de código-fonte Cog](/pt-br/docs/tooling/cog-packages#source-archive) — layout de pacotes de arquivo e verificações de manifesto.
