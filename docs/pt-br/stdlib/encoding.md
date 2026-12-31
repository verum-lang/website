---
sidebar_position: 34
title: encoding
description: "Codificação e serialização de dados (JSON, JSONB, BSON, CBOR, MessagePack, Base64/32/58, hex, PEM, JCS, JSON Pointer, JSON Patch, varint, DER)"
status: partial
status_detail: "Varint é estável no interpretador; hex, base64, base32, base58, json, jsonb, value, jcs, json_pointer, json_patch, bson, cbor, msgpack e der possuem cobertura parcial no interpretador; pem permanece não verificado e a paridade AOT nativa é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/pt-br/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Anel 2 (`data`) — Codificação e serialização de dados em Verum puro**

`core.encoding` fornece codificadores, decodificadores e utilitários de
canonização em Verum puro para formatos de transmissão textuais, binários e
criptográficos sem dependências de FFI em C. Todos os decodificadores impõem
limites explícitos de aninhamento, comprimento ou tamanho para proteger contra
entradas adversariais.

## Escolhendo um formato {#choosing-a-format}

| Necessidade | Submódulo | Notas |
|-------------|-----------|-------|
| Configuração legível por humanos, APIs REST, logs | `core.encoding.json` | Parser estrito RFC 8259 com `parse_strict` e `decode_bytes_strict` limitados |
| Intercâmbio agnóstico de formato entre codecs | `core.encoding.value` | ADT universal `Value` com conversões explícitas com e sem perda |
| JSON determinístico para assinaturas ou hashing | `core.encoding.jcs` | Ordenação de chaves UTF-16 RFC 8785 e emissão compacta |
| Endereçamento ou aplicação de patches em subárvores JSON | `core.encoding.json_pointer`, `core.encoding.json_patch` | Ponteiros RFC 6901 e aplicação atômica de patches RFC 6902 |
| Cargas JSONB binárias do PostgreSQL | `core.encoding.jsonb` | Envelope JSON UTF-8 com prefixo de versão (`0x01`); distinto do JSONB do SQLite |
| Bancos de documentos, ObjectIds, documentos binários tipados | `core.encoding.bson` | BSON v1.1 com codificadores em ordem de inserção e canônico |
| Binário compacto autodescritivo, COSE, WebAuthn | `core.encoding.cbor` | Decodificação RFC 8949 definida/indefinida e codificação determinística §4.2 |
| Alternativa binária compacta ao JSON (RPC, caches) | `core.encoding.msgpack` | Todos os tipos wire do MessagePack, incluindo `Ext` |
| Transporte byte-para-texto padrão ou seguro para URL | `core.encoding.base64`, `core.encoding.hex` | Recebem e retornam `Text` / `&Text` |
| Segredos TOTP, DNSSEC NSEC3, IDs Bitcoin/IPFS | `core.encoding.base32`, `core.encoding.base58` | Recebem e retornam `&[Byte]` / `List<Byte>` |
| Certificados X.509, chaves, estruturas PKIX | `core.encoding.pem`, `core.encoding.der` | Enquadramento PEM RFC 7468 e cursor/codificadores DER X.690 estritos |
| Enquadramento compacto de inteiros na rede | `core.encoding.varint` | Varints de 1–9 bytes do SQLite e varints de 1/2/4/8 bytes do QUIC |

**LEB128** (varints little-endian de Protocol Buffers) reside junto ao seu
formato wire em `core.protobuf.wire`, em vez de ser duplicado aqui.

## Início rápido {#quick-start}

```verum
mount core.encoding.json.{parse_strict, stringify, JsonError};
mount core.encoding.jcs.{canonicalize_value, JcsError};
mount core.encoding.base64.{encode_url};
mount core.hash.crypto.sha256.{Sha256};

fn canonical_digest_token(raw: &Text) -> Result<Text, JcsError> {
    let parsed = match parse_strict(raw, 65_536) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(JcsError.JsonParseFailed(e)),
    };
    let canonical = canonicalize_value(&parsed)?;
    let digest = Sha256.digest(canonical.as_bytes());
    Result.Ok(encode_url(&digest))
}

fn main() {
    let a = canonical_digest_token(&"{\"b\":1,\"a\":2}").unwrap();
    let b = canonical_digest_token(&"{ \"a\": 2, \"b\": 1 }").unwrap();
    assert_eq(a, b);
}
```

## Submódulos {#submodules}

| Submódulo | Finalidade | Especificação |
|-----------|------------|---------------|
| `encoding.json` | Análise (parsing) de JSON para `JsonValue` e serialização | RFC 8259 |
| `encoding.value` | ADT universal sem esquema `Value` e conversões JSON | `core.encoding.value` |
| `encoding.jsonb` | Envelope JSONB binário com prefixo de versão do PostgreSQL | PostgreSQL wire v1 |
| `encoding.jcs` | Esquema de Canonização JSON (determinístico para assinatura) | RFC 8785 |
| `encoding.json_pointer` | Sintaxe de caminho para busca de subvalores JSON | RFC 6901 |
| `encoding.json_patch` | Transformações atômicas de documentos JSON Patch | RFC 6902 |
| `encoding.bson` | Codec de documentos JSON binários com codificação canônica | BSON v1.1 |
| `encoding.cbor` | Concise Binary Object Representation | RFC 8949 |
| `encoding.msgpack` | Codificador e decodificador binário MessagePack | Especificação MessagePack |
| `encoding.base64` | Codecs Base64 padrão e seguros para URL (`Text`) | RFC 4648 §4 / §5 |
| `encoding.base32` | Codecs Base32 Standard e ExtendedHex (`List<Byte>`) | RFC 4648 §6 / §7 |
| `encoding.base58` | Base58 estilo Bitcoin e Base58Check (`List<Byte>`) | Base58 / Base58Check |
| `encoding.hex` | Codificador e decodificador hexadecimal em minúsculas/maiúsculas (`Text`) | RFC 4648 §8 |
| `encoding.pem` | Envelope textual PEM para blobs DER | RFC 7468 |
| `encoding.varint` | Varints de 1–9 bytes do SQLite e varints de 1/2/4/8 bytes do QUIC | SQLite / RFC 9000 §16 |
| `encoding.der` | Leitor e codificadores ASN.1 Distinguished Encoding Rules | X.690 |

