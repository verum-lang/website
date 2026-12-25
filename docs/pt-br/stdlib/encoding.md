---
title: encoding
description: "Codificação e serialização de dados (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/pt-br/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Camada 4.7 — Codificação e serialização de dados**

Codificadores e decodificadores em Verum puro para todos os formatos de
transmissão de que código em produção costuma precisar. O módulo cobre
codificações textuais (JSON, Base64/32/58, hex, PEM), formatos binários
de transmissão (CBOR, MessagePack, DER, varint) e os subformatos
"canônicos" / "de ponteiro" críticos para interoperabilidade construídos
sobre eles.

## Submódulos {#submodules}

| Submódulo | Finalidade | Referência |
|-----------|---------|-----------|
| `encoding.json` | Análise (parsing) de JSON para `JsonValue` e serialização | RFC 8259 |
| `encoding.jsonb` | Envelope JSON binário com prefixo de versão | `core.encoding.jsonb` |
| `encoding.value` | Conversão entre JSON e o tipo compartilhado `Value` | `core.encoding.value` |
| `encoding.jcs` | Esquema de Canonização JSON (determinístico para assinatura) | RFC 8785 |
| `encoding.json_pointer` | Sintaxe de caminho para busca de subvalores JSON | RFC 6901 |
| `encoding.json_patch` | Transformações de documentos JSON Patch | RFC 6902 |
| `encoding.bson` | Codec de documento JSON binário | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Codificador/decodificador binário MessagePack | spec.md |
| `encoding.base64` | Base64 (+ variante URL-safe) | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 (insensível a maiúsculas/minúsculas, validação de bits finais) | RFC 4648 §6 |
| `encoding.base58` | Base58 estilo Bitcoin + Base58Check | Satoshi |
| `encoding.hex` | Codificador + decodificador hexadecimal em minúsculas | RFC 4648 §8 |
| `encoding.pem` | Envelope textual PEM para blobs DER | RFC 7468 |
| `encoding.varint` | Varints de 1–9 bytes do SQLite e varints de 1/2/4/8 bytes do QUIC | sqlite.org / RFC 9000 §16 |
| `encoding.der` | Regras de Codificação Distintas (DER) ASN.1 | X.690 |

