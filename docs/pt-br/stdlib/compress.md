---
sidebar_position: 35
title: "core.compress — codecs de compressão"
description: "Codecs Gzip, DEFLATE bruto, zlib, Brotli, Zstd (com dicionários) e LZ4 em Verum puro com decodificação limitada, proteção contra bombas de descompressão e despacho de algoritmo em tempo de execução."
status: partial
status_detail: "Testes de conformidade do interpretador passam para mod_gzip, mod_lz4, mod_brotli e mod_zstd (stable) e cobrem a superfície de despacho de nível superior Algorithm e CompressError em core-tests/compress/mod (partial); a paridade AOT nativa completa permanece rastreada."
locale: "pt-br"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/pt-br/docs/stdlib/compress"
---

# `core.compress` — Codecs de compressão {#core-compress-compression-codecs}

`core.compress` fornece codificadores one-shot e decodificadores limitados em
Verum puro no **Anel 5 (domain)** cobrindo **Gzip** (RFC 1952), **DEFLATE
bruto** (RFC 1951), **zlib** (RFC 1950), **Brotli** (RFC 7932), **Zstandard**
(RFC 8878, incluindo dicionários brutos e treinados), **LZ4** (blocos com
quadros e brutos) e **Identity** (repassagem sem operação).

Todo decodificador impõe um teto positivo explícito `max_output_bytes` para
deter bombas de descompressão e prepara os bytes decodificados de forma
transacional, de modo que qualquer erro mantém o buffer de destino do chamador
intacto.

## Escolhendo um codec de compressão {#choosing-a-compression-codec}

| Codec / API | Módulo | Ideal para | Notas |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | Armazenamento de uso geral, RPC e cargas pequenas repetidas | Alta taxa de compressão e velocidade; suporta dicionários brutos e treinados (`encode_with_dict`) |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | Caches ultrarrápidos, quadros WAL e pipelines em tempo real | Com quadros (`encode`/`decode` com XXH32) ou blocos brutos (`encode_raw`/`decode_raw`) |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | Ativos HTTP/web estáticos (`Content-Encoding: br`) | Maior taxa de compressão para texto/HTML/JS |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | HTTP legado (`gzip`), arquivos `.tar.gz` e interoperabilidade universal | Gzip RFC 1952 (`Gzip`), zlib RFC 1950 e DEFLATE bruto RFC 1951 |
| **Despacho dinâmico** | `core.compress.Algorithm` | Negociar cabeçalhos `Content-Encoding` em tempo de execução | `Algorithm.from_content_encoding` + `encode`/`decode` de nível superior (incluindo `Identity`) |

## Início rápido {#quick-start}

### Decodificar um membro gzip {#decode-a-gzip-member}

Este programa completo decodifica um membro gzip fixo e verifica a saída
(execute com `verum run --tier interpret`):

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // Um membro gzip completo contendo os bytes UTF-8 de "hello\n".
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### Despacho de `Content-Encoding` em tempo de execução e dicionários Zstd {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### Quadros LZ4 vs blocos brutos {#lz4-frames-vs-raw-blocks}

Use `Lz4.encode` / `Lz4.decode` para fluxos enquadrados autodescritivos com
checksums XXH32 de bloco e de conteúdo, ou `Lz4.encode_raw` / `Lz4.decode_raw`
quando um contêiner envolvente já fornecer enquadramento e verificações de
integridade:

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## Escolhendo um codec {#choosing-a-codec}

