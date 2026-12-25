---
sidebar_position: 3
title: "Compressão de cabeçalhos QPACK (RFC 9204)"
description: "Tabelas estática e dinâmica, codificação de inteiros prefixados, codec Huffman, instruções de fluxo de codificador/decodificador e seções de campos."
locale: "pt-br"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "c073ecae076223b2"
slug: "/pt-br/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK é a variante do HPACK adaptada para a entrega de fluxos fora de ordem
do HTTP/3. Ao contrário das atualizações de tabela dinâmica em fluxo do HPACK,
o QPACK isola as mutações da tabela em fluxos separados de *codificador* e
*decodificador*, de modo que as seções de campos nos fluxos de requisição
possam referenciar a tabela sem criar bloqueio head-of-line.

Modularidade de `core.net.h3.qpack`:

| Módulo | Papel |
|--------|-------|
| `qpack.static_table` | Apêndice A da RFC 9204 — as 99 entradas estáticas |
| `qpack.dynamic_table` | Tabela limitada em bytes com despejo do mais antigo primeiro |
| `qpack.integer` | Codec de inteiros prefixados (§4.1.1) |
| `qpack.huffman` | Codificador / decodificador Huffman (Apêndice B da RFC 7541) |
| `qpack.encoder` | Emissor de seções de campos |
| `qpack.decoder` | Analisador de seções de campos + `QpackHeaderField` |
| `qpack.instructions` | Opcodes de fluxo do codificador + decodificador |
| `qpack.session` | Invólucro que vincula o codificador/decodificador aos seus fluxos |

## Inteiros prefixados (§4.1.1) {#prefixed-integers-4-1-1}

Inteiros são codificados com um prefixo de comprimento variável nos bits
inferiores do primeiro byte, seguido por bytes de continuação com o bit mais
significativo definido:

```
if value < 2^N - 1:
    emit [opcode | value]           ← prefixo de N bits + opcode
else:
    emit [opcode | (2^N - 1)]       ← máscara de estouro
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]   ← bit de continuação definido
        remaining /= 128
    emit [remaining]                ← byte final, bit mais significativo zerado
```

Exemplos (prefixo de 5 bits com opcode 0x00):

| Valor | Na transmissão |
|------:|----------------|
| 10 | `0x0A` |
| 31 | `0x1F 0x00` (limite embutido seguido de continuação 0) |
| 32 | `0x1F 0x01` |
| 1337 | `0xDF 0x9A 0x0A` (com opcode 0xC0, prefixo de 5 bits) |