O módulo agregador `core.encoding` reexporta tipos centrais e definições de erro
entre os submódulos, incluindo `JsonValue`, `JsonError`, `JsonErrorKind`,
`parse`, `parse_value`, `stringify`, `stringify_pretty`, `Value`, `ConvertError`,
`JsonbValue`, `JsonbError`, `JSONB_VERSION_1`, `BsonValue`, `BsonDocument`,
`BsonDocumentBuilder`, `BsonObjectId`, `BsonBinary`, `BsonRegex`,
`BsonTimestamp`, `BsonError`, `CborValue`, `CborError`, `MAX_CBOR_NESTING`,
`Base64Error`, `Base64ErrorKind`, `Base32Error`, `Base58Error`, `HexError`,
`HexErrorKind`, `VarintError`, `VarintErrorKind`, `QUIC_VARINT_MAX`,
`DerReader`, `DerError`, `DerErrorKind`, `Tag`, `TagClass`, `BitString` e
`Time` (reexportação de `DerTime`).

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

public type JsonError is {
    public kind: JsonErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
};

public type JsonErrorKind is
      UnexpectedEof
    | UnexpectedChar
    | InvalidEscape
    | InvalidNumber
    | InvalidUnicode
    | DepthLimit
    | StringTooLong
    | ArrayTooLarge
    | ObjectTooLarge
    | TrailingGarbage
    | DuplicateKey
    | DocumentTooLarge
    | InvalidLimit;
```

### Funções, acessores e construtores {#functions-accessors-and-builders}

| Item | Assinatura | Notas |
|------|------------|-------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | Documento completo; rejeita tokens excedentes; a última chave duplicada prevalece |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | Impõe limite de bytes antes da alocação e rejeita chaves decodificadas duplicadas (`DuplicateKey`) |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | Conversão UTF-8 com perda via `Text.from_utf8_lossy`, seguida de `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | Rejeita UTF-8 inválido (`InvalidUnicode` na posição exata em bytes), impõe `max_bytes` e rejeita chaves duplicadas |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | Analisa um valor JSON inicial e ignora a entrada excedente |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | Serialização compacta na ordem de iteração do mapa |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | Serialização com indentação de dois espaços |
| Acessores de `JsonValue` | `is_null`, `as_bool`, `as_int`, `as_float`, `as_string`, `as_array`, `as_array_mut`, `as_object`, `as_object_mut` | Retornam `Bool` ou `Maybe<...>` para extração tipada |
| Construtores | `json_null`, `json_bool`, `json_int`, `json_number`, `json_float`, `json_string`, `json_array`, `json_object` | Funções livres construtoras para `JsonValue` |

### Semântica e limites integrados {#semantics-and-built-in-limits}

`JsonValue` implementa `PartialEq` e deriva `Clone` (`CborValue`,
`Base32Alphabet` e `DerTime` também derivam `Clone`, e todo tipo de erro
de `core.encoding` implementa `Display`, `Debug`, `PartialEq` e `Eq`). Arranjos comparam elemento a elemento em
ordem; objetos comparam chaves e valores correspondentes independentemente da
ordem de inserção; strings comparam por conteúdo Unicode. `JsonInt` e
`JsonFloat` comparam iguais quando representam exatamente o mesmo número
matemático (`9007199254740993` difere de `9007199254740992.0`). Um
`JsonFloat(Float.nan())` construído diretamente compara diferente de si mesmo,
inclusive dentro de arranjos ou objetos.

Todos os pontos de entrada do parser impõem tetos internos de segurança:
profundidade de aninhamento 256 (`DepthLimit`), comprimento de string única de
32 MiB (`StringTooLong`), comprimento de arranjo de 1.000.000 de itens
(`ArrayTooLarge`) e tamanho de objeto de 1.000.000 de chaves
(`ObjectTooLarge`). `parse_strict` e `decode_bytes_strict` também rejeitam
limites negativos (`InvalidLimit`), entradas que excedem `max_bytes`
(`DocumentTooLarge`) e chaves repetidas mesmo quando grafadas de forma
diferente por escapes Unicode (como `"name"` e `"\u006eame"`).

`JsonError` registra `line` indexado em 1, `column` em bytes UTF-8 indexado em
1 e `byte_offset` indexado em 0. A análise constrói uma árvore de valores com
posse (`Text`, `List`, `Map`) e sempre produz `JsonValue`; consulte o
[cookbook de JSON](/pt-br/docs/cookbook/json) para validação explícita de
campos. Valide a finitude de números de ponto flutuante antes de chamar
`stringify` ou `stringify_pretty`.

## `value` {#value}

`core.encoding.value` define o ADT universal sem esquema `Value` compartilhado
entre codificadores para que pipelines de transformação e validação não fiquem
presos a uma única representação wire.

```verum
mount core.encoding.value.*;

public type Value is
      VNull
    | VBool(Bool)
    | VInt(Int)
    | VFloat(Float)
    | VText(Text)
    | VBytes(List<Byte>)
    | VArray(List<Value>)
    | VMap(List<(Text, Value)>)
    | VTimestamp(Int)
    | VUuid(List<Byte>)
    | VDecimal(List<Byte>)
    | VExtension { tag: Int, payload: List<Byte> };

public type ConvertError is
      CeUnsupportedVariant(Text)
    | CeIntegerOutOfRange { value: Int, target: Text }
    | CeBytesNotUuid(Int)
    | CeBytesNotDecimal(Int)
    | CeDuplicateMapKey(Text)
    | CeMapKeyNotText
    | CeExtensionUnsupported(Int);
```

