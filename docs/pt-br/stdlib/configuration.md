---
sidebar_position: 11
title: configuração
description: "Subsistema de configuração agnóstico a formato — núcleo ConfigValue, FormatRegistry, adaptadores TOML 1.0 e JSON, conversão entre formatos com verificação de capacidades e taxonomia ConfigError."
status: partial
status_detail: "Testes de conformidade do interpretador passam em core-tests/configuration/{error,format,value,merge,convert,toml,json} cobrindo IDs de formato, roteamento de ConfigError, Clone/Debug/Eq de ConfigValue, mesclagem de sobreposição, conversão com verificação de capacidades e ida e volta TOML 1.0 / JSON. A limpeza de shared-dyn do FormatRegistry sob o interpretador e a paridade com AOT nativo são acompanhadas separadamente."
locale: "pt-br"
canonicalId: "stdlib/configuration"
canonicalSha256: "4e610e6b1e6346b7"
slug: "/pt-br/docs/stdlib/configuration"
---

# `core.configuration` — Subsistema universal de configuração {#core-configuration-universal-configuration-subsystem}

`core.configuration` fornece uma superfície unificada no **Ring 2 (data)** para analisar, serializar e converter documentos de configuração entre formatos por meio de uma representação compartilhada `ConfigValue`. Os adaptadores integrados cobrem **TOML 1.0** (`core.configuration.toml`) e **JSON** (`core.configuration.json`), e formatos personalizados conectam-se ao mesmo `FormatRegistry` por meio do protocolo `ConfigFormat`.

**Quando escolher `core.configuration` vs `core.encoding`:**

- Use `core.configuration` para arquivos de configuração escritos por humanos (manifestos, configurações de serviço, documentos TOML), detecção automática de formato por caminho/extensão/MIME e conversão entre formatos verificada por capacidades com políticas explícitas de perda.
- Use [`core.encoding`](/pt-br/docs/stdlib/encoding) diretamente para intercâmbio entre máquinas em formato de rede (JSON, Base64, hexadecimal, varint, JSON Pointer) sem abstrações de hub de configuração.

## Início rápido {#quick-start}

### Auxiliares puros de análise TOML e identificadores de formato (executável sem E/S em disco) {#pure-toml-helpers}

```verum
mount core.configuration.toml.{parse, stringify_pretty};
mount core.configuration.{format_id_json, format_id_toml};
mount core.configuration.error.{ConfigErrorKind, config_error_kind_name};

fn main() {
    let src = "name = \"orders-api\"\nport = 8080\n";
    let doc = parse(&src).unwrap();
    let rendered = stringify_pretty(&doc);
    assert(rendered.contains("orders-api"));
    assert(rendered.contains("8080"));
    assert(format_id_toml() != format_id_json());
    let name = config_error_kind_name(&ConfigErrorKind.UnexpectedEof);
    assert_eq(name, "UnexpectedEof");
    print(f"configuration ok: toml={format_id_toml()}, kind={name}\n");
}
```

### Detecção automática de formato a partir do caminho do arquivo {#auto-detect-format}

```verum
mount core.configuration.{
    ConfigError, format_id_json, load_text_for_path, dump_text,
};
mount core.configuration.value.{as_int, as_string, as_table};

fn load_and_export(toml_source: &Text) -> Result<Text, ConfigError> {
    // Detecta o formato automaticamente pela extensão do nome de arquivo via builtin_registry().
    let filename = "Verum.toml";
    let doc = load_text_for_path(toml_source, &filename)?;
    let root = as_table(&doc).unwrap();
    let k_name = "name".to_text();
    let k_port = "port".to_text();
    let name_val = root.get_key_value(&k_name).unwrap().1;
    let port_val = root.get_key_value(&k_port).unwrap().1;
    let name = as_string(name_val).unwrap();
    let port = as_int(port_val).unwrap();
    assert(!name.is_empty());
    assert(port > 0);

    // Serializa o ConfigValue analisado como JSON via builtin_registry().
    let dst_fmt = format_id_json();
    dump_text(&doc, &dst_fmt)
}
```

## Escolhendo uma API de configuração {#choosing-a-configuration-api}

