---
sidebar_position: 3
title: "Compressão de cabeçalhos QPACK (RFC 9204)"
description: "Tabelas estática e dinâmica, codificação de inteiros prefixados, codec Huffman, instruções de fluxo de codificador e decodificador e APIs de seções de campos."
status: partial
status_detail: "Os adaptadores de sessão core.net.http3.qpack são estáveis em core-tests/net/http3/qpack, e as suítes granulares de core.net.h3.qpack.{decoder, dynamic_table, instructions, integer, static_table} possuem cobertura parcial no interpretador; a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/net/http3/qpack"
canonicalSha256: "070c2412975c5f2a"
slug: "/pt-br/docs/stdlib/net/http3/qpack"
---

# QPACK — RFC 9204 {#qpack-rfc-9204}

QPACK adapta o HPACK para os fluxos QUIC fora de ordem do HTTP/3. Em vez de alterar a tabela dinâmica inline dentro dos blocos de cabeçalho da requisição, o QPACK isola as atualizações da tabela em fluxos unidirecionais dedicados de *codificador* e *decodificador* para evitar bloqueio head-of-line entre requisições independentes.

## Início rápido {#quick-start}

```verum
mount core.collections.list.{List};
mount core.net.h3.qpack.{
    QpackHeaderField, encode_field_section, decode_field_section,
};
mount core.net.h3.qpack.static_table.{find as static_find};

fn main() {
    // Consulta uma entrada estática canônica do Apêndice A da RFC 9204 (:method: GET = índice 17).
    assert_eq(static_find(&":method", &"GET"), Maybe.Some(17));

    // Codifica e decodifica uma seção de campos QPACK sem estado (RIC = 0, Delta Base = 0).
    let headers: List<QpackHeaderField> = [
        QpackHeaderField { name: ":method".clone(), value: "GET".clone() },
        QpackHeaderField { name: ":scheme".clone(), value: "https".clone() },
        QpackHeaderField { name: ":path".clone(), value: "/".clone() },
    ];
    let encoded = encode_field_section(&headers);
    let decoded = decode_field_section(encoded.as_slice()).unwrap();
    assert_eq(decoded.len(), 3);
    assert_eq(decoded[0].name, ":method");
    assert_eq(decoded[0].value, "GET");
    print(f"qpack stateless round-trip ok: {encoded.len()}B\n");
}
```

## Estrutura de submódulos (`core.net.h3.qpack`) {#submodule-layout-core-net-h3-qpack}

| Módulo | Papel |
| --- | --- |
| `core.net.h3.qpack.static_table` | Apêndice A da RFC 9204 — 99 entradas estáticas (`STATIC_TABLE_SIZE`, `get`, `find`) |
| `core.net.h3.qpack.dynamic_table` | Tabela dinâmica limitada em bytes com despejo do mais antigo primeiro rastreado por referências |
| `core.net.h3.qpack.integer` | Codec de inteiros prefixados (RFC 9204 §4.1.1) |
| `core.net.h3.qpack.huffman` | Codificador e decodificador Huffman canônico do Apêndice B da RFC 7541 |
| `core.net.h3.qpack.encoder` | Codificador sem estado de seções de campos (`encode_field_section`, RIC=0 / Delta Base=0) |
| `core.net.h3.qpack.decoder` | Decodificador de seções de campos e `QpackHeaderField` |
| `core.net.h3.qpack.instructions` | Codecs de instruções de fluxo do codificador e fluxo do decodificador |
| `core.net.h3.qpack.session` | `QpackSession` com estado coordenando a codificação dinâmica (`encode_stream`) e ambos os fluxos de controle |

## Inteiros prefixados (§4.1.1) {#prefixed-integers-4-1-1}

Inteiros são empacotados nos `N` bits menos significativos de um byte de opcode, transbordando para bytes de continuação de 7 bits (bit mais significativo definido) quando `value >= 2^N - 1`:

```text
if value < 2^N - 1:
    emit [opcode | value]
else:
    emit [opcode | (2^N - 1)]
    remaining = value - (2^N - 1)
    while remaining >= 128:
        emit [(remaining % 128) | 0x80]
        remaining /= 128
    emit [remaining]
```

Exemplos com prefixo de 5 bits:

| Valor | Bytes na rede |
| ---: | --- |
| `10` | `0x0A` (opcode `0x00`) |
| `31` | `0x1F 0x00` (máximo inline + continuação zero) |
| `32` | `0x1F 0x01` |
| `1337` | `0xDF 0x9A 0x0A` (opcode `0xC0`) |

## Tabelas estática e dinâmica (§3.2) {#static-and-dynamic-tables-3-2}

### Tabela estática (`static_table`) {#static-table-statictable}

99 entradas imutáveis (`0..=98`), incluindo `:authority` (`0`), `:path: /` (`1`), `:method: GET` (`17`), `:method: OPTIONS` (`19`), `:scheme: https` (`23`), `:status: 200` (`25`), `:status: 500` (`71`) e `user-agent` (`95`).

Use `core.net.h3.qpack.static_table.get(index)` para ler uma entrada. Um campo indexado estaticamente com índice `>= 99` retorna `QpackDecodeError.InvalidIndex(index)`. Passar um campo indexado dinamicamente ao `decode_field_section` sem estado retorna `DynamicTableNotSupported`; use `QpackSession` ou `core.net.http3.qpack.QpackDecoder` para referências dinâmicas.

### Tabela dinâmica (`dynamic_table`) {#dynamic-table-dynamictable}