| Item | Assinatura | Comportamento |
|------|------------|---------------|
| Construtores | `Value.null`, `bool_`, `int_`, `float_`, `text`, `bytes`, `array`, `map`, `timestamp_ms`, `extension` | Constroem variantes de `Value` diretamente |
| Construtores validados | `Value.uuid(List<Byte>) -> Maybe<Value>`, `Value.decimal128(List<Byte>) -> Maybe<Value>` | Exigem exatamente 16 bytes; retornam `Maybe.None` caso contrário |
| Inspeção | `is_null(&self) -> Bool`, `is_scalar(&self) -> Bool`, `type_name(&self) -> Text` | A verificação escalar é falsa para `VArray` e `VMap` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | Igualdade estrutural; floats comparam pelo padrão de bits IEEE-754 (`to_bits()`) e `VMap` compara em ordem de entrada |
| `from_json` | `fn(&JsonValue) -> Value` | Conversão sem perda; entradas de `JsonObject` preservam a ordem de iteração do mapa de origem |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | Rejeita chaves repetidas em `VMap` (`CeDuplicateMapKey`), `VBytes`/`VTimestamp`/`VUuid`/`VDecimal` (`CeUnsupportedVariant`) e `VExtension` (`CeExtensionUnsupported`) |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | Mantém a última chave de mapa repetida; mapeia `VTimestamp` para milissegundos `JsonInt` e renderiza variantes binárias como strings hexadecimais em minúsculas prefixadas por `bytes:`, `uuid:`, `decimal:` ou `ext(tag):` |

Por exemplo, `VBytes([0_u8, 15_u8, 160_u8, 255_u8])` torna-se
`JsonString("bytes:000fa0ff")` sob `to_json_lossy`.

## `jsonb` {#jsonb}

`core.encoding.jsonb` implementa o envelope binário JSONB do **PostgreSQL**:
um prefixo de versão de 1 byte (`0x01`) seguido por texto JSON UTF-8. Ele é
consumido diretamente por `core.database.postgres.wire.codec`.

:::note{title="JSONB do PostgreSQL vs JSONB do SQLite"}
O JSONB do PostgreSQL e o JSONB do SQLite compartilham o nome, não o formato
wire. O JSONB binário do SQLite usa cabeçalhos de nibble marcados sem prefixo de
versão e reside em `core.database.sqlite.native.jsonb_binary_format`. Use
`core.encoding.jsonb` apenas para o layout wire com prefixo de versão do
PostgreSQL.
:::

```verum
mount core.encoding.jsonb.*;

public const JSONB_VERSION_1: Int = 1;

public type JsonbValue is {
    public version: Int,
    public json_text: Text,
};

public type JsonbError is
      JbeEmpty
    | JbeUnsupportedVersion(Int)
    | JbeBadUtf8
    | JbeBadJson(JsonError)
    | JbeBadValue(ConvertError);
```