| Necessidade | API | Observações |
| --- | --- | --- |
| Analisar ou formatar TOML 1.0 diretamente | `core.configuration.toml.{parse, stringify, stringify_pretty}` | Superfície direta de `TomlValue` / `TomlError` sem custo adicional de consulta ao registro |
| Detectar automaticamente o formato de configuração a partir do nome do arquivo | `load_text_for_path(text, &filename)` | Roteia `.toml` e `.json` através de `builtin_registry()` para `ConfigValue` |
| Analisar ou serializar com um identificador de formato explícito | `load_text` / `dump_text` (`format_id_toml()`, `format_id_json()`) | Seleção determinística de formato sem depender de extensões de arquivo |
| Converter documentos entre formatos com verificações de fidelidade | `convert(text, &src_id, &dst_id, policy)` | Impõe `LossPolicy` e relata `ConversionWarning` quando o formato de destino não possui os tipos de origem |
| Sobrepor padrões base com substituições de ambiente | `merge_values` / `merge_tables` (`core.configuration.value`) | Mesclagem recursiva profunda de sobreposição sobre tabelas `ConfigValue` |
| Intercâmbio entre máquinas em formato de rede (JSON, Base64, hex, varint) | [`core.encoding`](/pt-br/docs/stdlib/encoding) | Codecs de mais baixo nível sem abstrações de hub de configuração ou sobreposição |

## Estrutura de módulos {#module-layout}

| Arquivo | Conteúdo |
| --- | --- |
| `mod.vr` | Reexportações na raiz, `builtin_registry`, `load_text`, `load_text_for_path`, `dump_text`, `convert`. |
| `value.vr` | ADT `ConfigValue` de 14 variantes, predicados (`is_*`), acessores (`as_*`), `type_name`, construtores e mesclagem recursiva de sobreposição (`merge_values`, `merge_tables`). |
| `format.vr` | `ConfigFormat`, `ConfigFormatOptions`, `FormatCapabilities`, `FormatRegistry`, auxiliares de busca e detecção. |
| `convert.vr` | `LossPolicy`, `ConversionWarning`, `ConvertedDocument`, `convert_value_to_text`, `convert_text`, `validate_conversion`. |
| `error.vr` | `FormatId`, `ConfigError`, `ConfigErrorKind`, `ConfigErrorCategory`, `config_err`, `with_path`, `category`, `config_error_kind_name` e auxiliares canônicos `format_id_*`. |
| `toml.vr` | Analisador TOML 1.0 (`parse`, `parse_table`), serializador (`stringify`, `stringify_pretty`), `TomlValue`, `TomlError`, `TomlErrorKind`, `to_config_value`, `from_config_value`, `TomlFormat`, `toml_format`, `register`. |
| `json.vr` | Adaptador JSON (`JsonFormat`, `json_format`) sobre `core.encoding.json` com `json_to_config_value`, `json_from_config_value`, `from_json_error` e `register_json_format`. |

## Pontos de entrada de nível superior (`core.configuration`) {#top-level-entry-points-core-configuration}

A raiz do módulo mantém um registro singleton inicializado de forma preguiçosa (`builtin_registry()`) que publica os adaptadores TOML e JSON no primeiro acesso.

