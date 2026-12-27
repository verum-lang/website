---
title: Analisar e validar JSON
description: Analise texto em tempo de execução para JsonValue, valide campos da aplicação e construa saída JSON.
locale: "pt-br"
canonicalId: "cookbook/json"
canonicalSha256: "bfc9486a0adf8294"
slug: "/pt-br/docs/cookbook/json"
---

# Analisar e validar JSON {#parse-and-validate-json}

`core.encoding.json` analisa texto em tempo de execução para `JsonValue`,
uma árvore explícita de nulos, booleanos, números, strings, arrays e
objetos. Decodifique essa árvore para os registros da sua aplicação
verificando os campos de que você precisa.

`parse` e `parse_strict` não são desserializadores genéricos. Nenhum deles
aceita um parâmetro de tipo nem retorna o seu registro com base em uma
anotação de tipo. Os protocolos `Serialize` e `Deserialize` descrevem uma
interface de serialização separada; derivá-los não transforma
`json.parse(&text)` em uma conversão de registro.

## Início rápido {#quick-start}

Analise JSON estritamente com um limite de tamanho em bytes, confirme a
serialização de ida e volta com `stringify` e verifique se chaves de objeto
duplicadas são rejeitadas:

```verum
mount core.encoding.json.{parse_strict, stringify};

fn main() {
    let raw = "{\"host\": \"127.0.0.1\", \"port\": 8080}";
    let parsed = parse_strict(&raw, 64 * 1024).unwrap();
    let compact = stringify(&parsed);
    assert(compact.contains(&"8080"));

    // Chaves duplicadas são rejeitadas por parse_strict
    let dup = "{\"k\": 1, \"k\": 2}";
    assert(parse_strict(&dup, 64 * 1024).is_err());
    print(f"json ok: {compact}");
}
```

## Analisar um documento {#parse-a-document}

Use `parse_strict` quando o contrato de entrada exigir um limite de
tamanho de documento e a recusa de chaves repetidas em objetos:

```verum
mount core.encoding.json.{JsonError, parse_strict, stringify};

fn compact_json(source: &Text) -> Result<Text, JsonError> {
    let value = parse_strict(source, 64 * 1024)?;
    Result.Ok(stringify(&value))
}
```

O limite contabiliza a fonte UTF-8 completa em bytes, incluindo espaços em
branco e sequências de escape. O analisador rejeita um documento acima do
limite antes de construir strings e contêineres JSON. Isso não limita as
alocações feitas pela camada de entrada antes de ela fornecer o `Text`.

A detecção de duplicatas compara as chaves decodificadas dentro de cada
objeto. Por exemplo, `{"name": 1, "\u006eame": 2}` é rejeitado; a mesma
chave em dois objetos irmãos é permitida. Objetos aninhados também são
verificados. Ambos os pontos de entrada de documento completo rejeitam
conteúdo remanescente ao final, comentários e vírgulas finais.

O ponto de entrada de compatibilidade `parse(source: &Text)` não possui
limite de bytes de documento fornecido pelo chamador e mantém o último
valor para uma chave repetida. `decode` usa esse mesmo comportamento. Todos
esses pontos de entrada preservam os limites de aninhamento, string e
coleção da implementação.

Para entrada em formato binário limitada que chega como `&[Byte]`, use
`decode_bytes_strict(bytes, max_bytes)` — ela rejeita UTF-8 inválido em sua
posição original em bytes, impõe `max_bytes` e recusa chaves de objeto
decodificadas duplicadas. Você também pode validar UTF-8 antecipadamente
com `Text.from_utf8(bytes)` antes de chamar `parse_strict`. Por outro
lado, `decode_bytes` usa uma conversão UTF-8 com perda e o analisador de
compatibilidade.

## Decodificar um registro tipado explicitamente {#decode-a-typed-record-explicitly}

O decodificador a seguir exige que `host` seja uma string e `port` seja um
inteiro de 1 a 65535. Ele mantém erros de sintaxe separados de erros de
esquema. Campos adicionais no objeto são ignorados por este exemplo;
adicione uma verificação de chaves permitidas se o contrato de entrada os
proibir.