**LEB128** (estilo Protocol Buffers, little-endian) reside junto ao seu
formato de transmissão em `core.protobuf.wire` em vez de ser duplicado aqui.

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` implementa `PartialEq`. Arranjos (arrays) comparam elemento a elemento em ordem.
Objetos comparam suas chaves e valores correspondentes, independentemente da ordem
de inserção. Strings comparam pelo seu conteúdo Unicode. A operação `test` do JSON Patch
usa a mesma comparação. [RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6).

`JsonInt` e `JsonFloat` comparam iguais quando representam o mesmo número.
Por exemplo, o inteiro `9007199254740993` difere do valor binary64
`9007199254740992.0`. Um `JsonFloat(Float.nan())` construído diretamente
compara diferente de si mesmo, inclusive dentro de um arranjo ou objeto. Código
genérico que compara valores JSON pode exigir `PartialEq`.

`parse` lê um documento completo e rejeita conteúdo excedente, comentários,
vírgulas finais e strings entre aspas simples. Chaves repetidas em um objeto retêm
o último valor. `decode` é um apelido para `parse`; `encode` é um apelido para
`stringify`.

`parse_strict` adiciona um limite de bytes fornecido pelo chamador e rejeita chaves
decodificadas repetidas com `DuplicateKey`, incluindo grafias como `"name"` e
`"\u006eame"` no mesmo objeto. Ele aplica essa regra a objetos aninhados;
a mesma chave em objetos separados é permitida. O limite contabiliza toda a
fonte UTF-8, incluindo espaços em branco e escapes, antes de construir strings
ou contêineres JSON. Um documento acima do limite retorna `DocumentTooLarge`;
um limite negativo retorna `InvalidLimit`. Um limite zero não admite nenhum
documento não vazio.

Ambos os analisadores de documento completo mantêm os limites de aninhamento,
string e coleção do parser. `parse_value` lê um único valor e permite conteúdo
excedente, mas não retorna nem a entrada restante nem um deslocamento. Ele não é
um parser incremental orientado a eventos.

A análise constrói uma árvore de valores com posse (owned). Strings usam
armazenamento `Text`; arranjos e objetos usam armazenamento `List` e `Map`. O
parser não oferece garantia de alocação zero. Seu resultado é sempre `JsonValue`:
uma anotação de registro ou `@derive(Deserialize)` não altera o tipo de retorno
do parser. Consulte o [cookbook de JSON](/pt-br/docs/cookbook/json) para validação explícita de campos.

`decode_bytes` constrói texto com `Text.from_utf8_lossy` antes de chamar
`parse`. Quando UTF-8 inválido precisar ser rejeitado, valide os bytes com
`Text.from_utf8` e trate esse erro antes de chamar `parse_strict`.

`stringify` produz saída compacta em um `Text`; `stringify_pretty` usa
indentação fixa de dois espaços. Nenhuma das duas aceita um destino writer ou opções de
formatação. Os membros do objeto seguem a ordem de iteração do mapa, sem ordenação
canônica de chaves. Verifique a finitude dos valores em ponto flutuante antes da
serialização; o serializador retorna `Text`, sem resultado de erro de validação.

`JsonError` expõe `kind`, `message`, `line`, `column` e `byte_offset`.
As linhas e colunas do parser começam em um. Uma coluna conta bytes UTF-8 desde
o início da linha. O deslocamento de bytes começa em zero e conta desde o início
de toda a entrada. Um diagnóstico de chave duplicada aponta para as aspas de
abertura da chave repetida. Um erro no fim da entrada pode ter um deslocamento
igual ao comprimento da entrada.

Chamadores podem construir e atualizar esses registros de diagnóstico. A validação
de campos da aplicação pode usar diagnósticos separados para suas próprias regras.
As assinaturas públicas e o comportamento do parser são definidos em
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).

## `value` {#value}

`from_json(&json)` converte objetos JSON em entradas `VMap` na ordem de
iteração do mapa de origem. Objetos e arranjos aninhados preservam seu conteúdo.
`to_json(&value)` retorna um `Result` e relata um erro de conversão para
bytes, UUIDs, valores decimal128, timestamps e valores de extensão.

Se um `VMap` repetir um nome de objeto, `to_json` retorna `CeDuplicateMapKey(name)`.
A função `encode_value` de JSONB carrega esse erro em `JbeBadValue`.
`to_json_lossy` mantém o último valor para cada nome repetido.
`to_json_lossy(&value)` representa timestamps como milissegundos inteiros.
Ele escreve dados binários em hexadecimal minúsculo com o prefixo `bytes:`,
`uuid:`, `decimal:` ou `ext(tag):`. Por exemplo, os bytes
`[0_u8, 15_u8, 160_u8, 255_u8]` produzem a string JSON `"bytes:000fa0ff"`.

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 alfabeto URL-safe
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

O codificador padrão emite preenchimento (padding) com `=`. A variante URL-safe usa `-_`
no lugar de `+/` e omite preenchimento (amigável para a web).

### Canonicidade {#canonicality}

Ambos os decodificadores impõem a regra de bits finais da RFC 4648 §3.5:
os bits baixos não utilizados do caractere final devem ser zero. Ambos também
rejeitam formas de preenchimento não canônicas — múltiplas entradas distintas
que decodificam para os mesmos bytes formam uma superfície de maleabilidade para
verificações de igualdade em JWT / tokens de capacidade, de modo que os decodificadores
tratam preenchimento não canônico como `Base64Error.InvalidPadding`:

| `n % 4` | `decode` padrão | `decode_url` URL-safe |
|---------|-------------------|------------------------|
| 0 | aceito (bloco completo) | aceito |
| 1 | `InvalidLength` | `InvalidLength` (cauda pendente) |
| 2 | exige `==` (`AABB==`); rejeita `AA` | aceita `AA` (sem preenchimento) **ou** `AA==`; rejeita `AA=` (forma intermediária) |
| 3 | exige `=` (`AAA=`); rejeita `AAA` | aceita `AAA` (sem preenchimento) **ou** `AAA=`; rejeita `AAA==` |

Entrada URL-safe com formas de preenchimento malformadas (como `AA=` ou `AAA==`)
é rejeitada com `InvalidPadding`.

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // minúsculas
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

Decodificador insensível a maiúsculas/minúsculas, codificador em minúsculas (conforme RFC 4648 §8).

## `varint` — estilo SQLite {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Formato big-endian de 1–9 bytes usado em todo o formato de arquivo do SQLite (consulte
[sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html)
em "Varint"). Os bytes 1–8 carregam 7 bits de dados + bit de continuação no
MSB; o byte 9 (se presente) armazena os 8 bits restantes sem bit de
continuação. Toda a faixa de i64 com sinal é coberta — valores negativos
usam a forma de 9 bytes porque seu bit superior está sempre definido, ao contrário
do LEB128, que aplica codificação zig-zag antes.

Erros (`VarintErrorKind`):

| Tipo | Quando |
|------|------|
| `Truncated` | O buffer de entrada termina no meio do varint ou antes do byte 9 |
| `Overflow` | Reservado para extensões futuras; nenhuma entrada i64 o dispara |

## `jcs` — Esquema de Canonização JSON (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` exige nomes de membros JSON únicos. Uma chave repetida é
rejeitada mesmo quando uma das grafias usa um escape Unicode. Objetos canônicos
ordenam os nomes de seus membros por unidades de código UTF-16, incluindo objetos aninhados.


