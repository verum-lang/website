---
sidebar_position: 11
title: configuração
description: Subsistema de configuração agnóstico a formato — modelo ConfigValue, FormatRegistry, adaptadores TOML e JSON, conversão entre formatos com verificação de capacidades e taxonomia ConfigError.
status: regression-only
locale: "pt-br"
canonicalId: "stdlib/configuration"
canonicalSha256: "3fe6590c9ca0398f"
slug: "/pt-br/docs/stdlib/configuration"
---

# `core.configuration` — Subsistema universal de configuração {#core-configuration-universal-configuration-subsystem}

Uma superfície unificada para analisar, serializar e converter documentos de configuração entre formatos registrados por meio de uma representação compartilhada `ConfigValue`.

## Resumo da arquitetura {#architecture-summary}

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Camada 3 — pontos de entrada: load_text, dump_text, convert, registry│
├──────────────────────────────────────────────────────────────────────┤
│ Camada 2 — protocolo de formato + registro, conversão, taxonomia     │
├──────────────────────────────────────────────────────────────────────┤
│ Camada 1 — adaptadores de formato integrados (TOML e JSON)           │
├──────────────────────────────────────────────────────────────────────┤
│ Camada 0 — valor (ADT ConfigValue — núcleo universal)                │
└──────────────────────────────────────────────────────────────────────┘
```

Todo formato de configuração implementa `ConfigFormat`, analisando texto para `ConfigValue` e serializando `ConfigValue` de volta para texto. Conversões entre quaisquer dois formatos compõem-se através de `ConfigValue` e são validadas em relação às `FormatCapabilities` declaradas do formato de destino.

## Estrutura {#layout}

| Arquivo | O que contém |
|---|---|
| `mod.vr` | Reexportações, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert` |
| `value.vr` | ADT `ConfigValue`, predicados (`is_*`), acessores (`as_*`), `type_name`, auxiliares de construção |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry` |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion` |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category` |
| `toml.vr` | Analisador TOML 1.0 (`parse`, `parse_table`), escritor (`stringify`, `stringify_pretty`) e adaptador `TomlFormat` |
| `json.vr` | Adaptador JSON (`JsonFormat`) construído sobre `core.encoding.json` (`to_config_value`, `from_config_value`, `from_json_error`) |

## ConfigValue — o núcleo categórico {#configvalue-the-categorical-hub}

```verum
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

`core.configuration.value` também fornece predicados de tipo (`is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged`), acessores que retornam `Maybe` (`as_bool`, `as_int`, `as_float`, `as_string`, `as_bytes`, `as_array`, `as_table`), `type_name` e atalhos de construção (`null`, `bool_v`, `int_v`, `float_v`, `string_v`, `array_v`, `table_v`, `empty_table`, `empty_array`).

Um `FormatRegistry` mantém cada adaptador registrado por trás de `Shared<dyn ConfigFormat>`. `get_format` consulta seu identificador registrado e retorna um manipulador para o mesmo adaptador. A detecção por caminho, extensão e MIME (`detect_by_path`, `detect_by_extension`, `detect_by_mime`) compara sem distinção entre maiúsculas e minúsculas e invoca adaptadores após liberar o bloqueio de leitura do registro. Um identificador, extensão ou tipo MIME ausente produz `Maybe.None`. Registrar o mesmo identificador duas vezes retorna `Result.Err`.

O interpretador atualmente relata um erro quando o último proprietário compartilhado de um `dyn ConfigFormat` registrado é destruído, após uma consulta e chamada de adaptador bem-sucedidas.

Os adaptadores analisam o texto de origem para `ConfigValue` e serializam os valores suportados de volta para texto. Um chamador pode passar o valor produzido por um adaptador para outro.

## Protocolo de formato e opções {#format-protocol-and-options}

`ConfigFormat` estende `Send + Sync` e identifica um adaptador por meio de `format_id()`, `display_name()`, `extensions()` e `mime_types()`. Seus métodos `parse` e `stringify` convertem entre texto e `ConfigValue`. Os métodos correspondentes `parse_with_options` e `stringify_with_options` recebem um argumento `&ConfigFormatOptions`.

`ConfigFormatOptions.payload` é um `ConfigValue` público. `empty_options()` constrói uma tabela vazia. Adaptadores que aceitam apenas esse padrão chamam `options.require_empty(format_id)`. Uma tabela não vazia ou qualquer outro valor retorna `ConfigErrorKind.UnsupportedFeature` com esse identificador de formato, coordenadas de origem zeradas e `Maybe.None` como caminho.

`capabilities()` retorna `FormatCapabilities` com campos públicos que os chamadores podem inspecionar antes da conversão. `default_capabilities()` define `has_null`, `has_heterogeneous_arrays` e `single_root` como `true`. Preservação de comentários, bytes, datas/horas com deslocamento e locais, durações, referências e preservação da ordem das chaves têm `false` como padrão. Cada adaptador fornece as capacidades que seu codec suporta.

