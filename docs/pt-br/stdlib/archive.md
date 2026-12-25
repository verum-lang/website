---
sidebar_position: 5
title: arquivamento
description: "Crie arquivos tar, inspecione visualizações de entrada emprestadas e valide fluxos de arquivo completos e limitados."
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/archive"
canonicalSha256: "d864643dbbf15478"
slug: "/pt-br/docs/stdlib/archive"
---

# `core.archive` — Empacotamento de arquivos {#core-archive-file-archive-packaging}

Um arquivo agrupa entradas nomeadas em um único fluxo de bytes. A compressão é separada:
`core.archive.tar` lê e escreve bytes tar; `core.compress.mod_gzip.Gzip`
decodifica bytes gzip antes que esses bytes alcancem o leitor tar.

Use `read_archive_strict` para validação completa da entrada. Ele verifica o enquadramento e
os limites de recursos antes de retornar as entradas. O chamador ainda deve validar caminhos,
tipos de entrada e metadados de aplicação antes de usar um arquivo não confiável.

## Crie e inspecione um arquivo tar {#create-and-inspect-a-tar-archive}

Este programa completo escreve uma entrada de arquivo binário e a lê de volta com limites
explícitos. Execute-o com `verum run --tier interpret` em um projeto.

```verum
mount core.archive.tar.{
    TarEntry, TarReadLimits, entry_for_file, write_archive, read_archive_strict,
};

fn main() {
    let content: List<Byte> = [0_u8, 65_u8, 255_u8];
    let entries: List<TarEntry> = [entry_for_file("payload.bin", content, 0o644, 0)];
    let bytes = write_archive(&entries).unwrap();
    let limits = TarReadLimits {
        max_input_bytes: 4096, max_entries: 1, max_entry_bytes: 3,
        max_total_content_bytes: 3, max_extensions: 0,
        max_extension_bytes: 0, max_text_bytes: 64,
        max_trailing_padding_bytes: 0,
    };
    let decoded = read_archive_strict(bytes.as_slice(), &limits).unwrap();
    assert_eq(decoded.len(), 1);
    assert_eq(*decoded[0].path(), "payload.bin");
    assert_eq(decoded[0].content()[2], 255_u8);
    print("archive verified");
}
```

O exemplo exercita a execução no interpretador. Ele não estabelece suporte AOT
nativo para todas as operações de arquivo.

## Visualizações de entrada emprestadas {#borrowed-entry-views}

`TarEntry` armazena seus campos de forma privada. Os acessores tomam emprestados os valores armazenados;
ler um caminho, tipo ou carga útil não exige copiar a entrada inteira.

| Método | Tipo de retorno | Significado |
|---|---|---|
| `path()` | `&Text` | Caminho no arquivo, com separadores `/`. |
| `entry_type()` | `&EntryType` | Arquivo regular, diretório, link ou outro tipo tar. |
| `content()` | `&List<Byte>` | Carga útil binária exata. |
| `mode()` | `Int` | Bits de modo POSIX. |
| `mtime()` | `Int` | Tempo de modificação em segundos Unix. |

Mantenha uma visualização emprestada dentro do tempo de vida de sua entrada. Faça uma cópia explícita
quando o valor precisar sobreviver a esse proprietário. Inspecione `EntryType.Symlink(target)` e
`EntryType.Hardlink(target)` para ler o destino de um link; um link não é um arquivo regular.

## Construtores e escrita {#constructors-and-writing}

As funções a seguir residem em `core.archive.tar` e retornam `TarEntry`:

| Construtor | Argumentos |
|---|---|
| `entry_for_file` | `path: Text`, `content: List<Byte>`, `mode: Int`, `mtime: Int` |
| `entry_for_directory` | `path: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_symlink` | `path: Text`, `target: Text`, `mtime: Int`; o modo padrão é `0o777`. |
| `entry_for_symlink_with_mode` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |
| `entry_for_hardlink` | `path: Text`, `target: Text`, `mode: Int`, `mtime: Int` |