| Codec | Verificação de integridade | Dicionários | Casos de uso típicos |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE (mais CRC-16 opcional de cabeçalho) | Não | `Content-Encoding: gzip` HTTP, arquivos `.tar.gz`, interoperabilidade com ferramentas portáveis. |
| `Deflate` | Nenhuma | Não | Fluxos RFC 1951 brutos dentro de contêineres de nível superior (permessage-deflate do WebSocket, zip). |
| `Zlib` | Adler-32 | Rejeitado (`DictionaryMismatch`) | Fluxos `IDAT` do PNG e cargas enquadradas pela RFC 1950. |
| `Brotli` | Validação do fluxo de bits | Dicionário estático embutido da RFC 7932 | `Content-Encoding: br` HTTP para ativos HTML, CSS, JavaScript e JSON. |
| `Zstd` | XXH64 opcional (verificado na decodificação) | Prefixo de histórico bruto ou dicionário RFC 8878 treinado | Pacotes `.tar.zst`, cargas RPC, páginas de banco de dados, dicionários para mensagens pequenas. |
| `Lz4` | XXH32 (modo com quadros) / Nenhuma (modo bruto) | Rejeitado (`DictionaryMismatch`) | Pipelines sensíveis à latência, buffers IPC/RDMA, blocos de log. |
| `Identity` | Nenhuma | Não | Fallback de negociação sem transformação com a mesma proteção `max_output_bytes`. |

## Estrutura do módulo {#module-layout}

| Módulo | Exportações | Checksum / enquadramento |
| --- | --- | --- |
| `core.compress` | `Algorithm`, `CompressError`, protocolo `Codec`, funções livres `encode` e `decode`. | Despachante em tempo de execução entre todos os codecs + `Identity`. |
| `core.compress.mod_gzip` | `Gzip`, `Deflate`, `Zlib`. | Codec DEFLATE compartilhado; CRC-32 + ISIZE para gzip, Adler-32 para zlib. |
| `core.compress.mod_brotli` | `Brotli` (`encode`, `encode_with`, `decode`). | Fluxo de bits RFC 7932 + dicionário estático embutido. |
| `core.compress.mod_zstd` | `Zstd` (`encode`, `decode`, `encode_with_dict`, `decode_with_dict`). | Quadros RFC 8878, verificação de checksum de conteúdo XXH64, dicionários brutos e treinados. |
| `core.compress.mod_lz4` | `Lz4` (`encode`, `decode`, `encode_raw`, `decode_raw`). | Quadros padrão/ignoráveis LZ4 (checksums XXH32 de bloco e conteúdo) + blocos brutos. |

## `Algorithm` e negociação HTTP {#algorithm-and-http-negotiation}

`Algorithm` possui sete variantes e implementa `Display`, `Debug`, `PartialEq` e `Eq`:

| Variante | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | Notas |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | Corresponde a `"gzip"` (ASCII insensível a maiúsculas/minúsculas) | Contêiner RFC 1952 em torno de DEFLATE. |
| `Algorithm.Deflate` | `"deflate"` | Corresponde a `"deflate"` | DEFLATE RFC 1951 bruto (sem envoltório). |
| `Algorithm.Zlib` | `"deflate"` | *(selecione `Algorithm.Zlib` explicitamente)* | Contêiner zlib RFC 1950; compartilha token HTTP com `Deflate`. |
| `Algorithm.Brotli` | `"br"` | Corresponde a `"br"` | Codec RFC 7932 denso otimizado para texto. |
| `Algorithm.Zstd` | `"zstd"` | Corresponde a `"zstd"` | Codec RFC 8878 com velocidade/taxa ajustável. |
| `Algorithm.Lz4` | `"lz4"` | Corresponde a `"lz4"` | Codec de alta velocidade por quadros/blocos. |
| `Algorithm.Identity` | `"identity"` | Corresponde a `"identity"` | Repassagem sem operação. |

Tokens desconhecidos retornam `Maybe.None`. Como o token `"deflate"` do HTTP é
ambíguo, `from_content_encoding` o mapeia para `Algorithm.Deflate` bruto;
escolha `Algorithm.Zlib` explicitamente quando o par usar enquadramento zlib.

## Protocolo `Codec` vs estruturas unitárias de codec {#codec-protocol-vs-unit-codec-structs}

`core.compress` define um protocolo one-shot `Codec` ao lado de funções livres
de despacho em tempo de execução:

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="Métodos inerentes nos tipos unitários integrados de codec"}
Os tipos unitários integrados de codec (`Gzip`, `Deflate`, `Zlib`, `Brotli`,
`Zstd`, `Lz4`) expõem `ALGORITHM`, `encode`, `decode` e extensões específicas
de codec como itens inerentes em vez de blocos `implement Codec for ...`.
Chame-os diretamente (como `Gzip.encode(...)`) quando o algoritmo for conhecido
estaticamente, ou use `core.compress.encode(algo, ...)` e
`core.compress.decode(algo, ...)` para despacho em tempo de execução.
:::

