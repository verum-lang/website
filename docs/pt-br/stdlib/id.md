---
sidebar_position: 10
title: "id — identificadores únicos"
description: "Geradores, analisadores e orientação de escolha para identificadores UUID (v4 e v7), ULID, NanoID e Snowflake de 64 bits."
status: partial
status_detail: "As suítes de análise, layout, implementações de protocolos (Eq/Ord/Clone/Display/Debug) e geração de UUID, ULID, NanoID e Snowflake possuem cobertura parcial no interpretador em core-tests/base/{uuid,ulid,nanoid,snowflake} e em todas as suítes core-tests/id/{protocols,nanoid,snowflake,ulid,uuid}; a paridade AOT nativa permanece acompanhada."
locale: "pt-br"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/pt-br/docs/stdlib/id"
---

# `core.id` — Identificadores únicos {#core-id-unique-identifiers}

`core.id` fornece quatro geradores de identificadores no **Anel 2 (`data`)**: UUIDs RFC 9562 (`uuid`), ULIDs em Crockford Base32 (`ulid`), NanoIDs seguros para URL (`nanoid`) e IDs Snowflake de 64 bits (`snowflake`).

`core.id` **não possui reexportações na raiz** — sempre monte a partir do submódulo específico (`core.id.uuid`, `core.id.ulid`, `core.id.nanoid` ou `core.id.snowflake`).

## Escolhendo um formato de identificador {#choosing-an-identifier-format}

| Módulo | Tamanho | Texto canônico | Ordenado por tempo | Fonte de entropia | Coordenação | Melhor para |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 bits | 36 caracteres (`8-4-4-4-12` hex) | Não | CSPRNG do SO (122 bits) | Nenhuma | Interoperabilidade entre sistemas onde o instante de criação deve permanecer oculto. |
| `core.id.uuid` (v7) | 128 bits | 36 caracteres (`8-4-4-4-12` hex) | Sim (ms + contador atômico de 12 bits) | CSPRNG do SO (62 bits) | Nenhuma | Chaves primárias de bancos relacionais (localidade de B-tree) e interoperabilidade RFC 9562. |
| `core.id.ulid` | 128 bits | 26 caracteres (Crockford Base32) | Sim (48 bits ms) | CSPRNG do SO (80 bits) | Nenhuma | Chaves ordenadas por tempo compactas, seguras para URL e fáceis de copiar/colar. |
| `core.id.nanoid` | Configurável (~126 bits padrão) | 21 caracteres (`A-Za-z0-9_-` padrão) | Não | CSPRNG do SO (amostragem por rejeição) | Nenhuma | Slugs curtos de URL, tokens de recursos públicos, alfabetos personalizados. |
| `core.id.snowflake` | 64 bits | Inteiro sem sinal de 64 bits | Sim (41 bits ms + sequência de 12 bits) | **Nenhuma** (relógio + worker + sequência) | `worker_id` único (`0..=1023`) por nó | Chaves primárias inteiras compactas de 8 bytes e chaves de partição em frotas fragmentadas. |

## Início rápido {#quick-start}