Consulte [`qpack_integer_kat`](#references).

## Tabela estática (§3.2.2) {#static-table-3-2-2}

99 entradas fixadas na especificação. Linhas principais:

| Índice | Nome | Valor |
|-------:|------|-------|
| 0 | `:authority` | `""` |
| 1 | `:path` | `/` |
| 17 | `:method` | `GET` |
| 19 | `:method` | `OPTIONS` |
| 23 | `:scheme` | `https` |
| 25 | `:status` | `200` |
| 71 | `:status` | `500` |
| 95 | `user-agent` | `""` |

Use `core.net.h3.qpack.static_table.get(index)` para ler uma entrada. O
decodificador de campos retorna o nome e o valor indexados em ordem. Um campo
indexado estático com índice 99 retorna `QpackDecodeError.InvalidIndex(99)`.
Um campo indexado dinâmico no decodificador de seção de campos retorna
`DynamicTableNotSupported`. Use uma sessão para decodificar seções que façam
referência a entradas dinâmicas.

## Tabela dinâmica (§3.2.1) {#dynamic-table-3-2-1}

`DynamicTable.new(max_capacity)` define o limite superior em bytes. A tabela
inicia com capacidade zero. `set_capacity` rejeita valores acima do limite com
`DynamicTableError.CapacityExceedsSettings`. Cada entrada custa a soma dos
comprimentos em bytes UTF-8 do seu nome e valor mais 32 bytes. O despejo
começa pela entrada mais antiga e para em uma entrada que ainda possua
referências.

`insert` e `duplicate` retornam índices `UInt64` absolutos. `get_by_absolute`
retorna um `Maybe<DynEntry>`. As seções de campos usam índices relativos à
base da seção, incluindo índices pós-base para entradas mais recentes.

Consulte [`qpack_dynamic_table`](#references).

## Instruções do fluxo do codificador (§4.3.1) {#encoder-stream-instructions-4-3-1}

Taxonomia de opcodes (bits superiores do primeiro byte):

| Opcode | Instrução | Largura do prefixo |
|:------:|-----------|:------------------:|
| `001` | Set Dynamic Table Capacity | 5 bits |
| `1T`  | Insert with Name Reference (T = sinalizador estático) | 6 bits |
| `01H` | Insert with Literal Name (H = sinalizador Huffman) | 5 bits |
| `000` | Duplicate (referencia entrada existente) | 5 bits |

Layout do byte de opcode:

```
Set Capacity:            0 0 1 x x x x x
Insert w/ Name Ref:      1 T x x x x x x     (T=1 → estática, T=0 → dinâmica)
Insert w/ Literal Name:  0 1 H x x x x x
Duplicate:               0 0 0 x x x x x
```

Consulte [`qpack_instructions_kat`](#references).

## Instruções do fluxo do decodificador (§4.3.2) {#decoder-stream-instructions-4-3-2}

| Opcode | Instrução | Largura do prefixo |
|:------:|-----------|:------------------:|
| `1`    | Section Acknowledgement | 7 bits |
| `01`   | Stream Cancellation | 6 bits |
| `00`   | Insert Count Increment | 6 bits |

```
Section Ack:             1 x x x x x x x     (stream_id)
Stream Cancel:           0 1 x x x x x x     (stream_id)
Insert Count Increment:  0 0 x x x x x x     (delta)
```

## Seções de campos (§4.5) {#field-sections-4-5}

Uma seção de campos é a carga útil de um quadro `HEADERS` ou `PUSH_PROMISE`.
Prefixo:

```
[Encoded Required Insert Count (prefixo de 8 bits, varint)]
[Sign-bit + Delta Base (prefixo de 7 bits, varint)]
[linhas de campo...]
```

Uma seção exclusivamente estática começa com `0x00 0x00`. Os bits superiores
do próximo byte identificam a representação. `T` seleciona a tabela estática
quando definido, `N` marca um campo que nunca deve ser indexado e `H` indica
um nome codificado em Huffman.

| Opcode | Linha de campo | Prefixo |
|:------:|----------------|:-------:|
| `1T` | Indexada | 6 bits |
| `01NT` | Literal com referência de nome | 4 bits |
| `001NH` | Literal com nome literal | 3 bits |
| `0001` | Indexada, pós-base | 4 bits |
| `0000N` | Literal com referência de nome pós-base | 3 bits |

Exemplo — `:method: GET` (índice estático 17):

```
[0x00 0x00]        ← RIC + Delta Base
[0xD1]             ← 0xC0 | 17 — linha de campo indexada, estática
```

Exemplo — linha de requisição com três campos para `GET https://example.com/`:

```
[0x00 0x00]
[0xD1]             ← :method GET (estático 17)
[0xD7]             ← :scheme https (estático 23)
[0xC1]             ← :path / (estático 1)
```

Consulte [`qpack_field_section_kat`](#references).

## Codec Huffman (Apêndice B da RFC 7541) {#huffman-codec-rfc-7541-appendix-b}

O QPACK reutiliza a tabela Huffman do HPACK. Strings dentro das linhas de
campo carregam um bit inicial indicando codificação Huffman versus literal:

```
[H x x x x x x x]   ← H = sinalizador Huffman, prefixo de 7 bits para comprimento
[bytes codificados...]
```

O codificador escolhe Huffman se e somente se o comprimento codificado for
estritamente menor que o comprimento em bytes brutos. Consulte
[`qpack_huffman_roundtrip`](#references) e
[`rfc9204_qpack_huffman`](#references).

O decodificador público aceita de zero a sete bits `1` finais provenientes do
prefixo EOS. Ele rejeita um código EOS completo na entrada, preenchimentos
mais longos e palavras-código incompletas. Com o livro de códigos da RFC,
`www.example.com` usa 89 bits de conteúdo e ocupa 12 bytes. O interpretador
também realiza o ciclo completo de ida e volta do alfabeto completo de 256
bytes. A compilação nativa no macOS atualmente interrompe ao rebaixar o array
de trabalho de tamanho fixo do decodificador.

## Superfície da API {#api-surface}

Use `core.net.h3.qpack.encode_field_section` e `decode_field_section` para
seções sem estado com `QpackHeaderField`. Para valores `HeaderField` do
HTTP/2, `core.net.http3.qpack` expõe `QpackEncoder` e `QpackDecoder`. Cada
instância possui estado de sessão mutável. Construa ambos com a capacidade de
tabela acordada e o limite de fluxos bloqueados.

1. Chame `encode` em um codificador mutável. Ele acrescenta uma seção de
   campos e quaisquer atualizações do fluxo do codificador a buffers de saída
   separados.
2. Alimente atualizações ordenadas em `feed_encoder_stream`. Uma chamada pode
   fornecer parte de uma instrução. Chame `decode` em um decodificador mutável
   com o ID do fluxo e a seção de campos completa.
3. Em `DecodeOutput.Blocked`, mantenha a entrada e tente novamente no mesmo
   fluxo após a chegada de mais atualizações. Se abandonar o fluxo, chame
   `cancel_stream`. Exceder o limite negociado retorna
   `BlockedStreamLimitExceeded`.
4. Envie os bytes de `take_decoder_stream` para o `feed_decoder_stream` do par.
   O retorno inclui confirmações, incrementos na contagem de inserções e
   cancelamentos que liberam referências pendentes.

## Referências {#references}

- `vcs/specs/L2-standard/net/h3/qpack_integer_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_rfc9204.vr`
- `vcs/specs/L2-standard/net/h3/qpack_static_table_coverage.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table.vr`
- `vcs/specs/L2-standard/net/h3/qpack_dynamic_table_surface.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encode_decode_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_encoder_decoder_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_huffman_roundtrip.vr`
- `vcs/specs/L2-standard/net/h3/qpack_field_section_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_instructions_kat.vr`
- `vcs/specs/L2-standard/net/h3/qpack_session_typecheck.vr`
- `vcs/specs/L2-standard/net/h3/qpack_error_variants.vr`
- `vcs/specs/L2-standard/net/kat/rfc9204_qpack_huffman.vr`