```verum
mount core.encoding.json.{JsonError, parse_strict};

type ServerConfig is {
    host: Text,
    port: Int,
};

type ConfigError is Syntax(JsonError) | Schema(Text);

fn parse_config(source: &Text) -> Result<ServerConfig, ConfigError> {
    let value = match parse_strict(source, 64 * 1024) {
        Result.Ok(value) => value,
        Result.Err(error) => return Result.Err(ConfigError.Syntax(error)),
    };
    let fields = match value.as_object() {
        Maybe.Some(fields) => fields,
        Maybe.None => return Result.Err(ConfigError.Schema("expected an object")),
    };
    let host = match fields.get("host") {
        Maybe.Some(item) => match item.as_string() {
            Maybe.Some(text) => text,
            Maybe.None => return Result.Err(ConfigError.Schema("host must be a string")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("host is required")),
    };
    let port = match fields.get("port") {
        Maybe.Some(item) => match item.as_int() {
            Maybe.Some(number) => number,
            Maybe.None => return Result.Err(ConfigError.Schema("port must be an integer")),
        },
        Maybe.None => return Result.Err(ConfigError.Schema("port is required")),
    };
    if port < 1 || port > 65535 {
        return Result.Err(ConfigError.Schema("port must be between 1 and 65535"));
    }
    Result.Ok(ServerConfig { host: host, port: port })
}
```

Por exemplo, `{"host":"localhost","port":8080}` possui o formato esperado.
`{"host":"localhost","port":"8080"}` falha na verificação de inteiro, e uma
chave `port` ausente produz um erro de esquema diferente. A verificação de
intervalo pertence a `parse_config`; o analisador JSON não conhece as regras
de porta da aplicação.

Defina valores padrão, chaves renomeadas, registros aninhados e o
comportamento para campos desconhecidos no seu decodificador. Uma análise
JSON bem-sucedida por si só não estabelece nenhuma dessas políticas.

## Ler valores dinâmicos {#read-dynamic-values}

Mantenha o valor como `JsonValue` quando o formato for determinado em
tempo de execução. Os acessores retornam `Maybe` (e `is_null()` retorna
`Bool`), permitindo tratar valores ausentes ou de tipo incorreto
explicitamente:

| Acessor | Resultado |
|---|---|
| `is_null()` | `Bool` |
| `as_bool()` | `Maybe<Bool>` |
| `as_int()` | `Maybe<Int>`; apenas a variante inteira |
| `as_float()` | `Maybe<Float>`; também converte a variante inteira |
| `as_string()` | `Maybe<Text>`; clona o conteúdo da string |
| `as_array()` | `Maybe<&List<JsonValue>>` |
| `as_object()` | `Maybe<&Map<Text, JsonValue>>` |

Os acessores mutáveis `as_array_mut()` e `as_object_mut()`, juntamente com
o alias `JsonMap` para `Map<Text, JsonValue>`, também são exportados.

`core.base.data.parse_json(input: Text)` é um analisador separado que
retorna `Result<Data, DataError>`. `Data` e `JsonValue` possuem variantes e
acessores diferentes. O analisador JSON não fornece uma conversão de
registro `Data.try_into<User>()`; use a abordagem de decodificação explícita
acima ou um desserializador implementado separadamente.

## Construir saída JSON {#build-json-output}

Construa um `JsonValue` e passe-o para `stringify`, `encode` (alias para
`stringify`) ou `stringify_pretty`. Continuando com `ServerConfig` acima:

```verum
mount core.collections.Map;
mount core.encoding.json.{JsonValue, json_int, json_string, json_object, stringify};

fn config_json(config: &ServerConfig) -> Text {
    let mut fields: Map<Text, JsonValue> = Map.new();
    fields.insert("host", json_string(config.host.clone()));
    fields.insert("port", json_int(config.port));
    let value = json_object(fields);
    stringify(&value)
}
```

Os construtores `json_null`, `json_bool`, `json_int`, `json_float`,
`json_string`, `json_array` e `json_object` encapsulam as variantes de
valor correspondentes. `json_number` é outro nome para o construtor de
ponto flutuante.