| Função | Assinatura | Comportamento |
| --- | --- | --- |
| `builtin_registry` | `fn builtin_registry() -> &'static FormatRegistry` | Retorna o registro compartilhado pré-populado com TOML e JSON. |
| `load_text` | `fn load_text(text: &Text, format_id: &FormatId) -> Result<ConfigValue, ConfigError>` | Analisa `text` usando o adaptador registrado para `format_id`. |
| `load_text_for_path` | `fn load_text_for_path(text: &Text, filename: &Text) -> Result<ConfigValue, ConfigError>` | Detecta o formato automaticamente a partir da extensão de `filename` e analisa `text`. |
| `dump_text` | `fn dump_text(value: &ConfigValue, format_id: &FormatId) -> Result<Text, ConfigError>` | Serializa `value` usando o adaptador registrado para `format_id`. |
| `convert` | `fn convert(text: &Text, src_id: &FormatId, dst_id: &FormatId, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Analisa com `src_id`, aplica verificações de capacidades sob `policy` e serializa com `dst_id`. |

## `ConfigValue` — Núcleo universal de valores {#configvalue-universal-value-hub}

`ConfigValue` implementa `Clone` (cópia profunda recursiva), `Debug`, `PartialEq` estrutural e `Eq`. Todo adaptador de formato analisa para `ConfigValue` e serializa as variantes suportadas de volta para texto.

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

### Predicados, acessores e construtores {#predicates-accessors-and-constructors}

Todas as funções abaixo são definidas em `core.configuration.value` e reexportadas em `core.configuration`:

| Grupo | Funções | Observações |
| --- | --- | --- |
| Predicados (`&ConfigValue -> Bool`) | `is_null`, `is_bool`, `is_int`, `is_float`, `is_number`, `is_string`, `is_bytes`, `is_datetime`, `is_duration`, `is_array`, `is_table`, `is_tagged` | `is_number` corresponde a `ConfigInt` ou `ConfigFloat`; `is_datetime` corresponde a todas as quatro variantes temporais. |
| Acessores de valor | `as_bool(&ConfigValue) -> Maybe<Bool>`, `as_int(&ConfigValue) -> Maybe<Int>`, `as_float(&ConfigValue) -> Maybe<Float>` | `as_float` também amplia `ConfigInt` para `Float`. |
| Acessores emprestados | `as_string -> Maybe<&Text>`, `as_bytes -> Maybe<&List<Byte>>`, `as_array -> Maybe<&List<ConfigValue>>`, `as_table -> Maybe<&Map<Text, ConfigValue>>` | Tomam o payload emprestado sem clonar. |
| Diagnósticos | `type_name(&ConfigValue) -> Text` | Retorna `"null"`, `"bool"`, `"int"`, `"float"`, `"string"`, `"bytes"`, `"offset-datetime"`, `"local-datetime"`, `"local-date"`, `"local-time"`, `"duration"`, `"array"`, `"table"` ou `"tagged:<tag>"`. |
| Construtores | `null()`, `bool_v(Bool)`, `int_v(Int)`, `float_v(Float)`, `string_v(Text)`, `array_v(List<ConfigValue>)`, `table_v(Map<Text, ConfigValue>)`, `empty_table()`, `empty_array()` | Construtores concisos de valores para montagem programática. |
| Mesclagem de sobreposição | `merge_values(base: &ConfigValue, overlay: &ConfigValue) -> ConfigValue`, `merge_tables(base: &Map<Text, ConfigValue>, overlay: &Map<Text, ConfigValue>) -> Map<Text, ConfigValue>` | Mesclagem recursiva imutável: entradas `ConfigTable` aninhadas são mescladas chave a chave enquanto escalares e vetores de `overlay` substituem `base`. |

## `ConfigFormat`, `FormatCapabilities` e `FormatRegistry` {#configformat-formatcapabilities-and-formatregistry}

### Protocolo `ConfigFormat` e `ConfigFormatOptions` {#configformat-protocol-and-configformatoptions}

`ConfigFormat` estende `Send + Sync` para que adaptadores possam ser compartilhados com segurança entre threads dentro de `FormatRegistry`:

```verum
public type ConfigFormat is protocol extends Send + Sync {
    fn format_id(&self) -> FormatId;
    fn display_name(&self) -> Text;
    fn extensions(&self) -> List<Text>;
    fn mime_types(&self) -> List<Text>;
    fn capabilities(&self) -> FormatCapabilities;
    fn parse(&self, source: &Text) -> Result<ConfigValue, ConfigError>;
    fn parse_with_options(&self, source: &Text, options: &ConfigFormatOptions) -> Result<ConfigValue, ConfigError>;
    fn stringify(&self, value: &ConfigValue) -> Result<Text, ConfigError>;
    fn stringify_with_options(&self, value: &ConfigValue, options: &ConfigFormatOptions) -> Result<Text, ConfigError>;
};
```

`ConfigFormatOptions` carrega um `payload: ConfigValue` público. `empty_options()` constrói uma tabela vazia; adaptadores sem opções configuráveis chamam `options.require_empty(format_id)`, que retorna `ConfigErrorKind.UnsupportedFeature` para qualquer payload não vazio.

### `FormatCapabilities` {#formatcapabilities}

Todo campo de `FormatCapabilities` é um `Bool` público. `default_capabilities()` habilita `has_null`, `has_heterogeneous_arrays` e `single_root` e define todos os demais campos como `false`:

| Campo | `default_capabilities()` / `JsonFormat` | `TomlFormat` |
| --- | --- | --- |
| `preserves_comments` | `false` | `false` |
| `has_null` | `true` | `false` |
| `has_bytes` | `false` | `false` |
| `has_offset_datetime` | `false` | `true` |
| `has_local_datetime` | `false` | `true` |
| `has_duration` | `false` | `false` |
| `has_references` | `false` | `false` |
| `has_heterogeneous_arrays` | `true` | `true` |
| `preserves_key_order` | `false` | `false` |
| `single_root` | `true` | `true` |

### `FormatRegistry` {#formatregistry}

`FormatRegistry` armazena entradas `Shared<dyn ConfigFormat>` sob um `RwLock`. As buscas clonam o handle `Shared` e liberam o lock de leitura antes de executar código do adaptador. As buscas por extensão, caminho e MIME ignoram diferença entre maiúsculas e minúsculas em ASCII.

| Função | Assinatura | Descrição |
| --- | --- | --- |
| `registry_new` | `fn registry_new() -> FormatRegistry` | Cria um registro privado vazio. |
| `register_format` | `fn register_format(reg: &FormatRegistry, fmt: Shared<dyn ConfigFormat>) -> Result<(), Text>` | Registra um adaptador; rejeita `format_id`s duplicados. |
| `get_format` | `fn get_format(reg: &FormatRegistry, id: &FormatId) -> Maybe<Shared<dyn ConfigFormat>>` | Busca por `FormatId` exato. |
| `detect_by_extension` | `fn detect_by_extension(reg: &FormatRegistry, ext: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Corresponde à extensão (sem ponto inicial), ignorando maiúsculas/minúsculas. |
| `detect_by_path` | `fn detect_by_path(reg: &FormatRegistry, path: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Extrai a extensão do segmento final do caminho e realiza a correspondência. |
| `detect_by_mime` | `fn detect_by_mime(reg: &FormatRegistry, mime: &Text) -> Maybe<Shared<dyn ConfigFormat>>` | Corresponde ao tipo MIME registrado, ignorando maiúsculas/minúsculas. |
| `registered_ids` | `fn registered_ids(reg: &FormatRegistry) -> List<FormatId>` | Captura um instantâneo de todos os valores `FormatId` registrados. |

:::note{title="Ressalva de destrutor no interpretador"}
Sob o interpretador, destruir o último proprietário `Shared<dyn ConfigFormat>` após uma busca bem-sucedida no registro e chamada ao adaptador atualmente relata um erro de limpeza.
:::

## Conversão entre formatos e `LossPolicy` {#cross-format-conversion-and-losspolicy}

`core.configuration.convert` compõe análise, verificação de capacidades, coerção e serialização:

| Item | Assinatura / Campos | Descrição |
| --- | --- | --- |
| `LossPolicy` | `Reject`, `Accept`, `AcceptWithWarnings` | Escolhe se recursos não suportados no destino falham (`ConfigErrorKind.LossyConversion`), sofrem coerção silenciosa ou sofrem coerção com avisos estruturados. |
| `ConversionWarning` | `{ public feature: Text, public coerced_to: Text, public path: Text }` | Descreve um valor coagido e seu caminho por ponto/índice (`""` na raiz). |
| `ConvertedDocument` | `{ public text: Text, public warnings: List<ConversionWarning> }` | Texto de destino mais avisos coletados (vazio sob `Reject` e `Accept`). |
| `validate_conversion` | `fn validate_conversion(value: &ConfigValue, dst_caps: &FormatCapabilities) -> List<Text>` | Percurso em simulação que retorna entradas `"<path>: <feature>"` (`"<root>: <feature>"` na raiz; `"local-date-or-time"` para `ConfigLocalDate`/`ConfigLocalTime`; não faz recursão nos payloads de `ConfigTagged`) para cada valor que seria perdido; lista vazia significa sem perdas. |
| `convert_value_to_text` | `fn convert_value_to_text(value: &ConfigValue, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Coage `value` para `dst.capabilities()` sob `policy` e converte em texto. |
| `convert_text` | `fn convert_text(source: &Text, src: &dyn ConfigFormat, dst: &dyn ConfigFormat, policy: LossPolicy) -> Result<ConvertedDocument, ConfigError>` | Analisa `source` com `src` e depois executa `convert_value_to_text` para `dst`. |

Quando `policy` é `Accept` ou `AcceptWithWarnings`, recursos ausentes em `FormatCapabilities` do destino sofrem coerção da seguinte forma:

| Variante de origem | Capacidade de destino verificada | Representação após coerção |
| --- | --- | --- |
| `ConfigNull` | `has_null` | String vazia `""` (`coerced_to: "empty-string"`). |
| `ConfigBytes` | `has_bytes` | String Base64 padrão com preenchimento (`coerced_to: "base64-string"`). |
| `ConfigOffsetDateTime` | `has_offset_datetime` | String RFC 3339 (`coerced_to: "string"`). |
| `ConfigLocalDateTime` / `ConfigLocalDate` / `ConfigLocalTime` | `has_local_datetime` | String RFC 3339 (`coerced_to: "string"`). |
| `ConfigDuration` | `has_duration` | Texto compacto de duração (`"0s"`, `"Xns"`, `"Xms"`, `"Xs"`, `"Xm"`, `"Xh"`, com `"-"` inicial para durações negativas; `coerced_to: "string"`). |
| `ConfigTagged(tag, payload)` | *(sempre com perda)* | Remove a tag e coage `payload` recursivamente (`coerced_to: "untagged-payload"`). |
| `ConfigArray` heterogêneo | `has_heterogeneous_arrays` | Vetor de valores dos elementos convertidos em string (`""` para nulo, `"true"`/`"false"` para booleanos, texto decimal para inteiros/floats, texto bruto para strings, Base64 para bytes, RFC 3339 para temporais, texto compacto para durações, cargas sem tag para valores etiquetados, `[a, b]` para vetores aninhados e `{k=v}` para tabelas aninhadas; `coerced_to: "string-array"`). |

## Adaptadores de formato integrados {#built-in-format-adapters}

### `core.configuration.toml` — TOML 1.0 {#core-configuration-toml-toml-1-0}

`core.configuration.toml` implementa um analisador e serializador estrito de [TOML 1.0.0](https://toml.io/en/v1.0.0) com limites integrados de recursos (profundidade 128, string 32 MiB, vetor 1.000.000 de elementos, tabela 1.000.000 de chaves).

- **`TomlValue` (10 variantes):** `TomlString(Text)`, `TomlInt(Int)`, `TomlFloat(Float)`, `TomlBool(Bool)`, `TomlOffsetDateTime(Rfc3339Time)`, `TomlLocalDateTime(Rfc3339Time)`, `TomlLocalDate(Rfc3339Time)`, `TomlLocalTime(Rfc3339Time)`, `TomlArray(List<TomlValue>)`, `TomlTable(Map<Text, TomlValue>)`.
- **`TomlError` e `TomlErrorKind`:** `TomlError` expõe `kind(&self) -> &TomlErrorKind`, `position(&self) -> (Int, Int)` (linha baseada em 1 e coluna de byte UTF-8) e `message(&self) -> &Text`, e implementa `Display`, `Debug`, `PartialEq` e `Eq`. `TomlErrorKind` tem 16 variantes (`UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `DuplicateKey`, `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TrailingGarbage`, `EmptyKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`).

| Função | Assinatura | Descrição |
| --- | --- | --- |
| `parse` | `fn parse(source: &Text) -> Result<TomlValue, TomlError>` | Analisa um documento TOML como `TomlValue.TomlTable`. |
| `parse_table` | `fn parse_table(source: &Text) -> Result<Map<Text, TomlValue>, TomlError>` | Analisa diretamente para o mapa da tabela raiz. |
| `stringify` | `fn stringify(value: &TomlValue) -> Text` | Representação inline compacta. |
| `stringify_pretty` | `fn stringify_pretty(value: &TomlValue) -> Text` | Layout de tabela multilinha com chaves/subtabelas ordenadas, preservando a ordem dos elementos de vetor de tabelas. |
| `to_config_value` | `fn to_config_value(t: &TomlValue) -> ConfigValue` | Incorporação sem perdas em `ConfigValue`. |
| `from_config_value` | `fn from_config_value(v: &ConfigValue) -> Result<TomlValue, ConfigError>` | Inverso parcial; rejeita `ConfigNull`, `ConfigBytes`, `ConfigDuration` e `ConfigTagged` com `UnsupportedFeature`. |
| `toml_format` / `TomlFormat` | `fn toml_format() -> TomlFormat` | Adaptador `ConfigFormat` (`format_id = "toml"`, extensão `"toml"`, MIME `"application/toml"` e `"text/x-toml"`). |
| `register` | `fn register(reg: &FormatRegistry) -> Result<(), Text>` | Registra `TomlFormat` em `reg`. |

### `core.configuration.json` — JSON {#core-configuration-json-json}

`core.configuration.json` encapsula `core.encoding.json` como um adaptador `ConfigFormat` (`format_id = "json"`, extensão `"json"`, MIME `"application/json"`). Diferentemente de `core.configuration.toml`, seus auxiliares de conversão carregam o prefixo `json_`:

| Função | Assinatura | Descrição |
| --- | --- | --- |
| `json_format` / `JsonFormat` | `fn json_format() -> JsonFormat` | Constrói o adaptador JSON `ConfigFormat`. |
| `json_to_config_value` | `fn json_to_config_value(value: &JsonValue) -> ConfigValue` | Incorporação sem perdas preservando `JsonInt`, `JsonFloat`, `JsonNull`, vetores e objetos. |
| `json_from_config_value` | `fn json_from_config_value(value: &ConfigValue) -> Result<JsonValue, ConfigError>` | Rejeita floats não finitos (`InvalidNumber`) e variantes não JSON como bytes, datas/horas, durações e valores etiquetados (`UnsupportedFeature`). |
| `from_json_error` | `fn from_json_error(error: JsonError) -> ConfigError` | Traduz `JsonError` preservando linha, coluna, deslocamento em bytes e mensagem. |
| `register_json_format` | `fn register_json_format(registry: &FormatRegistry) -> Result<(), Text>` | Registra `JsonFormat` em `registry`. |

## Taxonomia de erros {#error-taxonomy}

Um `ConfigError` carrega o `format_id` de origem, o `kind` estruturado, as coordenadas de origem (`line` e `column` são baseados em 1 com colunas de byte UTF-8; `byte_offset` é baseado em 0), uma `message` legível por humanos e o `path` opcional do documento:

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

- `config_err(format_id, kind, line, column, byte_offset, message) -> ConfigError` define `path` como `Maybe.None`.
- `with_path(err: ConfigError, path: Text) -> ConfigError` anexa `Maybe.Some(path)` preservando todos os demais campos.
- `category(k: &ConfigErrorKind) -> ConfigErrorCategory` mapeia cada tipo para a `ConfigErrorCategory` de cinco níveis (`EcClient`, `EcUpstream`, `EcResource`, `EcConversion`, `EcInternal`). `ConfigError`, `ConfigErrorKind` e `ConfigErrorCategory` implementam todos `Display`, `Debug`, `PartialEq`, `Eq` e `Clone`.
- `core.configuration.error.config_error_kind_name(k: &ConfigErrorKind) -> Text` retorna o nome canônico da variante. Observe que `config_error_kind_name` reside em **`core.configuration.error`** e **não** é reexportada na raiz de `core.configuration`.

### `FormatId` e auxiliares canônicos {#formatid-and-canonical-helpers}

`FormatId` é um `Text` refinado que aceita de 1 a 32 bytes ASCII: o primeiro byte deve estar entre `a` e `z` minúsculos, e os bytes restantes podem ser `a`–`z`, `0`–`9`, `_` ou `-`. Ele implementa `PartialEq`, `Eq`, `Clone`, `Hash` e `Debug` diretamente sobre seu portador `Text` subjacente.

`core.configuration.error` (reexportado na raiz) define 13 fábricas canônicas de `FormatId`: `format_id_toml`, `format_id_json`, `format_id_yaml`, `format_id_jsonc`, `format_id_json5`, `format_id_ini`, `format_id_properties`, `format_id_hcl`, `format_id_hocon`, `format_id_nestedtext`, `format_id_kdl`, `format_id_cue` e `format_id_dhall`. Apenas TOML e JSON incluem adaptadores integrados; os identificadores restantes são reservados para adaptadores personalizados registrados com `FormatRegistry`.

### Variantes de `ConfigErrorKind` {#configerrorkind-variants}

| Grupo | `ConfigErrorCategory` | Variantes |
| --- | --- | --- |
| Sintático | `EcClient` | `UnexpectedEof`, `UnexpectedChar`, `InvalidEscape`, `InvalidNumber`, `InvalidUnicode`, `InvalidDateTime`, `InvalidDuration`, `InvalidIndent`, `InvalidEncoding`, `TrailingGarbage` |
| Estrutural | `EcClient` | `EmptyKey`, `DuplicateKey`, `KeyAfterValue`, `RedefineSuperTable`, `TypeMismatchInArray`, `UnclosedBlock` |
| Semântico / esquema | `EcClient` | `SchemaViolation`, `RefinementViolation`, `UnknownField`, `ValueOutOfRange`, `InvalidReference`, `CircularReference` |
| Limites de recursos | `EcResource` | `DepthLimit`, `StringTooLong`, `TableTooLarge`, `ArrayTooLarge`, `TotalSizeExceeded` |
| Conversão | `EcConversion` | `LossyConversion`, `UnsupportedFeature` |
| E/S | `EcUpstream` | `IoFileNotFound`, `IoPermissionDenied`, `IoOther` |

## Exemplos práticos de TOML ↔ JSON {#worked-toml-json-examples}

### Composição direta de adaptadores (subconjunto sem perdas) {#direct-adapter-composition-lossless-subset}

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

### Conversão verificada por capacidades com avisos {#capability-checked-conversion-with-warnings}

Quando um documento TOML contém uma data/hora nativa (que o JSON não possui), `LossPolicy.AcceptWithWarnings` faz a coerção para uma string RFC 3339 e relata o caminho exato no documento:

```verum
mount core.configuration.{
    ConfigError, ConvertedDocument, LossPolicy, convert_text,
};
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn export_manifest_json(toml_doc: &Text) -> Result<ConvertedDocument, ConfigError> {
    let src = toml_format();
    let dst = json_format();
    let converted = convert_text(toml_doc, &src, &dst, LossPolicy.AcceptWithWarnings)?;
    for w in converted.warnings.iter() {
        print(f"coerced {w.path}: {w.feature} -> {w.coerced_to}");
    }
    Result.Ok(converted)
}
```

### Sobreposição de configuração e variáveis de ambiente {#layering-configuration-and-environment-variables}

Use `merge_values` / `merge_tables` para sobrepor valores padrão, configurações de arquivo e substituições de ambiente sem mutar as entradas (`core.configuration` não inclui um vinculador de esquema tipado ou interpolador de modelos embutido):

```verum
mount core.base.env.vars;
mount core.configuration.{ConfigValue, merge_tables, string_v};

fn overlay_env_prefix(base: &Map<Text, ConfigValue>, prefix: &Text) -> Map<Text, ConfigValue> {
    let mut env_layer: Map<Text, ConfigValue> = Map.new();
    for (key, value) in vars() {
        if key.starts_with(prefix) {
            let trimmed = key.substring(prefix.len(), key.len()).to_lowercase();
            env_layer.insert(trimmed, string_v(value));
        }
    }
    merge_tables(base, &env_layer)
}
```

## Status {#status}

| Arquivo | Status | Observações |
| --- | --- | --- |
| `error.vr` | **partial** | [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) — `FormatId`, `ConfigErrorKind`, `ConfigErrorCategory`, `category`, `config_err` e `with_path`. |
| `value.vr` | **partial** | [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) e [core-tests/configuration/merge](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/merge) — predicados e acessores de `ConfigValue`, `Clone`/`Debug`/`Eq` recursivos e `merge_values`/`merge_tables`. |
| `format.vr` | **partial** | [core-tests/configuration/format](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) e [core-tests/configuration/registry](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/registry) — opções de protocolo e capacidades cobertas no interpretador; limpeza de `Shared<dyn ConfigFormat>` acompanhada separadamente. |
| `convert.vr` | **partial** | [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) — validação de `LossPolicy`, coerção e diagnósticos de caminhos aninhados. |
| `toml.vr` | **partial** | [core-tests/configuration/toml](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) — analisador TOML 1.0, escritor formatado, caminhos de tabela e fixtures de manifesto. |
| `json.vr` | **partial** | [core-tests/configuration/json](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) — ida e volta do adaptador JSON e tradução de erros. |

## Veja também {#see-also}

- [`core.encoding`](/pt-br/docs/stdlib/encoding) — codecs subjacentes de JSON e Base64.
- [`core.time`](/pt-br/docs/stdlib/time) — portadores `Rfc3339Time` e `Duration` incorporados em `ConfigValue`.
- [`core.cog`](/pt-br/docs/stdlib/cog) — manifestos de pacote analisados com `core.configuration.toml`.
- [`core.base`](/pt-br/docs/stdlib/base) — `core.base.env.vars()` para sobreposições de ambiente de processo.