## Métodos de codec e níveis de compressão {#codec-methods-and-compression-levels}

Todos os codificadores retornam `Result<Int, CompressError>` com o número de
bytes anexados a `out`. Todos os decodificadores recebem `input: &[Byte]`, um
`max_output_bytes: Int` positivo e `out: &mut List<Byte>`, retornando a
contagem de bytes decodificados anexados.

| Codec | Métodos | Níveis (padrão / fallback fora do intervalo) | Comportamento de decodificação |
| --- | --- | --- | --- |
| `Gzip` | `encode`, `decode`, `decode_single` | `0` armazenado, `1..=9` profundidade de busca (padrão e fallback `6`). | `decode` lê 1+ membros gzip consecutivos completos; `decode_single` aceita exatamente um membro. Valida CRC16 do cabeçalho (se presente), CRC-32 da carga útil e ISIZE. Rejeita bytes excedentes, incluindo preenchimento com zeros. |
| `Deflate` | `encode`, `decode` | `0` armazenado, `1..=9` profundidade de busca (padrão e fallback `6`). | Decodifica um fluxo DEFLATE bruto completo (blocos armazenados, Huffman fixo e Huffman dinâmico); rejeita bytes excedentes. |
| `Zlib` | `encode`, `decode` | `0` armazenado, `1..=9` profundidade de busca (padrão e fallback `6`). | Decodifica um fluxo zlib, validando os bits de verificação CMF/FLG e o rodapé Adler-32. Fluxos com dicionário predefinido falham com `DictionaryMismatch`. |
| `Brotli` | `encode`, `encode_with(input, level, window_bits, out)`, `decode` | `0..=11` (padrão e fallback `4`); `window_bits` `10..=24` (padrão e fallback `22`). | Decodifica um fluxo RFC 7932 completo usando o dicionário estático embutido; rejeita bits finais de preenchimento diferentes de zero e bytes excedentes. |
| `Zstd` | `encode`, `decode`, `encode_with_dict`, `decode_with_dict` | `1..=22` e níveis rápidos negativos `-131072..=-1` (padrão, `0` e fallback `3`). | Decodifica quadros padrão e ignoráveis concatenados, verificando o tamanho de conteúdo declarado e o checksum XXH64 quando presente. O codificador grava no máximo uma correspondência por bloco comprimido e omite o checksum opcional. |
| `Lz4` | `encode`, `decode`, `encode_raw`, `decode_raw` | `1..=12` (padrão e fallback `1`). | `encode` grava blocos independentes de 64 KiB com checksums XXH32 de bloco e conteúdo. `decode` lê quadros padrão e ignoráveis (incluindo blocos dependentes); IDs de dicionário predefinido falham com `DictionaryMismatch`. `encode_raw`/`decode_raw` operam sobre um único bloco sem quadro. |

### Dicionários Zstandard {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` e
`Zstd.decode_with_dict(input, dict, max_output_bytes, out)` aceitam ou um
[dicionário RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)
treinado (portando o número mágico `0xec30a437`, um ID de dicionário diferente
de zero, tabelas de entropia e deslocamentos de repetição) ou um prefixo de
histórico bruto:

- Dicionários treinados embutem seu ID no cabeçalho do quadro; um ID ausente
  ou incompatível produz `CompressError.DictionaryMismatch`.
- Prefixos brutos não carregam ID; os chamadores devem fornecer exatamente a
  mesma fatia de bytes tanto na codificação quanto na decodificação.

## Proteção contra bombas de descompressão e semântica transacional {#decompression-bomb-protection-and-transactional-semantics}

Todo decodificador impõe três invariantes de segurança:

1. **Limite positivo obrigatório:** `max_output_bytes <= 0` falha imediatamente
   com `CompressError.OutputTooLarge { limit: max_output_bytes }`. O limite
   restringe o total de bytes anexados entre todos os membros ou quadros
   concatenados.