Ambos os serializadores retornam um `Text` completo. A formatação legível
(*pretty printing*) usa indentação fixa de dois espaços; não há parâmetro
de destino de escrita (*writer-sink*) ou opções de formatação. Escreva o
texto retornado por meio da sua API de E/S escolhida.

## Tratar erros do analisador {#handle-parser-errors}

`JsonError` é um registro. Leia seus campos `line`, `column`,
`byte_offset` e `message` para obter um diagnóstico, ou faça casamento com
`kind` para uma política específica. As posições de linha e coluna são
baseadas em 1 (com colunas contando os bytes da fonte), e `byte_offset` é
baseado em 0 a partir do início da entrada.

```verum
mount core.encoding.json.parse_strict;

fn inspect_json(source: &Text) {
    match parse_strict(source, 64 * 1024) {
        Result.Ok(_) => print("valid JSON document"),
        Result.Err(error) =>
            eprint(f"bad JSON at {error.line}:{error.column}: {error.message}"),
    }
}
```

O analisador estrito adiciona estes tipos de erro aos erros compartilhados
de sintaxe e limite:

| Tipo | Significado |
|---|---|
| `DuplicateKey` | Uma chave de objeto decodificada se repete dentro do mesmo objeto |
| `DocumentTooLarge` | O comprimento em bytes da fonte excede `max_bytes` |
| `InvalidLimit` | `max_bytes` é negativo |

Um documento vazio ainda falha na análise. Um limite de zero bytes não
permite nenhum documento JSON não vazio. Erros de esquema, como um campo
ausente da aplicação, são tratados pelo decodificador, como ocorre com
`ConfigError.Schema` acima; eles não são variantes de `JsonErrorKind`.

## Processar JSON Lines {#process-json-lines}

A análise constrói uma árvore de valores completa. Não há analisador de
eventos JSON nem serializador por streaming neste módulo. Para JSON Lines,
enquadre e limite cada linha completa na sua camada de entrada e analise
uma linha por vez:

```verum
mount core.encoding.json.{JsonValue, JsonError, parse_strict};

fn parse_line(line: &Text) -> Result<JsonValue, JsonError> {
    parse_strict(line, 16 * 1024)
}
```

Trate linhas em branco de acordo com o formato do seu arquivo. Cada linha
aceita produz um `JsonValue`; aplique o decodificador de registro em
seguida. Analisar uma linha por vez limita o documento passado ao
analisador, mas o leitor de entrada também precisa do seu próprio limite de
comprimento de linha.

`parse_value` aceita um valor inicial seguido por mais entrada. Seu
resultado não possui contagem de bytes consumidos nem cursor, portanto não
fornece enquadramento incremental de fluxo.

## Detalhes de representação {#representation-details}

- **Memória:** strings analisadas possuem armazenamento próprio em `Text`;
  arrays e objetos possuem armazenamento em `List` e `Map`. Não presuma
  análise com zero alocações.
- **Números:** `JsonInt` armazena `Int`; formas decimais/exponenciais usam
  `JsonFloat`. Um token inteiro fora do intervalo de `Int` recai para
  ponto flutuante, o que pode perder precisão. Valide requisitos numéricos
  exatos explicitamente.
- **Saída em ponto flutuante:** JSON não possui valores `NaN` ou infinito.
  Valide a finitude antes da serialização; `stringify` retorna `Text` sem
  um resultado de erro para esses valores.
- **Ordem de objetos:** a serialização segue a ordem de iteração do mapa e
  não ordena as chaves. Não use a saída comum de `stringify` como JSON
  canônico para assinaturas.

Essas APIs de tempo de execução são definidas em
[`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr).
[Literais marcados](/pt-br/docs/language/tagged-literals) usam um caminho
separado do compilador; a validação deles não é executada quando um `Text`
em tempo de execução é analisado.

## Veja também {#see-also}

- [Referência de codificação](/pt-br/docs/stdlib/encoding) — valores JSON,
  pontos de entrada e outros formatos de dados.
- [Biblioteca base](/pt-br/docs/stdlib/base) — as interfaces separadas
  `Data`, `Serialize` e `Deserialize`.
- [Auxiliares de texto](/pt-br/docs/stdlib/text) — texto e conversão UTF-8.