`write_archive(&List<TarEntry>)` retorna `Result<List<Byte>, TarError>` contendo
bytes tar não comprimidos. Ele não grava arquivos, não comprime o resultado nem concede
permissão para extrair entradas. Para envolver os bytes tar em gzip, passe-os com um
nível de compressão e um buffer de saída para [`Gzip.encode`](/pt-br/docs/stdlib/compress).

## Leitura estrita de fluxo completo {#strict-complete-stream-reading}

`read_archive_strict(bytes: &[Byte], limits: &TarReadLimits)` retorna
`Result<List<TarEntry>, TarReadError>`. Seu perfil suportado inclui:

- Cabeçalhos USTAR e GNU exatos, incluindo números octais não negativos verificados e números binários GNU.
- Arquivos regulares, diretórios, links simbólicos e links físicos (hard links).
- Extensões GNU de caminho longo (`long-path`) e link longo (`long-link`).
- Um cabeçalho PAX local por entrada, com campos `path`, `linkpath`, `size`, `uid`, `gid`,
  `uname`, `gname` e `mtime` inteiro. O `size` do PAX controla a carga útil física
  e o preenchimento da entrada seguinte.

Caminhos e metadados textuais devem estar em UTF-8. O leitor rejeita NUL embutido em
valores de extensão, extensões duplicadas ou conflitantes, extensões órfãs, PAX
global, arquivos esparsos, dispositivos, FIFOs, chaves PAX desconhecidas e sinalizadores
de tipo não suportados. Metadados numéricos negativos ou fracionários são rejeitados.
Números binários GNU ambíguos com o bit de sinal definido são rejeitados.

Toda carga útil precisa de preenchimento completo com zeros. O arquivo deve terminar com dois blocos
de zeros; qualquer entrada restante deve consistir inteiramente em blocos inteiros de zeros
dentro do limite. Nenhuma lista parcial de entradas é retornada quando uma entrada posterior ou byte final falha.

### Limites de recursos {#resource-limits}

Todo campo de `TarReadLimits` é público e obrigatório. Todos os limites são
não negativos; zero proíbe esse recurso. Um arquivo vazio válido ainda precisa de pelo
menos 1024 bytes de entrada para seus dois blocos terminadores.

| Campo | Orçamento |
|---|---|
| `max_input_bytes` | Entrada tar total não comprimida. |
| `max_entries` | Entradas retornadas, excluindo cabeçalhos de extensão. |
| `max_entry_bytes` | Bytes de carga útil de uma entrada retornada. |
| `max_total_content_bytes` | Bytes combinados de carga útil das entradas retornadas. |
| `max_extensions` | Número de cabeçalhos de extensão. |
| `max_extension_bytes` | Bytes combinados de carga útil das extensões. |
| `max_text_bytes` | Comprimento de um campo textual decodificado. |
| `max_trailing_padding_bytes` | Preenchimento com zeros após os blocos finais obrigatórios. |

Falhas de limite retornam `TarReadError.LimitExceeded(TarReadLimit)` identificando o
orçamento. Outros erros distinguem cabeçalhos malformados, preenchimento, terminadores,
dados finais excedentes e registros de extensão. `TarReadError.Format(TarError)` retém o
erro subjacente de cabeçalho ou numérico; `TarReadError.InvalidLimits` rejeita um
orçamento negativo.

### Admissão pela aplicação {#application-admission}

