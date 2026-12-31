---
sidebar_position: 36
title: core.protobuf — Codec de formato de transmissão Protocol Buffers
description: Codificador de baixo nível para o formato de transmissão Protocol Buffers e decodificador em streaming ProtobufCursor com varint, ZigZag, largura fixa e primitivas limitadas delimitadas por comprimento.
status: partial
status_detail: "core-tests/protobuf/wire é stable e core-tests/protobuf/error possui cobertura partial no interpretador; a paridade AOT nativa completa permanece rastreada."
locale: "pt-br"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/pt-br/docs/stdlib/protobuf"
---

# `core.protobuf` — Codec de formato de transmissão Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` fornece um codificador de baixo nível e decodificador em streaming para o [formato de transmissão Protocol Buffers](https://protobuf.dev/programming-guides/encoding/) no **Ring 5 (domain)**. Ele oferece as primitivas de transmissão necessárias para construir envelopes gRPC/Connect, interoperar com serviços protobuf externos ou enquadrar protocolos binários personalizados sem depender de geração de código.

A geração de código orientada a esquemas `.proto` fica intencionalmente fora deste módulo — componha `core.protobuf` diretamente com tipos Verum comuns.

## Início rápido: codificar e decodificar uma mensagem {#quick-start}

Este exemplo codifica uma mensagem com campos varint, inteiro com sinal ZigZag, string e fixed64, e depois a decodifica com `Cursor` (alias reexportado para `ProtobufCursor`) pulando campos desconhecidos:

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## Escolhendo uma primitiva de transmissão protobuf {#choosing-a-protobuf-primitive}

| Necessidade | Primitiva de transmissão | Observações |
| --- | --- | --- |
| Inteiros não negativos, booleanos e enums (`uint32`/`uint64`/`bool`/`enum`) | `write_varint` / `read_varint` (`WireType.Varint`) | Varint compacto em base 128 (1–10 bytes); evite para inteiros negativos frequentes |
| Inteiros com sinal nos quais valores negativos são comuns (`sint32`/`sint64`) | `write_sint32` / `write_sint64` (`read_sint32` / `read_sint64`) | Aplica codificação ZigZag para que `-1`, `-2`, ... sejam codificados em 1 byte em vez de 10 |
| Hashes de largura fixa de 32/64 bits, bitsets ou floats IEEE | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | Layout little-endian constante de 4 ou 8 bytes (`WireType.Fixed32` / `WireType.Fixed64`) |
| Strings UTF-8, blobs de bytes, mensagens embutidas ou campos repetidos empacotados | `write_string` / `write_bytes` (`WireType.LengthDelim`) | Carga útil com prefixo de comprimento limitada na decodificação por `MAX_LENGTH_DELIM` |
| Decodificação compatível com versões futuras contendo campos desconhecidos | `cursor.skip(wire_type)` | Avança sobre números de campo não reconhecidos; rejeita grupos descontinuados do proto2 com `UnsupportedGroup` |
| Arquivos de configuração legíveis por humanos ou cargas JSON/Base64/hex | [`core.configuration`](/pt-br/docs/stdlib/configuration) / [`core.encoding`](/pt-br/docs/stdlib/encoding) | Prefira codecs de texto/configuração quando a legibilidade sem esquema importar mais do que a compacidade binária na transmissão |

## Organização do módulo {#module-layout}

| Módulo | Exportações |
| --- | --- |
| `core.protobuf` | Reexportações na raiz: `WireType`, `Cursor` (alias de `ProtobufCursor`), `tag_value`, `write_tag`, `write_varint`, `write_sint32`, `write_sint64`, `write_fixed32`, `write_fixed64`, `write_float32`, `write_float64`, `write_bool`, `write_string`, `write_bytes`, `read_varint`, `read_sint32`, `read_sint64`, `read_fixed32`, `read_fixed64`, `encode_zigzag_32`, `encode_zigzag_64`, `decode_zigzag_32`, `decode_zigzag_64`, `ProtobufError`, `DecodeResult`. |
| `core.protobuf.wire` | Módulo definidor de `ProtobufCursor`, `WireType`, **`MAX_LENGTH_DELIM`** e todas as funções de codificação/decodificação. |
| `core.protobuf.error` | `ProtobufError` e `DecodeResult<T> is Result<T, ProtobufError>`. |