O adaptador TOML (`toml_format()`) relata `has_heterogeneous_arrays` como `true`. Por exemplo, `parse_table` lê `items = [1, true, "two"]` como um inteiro, um booleano e uma string nessa ordem. Tabelas TOML usam `Map`, portanto `preserves_key_order` é `false`. O escritor TOML emite nomes de tabelas e chaves em ordem ordenada e preserva a ordem das entradas de array, incluindo arrays de tabelas.

O adaptador JSON (`json_format()`) preserva inteiros, valores de ponto flutuante, strings, booleanos, null, arrays e objetos. Seu escritor retorna `ConfigErrorKind.InvalidNumber` para floats não finitos e `ConfigErrorKind.UnsupportedFeature` para valores como bytes, datas e durações. Um documento malformado carrega a linha, a coluna e o deslocamento em bytes do analisador JSON.

Para conversão entre formatos, `convert_value_to_text` e `convert_text` aplicam as capacidades declaradas do destino (e `validate_conversion(value, dst_caps)` relata recursos que seriam perdidos sem gravar saída). Com `LossPolicy.AcceptWithWarnings`, um valor de bytes destinado a JSON torna-se uma string no alfabeto Base64 padrão com preenchimento. O `ConvertedDocument` retornado expõe `text` e `warnings`. Cada `ConversionWarning` identifica o `feature` original, sua representação `coerced_to` e o `path` no documento de origem. Use `LossPolicy.Reject` para retornar um erro `ConfigErrorKind.LossyConversion` quando o destino não puder representar o valor diretamente, ou `LossPolicy.Accept` para coagir silenciosamente.

## Pontos de entrada de alto nível {#top-level-entry-points}

`core.configuration` exporta um registro integrado inicializado preguiçosamente (`builtin_registry()`) já preenchido com os adaptadores TOML e JSON, juntamente com quatro funções de conveniência:

```text
builtin_registry() -> &'static FormatRegistry
load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>
load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>
dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>
convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>
```

Adaptadores personalizados que implementam `ConfigFormat` podem ser adicionados a um registro privado criado com `registry_new()` ou ao `builtin_registry()` por meio de `register_format`.

## Taxonomia de erros {#error-taxonomy}

Um `ConfigError` carrega o formato que o relatou, um tipo estruturado e uma mensagem. Os chamadores podem ler cada campo diretamente. Para um erro localizado no código-fonte, `line` e `column` começam em um. A coluna conta bytes UTF-8 a partir do início da linha. `byte_offset` conta bytes a partir do início do documento, começando em zero.

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err` constrói um erro com `path` definido como `Maybe.None`. `with_path(error, path)` retorna um erro com esse caminho de documento e preserva o formato, o tipo, a posição de origem e a mensagem. `config_error_kind_name(&kind)` retorna o nome canônico da variante, e `category(&kind)` mapeia cada `ConfigErrorKind` para a `ConfigErrorCategory` de cinco níveis (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`).

`core.configuration.error` fornece auxiliares canônicos de `FormatId` (`format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue`, `format_id_dhall`). Apenas TOML e JSON incluem adaptadores integrados; os demais identificadores estão disponíveis para adaptadores personalizados ou externos. `core.configuration.json.from_json_error` traduz um `JsonError` em `ConfigError`, preservando suas coordenadas e mensagem relatadas.

`FormatId` aceita de 1 a 32 bytes ASCII: o primeiro deve ser uma letra minúscula `a`–`z`, e o restante pode ser letras minúsculas, dígitos, `_` ou `-`. É um `Text` refinado com implementações explícitas de `PartialEq`, `Eq`, `Clone`, `Hash` e `Debug`. A comparação e o hashing observam o texto subjacente por meio de empréstimos somente leitura; identificadores iguais possuem o mesmo hash que seu portador de texto. A formatação `Debug` envolve o identificador validado diretamente em aspas duplas porque o alfabeto ASCII permitido não contém caracteres que exijam escape.

`kind` identifica a falha específica:

| Grupo | Tipos (`ConfigErrorKind`) |
|---|---|
| Sintáticos | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| Estruturais | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| Limites de recurso | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| Semânticos / esquema | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` `InvalidReference` `CircularReference` |
| Conversão | `LossyConversion` `UnsupportedFeature` |
| E/S | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## Exemplo de composição {#composition-example}

Esta função converte um documento TOML contendo valores compatíveis com JSON. Por exemplo, `answer = 42` produz `{"answer":42}`. O chamador recebe o erro de análise ou serialização caso qualquer uma das operações falhe.

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

Use `core.base.env.vars()` para ler um instantâneo do ambiente do processo. Cada iteração produz um par `(Text, Text)` contendo um nome e seu valor.

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // incorpore em sua própria sobreposição conforme a sua estratégia de mesclagem desejar
}
```

Não há carregador tipado de esquema, mesclador recursivo de sobreposições ou interpolador de ambiente integrado em `core.configuration`. O código da aplicação monta padrões, documentos analisados e sobreposições de ambiente diretamente a partir de `ConfigValue`, `ConfigFormat` e `core.base.env.vars()`.