A validação estrita de formato não torna os caminhos do arquivo seguros para extração.
As aplicações devem rejeitar de forma independente caminhos absolutos, travessia de diretórios, nomes
duplicados e caminhos conflitantes de arquivo/diretório, além de escolher se links são
permitidos. Entradas comprimidas precisam de um limite de expansão separado antes da análise.
A publicação de cogs também requer concordância entre soma de verificação e manifesto; consulte
[arquivos de código-fonte](/pt-br/docs/tooling/cog-packages#source-archive).

### Leitor permissivo {#permissive-reader}

`read_archive(bytes: &[Byte]) -> Result<List<TarEntry>, TarError>` retém seu
comportamento permissivo legado. Ele não é um validador de admissão: não
exige enquadramento estrito de entrada completa e não implementa o perfil GNU
estrito. `TarFormat.unpack` usa esse leitor; use `read_archive_strict` diretamente
quando o contrato estrito for necessário.

## Protocolo universal de arquivo {#universal-archive-protocol}

`core.archive.Archive` define `algorithm()`, `pack(&List<ArchiveEntry>)` e
`unpack(&[Byte])`. O empacotamento retorna bytes de arquivo; o desempacotamento retorna entradas;
ambas as operações retornam `Result<…, ArchiveError>`.

`ArchiveEntry` armazena privadamente um caminho, modo POSIX, tempo de modificação, tipo e
carga útil binária. `ArchiveEntryKind` representa arquivos regulares, diretórios,
links simbólicos e links físicos. No módulo pai, `entry_for_file`,
`entry_for_directory` e `entry_for_symlink` constroem entradas universais.
Suas contrapartes em `core.archive.tar` constroem entradas específicas do formato; o
módulo pai também reexporta esses construtores com o prefixo `tar_`.

### Adaptadores TarEntry ↔ ArchiveEntry {#tarentry-archiveentry-adapters}

| Função | Resultado |
|---|---|
| `tar_entry_to_universal(&TarEntry)` | `Result<ArchiveEntry, ArchiveError>` |
| `universal_to_tar_entry(&ArchiveEntry)` | `TarEntry` |

As conversões usam visualizações emprestadas e construtores públicos. Elas preservam caminho,
modo, tempo de modificação, conteúdo binário e destinos de link suportados. Tipos tar não
suportados retornam `ArchiveError.InvalidEntry`; eles nunca são rotulados novamente como
arquivos regulares. `TarFormat.unpack` propaga essa falha sem retornar uma
lista parcial de entradas universais.

O modelo universal não possui campos UID, GID ou nome de proprietário. Esses campos são perdidos
na conversão; a conversão de volta usa os valores padrão de proprietário dos construtores tar.
Use `TarEntry` diretamente quando metadados de propriedade específicos do formato importarem.

### Despacho de algoritmo {#algorithm-dispatch}

`tar_format() -> TarFormat` constrói o adaptador tar concreto. O método declarado
`adapter_for(ArchiveAlgorithm)` retorna `Result<Heap<dyn Archive>, ArchiveError>`;
sua coerção genérica de heap para protocolo não é estabelecida pelos exemplos de adaptador
concreto e pode falhar na verificação estrita de origem. Use o adaptador concreto quando
essa fábrica for rejeitada.

| Algoritmo | Rótulo | Extensões | Adaptador |
|---|---|---|---|
| `Tar` | `tar` | `tar` | `TarFormat` |
| `Zip` | `zip` | `zip`, `jar` | Não implementado. |
| `Ar` | `ar` | `a`, `ar` | Não implementado. |
| `Cpio` | `cpio` | `cpio` | Não implementado. |

`archive_algorithm_tag` e `archive_algorithm_extensions` recebem
`&ArchiveAlgorithm`; eles identificam um formato selecionado sem inspecionar bytes.
Adaptadores indisponíveis retornam `ArchiveError.UnsupportedAlgorithm(ArchiveAlgorithm)`.
Erros de formato usam `ArchiveError.Format(Text)`; entradas não suportadas usam
`ArchiveError.InvalidEntry(Text)`.

## Referências de implementação {#implementation-references}

- [Código-fonte e API pública de Tar](https://github.com/verum-lang/verum/blob/main/core/archive/tar.vr)
- [Adaptadores universais de arquivo](https://github.com/verum-lang/verum/blob/main/core/archive/mod.vr)
- [Controles executáveis de arquivo](https://github.com/verum-lang/verum/tree/main/core-tests/archive/tar)