## Tipos de transmissão e tags {#wire-types-and-tags}

`WireType` modela os quatro tipos de transmissão ativos do protobuf e rejeita explicitamente as tags de grupo descontinuadas do proto2 (`3` e `4`):

| Valor na transmissão | Variante de `WireType` | Tipos de campo Protobuf |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| `1` | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| `2` | `WireType.LengthDelim` | `string`, `bytes`, mensagem embutida, campo repetido empacotado |
| `3`, `4` | *(rejeitado)* | Início/fim de grupo descontinuados do proto2 — `WireType.from_u8` retorna `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |
| `6+` | *(rejeitado)* | `WireType.from_u8` retorna `ProtobufError.InvalidWireType(b)` |

Métodos e auxiliares de tag:

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — calcula `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — emite `tag_value` como um varint

O número de campo `0` é reservado pela especificação protobuf; `read_tag` o rejeita com `ProtobufError.InvalidFieldNumber(0)`.

## API de codificação {#encoder-api}

Todos os codificadores acrescentam bytes em little-endian a `out: &mut List<Byte>`:

| Função | Assinatura | Codificação na transmissão |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Varint sem sinal em base 128 (1–10 bytes). |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | ZigZag de 32 bits + varint. |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | ZigZag de 64 bits + varint. |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | Inteiro little-endian de 4 bytes. |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | Inteiro little-endian de 8 bytes. |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | Padrão de bits `f32` IEEE 754 via `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32`. |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | Padrão de bits `f64` IEEE 754 via `@intrinsic("f64_to_bits", value)` + `write_fixed64`. |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` ou `0_u64`. |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Comprimento em bytes varint + bytes UTF-8 brutos. |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Comprimento em bytes varint + bytes brutos. |

Auxiliares puros de conversão ZigZag também são exportados:

- `encode_zigzag_32(n: Int32) -> UInt32` e `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` e `decode_zigzag_64(n: UInt64) -> Int64`

## Funções de decodificação sem estado {#stateless-decoder-functions}

Cada decodificador de baixo nível recebe `buf: &[Byte]` e um deslocamento de bytes `pos: Int`, retornando `Result<(T, Int), ProtobufError>` com o valor decodificado e a posição atualizada do cursor:

| Função | Assinatura | Validação |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Limitado a 10 bytes; rejeita bits de estouro no 10º byte (`(b & 0x7F) > 1`) com `ProtobufError.VarintOverflow` para que codificações não canônicas não possam criar aliases de valores `UInt64`. |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + decodificação ZigZag de 32 bits. |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + decodificação ZigZag de 64 bits. |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | Leitura little-endian de 4 bytes; `UnexpectedEof` se restarem menos de 4 bytes. |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | Leitura little-endian de 8 bytes; `UnexpectedEof` se restarem menos de 8 bytes. |

:::note{title="Ainda sem auxiliares read_float32 / read_float64"}
`core.protobuf.wire` fornece `write_float32` e `write_float64`, mas leitores correspondentes `read_float32` e `read_float64` ainda não são fornecidos. Decodifique campos float/double IEEE 754 lendo o padrão de bits bruto com `read_fixed32` ou `read_fixed64` (ou `Cursor.read_fixed32` / `Cursor.read_fixed64`) e convertendo os bits no código chamador.
:::

## Leitor em streaming — `ProtobufCursor` (`Cursor`) {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor` (reexportado em `core.protobuf` como `Cursor`) possui uma `buf: List<Byte>` copiada e rastreia `pos: Int`. **Tanto `buf` quanto `pos` são privados** — inspecione o progresso do cursor por meio de `position()` e `at_end()`, e leia fatias embutidas por meio de `read_length_delim_view()`.