```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

A serialização JSON determinística exigida por fluxos de assinatura —
saída idêntica byte a byte independentemente da ordem de inserção das chaves do mapa,
para que assinante e verificador produzam exatamente a mesma entrada.

| Regra | §   | Efeito |
| ---- | --- | ------ |
| Chaves ordenadas por unidade de código UTF-16 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| Sem espaços em branco | 3.2.4 | forma compacta |
| Flutuantes com valor inteiro são colapsados | 3.2.2.1 | `1.0` → `1` |
| Escapes mínimos em strings | 3.2.1 | apenas `"`, `\`, U+0000..U+001F |

Usado por JWS-on-JSON, W3C Verifiable Credentials, DIDs, eventos de sala Matrix
e manifestos de compilação assinados.

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

Caracteres do plano astral (U+10000+) são decodificados em pares substitutos
UTF-16 antes da comparação para que a ordem de classificação corresponda à forma
`JSON.stringify(sorted)` usada por outras implementações de JCS.
Valores `NaN` / ±Inf retornam `UnsupportedValue` — JSON não consegue
representá-los.

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

Sintaxe de caminho para referenciar um subvalor específico dentro de um documento
JSON. O bloco fundamental por trás de JSON Patch (RFC 6902),
`$ref` do OpenAPI, travessia de JSON Schema e transformações operacionais
em CRDT.

| Token | Exemplo | Significado |
| ----- | ------- | ------- |
| `""` | raiz | documento inteiro |
| `"/foo"` | `document["foo"]` | propriedade por nome |
| `"/foo/0"` | `document["foo"][0]` | índice de arranjo |
| `"/a~1b"` | `document["a/b"]` | `/` escapado |
| `"/m~0n"` | `document["m~n"]` | `~` escapado |

API de construtor (builder) para montagem programática:

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

`CborValue.as_int()` retorna `Maybe.Some(Int)` para qualquer um dos dois tipos principais
de inteiro CBOR quando o valor decodificado cabe em `Int`. Outros tipos de valor e
inteiros fora do intervalo retornam `Maybe.None`. Uma carga útil de inteiro negativo igual a
zero representa −1.


```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

Formato binário compacto e autodescritivo usado por COSE (RFC 9052),
CWT (RFC 8392), atestação WebAuthn, cargas úteis IoT / CoAP e o próprio
cabeçalho de cache em disco da stdlib do Verum.

Cobertura de tipos: inteiros sem sinal/negativos, strings de bytes, strings
de texto, arranjos, mapas, valores marcados (tagged), bool/null/undefined e
flutuantes de meia/simples/dupla precisão. O decodificador aceita formas de
comprimento definido e indefinido; o codificador emite apenas comprimento definido
(conforme recomendação da §4.1). Cargas úteis f16/f32 são alargadas para f64
por conversão manual exata bit a bit — sem dependência de intrínseco de conversão de ponto flutuante.

Uma string de texto malformada retorna `CborError.InvalidUtf8`. Cada bloco de
uma string de texto de comprimento indefinido deve conter escalares Unicode
completos. Dividir os bytes de um único escalar entre blocos também retorna esse erro.

`encode_canonical` ordena as chaves de mapas pela ordem lexicográfica dos bytes codificados
para assinatura determinística (a forma exigida pelo COSE).

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

Alternativa binária ao JSON usada pelo Redis RESP3, adaptador MySQL do
Pinterest, PyPy e bibliotecas msgpack em Erlang / Ruby / Python. Cobertura
completa de tipos: nil / bool / int (faixa u64 / i64 com codificação no
menor contêiner) / float32 / float64 / str / bin / array / map / ext. O
codificador seleciona automaticamente a forma de transmissão mais compacta
para cada valor; o decodificador trata todas as variantes de comprimento fixo + 8/16/32.

Aninhamento protegido em `MAX_MSGPACK_NESTING = 128`; entradas patológicas
retornam `NestingTooDeep` em vez de estourar a pilha. Bytes excedentes após
um valor completo retornam `TrailingBytes` — sem análise parcial silenciosa.

Decodificar uma carga útil de string malformada retorna `MsgPackError.InvalidUtf8`.
Cargas úteis binárias preservam bytes arbitrários, incluindo 0xFF.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 alfabeto padrão
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 alfabeto ExtendedHex
};
```