2. **Saída transacional:** Os decodificadores preparam os bytes decodificados
   em um buffer interno e só os anexam a `out` depois que todas as verificações
   de enquadramento, checksums e bytes excedentes são bem-sucedidas. Qualquer
   falha — mesmo em um segundo membro após um membro anterior ter tido êxito —
   mantém intactos os bytes já existentes em `out`.
3. **Histórico isolado:** Bytes já presentes em `out` antes da chamada nunca
   ficam visíveis para referências regressivas LZ77.

:::caution{title="Orçamento de memória e limites em camadas"}
Como os decodificadores preparam a saída decodificada antes de anexá-la a `out`,
o pico de memória durante a decodificação é de até o dobro do tamanho da carga
decodificada. Sempre limite o tamanho da entrada comprimida antes de
decodificar, escolha um `max_output_bytes` realista e — para arquivos
comprimidos como `.tar.gz` — siga a descompressão com o
[leitor estrito de tar](/pt-br/docs/stdlib/archive#strict-complete-stream-reading)
e seu próprio `TarReadLimits`. Checksums (CRC-32, Adler-32, XXH32, XXH64)
detectam apenas corrupção; eles não autenticam um remetente não confiável.
:::

## Taxonomia de erros {#error-taxonomy}

`CompressError` implementa `Display`, `Debug`, `PartialEq` e `Eq`:

| Variante | Campos públicos / carga útil | Quando é retornada |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | Número mágico inválido, cabeçalho/árvore/referência regressiva inválidos, truncamento, divergência de checksum, preenchimento diferente de zero ou bytes excedentes. |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`, expansão excedendo `max_output_bytes` ou overflow de tamanho da lista de saída. |
| `DictionaryMismatch` | *(nenhum)* | ID de dicionário Zstd ausente/incompatível, ou flag de dicionário predefinido definida em um fluxo zlib ou LZ4. |
| `UnsupportedAlgorithm` | `(Algorithm)` | Erro declarado para um algoritmo indisponível. |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | Erro declarado para armazenamento de saída fixo insuficiente. |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | Erro declarado para um nível de codificador inválido. |
| `IoFailure` | `(Text)` | Erro de E/S ou overflow de limite de tamanho (por exemplo, verificações de tamanho de `Zstd.encode`). |

## Limitações atuais {#current-limitations}

- **Diagnóstico de build de origem Brotli em AOT nativo:** Sob o
  interpretador, `Brotli` codifica e decodifica fluxos de referência de forma
  limpa. Compilar `br_compressed` em `core/compress/mod_brotli.vr` pelo backend
  LLVM pode reportar `Unproven native array storage`; execute os projetos
  afetados com `verum run --tier interpret`.
- **API com buffer one-shot:** Adaptadores envoltórios de streaming
  `Read`/`Write` ainda não são fornecidos; os codecs operam sobre fatias
  completas em memória e buffers `List<Byte>`.

## Status {#status}

| Arquivo | Status | Notas |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — tokens de `Algorithm`, análise insensível a maiúsculas/minúsculas e cobertura de `CompressError`. |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — DEFLATE bruto, gzip multimembro, falhas de CRC/ISIZE e zlib sob o interpretador. |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — blocos brutos, fluxos enquadrados, limites, deslocamentos corrompidos e checksums XXH32 sob o interpretador. |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — transformações de dicionário estático, contextos de bloco, limites de decodificação e fluxos malformados sob o interpretador. |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — checksums, dicionários brutos/treinados, quadros concatenados, decodificação Huffman/FSE e limites sob o interpretador. |

## Veja também {#see-also}

- [`core.archive`](/pt-br/docs/stdlib/archive) — empacotamento tar composto sobre `core.compress`.
- [`core.encoding`](/pt-br/docs/stdlib/encoding) — codecs JSON, Base64, hex e varint.
- [`core.net`](/pt-br/docs/stdlib/net) — integração de transporte HTTP `Content-Encoding`.
