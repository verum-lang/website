---
title: core.protobuf — Codec de formato de transmissão Protocol Buffers
description: Codificador/decodificador de baixo nível para o formato de transmissão canônico Protocol Buffers (google.protobuf do Google). Codificação por tag, varint, largura fixa e delimitada por comprimento com leitor de fluxo Cursor e auxiliares de visualização sem cópia.
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/pt-br/docs/stdlib/protobuf"
---

# `core.protobuf` — Codec de formato de transmissão Protocol Buffers {#core-protobuf-protocol-buffers-wire-format-codec}

Codificador/decodificador de baixo nível para o formato de transmissão
canônico Protocol Buffers. Suficiente para montar manualmente layouts de
mensagens para clientes e servidores gRPC ou Connect, integrar com serviços
externos que falam protobuf ou implementar protocolos binários ad-hoc que
reutilizam o vocabulário de enquadramento por varint / delimitado por comprimento.

Geração de código orientada a esquema a partir de arquivos `.proto` não é
fornecida por este módulo; `core.protobuf` permanece deliberadamente na
camada de transmissão para que os chamadores possam compô-lo com qualquer ADT
de sua escolha.

## Alinhamento à especificação {#spec-alignment}

| Aspecto | Autoridade |
|---------|------------|
| Formato de transmissão | [Especificação do formato de transmissão Protocol Buffers do Google](https://protobuf.dev/programming-guides/encoding/) |
| Codificação varint | Base-128 little-endian; MSB = bit de continuação |
| Codificação ZigZag para inteiros com sinal | `(n << 1) ^ (n >> 31)` (32 bits), `(n << 1) ^ (n >> 63)` (64 bits) |
| Fixed32 / Fixed64 | `bitcast` IEEE 754 para `float` / `double`; little-endian |
| Delimitado por comprimento | Prefixo de comprimento varint e depois `len` bytes brutos |
| Tipos de transmissão de grupo (3, 4) | Rejeitados — exclusivos do proto2, descontinuados pela especificação |

## Organização do módulo {#module-layout}

| Submódulo | Propósito |
|-----------|-----------|
| `core.protobuf.wire` | `WireType`, codecs varint / ZigZag / fixo / delimitado por comprimento, `Cursor` |
| `core.protobuf.error` | `ProtobufError`, `DecodeResult<T> = Result<T, ProtobufError>` |

## Tipos de transmissão {#wire-types}

| Valor no fio | Variante | Usado para |
|--------------|----------|------------|
| 0 | `WireType.Varint` | `int32`, `int64`, `uint32`, `uint64`, `bool`, `enum`, `sint32`, `sint64` |
| 1 | `WireType.Fixed64` | `fixed64`, `sfixed64`, `double` |
| 2 | `WireType.LengthDelim` | `string`, `bytes`, mensagem embutida, repetido empacotado |
| 3 | *(sem variante — rejeitado)* | início de grupo proto2; `WireType` não o modela, e `WireType.from_u8` responde `ProtobufError.UnsupportedGroup` |
| 4 | *(sem variante — rejeitado)* | fim de grupo proto2; idem acima |
| 5 | `WireType.Fixed32` | `fixed32`, `sfixed32`, `float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## Codificação de tags {#tag-encoding}

Uma tag é um varint igual a `(field_number << 3) | wire_type`:

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

O número de campo `0` é reservado (a decodificação o rejeita com
`ProtobufError.InvalidFieldNumber(0)`).

## API de codificação {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

Regras:

- `write_string` / `write_bytes` prefixam um varint de comprimento e depois anexam
  os bytes brutos (sem revalidação UTF-8 na escrita — a superfície `Text`
  garante UTF-8 por construção).
- `write_float32` / `write_float64` emitem o padrão de bits IEEE 754
  via `to_bits` + `write_fixed32 / _64` — sem aliasing, sem ida e volta
  por `Text`.
- A composição de uma mensagem completa é estritamente tag-seguida-de-carga:

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## Codificação varint com sinal ZigZag {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

Implementada pelos quatro auxiliares puros:

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` compõem `encode_zigzag_*` com
`write_varint`; `read_sint32` / `read_sint64` compõem a inversa.

## API de decodificação (baixo nível) {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

Cada função retorna `(decoded_value, new_pos)` para que os chamadores possam
encadear leituras no mesmo buffer sem gerenciar uma variável de posição
explícita. `new_pos - pos` é a quantidade de bytes consumidos.

## Leitor em fluxo — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // encaminha campos desconhecidos
    }
}
```

Referência de métodos de `Cursor`:

| Método | Retorna |
|--------|---------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | inteiro decodificado |
| `read_fixed32` / `read_fixed64` | decodificado em little-endian |
| `read_bool()` | `Bool` a partir de varint (`0` ↔ `false`, diferente de zero ↔ `true`) |
| `read_string()` | `Text` validado em UTF-8 (produz `InvalidUtf8` em entrada inválida) |
| `read_bytes()` | `List<Byte>` próprio |
| `read_length_delim_view()` | `(offset: Int, len: Int)` — visualização sem cópia dentro de `buf` |
| `skip(wire_type)` | avança além de um campo de formato desconhecido |
| `at_end()` | `Bool` — verdadeiro quando `pos == buf.len()` |

A forma `read_length_delim_view` é o caminho crítico de desempenho para
decodificadores gRPC / Connect sem cópia — os chamadores fatiarão diretamente
o buffer de origem em vez de alocar uma nova `List<Byte>`.

## Modelo de erros {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| Variante | Quando |
|----------|--------|
| `UnexpectedEof` | O leitor atingiu o fim do buffer no meio do campo |
| `VarintOverflow` | A cadeia de continuação do varint excedeu 10 bytes (limite da especificação) |
| `InvalidWireType { bits }` | Os 3 bits inferiores não pertencem a `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | Prefixo delimitado por comprimento > buffer restante |
| `InvalidUtf8` | `read_string` falhou na validação de valores escalares Unicode |
| `InvalidFieldNumber(0)` | Número de campo 0 (reservado pela especificação) |
| `UnsupportedGroup` | Tipo de transmissão 3 ou 4 (grupos proto2 descontinuados) |

