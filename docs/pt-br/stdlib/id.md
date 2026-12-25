---
sidebar_position: 10
title: "id — identificadores únicos"
description: "UUID, ULID, NanoID e Snowflake. Não são primitivas da linguagem — eles leem um relógio e extraem entropia."
status: partial
locale: "pt-br"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/pt-br/docs/stdlib/id"
---

# `core.id` — identificadores únicos {#core-id-unique-identifiers}

Geradores para identificadores que não podem colidir.

Eles ficavam em `core/base/` até que a lei de anéis da stdlib mediu a
consequência: `base` é o anel 0, o próprio vocabulário da linguagem, e esses
módulos montam `core.time.system_time` (anel 2). `core.base.snowflake`
estava afirmando que um ID Snowflake é uma primitiva da LINGUAGEM,
ao lado de `Maybe` e `Result`. Não é — é um timestamp, um id de máquina
e um número de sequência.

| módulo | formato |
|---|---|
| `core.id.uuid` | UUIDs RFC 9562 |
| `core.id.ulid` | ordenável lexicograficamente, prefixado por timestamp (Crockford base32) |
| `core.id.nanoid` | curto, seguro para URL, apenas entropia — 21 caracteres, 126 bits |
| `core.id.snowflake` | 64 bits: timestamp + máquina + sequência |

## Alfabetos NanoID {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` aceita uma fatia de bytes UTF-8 com até 256 símbolos. Cada símbolo amostrado é um escalar Unicode inteiro. Com o alfabeto `é` e um comprimento solicitado de quatro, o resultado é `éééé`. Um alfabeto malformado ou grande demais causa panic antes que o gerador solicite entropia. Um alfabeto vazio ou um comprimento solicitado não positivo retorna texto vazio.

## Formato textual ULID {#ulid-text-format}

`Ulid.parse` e `parse` leem os mesmos 26 dígitos Crockford Base32. Ambos aceitam entrada em minúsculas e os aliases I e L para 1 e O para 0. O primeiro dígito deve decodificar para 0 até 7. Um valor maior retorna `UlidError.Overflow`. O formatador emite dígitos em maiúsculas com o timestamp seguido por todos os dez bytes de entropia em ordem de rede. [Especificação ULID](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## Ordenação de UUID {#uuid-ordering}

`Uuid` implementa `Clone`, `Eq` e `Ord`. A comparação examina os 16 bytes em ordem de rede lexicograficamente. Por exemplo, `7fffffff-ffff-ffff-ffff-ffffffffffff` ordena antes de `80000000-0000-0000-0000-000000000000`. A mesma ordem se aplica quando UUIDs identificam fontes em um conjunto GTID do MySQL.

## Decodificação Snowflake {#snowflake-decoding}

`parse(id, epoch_ms)` decodifica um identificador Snowflake de 64 bits em um valor `SnowflakeParts` cujos campos são privados. Os chamadores inspecionam os componentes decodificados por meio dos acessadores públicos somente leitura `parts.timestamp_ms()`, `parts.worker_id()` e `parts.sequence()`; leituras ou mutações diretas de campo falham na verificação de visibilidade (`E202`). `SnowflakeParts` implementa `PartialEq`, `Eq` e `Debug`.

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## Um identificador não é um segredo {#an-identifier-is-not-a-secret}

Todos os quatro extraem de [`core.random.secure`](/pt-br/docs/stdlib/random), portanto a
entropia é sólida. Isso é uma propriedade do GERADOR, não do
formato: `ulid` e `snowflake` embutem um timestamp por design e revelam
seu tempo de criação para qualquer pessoa que possua um. Se você precisa de um valor que um
observador não possa correlacionar, `nanoid` não carrega estrutura — ou extraia os
bytes você mesmo.

Nenhum desses é um hash. Para endereçamento por conteúdo, veja
[`core.hash.crypto`](/pt-br/docs/stdlib/hash); para uma tag com chave, veja
[`core.mac`](/pt-br/docs/stdlib/mac).

## Status por módulo {#per-module-status}

| arquivo | status | detalhe |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` e `Uuid.from_bytes` são estáveis. |
| `ulid.vr` | **partial** | `Ulid.new()`, `Ulid.now()` e `generate()` leem o relógio do sistema e dez bytes de entropia do sistema operacional. Falha de entropia interrompe a geração. O interpretador suporta geração, formatação, parsing e construção explícita a partir de partes. A compilação nativa do argumento de array fixo em `Ulid.from_parts` requer suporte para o armazenamento desse argumento. [Testes de conformidade ULID](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [Testes de NanoID](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) cobrem o alfabeto seguro para URL e o comprimento padrão. O gerador personalizado verifica seu alfabeto UTF-8 e amostra um caractere por posição de saída. |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — suítes de unidade, propriedade, integração e regressão passam tanto sob o interpretador quanto sob AOT nativo. O comportamento coberto inclui validação de `Snowflake.new`, as constantes de layout, as variantes de `SnowflakeError` e sua igualdade, a identidade parse-depois-construção, e os acessadores somente leitura e igualdade de `SnowflakeParts`. |