Alfabeto padrão `A-Z` + `2-7`, insensível a maiúsculas/minúsculas na decodificação,
com preenchimento `=` até múltiplo de 8 caracteres. Alfabeto ExtendedHex
`0-9` + `A-V` (usado por nomes de proprietário com hash no NSEC3 — preserva
a ordem de classificação em relação aos bytes subjacentes).

### Canonicidade {#canonicality-1}

Validação de bits finais: os bits baixos não utilizados do último quinteto
DEVEM ser zero (diferente de zero → `TrailingBits`). Além disso, os decodificadores
rejeitam contagens de preenchimento não canônicas. A RFC 4648 §6
fixa `pad ∈ {0, 1, 3, 4, 6}` (codificando 5 / 4 / 3 / 2 / 1
bytes); outras contagens permitiriam que um atacante forjasse múltiplas
codificações distintas para o mesmo segredo TOTP / endereço onion alternando
os caracteres reais não utilizados. Os decodificadores expõem esses casos como
`Base32Error.InvalidLength(pad)`:

| pad | Válido | Bytes codificados |
|-----|-------|---------------|
| 0 | sim | 5 (bloco completo) |
| 1 | sim | 4 |
| 2 | **não** | não canônico |
| 3 | sim | 3 |
| 4 | sim | 2 |
| 5 | **não** | não canônico |
| 6 | sim | 1 |
| 7, 8 | **não** | não canônico |

`decode_no_pad` / `decode_hex_no_pad` aceitam entradas no estilo de QR code
que omitem o preenchimento — usadas para compartilhamento de segredos TOTP
(Google Authenticator). O preenchimento sintetizado sempre cai no conjunto
canônico, portanto a mesma validação se aplica.

## `base58` — estilo Bitcoin {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

Alfabeto `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`
(omite `0`, `O`, `I`, `l` para evitar confusão humana durante copiar e colar).
Bytes de prefixo zero mapeiam para `1`s iniciais (a regra clássica do
Bitcoin). `encode_check` / `decode_check` anexam um sufixo SHA-256 duplo de
4 bytes — a troca de um único caractere tem probabilidade
2^-32 de passar.

Usado por endereços legados do Bitcoin (P2PKH / P2SH), chaves públicas
Solana, Stellar StrKey, CIDs v0 do IPFS e subendereços Monero.

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` codifica e decodifica blocos rotulados. Cada
`PemBlock` expõe seu rótulo e bytes decodificados. `encode_block` e
`encode_bundle` quebram Base64 a cada 64 caracteres.

`decode_all` valida o pacote (bundle) e retorna todos os blocos na ordem de entrada.
`decode_one` também valida o pacote e retorna seu primeiro bloco.
Para leituras incrementais, crie um `PemReader` com `PemReader.new(&text)`.
Cada chamada a `next_block()` retorna um bloco, o fim da entrada ou um
`PemError`. O leitor ignora texto de preâmbulo e verifica rótulos correspondentes,
dados Base64 e limites de tamanho à medida que lê cada bloco.

## `der` {#der}

`DerReader.peek_tag()` retorna a próxima tag ASN.1 e preserva o cursor.
`read_tag_length()` retorna a tag e o comprimento da carga útil e avança para o
primeiro byte da carga útil. Um literal `Tag` possui três campos públicos. Seu
`class_` contém um `TagClass`, `constructed` é o bit de construção e `number`
é o número de tag `UInt32` decodificado.

`DerReader.new(input)` copia a fatia de entrada para uma lista de bytes com posse (owned).
Use `position()` para observar o deslocamento de byte atual do leitor.
Um parser em outro módulo pode construir um registro `DerError` com `kind`,
`position` e `message`, e ler esses campos quando um decodificador retorna erro.

`read_utc_time()` e `read_generalized_time()` verificam a data gregoriana,
a hora do dia e o marcador UTC final. Um `DerTime` analisado expõe
`unix_seconds()`. Anos UTCTime de 50 a 99 referem-se a 1950–1999,
e anos de 00 a 49 referem-se a 2000–2049. Datas anteriores a 1970 produzem
timestamps Unix negativos. Chamadores X.509 podem usar `CertValidity.unix_bounds()`
para ler ambos os extremos inclusivos.

`DerReader.skip_element()` consome uma tag, comprimento e carga útil completos.
Um elemento truncado retorna um `DerError`. Um `BitString` decodificado possui
um método `into_parts()` que retorna seus bytes e o número de bits não utilizados
no último byte.

## Exemplo — ida e volta JSON {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## Exemplo — codificação de token bearer {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