```verum
// Definido em core.protobuf.wire (os campos são privados):
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| Método | Assinatura | Comportamento |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | Copia `buf` para uma `List<Byte>` interna (`List.from_slice(buf)`) iniciando em `pos = 0`. |
| `at_end` | `fn at_end(&self) -> Bool` | `true` quando `position() >= buf.len()`. |
| `position` | `fn position(&self) -> Int` | Deslocamento atual em bytes a partir do início do buffer. |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | Decodifica o varint da tag, valida o tipo de transmissão e rejeita o número de campo `0`. |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | Lê um varint de 64 bits sem sinal. |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | Lê um varint com sinal ZigZag. |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | Lê um inteiro little-endian de 4 bytes ou 8 bytes. |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | Lê um varint (`0` é `false`, diferente de zero é `true`). |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | Valida o comprimento contra `MAX_LENGTH_DELIM` e os limites do buffer, avança `pos` e retorna os deslocamentos `(start, len)` sem alocar uma cópia. |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | Lê uma fatia delimitada por comprimento e valida UTF-8 (`InvalidUtf8` em bytes inválidos). |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | Lê uma fatia delimitada por comprimento em uma `List<Byte>` própria. |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | Avança além de um campo do tipo de transmissão fornecido. |

### Limite de segurança para entradas hostis (`MAX_LENGTH_DELIM`) {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` vale **`32 * 1024 * 1024`** (32 MiB) e deve ser importado de `core.protobuf.wire` (não é reexportado na raiz `core.protobuf`). `read_length_delim_view` protege contra ataques de falta de memória (OOM) e estouro de inteiro em três camadas:

1. Rejeita comprimentos na transmissão que excedam `Int.MAX` (retorna `LengthTooLarge` com `declared: -1` e `limit: MAX_LENGTH_DELIM`).
2. Rejeita comprimentos na transmissão que excedam `MAX_LENGTH_DELIM` antes de qualquer alocação (retorna `LengthTooLarge`).
3. Verifica `pos + len` quanto a wraparound e limites do buffer (retorna `InvalidLength`).

## Mensagens embutidas e encaminhamento de campos desconhecidos {#embedded-messages-and-unknown-field-forwarding}

Como os campos de buffer e deslocamento de `ProtobufCursor` são privados, mantenha a fatia original `wire: &[Byte]` junto ao `cursor` ao decodificar mensagens aninhadas ou preservar campos desconhecidos byte a byte:

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// Decodifica uma mensagem aninhada delimitada por comprimento sem copiar sua fatia primeiro.
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// Encaminha um campo desconhecido literalmente para um buffer protobuf de saída.
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## Modelo de erro {#error-model}

`ProtobufError` implementa `Display`, `Debug`, `PartialEq` e `Eq`, e `DecodeResult<T>` é `Result<T, ProtobufError>`:

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| Variante | Carga útil | Quando é retornada |
| --- | --- | --- |
| `UnexpectedEof` | *(nenhuma)* | A entrada terminou no meio de uma tag, de um varint ou de um campo fixo. |
| `VarintOverflow` | *(nenhuma)* | O varint excedeu 10 bytes ou carregou bits altos inválidos no 10º byte. |
| `InvalidWireType` | `(UInt8)` | Os 3 bits inferiores da tag estavam fora de `{0, 1, 2, 3, 4, 5}` (especificamente `6` ou `7`). |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | A carga útil delimitada por comprimento ultrapassa os bytes restantes do buffer. |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | O comprimento declarado excede `MAX_LENGTH_DELIM` (32 MiB) ou `Int.MAX`. |
| `InvalidUtf8` | *(nenhuma)* | `read_string` encontrou bytes UTF-8 inválidos. |
| `InvalidFieldNumber` | `(UInt64)` | A tag decodificou para o número de campo reservado `0`. |
| `UnsupportedGroup` | *(nenhuma)* | Tipo de transmissão de grupo descontinuado do proto2 `3` ou `4`. |

## Status {#status}

| Arquivo | Status | Notas |
| --- | --- | --- |
| `mod.vr` | **undocumented** | Apenas reexportações na raiz. |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — variantes de `ProtobufError`, matriz de igualdade, `Display` e `Debug`. |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — `WireType`, varints canônicos de 10 bytes, ZigZag, largura fixa, `ProtobufCursor`, `MAX_LENGTH_DELIM` e `skip` no interpretador. |

## Veja também {#see-also}

- [`core.encoding`](/pt-br/docs/stdlib/encoding) — codecs de JSON, Base64, hex e varint autônomo.
- [`core.net` / HTTP/2](/pt-br/docs/stdlib/http2) — enquadramento HTTP/2 usado sob gRPC e Connect.
- [`core.compress`](/pt-br/docs/stdlib/compress) — compressão de mensagens gzip e Zstd.