| Item | Assinatura | Comportamento |
|------|------------|---------------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | Encapsula texto com `JSONB_VERSION_1` |
| Métodos de `JsonbValue` | `version(&self) -> Int`, `as_text(&self) -> &Text`, `parse(&self) -> Result<JsonValue, JsonError>`, `equals(&self, &JsonbValue) -> Bool` | Acessa campos do envelope ou analisa a carga útil |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | Antecipa `0x01` sem reanalisar nem reformatar o texto JSON |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | Valida o byte de versão (`1`) e UTF-8; adia a análise JSON |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | Ida e volta direta com `JsonValue` |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | Ida e volta via `core.encoding.value.Value`; expõe `ConvertError` dentro de `JbeBadValue` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — JSON Canonicalization Scheme (RFC 8785) {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` produz JSON determinístico para assinatura criptográfica
(JWS-sobre-JSON, Credenciais Verificáveis W3C, DIDs, eventos Matrix e manifestos
de build assinados). `canonicalize` emite diretamente a sequência de bytes UTF-8
canônica; `canonicalize_value` encapsula os bytes como `Text`;
`canonicalize_str` executa `parse_strict` (rejeitando chaves duplicadas mesmo
entre grafias de escape Unicode) antes de canonizar.

| Regra | RFC 8785 | Efeito |
|-------|----------|--------|
| Chaves de objeto ordenadas por unidades de código UTF-16 | §3.2.3 | `{"b":1,"a":2}` torna-se `{"a":2,"b":1}` (merge sort `O(n log n)`) |
| Sem espaços em branco entre tokens | §3.2.4 | Saída compacta |
| Floats de valor inteiro na faixa inteira segura são recolhidos | §3.2.2.1 | `1.0` torna-se `1` |
| Escapes mínimos de string | §3.2.1 | Escapa apenas `"`, `\` e caracteres de controle U+0000..U+001F |

Pontos de código do plano astral (U+10000+) são expandidos para pares
substitutos UTF-16 antes da comparação de chaves para que a ordenação corresponda
à ordenação UTF-16 padrão do ECMAScript. Floats não finitos (`NaN`, ±Inf)
retornam `JcsError.UnsupportedValue`.

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON Pointer (RFC 6901) {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, JsonPointerError, MAX_JSON_POINTER_BYTES,
    parse, format_json_pointer, resolve,
};

public const MAX_JSON_POINTER_BYTES: Int = 64 * 1024;

public type JsonPointer is {
    tokens: List<Text>,
};

public type JsonPointerError is
      Malformed(Text)
    | InvalidEscape(Text)
    | PointerTooLong { public limit_bytes: Int };

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

| Sintaxe do token | Significado |
|------------------|-------------|
| `""` | Raiz do documento |
| `"/foo"` | Propriedade `"foo"` |
| `"/foo/0"` | Índice `0` do arranjo `"foo"` |
| `"/a~1b"` | Propriedade `"a/b"` (`~1` desfaz o escape para `/`) |
| `"/m~0n"` | Propriedade `"m~n"` (`~0` desfaz o escape para `~`) |

`JsonPointer` oferece construção imutável e métodos de inspeção: `root()`,
`from_tokens(&[Text])`, `is_root(&self) -> Bool`, `depth(&self) -> Int`,
`push(&self, token: Text) -> JsonPointer` e `parent(&self) -> JsonPointer`.

Conforme a RFC 6901 §4, tokens de índice de arranjo proíbem zeros à esquerda
(exceto `"0"` propriamente dito), recusam `"-"` na leitura (`resolve` retorna
`Maybe.None`) e protegem contra overflow de inteiros de 64 bits. Ponteiros
maiores que `MAX_JSON_POINTER_BYTES` (64 KiB) retornam
`JsonPointerError.PointerTooLong`.

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch (RFC 6902) {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` analisa e aplica atomicamente arranjos de patch
RFC 6902 usando JSON Pointers RFC 6901.

```verum
mount core.encoding.json_patch.{
    JsonPatch, JsonPatchOp, JsonPatchError, parse, apply,
};

public type JsonPatchOp is
      Add     { path: JsonPointer, value: JsonValue }
    | Remove  { path: JsonPointer }
    | Replace { path: JsonPointer, value: JsonValue }
    | Move    { from: JsonPointer, path: JsonPointer }
    | Copy    { from: JsonPointer, path: JsonPointer }
    | Test    { path: JsonPointer, value: JsonValue };

public type JsonPatch is {
    ops: List<JsonPatchOp>,
};

public type JsonPatchError is
      Malformed(Text)
    | BadPointer(Text)
    | MissingField(Text)
    | TargetNotFound(Text)
    | TestFailed(Text)
    | InvalidOp(Text);

public fn parse(patch_text: &Text) -> Result<JsonPatch, JsonPatchError>;
public fn apply(doc: &mut JsonValue, patch: &JsonPatch) -> Result<(), JsonPatchError>;
```

| Operação | Campos obrigatórios | Comportamento |
|----------|---------------------|---------------|
| `add` | `path`, `value` | Define membro de objeto, substitui raiz `""`, ou grava/anexa (`"-"`) um elemento de arranjo |
| `remove` | `path` | Exclui chave de objeto ou elemento de arranjo existente; falha com `TargetNotFound` se ausente |
| `replace` | `path`, `value` | Substitui um alvo existente; falha com `TargetNotFound` se ausente |
| `move` | `from`, `path` | Lê e remove `from`, depois grava em `path` |
| `copy` | `from`, `path` | Lê `from` e grava uma cópia em `path` |
| `test` | `path`, `value` | Verifica igualdade usando `PartialEq` de `JsonValue`; falha com `TestFailed` se houver divergência |

**Atomicidade (RFC 6902 §5):** `apply` faz uma clonagem profunda de `doc`
antes de executar a sequência de operações. Se qualquer operação retornar erro,
`*doc` é restaurado ao snapshot anterior ao patch para que os chamadores
observem mutação apenas quando o patch inteiro for bem-sucedido.

```verum
mount core.encoding.json.{parse as parse_json, stringify};
mount core.encoding.json_patch.{parse as parse_patch, apply, JsonPatchError};

fn patch_config(doc_text: &Text, patch_text: &Text) -> Result<Text, JsonPatchError> {
    let mut doc = match parse_json(doc_text) {
        Result.Ok(v) => v,
        Result.Err(_) => return Result.Err(JsonPatchError.Malformed("invalid target document")),
    };
    let patch = parse_patch(patch_text)?;
    apply(&mut doc, &patch)?;
    Result.Ok(stringify(&doc))
}
```

## `bson` — Binary JSON (BSON v1.1) {#bson-binary-json-bson-v1-1}

`core.encoding.bson` implementa o codec de documentos binários BSON v1.1 em
Verum puro, oferecendo suporte a todos os tipos de elementos canônicos,
enquadramento little-endian, construção fluente de documentos e codificação
determinística ordenada por chave para hashing de conteúdo.

```verum
mount core.encoding.bson.*;

public const MAX_BSON_DOCUMENT_BYTES: Int = 16_777_216;
public const MAX_BSON_NESTING: Int = 100;
public const MAX_BSON_FIELDS: Int = 1_000_000;

public type BsonObjectId is { public bytes: List<Byte> };
public type BsonBinary is { subtype: Byte, data: List<Byte> };
public type BsonRegex is { pattern: Text, options: Text };
public type BsonTimestamp is { increment: UInt32, seconds: UInt32 };
public type BsonDocument is { public fields: List<(Text, BsonValue)> };
public type BsonDocumentBuilder is { fields: List<(Text, BsonValue)> };

public type BsonValue is
      BsonV_Double(Float)
    | BsonV_String(Text)
    | BsonV_Document(Heap<BsonDocument>)
    | BsonV_Array(List<BsonValue>)
    | BsonV_Binary(BsonBinary)
    | BsonV_ObjectId(BsonObjectId)
    | BsonV_Bool(Bool)
    | BsonV_Datetime(Int)
    | BsonV_Null
    | BsonV_Regex(BsonRegex)
    | BsonV_Code(Text)
    | BsonV_Int32(Int)
    | BsonV_Timestamp(BsonTimestamp)
    | BsonV_Int64(Int)
    | BsonV_Decimal128(List<Byte>)
    | BsonV_MinKey
    | BsonV_MaxKey;

public type BsonError is
      BsonE_Truncated(Int)
    | BsonE_BadType(Byte)
    | BsonE_BadLength(Int)
    | BsonE_BadUtf8
    | BsonE_NestingTooDeep
    | BsonE_TooManyFields(Int)
    | BsonE_DocumentTooLarge(Int)
    | BsonE_BadDecimal128
    | BsonE_TrailingBytes(Int)
    | BsonE_MissingDocumentTerminator;
```

### Funções e tipos {#functions-and-types}

| Item | Assinatura / Métodos | Notas |
|------|----------------------|-------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | Preserva a ordem de inserção dos campos |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | Ordena chaves de documento lexicograficamente por bytes UTF-8 brutos para hashing determinístico de conteúdo |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | Retorna `BsonV_Document(Heap<BsonDocument>)`; rejeita bytes excedentes (`BsonE_TrailingBytes`) |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | Igualdade estrutural; floats comparam por `to_bits()` |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`, `as_bytes(&self)`, `timestamp_seconds(&self) -> Int`, `compare(&self, &BsonObjectId) -> Int`, `equals(&self, &BsonObjectId) -> Bool` | ObjectId de 12 bytes; os primeiros 4 bytes são segundos da época em big-endian |
| `BsonDocument` | `empty()`, `from_pairs(List<(Text, BsonValue)>)`, `len(&self) -> Int`, `get(&self, key: &Text) -> Maybe<&BsonValue>`, `equals(&self, &BsonDocument) -> Bool` | Lista de campos sensível à ordem |
| `BsonDocumentBuilder` | `new()`, `with_capacity(n: Int)`, `add(mut self, key: Text, value: BsonValue)`, auxiliares tipados `add_double`, `add_string`, `add_int32`, `add_int64`, `add_bool`, `add_null`, `add_datetime`, `add_object_id`, `add_binary`, `add_document`, `add_array`, `add_regex`, `add_code`, `add_min_key`, `add_max_key` e `build(self) -> BsonDocument` | Montagem fluente de documentos |
| Constantes wire | Marcadores de tipo `BSON_DOUBLE` (`0x01`) até `BSON_MAX_KEY` (`0x7F`) e `BSON_MIN_KEY` (`0xFF`); subtipos binários `BSON_BIN_GENERIC` (`0x00`) até `BSON_BIN_SENSITIVE` (`0x08`) | Correspondem à especificação wire BSON v1.1 |

Marcadores wire obsoletos (`0x06` Undefined, `0x0C` DBPointer, `0x0E` Symbol,
`0x0F` Code-with-scope) são aceitos em `decode` e mapeados para substitutos
modernos (`BsonV_Null`, `BsonV_String` ou `BsonV_Code` com escopo descartado);
a recodificação sempre emite o marcador de substituição canônico.
`BsonDocument.equals` é sensível à ordem; para equivalência independente da
ordem das chaves, compare os bytes produzidos por `encode_canonical`.

```verum
mount core.encoding.bson.{
    BsonDocumentBuilder, BsonValue, BsonError,
    encode_canonical, decode,
};

fn round_trip_bson() -> Result<Bool, BsonError> {
    let doc = BsonDocumentBuilder.with_capacity(3)
        .add_string("user", "alice")
        .add_int64("seq", 42)
        .add_bool("active", true)
        .build();
    let wire = encode_canonical(&doc);
    let decoded = decode(wire.as_slice())?;
    Result.Ok(decoded is BsonValue.BsonV_Document(_))
}
```

## `cbor` — Concise Binary Object Representation (RFC 8949) {#cbor-concise-binary-object-representation-rfc-8949}

```verum
mount core.encoding.cbor.*;

public const MAX_CBOR_NESTING: Int = 128;
public const MAX_CBOR_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_CBOR_MAP_ENTRIES: Int = 1_000_000;

public type CborValue is
      CborUint(UInt64)
    | CborNint(UInt64)
    | CborBytes(List<Byte>)
    | CborText(Text)
    | CborArray(List<CborValue>)
    | CborMap(List<(CborValue, CborValue)>)
    | CborTag { tag: UInt64, value: Heap<CborValue> }
    | CborBool(Bool)
    | CborNull
    | CborUndefined
    | CborF64(Float);

public type CborError is
      Truncated(Int)
    | InvalidHeader(Byte)
    | InvalidUtf8
    | InvalidIndefinite
    | NestingTooDeep
    | ArrayTooLarge
    | MapTooLarge
    | TrailingBytes(Int);

public fn from_signed(v: Int) -> CborValue;
public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;
```

Formato binário compacto e autodescritivo usado por COSE (RFC 9052), CWT
(RFC 8392), atestação WebAuthn e cargas CoAP. `from_signed(v)` codifica valores
não negativos como `CborUint` (major 0) e valores negativos como
`CborNint((-1 - v) as UInt64)` (major 1), onde a carga `0` representa `-1`.

`CborValue` expõe acessores de leitura que retornam `Maybe`:

| Método | Tipo de retorno | Notas |
|--------|-----------------|-------|
| `as_int(&self)` | `Maybe<Int>` | Lida tanto com `CborUint` quanto com `CborNint` quando o valor cabe em `Int` com sinal |
| `as_text(&self)` | `Maybe<Text>` | Clona `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | Extrai entradas de `CborMap` |
| `as_array(&self)` | `Maybe<List<CborValue>>` | Extrai itens de `CborArray` |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | Clona `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | Extrai `CborBool` |

O decodificador aceita formas de comprimento definido e indefinido; o codificador
sempre emite codificação de comprimento definido conforme a RFC 8949 §4.1.
Cargas de meia precisão (`f16`) e precisão simples (`f32`) são ampliadas para
`CborF64` via conversão bit a bit exata. Strings de texto UTF-8 malformadas —
incluindo blocos de comprimento indefinido que dividem um escalar Unicode
multibyte entre fronteiras de bloco — retornam `CborError.InvalidUtf8`.
`encode_canonical` ordena chaves de mapa pela ordem de bytes codificados
conforme a RFC 8949 §4.2 para assinatura determinística.

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.*;

public const MAX_MSGPACK_NESTING: Int = 128;
public const MAX_MSGPACK_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_MSGPACK_MAP_ENTRIES: Int = 1_000_000;
public const MAX_MSGPACK_STRING_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_BIN_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_EXT_BYTES: Int = 32 * 1024 * 1024;

public type MsgPackValue is
      Nil
    | Bool(Bool)
    | PositiveInt(UInt64)
    | NegativeInt(Int)
    | Float32(Float)
    | Float64(Float)
    | Str(Text)
    | Bin(List<Byte>)
    | Array(List<MsgPackValue>)
    | Map(List<(MsgPackValue, MsgPackValue)>)
    | Ext { type_id: Int, data: List<Byte> };

public type MsgPackError is
      Truncated(Int)
    | InvalidPrefix(Byte)
    | InvalidUtf8
    | NestingTooDeep
    | ArrayTooLarge { declared: Int, limit: Int }
    | MapTooLarge { declared: Int, limit: Int }
    | StringTooLong { declared: Int, limit: Int }
    | BinTooLong { declared: Int, limit: Int }
    | ExtTooLong { declared: Int, limit: Int }
    | TrailingBytes(Int);

public fn encode(v: &MsgPackValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<MsgPackValue, MsgPackError>;
```

O codificador seleciona automaticamente a menor representação wire para cada
inteiro e contêiner. O decodificador trata todas as variantes de comprimento fixo,
8 bits, 16 bits e 32 bits, valida UTF-8 estritamente em `Str` (`InvalidUtf8`)
enquanto preserva sequências arbitrárias de bytes em `Bin` e `Ext`, e rejeita
bytes excedentes após o valor raiz (`TrailingBytes`). Todos os seis limites
`MAX_MSGPACK_*` restringem a alocação de memória e a profundidade de recursão em
entradas não confiáveis.

## `base64` — RFC 4648 §4 / §5 {#base64-rfc-4648-4-5}

```verum
mount core.encoding.base64.*;

public type Base64Error is {
    public kind: Base64ErrorKind,
    public position: Int,
    public message: Text,
};

public type Base64ErrorKind is
      InvalidChar
    | InvalidLength
    | InvalidPadding;

public fn encode(input: &[Byte]) -> Text;
public fn encode_url(input: &[Byte]) -> Text;
public fn encode_url_no_pad(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url_no_pad(input: &Text) -> Result<List<Byte>, Base64Error>;
```

`encode` usa o alfabeto padrão `+`/`/` com preenchimento `=`. `encode_url` (e
seu alias explícito `encode_url_no_pad`) usa o alfabeto seguro para URL `-`/`_`
sem preenchimento, seguindo as convenções JOSE/JWT. `decode_url_no_pad` é um
alias para `decode_url`.

### Canonicidade {#canonicality}

Ambos os decodificadores aplicam a RFC 4648 §3.5: bits finais não
significativos no último caractere devem ser zero (caso contrário,
`Base64ErrorKind.InvalidPadding`). Ambos também rejeitam formas de preenchimento
não canônicas para que strings codificadas distintas não possam criar aliases
para a mesma carga de bytes em verificações de token ou impressão digital:

| `n % 4` | `decode` padrão | `decode_url` seguro para URL |
|---------|-----------------|------------------------------|
| 0 | Aceito (valida contagem de padding 0, 1 ou 2 e correspondência do grupo final) | Aceito (mesmas regras se `=` estiver presente) |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength` (caractere solto) |
| 2 | Exige `==` (`AABB==`); rejeita `AA` (`InvalidLength`) | Aceita `AA` (sem padding) ou `AA==`; rejeita `AA=` (`InvalidLength`) |
| 3 | Exige `=` (`AAA=`); rejeita `AAA` (`InvalidLength`) | Aceita `AAA` (sem padding) ou `AAA=`; rejeita `AAA==` (`InvalidLength`) |

Preenchimento malformado dentro de uma string múltipla de 4 (como mais de dois
caracteres `=`, `A===` ou bits finais diferentes de zero) reporta
`Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`.

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="API de fatia de bytes (&[Byte] / List<Byte>)"}
Diferentemente de `core.encoding.base64` e `core.encoding.hex` — que codificam
para `Text` e decodificam de `&Text` — **`core.encoding.base32` e
`core.encoding.base58` operam sobre `&[Byte]` e retornam `List<Byte>`**.
Converta com `.as_bytes()` ou `Text.from_utf8(...)` ao interoperar com `Text`.
:::

```verum
mount core.encoding.base32.{
    Base32Alphabet, Base32Error,
    encode, decode, decode_no_pad,
    encode_hex, decode_hex, decode_hex_no_pad,
};

public type Base32Alphabet is
      Standard
    | ExtendedHex;

public type Base32Error is
      InvalidCharacter(Byte)
    | InvalidLength(Int)
    | TrailingBits;

public fn encode(src: &[Byte]) -> List<Byte>;
public fn decode(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn encode_hex(src: &[Byte]) -> List<Byte>;
public fn decode_hex(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_hex_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
```

O alfabeto `Standard` (`A-Z`, `2-7`) é usado por segredos TOTP/HOTP e endereços
onion v3. O alfabeto `ExtendedHex` (`0-9`, `A-V`) preserva a ordem de
classificação byte a byte e é usado por nomes de proprietário com hash DNSSEC
NSEC3. Os codificadores emitem maiúsculas com preenchimento `=` até um múltiplo
de 8 bytes; os decodificadores não diferenciam maiúsculas de minúsculas.

### Canonicidade {#canonicality-1}

Bits baixos não utilizados no quinteto final devem ser zero
(`Base32Error.TrailingBits`). Apenas contagens de preenchimento canônicas da
RFC 4648 `{0, 1, 3, 4, 6}` são aceitas; contagens não canônicas falham com
`Base32Error.InvalidLength(pad)`:

| `pad` | Válido | Bytes codificados |
|-------|--------|-------------------|
| 0 | Sim | 5 (bloco completo) |
| 1 | Sim | 4 |
| 2 | Não | Não canônico |
| 3 | Sim | 3 |
| 4 | Sim | 2 |
| 5 | Não | Não canônico |
| 6 | Sim | 1 |
| 7, 8 | Não | Não canônico |

`decode_no_pad` e `decode_hex_no_pad` ignoram espaços em branco ASCII e aceitam
entradas sem preenchimento (como segredos de QR de autenticador) antes de
aplicar as mesmas verificações de canonicidade e de bits finais.

## `base58` — Base58 e Base58Check no estilo Bitcoin {#base58-bitcoin-style-base58-and-base58check}

Assim como `base32`, `core.encoding.base58` opera sobre entradas `&[Byte]` e
retorna saídas `List<Byte>` em vez de `Text`.

```verum
mount core.encoding.base58.{
    BASE58_ALPHABET, MAX_BASE58_INPUT_BYTES, Base58Error,
    encode, decode, encode_check, decode_check,
};

public const BASE58_ALPHABET: [Byte; 58] = ...;
public const MAX_BASE58_INPUT_BYTES: Int = 64 * 1024;

public type Base58Error is
      InvalidCharacter(Byte)
    | ChecksumMismatch
    | TruncatedChecksum
    | InputTooLong { public len: Int, public limit: Int };

public fn encode(input: &[Byte]) -> List<Byte>;
public fn decode(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
public fn encode_check(payload: &[Byte]) -> List<Byte>;
public fn decode_check(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
```

O alfabeto `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` omite
`0`, `O`, `I` e `l` para evitar erros visuais de transcrição. Bytes `0x00`
iniciais mapeiam um a um para bytes `'1'` iniciais. `encode_check` /
`decode_check` anexam e verificam um checksum final de 4 bytes com duplo
SHA-256.

Como a conversão de base 58 usa aritmética de inteiros grandes com complexidade
de decodificação `O(N^2)`, `decode` impõe `MAX_BASE58_INPUT_BYTES` (64 KiB) e
rejeita entradas maiores com `Base58Error.InputTooLong`. Use `base64` para
cargas binárias volumosas.

## `hex` — RFC 4648 §8 {#hex-rfc-4648-8}

```verum
mount core.encoding.hex.*;

public type HexError is {
    public kind: HexErrorKind,
    public position: Int,
    public message: Text,
};

public type HexErrorKind is
      InvalidChar
    | InvalidLength;

public fn encode(input: &[Byte]) -> Text;
public fn encode_upper(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

`encode` emite dígitos minúsculos (`0-9`, `a-f`); `encode_upper` emite
maiúsculos (`0-9`, `A-F`). `decode` aceita ambos os casos e rejeita entradas de
comprimento ímpar com
`HexError { kind: HexErrorKind.InvalidLength, position, message }` e caracteres
inválidos com `HexErrorKind.InvalidChar`.

## `pem` — RFC 7468 {#pem-rfc-7468}

```verum
mount core.encoding.pem.*;

public const PEM_MAX_BODY_BYTES: Int = 16 * 1024 * 1024;
public const PEM_MAX_INPUT_BYTES: Int = 64 * 1024 * 1024;
public const PEM_MAX_LABEL_BYTES: Int = 256;

public type PemBlock is {
    public label: Text,
    public contents: List<Byte>,
};

public type PemError is
      NoBlockFound
    | MismatchedLabels(Text)
    | Base64Failed
    | Malformed(Text)
    | TooLarge(Int);

public type PemReader is { ... };

public fn encode_block(label: &Text, contents: &[Byte]) -> Text;
public fn encode_bundle(blocks: &List<PemBlock>) -> Text;
public fn decode_one(input: &Text) -> Result<PemBlock, PemError>;
public fn decode_all(input: &Text) -> Result<List<PemBlock>, PemError>;
```

`encode_block` e `encode_bundle` emitem envelopes canônicos
`-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` com Base64 quebrado em 64
caracteres. `decode_all` valida cada bloco em ordem e ignora o texto de
preâmbulo entre blocos conforme a RFC 7468 §2 (retornando uma `List` vazia
quando nenhum bloco está presente). `decode_one` valida o pacote inteiro e
retorna seu primeiro bloco (ou `PemError.NoBlockFound`). Para streaming
incremental sem varrer o restante de um pacote, construa um `PemReader` com
`PemReader.new(&text)?` e chame `reader.next_block()` até obter `Maybe.None`.

## `varint` — varints do SQLite e do QUIC {#varint-sqlite-and-quic-varints}

```verum
mount core.encoding.varint.*;

public const QUIC_VARINT_MAX: UInt64 = 0x3FFFFFFFFFFFFFFF_u64;

public type VarintError is {
    kind: VarintErrorKind,
    position: Int,
    message: Text,
};

public type VarintErrorKind is
      Truncated
    | Overflow;
```

### Varints de 1–9 bytes do SQLite {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Codificação big-endian de 1–9 bytes usada pelo formato de arquivo do SQLite: os
bytes 1–8 transportam 7 bits de dados mais um bit de continuação no MSB, e o
byte 9 (quando alcançado) transporta 8 bits de dados sem bit de continuação.
Toda a faixa com sinal de `Int64` é coberta; valores negativos sempre usam a
forma de 9 bytes porque o bit 63 está definido.

### Varints de 1/2/4/8 bytes do QUIC (RFC 9000 §16) {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

Os dois bits superiores do primeiro byte selecionam a largura na transmissão:
`00` = 1 byte (6 bits, `< 64`), `01` = 2 bytes (14 bits, `< 16,384`),
`10` = 4 bytes (30 bits, `< 1,073,741,824`) e `11` = 8 bytes (62 bits, até
`QUIC_VARINT_MAX = 2^62 - 1`). Os codificadores emitem a forma mais curta; os
decodificadores aceitam qualquer largura válida da RFC 9000 §16.

:::warning{title="Convenção de retorno em tupla e comportamento de overflow"}
- `sqlite_decode(buf, start)` retorna `(value, bytes_consumed)` (1..9), enquanto
  `quic_decode(buf, start)` retorna `(value, next_pos)` (`start + len`). Tanto
  `sqlite_skip` quanto `quic_skip` retornam a próxima posição do cursor `start + len`.
- `quic_encode_into` e `quic_encode` **entram em pânico** se
  `value > QUIC_VARINT_MAX`. Em fronteiras de protocolo não confiáveis, use
  `quic_try_encode_into`, que retorna
  `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`.
:::

## `der` — ASN.1 Distinguished Encoding Rules (X.690) {#der-asn-1-distinguished-encoding-rules-x-690}

```verum
mount core.encoding.der.*;

public type TagClass is Universal | Application | ContextSpecific | Private;

public type Tag is {
    public class_: TagClass,
    public constructed: Bool,
    public number: UInt32,
};

public type DerErrorKind is
      UnexpectedEndOfInput
    | MalformedDer
    | UnexpectedTag
    | LengthOverflow
    | TrailingBytes
    | InvalidOid
    | InvalidBoolean
    | InvalidInteger
    | InvalidBitString
    | InvalidTime;

public type DerError is {
    public kind: DerErrorKind,
    public position: Int,
    public message: Text,
};
```

As constantes de tag universal cobrem o conjunto X.509/PKIX: `TAG_BOOLEAN`
(`0x01`), `TAG_INTEGER` (`0x02`), `TAG_BIT_STRING` (`0x03`), `TAG_OCTET_STRING`
(`0x04`), `TAG_NULL` (`0x05`), `TAG_OID` (`0x06`), `TAG_UTF8_STRING` (`0x0C`),
`TAG_SEQUENCE` (`0x10`), `TAG_SET` (`0x11`), `TAG_PRINTABLE_STRING` (`0x13`),
`TAG_T61_STRING` (`0x14`), `TAG_IA5_STRING` (`0x16`), `TAG_UTC_TIME` (`0x17`),
`TAG_GENERALIZED_TIME` (`0x18`), `TAG_VISIBLE_STRING` (`0x1A`),
`TAG_UNIVERSAL_STRING` (`0x1C`) e `TAG_BMP_STRING` (`0x1E`).

### `DerReader` e codificadores {#derreader-and-encoders}

| Categoria | API | Notas |
|-----------|-----|-------|
| Construção e cursor | `DerReader.new(input: &[Byte])`, `remaining()`, `is_at_end()`, `position()`, `skip_to_end()`, `expect_end()` | `new` copia a entrada para uma `List<Byte>` com posse |
| Espiada e intervalo | `peek_tag()`, `peek_is_context(tag: UInt32)`, `peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`, `buffer_copy_region(start, end)` | Inspeciona elementos futuros ou extrai bytes TBS brutos sem avançar |
| Enquadramento | `read_tag_length()`, `skip_element()`, `read_universal(tag, constructed)`, `read_sequence()`, `read_set()`, `read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` retornam subleitores limitados |
| Primitivas | `read_boolean()`, `read_integer_raw()`, `read_int64()`, `read_null()`, `read_octet_string()`, `read_bit_string() -> Result<BitString, DerError>`, `read_oid() -> Result<List<UInt32>, DerError>` | Verificações DER estritas (booleano canônico `0x00`/`0xFF`, inteiros mínimos, bits não utilizados válidos `0..=7`) |
| Strings e tempo | `read_printable_string()`, `read_utf8_string()`, `read_ia5_string()`, `read_utc_time()`, `read_generalized_time()` | `DerTime.unix_seconds()` retorna `Int64` com sinal de segundos da época UTC (UTCTime `50..=99` → 1950–1999, `00..=49` → 2000–2049) |
| Codificadores | `encode_sequence(elements: &[Byte])`, `encode_bit_octets(bits: &[Byte])`, `encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | Emitem elementos TLV DER canônicos |

`BitString.into_parts(self)` consome a cadeia de bits e retorna
`(List<Byte>, UInt8)` contendo os octetos da carga útil e a contagem de bits
finais não utilizados. Chamadores X.509 podem inspecionar janelas de validade
via `CertValidity.unix_bounds()` em `core.security.x509`.

## Veja também {#see-also}

- [`core.hash`](/pt-br/docs/stdlib/hash) — resumos criptográficos e não criptográficos pareados com canonização JCS, Base58Check e BSON
- [`core.security.auth-primitives`](/pt-br/docs/stdlib/security/auth-primitives) — JWT (Base64 seguro para URL + JSON) e COSE (codificação canônica CBOR)
- [`core.database.postgres`](/pt-br/docs/stdlib/database-postgres) — driver PostgreSQL usando `core.encoding.jsonb`
- [Cookbook de JSON](/pt-br/docs/cookbook/json) — padrões de validação de esquema e extração tipada sobre `JsonValue`