## Notas de desempenho {#performance-notes}

- Leitura/escrita de varint é um laço enxuto limitado a 10 bytes (o limite
  da especificação que impede estouro de `UInt64`). `VarintOverflow` dispara
  se uma entrada maliciosa mantiver o bit de continuação ligado além de 10 bytes.
- Leituras/escritas de largura fixa são loads/stores simples em little-endian;
  em x86-64 compilam para um `MOV` (caminho AOT) ou uma memcpy de 4/8 bytes
  (interpretador).
- `read_length_delim_view` retorna pares `(offset, len)` para que o chamador
  possa fatiar o buffer de entrada sem cópia — o caminho quente para gRPC
  sem cópia.
- A validação UTF-8 em `read_string` usa o mesmo DFA de `core.text.text.from_utf8`;
  ASCII válido segue por caminho rápido.

## Encaminhamento de campos desconhecidos {#unknown-field-forwarding}

Um servidor gRPC que implementa a versão N do esquema deve encaminhar campos
desconhecidos de requisições recebidas inalterados para serviços upstream. A
chamada `Cursor.skip(wire_type)` avança além de um campo arbitrário sem
inspecionar sua carga — combinada com a captura contínua do intervalo no
buffer, isso permite ao chamador reemitir os bytes desconhecidos brutos na
resposta.

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## Veja também {#see-also}

- [`stdlib/encoding`](/pt-br/docs/stdlib/encoding) — codecs JSON / CBOR /
  MessagePack / Base64 / varint quando o formato de transmissão não for protobuf.
- [`stdlib/http2`](/pt-br/docs/stdlib/http2) — o transporte sobre o qual
  gRPC / Connect operam.
- O [guia da linguagem protobuf](https://protobuf.dev/programming-guides/proto3/) do Google
  para convenções de esquema `.proto`.
