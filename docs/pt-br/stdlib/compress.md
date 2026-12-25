---
title: "core.compress — codecs de compressão"
description: Compressão Gzip, DEFLATE bruto, zlib, LZ4, Brotli e Zstd, decodificação limitada e seleção de codec.
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/pt-br/docs/stdlib/compress"
---

# `core.compress` — codecs de compressão {#core-compress-compression-codecs}

Gzip, DEFLATE bruto, zlib, LZ4, Brotli e Zstd fornecem codificadores e
decodificadores limitados escritos em Verum. `Identity` copia bytes sem compressão.

## Decodificar um membro gzip {#decode-one-gzip-member}

Este programa completo decodifica um membro gzip fixo e verifica sua saída.
Execute-o com `verum run --tier interpret` em um projeto.

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Um membro gzip completo contendo os bytes UTF-8 de "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

O exemplo verifica a execução no interpretador. Ele não estabelece suporte
AOT nativo para toda operação de compressão.

## Contrato de decodificação {#decoding-contract}

Os métodos de decodificação abaixo recebem `input: &[Byte]`, um
`max_output_bytes: Int` positivo e `out: &mut List<Byte>`. Eles retornam
`Result<Int, CompressError>` com o número de bytes acrescentados em caso de sucesso.

| Método | Entrada aceita |
|---|---|
| `Gzip.decode` | Um ou mais membros gzip completos consecutivos. |
| `Gzip.decode_single` | Exatamente um membro gzip completo. |
| `Deflate.decode` | Um fluxo DEFLATE bruto completo, sem contêiner. |
| `Zlib.decode` | Um único fluxo zlib com janela válida, cabeçalho e soma de verificação Adler-32. |
| `Lz4.decode` | Quadros LZ4 completos, incluindo quadros ignoráveis e blocos dependentes. |
| `Lz4.decode_raw` | Um único bloco LZ4 bruto. |
| `Brotli.decode` | Exatamente um fluxo Brotli completo. |
| `Zstd.decode` | Quadros Zstandard completos, incluindo quadros concatenados e ignoráveis. |
| `Zstd.decode_with_dict` | Quadros Zstandard com um prefixo de histórico compartilhado ou dicionário treinado. |

O limite se aplica à soma dos bytes acrescentados entre todos os membros ou quadros.
Os bytes de saída previamente existentes são preservados. Uma falha deixa `out`
inalterado, inclusive quando um membro posterior falha após um membro anterior
ter sido decodificado corretamente. O decodificador prepara sua saída em buffer
antes de acrescentá-la; portanto, dimensione a memória tanto para o buffer
decodificado quanto para o destino, em vez de tratar a API como um leitor em fluxo.

A decodificação gzip valida cabeçalhos, campos opcionais de cabeçalho, CRC de
cabeçalho quando presente, CRC32 da carga útil e ISIZE. DEFLATE oferece suporte
a blocos armazenados, Huffman fixo e Huffman dinâmico. Árvores de código
inválidas, símbolos reservados, retro-referências impossíveis e entrada truncada
são rejeitados. Bytes excedentes, incluindo preenchimento com zeros, são
rejeitados; `decode_single` também rejeita um segundo membro gzip. Verificações
de CRC e comprimento detectam corrupção, mas não autenticam o remetente.

## Fluxos Brotli {#brotli-streams}