`DynamicTable.new(max_capacity)` estabelece o teto em bytes e inicia com capacidade ativa `0`. `set_capacity` rejeita valores acima de `max_capacity` com `DynamicTableError.CapacityExceedsSettings`. Cada entrada custa `name.len() + value.len() + 32` bytes. O despejo remove primeiro a entrada não referenciada mais antiga e recusa despejar entradas com referências pendentes de fluxo. `insert` e `duplicate` retornam `Result<UInt64, DynamicTableError>` carregando o índice absoluto atribuído, consultado via `get_by_absolute`.

## Instruções de fluxo de codificador e decodificador (§4.3) {#encoder-and-decoder-stream-instructions-4-3}

### Fluxo do codificador (§4.3.1) {#encoder-stream-4-3-1}

| Bits altos | Instrução | Largura do prefixo |
| :---: | --- | :---: |
| `001` | Set Dynamic Table Capacity | 5 bits |
| `1T` | Insert with Name Reference (`T=1` estática, `T=0` dinâmica) | 6 bits |
| `01H` | Insert with Literal Name (`H=1` Huffman) | 5 bits |
| `000` | Duplicate existing dynamic entry | 5 bits |

### Fluxo do decodificador (§4.3.2) {#decoder-stream-4-3-2}

| Bits altos | Instrução | Largura do prefixo |
| :---: | --- | :---: |
| `1` | Section Acknowledgement (`stream_id`) | 7 bits |
| `01` | Stream Cancellation (`stream_id`) | 6 bits |
| `00` | Insert Count Increment (`delta`) | 6 bits |

## Seções de campos (§4.5) {#field-sections-4-5}

Todo payload `HEADERS` ou `PUSH_PROMISE` começa com um prefixo de 2 campos:

```text
[Encoded Required Insert Count (prefixo de 8 bits)]
[Bit de sinal + Delta Base (prefixo de 7 bits)]
[linhas de campo...]
```

Um bloco somente estático começa com `0x00 0x00`. Opcodes de linha de campo (`T` = estática, `N` = nunca indexada, `H` = Huffman):

| Bits altos | Representação da linha de campo | Prefixo |
| :---: | --- | :---: |
| `1T` | Indexed field line | 6 bits |
| `01NT` | Literal field line with name reference | 4 bits |
| `001NH` | Literal field line with literal name | 3 bits |
| `0001` | Indexed field line, post-base | 4 bits |
| `0000N` | Literal field line with post-base name reference | 3 bits |

Por exemplo, os pseudocabeçalhos estáticos de `GET https://example.com/` codificam-se como `[0x00, 0x00, 0xD1, 0xD7, 0xC1]` (`:method GET` = `0xC0 | 17`, `:scheme https` = `0xC0 | 23`, `:path /` = `0xC0 | 1`).

## Codec Huffman (Apêndice B da RFC 7541) {#huffman-codec-rfc-7541-appendix-b}

Valores literais de string carregam uma flag inicial `H` e um comprimento em bytes prefixado de 7 bits (nomes literais usam um prefixo de comprimento de 3 bits em linhas de campo `001NHxxx` e um prefixo de 5 bits em instruções `01Hxxxxx` `InsertWithLiteralName` do codificador). O codificador seleciona a codificação Huffman apenas quando ela for estritamente menor que os bytes brutos. O decodificador aceita de 0 a 7 bits `1` finais de preenchimento EOS e rejeita códigos EOS completos, preenchimento maior que 7 bits ou palavras-código truncadas.

:::note{title="Nota de compilação nativa no macOS"}
O interpretador realiza ida e volta do alfabeto Huffman completo de 256 bytes. A compilação AOT nativa no macOS atualmente para ao rebaixar o array de trabalho de tamanho fixo do decodificador.
:::

## API de sessão com estado (`core.net.http3.qpack`) {#stateful-session-api-core-net-http3-qpack}

Use `core.net.h3.qpack.{encode_field_section, decode_field_section}` para seções sem estado sobre `QpackHeaderField`. Para compressão dinâmica com estado sobre valores `HeaderField` do HTTP/2, construa `core.net.http3.qpack.{QpackEncoder, QpackDecoder}` com a capacidade negociada da tabela e o limite de fluxos bloqueados:

1. Chame `encode` em um `QpackEncoder` mutável, anexando a seção de campos e quaisquer instruções do fluxo do codificador em buffers de saída separados.
2. Alimente bytes ordenados do fluxo do codificador em `QpackDecoder.feed_encoder_stream` (instruções parciais ficam em buffer entre chamadas) e então chame `decode` com `stream_id` e a seção de campos completa.
3. Em `DecodeOutput.Blocked`, retenha a seção codificada e tente novamente após a chegada de mais atualizações do codificador, ou chame `cancel_stream` ao abandonar o fluxo. Exceder o limite negociado de fluxos bloqueados retorna `BlockedStreamLimitExceeded`.
4. Drene o retorno do decodificador com `take_decoder_stream` e alimente-o em `feed_decoder_stream` do par para que referências pendentes na tabela dinâmica possam ser liberadas.

## Veja também {#see-also}

- [Visão geral de `core.net.h3`](/pt-br/docs/stdlib/net/http3/) — mapa de módulos e tabela de conformidade.
- [Quadros HTTP/3](/pt-br/docs/stdlib/net/http3/frames) — `HEADERS`, `PUSH_PROMISE` e prefixos de fluxo QPACK.
- [`core.net.http2`](/pt-br/docs/stdlib/http2) — HPACK compartilhando a tabela Huffman da RFC 7541.