Gere identificadores UUIDv7 RFC 9562 monotônicos e faça a ida e volta de representações textuais canônicas ao lado de ULIDs determinísticos em Crockford Base32:

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — UUIDs RFC 9562 {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` gera, formata, analisa e ordena UUIDs de 128 bits. `Uuid` armazena duas metades de 64 bits privadamente e implementa `Clone`, `PartialEq`, `Eq`, `Ord` (lexicográfica através de seus 16 bytes em ordem de rede big-endian), `Display` (hexadecimal canônico em minúsculas `8-4-4-4-12`) e `Debug`.

- **Versão 4 (`Uuid.new_v4` / `v4`):** 122 bits de entropia CSPRNG do SO mais bits de versão (`0b0100`) e variante (`0b10`) da RFC 9562.
- **Versão 7 (`Uuid.new_v7` / `v7`):** Carimbo de tempo Unix em milissegundos de 48 bits (de `SystemTime.now()`), versão de 4 bits (`0b0111`), um **contador monotônico atômico de 12 bits no escopo do processo** (`rand_a`, conforme RFC 9562 §6.2 Método 1), variante de 2 bits (`0b10`) e 62 bits aleatórios CSPRNG (`rand_b`). IDs cunhados dentro do mesmo milissegundo preservam a ordem de cunhagem; se o relógio de parede recuar, o milissegundo armazenado permanece estável e avança o contador até que o relógio o alcance. Acima de 4.096 IDs v7 dentro de um milissegundo, o gerador relê o relógio e aguarda o próximo milissegundo em vez de consumir bits de `rand_b`.

### Referência da API UUID {#uuid-api-reference}

| Item | Assinatura | Descrição |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | Gera um UUID v4 aleatório usando `core.sys.common.random_bytes`. |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | Gera um UUID v7 ordenado por tempo e monotônico dentro do milissegundo. |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | Retorna o UUID nulo todo em zeros (`00000000-0000-0000-0000-000000000000`, RFC 9562 §5.9). |
| `Uuid.max` / `max` | `fn max() -> Uuid` | Retorna o UUID máximo todo em uns (`ffffffff-ffff-ffff-ffff-ffffffffffff`, RFC 9562 §5.10). |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | Verifica se todos os 128 bits são zero (`nil`) ou um (`max`). |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | Constrói a partir de 16 bytes big-endian. |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | Analisa hexadecimal canônico de 36 caracteres com hifens (maiúsculas ou minúsculas). Exige `-` nos deslocamentos de byte 8, 13, 18 e 23. |
| `Uuid.version` | `fn version(&self) -> Int` | Extrai o nibble de versão de 4 bits (`0..=15`; `4` para v4, `7` para v7). |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serializa para 16 bytes big-endian. |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | Formata como hexadecimal canônico em minúsculas `8-4-4-4-12` com hifens. |
| `UuidError` | `{ position: Int, message: Text }` (campos privados) | Erro de análise que implementa `Display`, `Debug`, `PartialEq` e `Eq`. |

### Exemplo de UUID {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // Ordenação lexicográfica de bytes: 0x7f... ordena antes de 0x80...
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — ULIDs em Crockford Base32 {#core-id-ulid-crockford-base32-ulids}

Um ULID empacota um carimbo de tempo Unix em milissegundos de 48 bits seguido por 80 bits de aleatoriedade CSPRNG do SO em 128 bits, renderizados como 26 caracteres Crockford Base32 em maiúsculas (`0-9`, `A-Z` excluindo `I`, `L`, `O`, `U`).

`Ulid.parse` e `parse` aceitam entrada Crockford Base32 sem distinção de maiúsculas/minúsculas e mapeiam os aliases `I`/`L` para `1` e `O` para `0`. O dígito inicial deve decodificar para `0..=7`; valores `8..=31` excedem 128 bits e retornam `UlidError.Overflow` conforme a [especificação ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings).

### Referência da API ULID {#ulid-api-reference}

| Item | Assinatura | Descrição |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | Alfabeto canônico Crockford Base32 de 32 bytes. |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | Gera um novo ULID a partir de `SystemTime.now()` e 10 bytes CSPRNG do SO. |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | Decodifica uma string Crockford Base32 de 26 caracteres. |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | Constrói a partir de um timestamp explícito de 48 bits e carga útil aleatória de 10 bytes. Entra em pânico se `timestamp_ms > 0xFFFFFFFFFFFF_u64`. |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | Construtor determinístico de teste que coloca os 8 bytes little-endian de `rand_seed` nos primeiros 8 bytes aleatórios (os 2 bytes finais são zero). |
| `from_parts` *(função livre)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | Alias de função livre para `Ulid.from_parts_seeded` (limitando entradas negativas a `0_u64`). |
| `Ulid.nil` | `fn nil() -> Ulid` | Retorna o ULID nulo todo em zeros (`00000000000000000000000000`). |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | Retorna `true` se e somente se todos os 128 bits forem zero. |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | Constrói a partir de 16 bytes big-endian (6 bytes de timestamp + 10 bytes aleatórios). |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | Serializa para 16 bytes big-endian. |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | Extrai o carimbo de tempo Unix em milissegundos de 48 bits. |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | Formata como 26 caracteres Crockford Base32 em maiúsculas (também usado por `Display`). |
| `UlidError` | `InvalidLength(Int)` ou `InvalidCharacter(Byte)` ou `Overflow` | Erro de análise que implementa `Display`, `Debug`, `PartialEq` e `Eq`. |

`Ulid` implementa `Clone`, `PartialEq`, `Eq`, `Ord` (ordem lexicográfica big-endian de 128 bits compatível com Crockford Base32), `Display` e `Debug`.

:::caution{title="Ulid.from_parts vs função livre from_parts"}
O método estático `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` recebe um array aleatório explícito de 10 bytes, ao passo que a função livre `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` encaminha para `Ulid.from_parts_seeded`.
:::

### Exemplo de ULID {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // Fixture determinística de teste por meio da função livre com semente:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — IDs compactos seguros para URL {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` gera strings aleatórias curtas usando amostragem por rejeição com máscara de bits de potência de dois sem viés sobre bytes CSPRNG do SO (`core.sys.common.random_bytes`). O alfabeto padrão seguro para URL de 21 caracteres (`A-Z`, `a-z`, `0-9`, `_`, `-`) fornece 126 bits de entropia.

### Referência da API NanoID {#nanoid-api-reference}

| Item | Assinatura | Descrição |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | Comprimento padrão (21 caracteres = 126 bits sobre 64 símbolos). |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | Alfabeto padrão seguro para URL (`A-Za-z0-9_-`). |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | Alias de referência para `NANOID_ALPHABET`. |
| `generate` | `fn generate() -> Text` | Gera um ID seguro para URL de 21 caracteres. |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | Gera um ID seguro para URL de `n` caracteres. |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | Amostra `n` escalares Unicode uniformemente de um `alphabet` UTF-8 de até 256 escalares (no máximo 1024 bytes brutos). |

**Regras de validação do alfabeto:**

- Um `alphabet` vazio ou `n <= 0` retorna `Text` vazio sem solicitar entropia.
- UTF-8 inválido, comprimentos de bytes brutos acima de `1024` ou mais de `256` escalares Unicode causam pânico antes que a entropia seja solicitada.
- Cada posição amostrada emite um escalar Unicode completo; por exemplo, `generate_with_alphabet("é".as_bytes(), 4)` retorna `"éééé"`.

### Exemplo de NanoID {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — IDs de 64 bits ordenados por tempo {#core-id-snowflake-64-bit-time-ordered-ids}

Um ID Snowflake empacota três campos sem sinal em um inteiro positivo de 64 bits usando **nenhuma entropia aleatória**:

```text
bit 63      : 0 (sempre não negativo quando lido como Int64 com sinal)
bits 62..22 : deslocamento de milissegundos de 41 bits desde epoch_ms configurado (~69,7 anos)
bits 21..12 : worker_id de 10 bits (0..=1023)
bits 11..0  : sequência de 12 bits por milissegundo (0..=4095)
```

Se o relógio do sistema recuar (`now_ms < last_ts_ms`), `next_id` retorna `SnowflakeError.ClockRegressed(delta_ms)` em vez de emitir um ID não monotônico. Se o relógio do sistema anteceder a época configurada (`now_ms < epoch_ms`), `next_id` retorna `SnowflakeError.ClockBeforeEpoch(delta_ms)`. Quando todos os 4.096 slots de sequência dentro de um milissegundo forem consumidos, `next_id` faz espera ativa (busy-spin) até o próximo pulso de milissegundo.

### Referência da API Snowflake {#snowflake-api-reference}

| Item | Assinatura / Valor | Descrição |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | Larguras de bits para os campos de ID de worker e sequência. |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | Limites superiores inclusivos para ID de worker e sequência por ms. |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | Deslocamentos de bits dentro do ID de 64 bits. |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | Época padrão do Twitter (`2010-11-04T01:42:54.657Z`). |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Constrói um gerador com época personalizada; rejeita `worker_id > 1023`. |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | Constrói usando `DEFAULT_EPOCH_MS`. |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | Emite o próximo ID de 64 bits estritamente crescente. |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | Lê o ID de worker ou a época vinculados ao gerador. |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | Decompõe um ID de 64 bits em timestamp, ID de worker e sequência. |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | Visão decodificada somente leitura (campos privados; implementa `PartialEq`, `Eq`, `Debug`). |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` ou `ClockRegressed(UInt64)` ou `ClockBeforeEpoch(UInt64)` | Tipo de erro que implementa `Display`, `Debug`, `PartialEq` e `Eq`. |

### Exemplo de Snowflake {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## Fronteira de segurança: um identificador não é um segredo {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="Fontes de entropia e vazamento de informações"}
- `uuid`, `ulid` e `nanoid` obtêm seus bytes aleatórios diretamente do CSPRNG do SO por meio de `core.sys.common.random_bytes` e **entram em pânico** se a entropia do kernel não estiver disponível, em vez de emitirem identificadores de entropia zero.
- `snowflake` extrai **zero entropia aleatória** — sua saída é completamente determinada pelo tempo de relógio de parede, ID de worker e número de sequência.
- `uuid` v7, `ulid` e `snowflake` incorporam carimbos de tempo de criação por design; qualquer pessoa que detenha um deles pode ler quando foi emitido (e, no caso de `snowflake`, inferir topologia de workers e taxa de emissão).
- Não use nenhum formato de `core.id` como chave criptográfica, MAC ou segredo de redefinição de senha. Use [`core.random.secure`](/pt-br/docs/stdlib/random) para material secreto, [`core.hash`](/pt-br/docs/stdlib/hash) para endereçamento por conteúdo e [`core.mac`](/pt-br/docs/stdlib/mac) para tags autenticadas.
:::

## Status por módulo {#per-module-status}

| Arquivo | Status | Notas |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) e [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`, `from_bytes`/`to_bytes`, `nil`/`max`, `Display`/`Debug`, ordenação e geração v4/v7 cobertos sob o interpretador. |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) e [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — o interpretador cobre geração, formatação, análise, `nil`/`from_bytes`/`to_bytes` e `Clone`/`Eq`/`Ord`/`Display`/`Debug`; a paridade AOT nativa para argumentos de array fixo permanece acompanhada. |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — cobre o alfabeto padrão seguro para URL, comprimento personalizado e validação de alfabeto UTF-8. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — suítes unitárias, de propriedade, de integração e de regressão cobrem validação de `Snowflake.new`, constantes de layout, `SnowflakeError`, identidade de análise/construção e acessores `SnowflakeParts`. |

## Veja também {#see-also}

- [`core.random`](/pt-br/docs/stdlib/random) — bytes CSPRNG do SO (`secure`) vs PRNGs reproduzíveis (`deterministic`).
- [`core.hash`](/pt-br/docs/stdlib/hash) — hashing criptográfico e rápido para endereçamento por conteúdo.
- [`core.mac`](/pt-br/docs/stdlib/mac) — códigos de autenticação de mensagens com chave.
- [`core.time`](/pt-br/docs/stdlib/time) — `SystemTime` de relógio de parede e `Instant` monotônico.