Use `Algorithm.Brotli` para conteúdo HTTP codificado com `br`. O decodificador
usa automaticamente o [dicionário estático da RFC 7932](https://www.rfc-editor.org/rfc/rfc7932.html#section-8).
As retro-referências podem atravessar fronteiras de metablocos dentro da janela
do fluxo. Bytes já presentes em `out` nunca entram nesse histórico.

O limite `max_output_bytes` restringe a saída combinada de todos os metablocos.
`Brotli.decode` verifica o preenchimento final antes de acrescentar qualquer byte.
Truncamento, bits de preenchimento não nulos e dados excedentes, incluindo um
segundo fluxo, produzem `CorruptInput`. Em caso de erro, `out` mantém seu
conteúdo original.

O interpretador consegue ler fluxos das ferramentas de referência Brotli e
gravar fluxos que elas conseguem decodificar. Ao compilar o decodificador a partir
do código-fonte, o backend LLVM pode relatar `Unproven native array storage` para
uma leitura de array empacotado em [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr).
Se você encontrar esse diagnóstico, execute o projeto com `verum run --tier interpret`.

## Quadros e dicionários Zstandard {#zstandard-frames-and-dictionaries}

Use `Algorithm.Zstd` para quadros comuns. O decodificador aceita blocos brutos,
de byte repetido e comprimidos. Ele verifica os tamanhos de conteúdo declarados
e confere os 32 bits inferiores da soma de verificação XXH64 quando presente.
Cada quadro inicia com um histórico novo. O conteúdo anterior do destino não
pode satisfazer uma retro-referência.

Para compressão com dicionário, chame `Zstd.encode_with_dict(input, dict, level, out)`
e `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`. Passe a mesma fatia
de bytes como `dict` em ambos os lados. Um [dicionário Zstandard](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
treinado inclui um identificador, tabelas de entropia e distâncias iniciais de
correspondência. Quando um quadro especifica um identificador de dicionário não
nulo, um identificador ausente ou diferente produz `DictionaryMismatch`. O
histórico bruto não possui identificador. Mantenha o controle do prefixo correto
separadamente, pois o decodificador não consegue detectar de forma confiável um
prefixo bruto diferente.

## Limites e erros {#limits-and-errors}

Limite a entrada comprimida antes de chamar um decodificador e escolha um
orçamento de saída realista para a aplicação. Um limite positivo de expansão não
substitui limites sobre o tamanho da requisição recebida, requisições
concorrentes ou o formato dentro dos bytes decodificados. Para um arquivo tar
comprimido com gzip, decodifique primeiro e depois chame o
[leitor estrito de tar](/pt-br/docs/stdlib/archive#strict-complete-stream-reading)
com sua própria política de recursos.

| Erro | Significado |
|---|---|
| `CorruptInput(Text)` | Enquadramento inválido, truncamento, soma de verificação ou dados comprimidos inválidos. |
| `OutputTooLarge { limit }` | Limite de saída não positivo ou expansão que excede o orçamento. |
| `UnsupportedAlgorithm(Algorithm)` | Erro declarado para um algoritmo indisponível. |
| `BufferTooSmall { need, have }` | Erro declarado para armazenamento de saída fixo insuficiente. |
| `InvalidLevel { algo, level }` | Erro declarado para um nível de codificador inválido. |
| `DictionaryMismatch` | Um dicionário incompatível ou indisponível. |
| `IoFailure(Text)` | Erro de E/S ou portador de estouro de tamanho (por exemplo, verificações de tamanho de `Zstd.encode`). |

As interfaces zlib e LZ4 não aceitam dicionário predefinido. Fluxos que declaram
um falham com `DictionaryMismatch`.

## Escolher um nível de compressão {#choose-a-compression-level}

Para `Gzip.encode`, `Deflate.encode` e `Zlib.encode`, o nível 0 armazena blocos
sem compressão. Os níveis de 1 a 9 definem a profundidade de busca por sequências
repetidas. O codificador grava blocos armazenados ou Huffman fixo. Um nível
fora do intervalo seleciona 6.

`Lz4.encode` grava blocos independentes de até 64 KiB com somas de verificação
de bloco e de conteúdo. Os níveis de 1 a 12 controlam o esforço de busca. Outros
valores selecionam o nível 1. Use `Lz4.encode_raw` quando o formato envolvente já
fornecer enquadramento e o leitor esperar um único bloco.

`Brotli.encode` aceita níveis de 0 a 11 e usa uma janela de 22 bits.
Níveis mais altos permitem uma tabela de busca maior e correspondências mais
curtas. Um nível fora do intervalo seleciona 4. Use
`Brotli.encode_with(input, level, window_bits, out)` para definir a janela
entre 10 e 24 bits. Outras configurações de janela selecionam 22.

`Zstd.encode` usa blocos brutos, sequências de um byte repetido e correspondências
com bytes anteriores. Ele grava no máximo uma correspondência por bloco
comprimido. Os níveis 1–5 e 6–22 selecionam dois tamanhos de tabela de busca.
Níveis negativos até −131072 selecionam uma tabela menor, com passo de busca
limitado a 64 bytes. O nível 0 e valores fora desse intervalo selecionam o
nível 3. O codificador omite a soma de verificação de conteúdo opcional. Os
números de nível não implicam a mesma taxa de compressão de outros codificadores.

## Estrutura de módulos {#module-layout}

| Módulo | Tipos e operações |
|---|---|
| `core.compress` | `Algorithm`, `CompressError`, `Codec`, `encode`, `decode`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. Codificador e decodificador DEFLATE compartilhados com enquadramento gzip e zlib. |
| `core.compress.mod_brotli` | `Brotli.encode`, `Brotli.encode_with` e `Brotli.decode`. |
| `core.compress.mod_zstd` | Quadros Zstandard, histórico bruto e dicionários treinados. |
| `core.compress.mod_lz4` | Quadros LZ4 e blocos brutos. |

As implementações em Verum usam CRC32 para gzip, Adler-32 para zlib, XXH32
para LZ4 e XXH64 para quadros Zstandard. Verifique separadamente as dependências
de cada executável nativo.

## Seleção de algoritmo {#algorithm-selection}

`Algorithm` contém `Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4` e
`Identity`. `content_encoding()` retorna um token HTTP;
`Algorithm.from_content_encoding(&Text)` analisa tokens sem distinção entre
maiúsculas e minúsculas e retorna `Maybe.None` para um token desconhecido.

| Algoritmo | Token |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

O auxiliar mapeia o token ambíguo `deflate` para `Deflate` bruto. Quando um
protocolo exigir enquadramento zlib, selecione `Algorithm.Zlib` explicitamente.

## Protocolo e despacho {#protocol-and-dispatch}

`Codec` declara uma constante associada `ALGORITHM`, além dos métodos `encode` e
`decode`. A codificação recebe um nível; a decodificação recebe um limite de saída.
Ambos aceitam uma fatia de bytes e uma lista mutável de saída e retornam o número
de bytes acrescentados por meio de `Result<Int, CompressError>`. Os tipos unitários
de codec integrados (`Gzip`, `Deflate`, `Zlib`, `Brotli`, `Zstd`, `Lz4`) expõem
`ALGORITHM`, `encode` e `decode` como itens inerentes em vez de blocos
`implement Codec for ...`.

Passe um `Algorithm` para as funções livres `encode` e `decode` para selecionar
um codec em tempo de execução. Com `Algorithm.Identity`, ambas as funções
acrescentam os bytes de entrada ao destino existente. A decodificação exige um
limite positivo. Se a entrada o exceder, faça correspondência em
`CompressError.OutputTooLarge { limit }` para ler o limite fornecido. O destino
continua contendo exatamente seus bytes anteriores.

## Veja também {#see-also}

- [Empacotamento de arquivos](/pt-br/docs/stdlib/archive) — entradas nomeadas dentro de bytes decodificados.
- [Formatos de codificação](/pt-br/docs/stdlib/encoding) — representação de dados, incluindo JSON e Base64.
- [Redes](/pt-br/docs/stdlib/net) — integrações HTTP e transporte.
- [Implementação do decodificador](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
