---
sidebar_position: 14
title: "capabilities — controle de permissões e limites"
description: "Controle de permissões em tempo de execução via core.security.permission, restrições de capacidade em nível de valor, limites das anotações de classificação do compilador e separação em relação a rótulos em tempo de execução."
status: partial
status_detail: "Anel 5 (domínio). core-tests/security/permission passa sob o interpretador; restrições de capacidade em nível de valor e anotações de classificação do compilador operam como mecanismos distintos, e a paridade com AOT nativo é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/security/capabilities"
canonicalSha256: "e7e7ba01fe532c4d"
slug: "/pt-br/docs/stdlib/security/capabilities"
---

# Capacidades, controle de permissões e limites de classificação {#capabilities-permission-gating-and-classification-boundaries}

**Anel 5 (`domain`) — Controle em tempo de execução de `core.security.permission` e limites de capacidade em nível de linguagem**

O Verum separa quatro mecanismos que frequentemente são confundidos em
revisões de segurança. Saber qual mecanismo impõe o quê evita confiança
indevida em anotações não suportadas:

| Mecanismo | Módulo / Sintaxe | O que realmente faz |
|---|---|---|
| **Roteador de permissões em tempo de execução** | `core.security.permission` | Roteia verificações explícitas de permissão em tempo de execução `(PermissionScope, target_id)` pelo `PermissionRouter` do hospedeiro/interpretador com decisões em cache e contadores de telemetria |
| **Restrições de capacidade em nível de valor** | `T with [Read, Write]` | Atenua operações permitidas sobre um valor no nível de tipos (nunca concede nova autoridade) |
| **Rótulos de classificação em tempo de execução** | `core.security.labels` | Transporta valores `Label` em tempo de execução e comparações explícitas `flows_to` / `join` |
| **Anotações de classificação do compilador** | `@classification`, `@declassify` | Verificações estáticas de declaração e fronteira de contexto sob `mls_level` elevado; separadas dos rótulos em tempo de execução |

:::warning{title="Sem módulo core.security.capabilities nem contrato @cap(...)"}
`core.security.capabilities` **não** é um módulo da biblioteca padrão, e
`@cap(...)` **não** é um atributo de autorização integrado. Um atributo não
reconhecido pode compilar com um aviso sem impor nenhuma política. Consulte o
[registro de atributos](/pt-br/docs/reference/attribute-registry) para atributos
reconhecidos e use `core.security.permission` para verificações de permissão em
tempo de execução.
:::

---

## `core.security.permission` — roteador de permissões em tempo de execução {#core-security-permission-runtime-permission-router}

`core.security.permission` expõe a ponte da biblioteca padrão para o
`PermissionRouter` em tempo de execução. Operações de sistema protegidas —
syscalls brutas, acessos ao sistema de arquivos, binds/connects de rede,
controle de processos, operações brutas de memória, chamadas criptográficas ao
RNG/HSM do hospedeiro e relógios privilegiados — roteiam pares
`(scope, target_id)` por esse roteador antes da execução. Uma decisão `Deny`
interrompe a operação com um erro estruturado `PermissionDenied`.

### Início rápido — protegendo operações de sistema de arquivos e rede {#quick-start-gating-filesystem-and-network-operations}

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, permission_stats,
};

fn main() {
    let target = stable_path_id(&"/etc/verum.toml");
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => {}
        Result.Err(_) => {}
    }
    let _stats = permission_stats();
}
```

Envolvendo uma operação concreta em um auxiliar que retorna `Result`:

```verum
mount core.security.permission.{
    PermissionScope, PermissionDenied,
    check_permission, stable_path_id, stable_address_id,
};

fn guard_config_read(path: &Text) -> Result<(), Text> {
    let target = stable_path_id(path);
    match check_permission(PermissionScope.FileSystem, target) {
        Result.Ok(()) => Result.Ok(()),
        Result.Err(denied) => Result.Err(denied.message()),
    }
}

fn guard_outbound_tcp(host: &Text, port: UInt16) -> Result<(), PermissionDenied> {
    let target = stable_address_id(host, port);
    check_permission(PermissionScope.Network, target)
}
```

### `PermissionScope` {#permissionscope}

Escopos particionam namespaces de identificadores de alvo para que uma decisão
em um namespace não possa criar alias nem envenenar outro (por exemplo,
`(PermissionScope.Syscall, 99)` e `(PermissionScope.FileSystem, 99)` ocupam
chaves de cache distintas).

```verum
mount core.security.permission.{PermissionScope};

public type PermissionScope is
    | Syscall
    | FileSystem
    | Network
    | Process
    | Memory
    | Cryptography
    | Time;
```

| Variante | Rótulo wire | Convenção típica de `target_id` |
|---|---|---|
| `PermissionScope.Syscall` | `0_u32` | Número de syscall da plataforma |
| `PermissionScope.FileSystem` | `1_u32` | Hash estável do caminho resolvido (`stable_path_id`) |
| `PermissionScope.Network` | `2_u32` | Hash estável de `"host:port"` (`stable_address_id`) |
| `PermissionScope.Process` | `3_u32` | Tipo de operação de processo / sinal |
| `PermissionScope.Memory` | `4_u32` | Tipo de região de memória bruta ou classe de tamanho |
| `PermissionScope.Cryptography` | `5_u32` | Algoritmo criptográfico ou marcador de RNG do hospedeiro / HSM |
| `PermissionScope.Time` | `6_u32` | Identificador de relógio privilegiado (ex.: `clock_settime`) |

Métodos em `PermissionScope`:

- `name(self) -> Text` — retorna o nome estável da variante (`"Syscall"`, `"FileSystem"`, …).
- `to_wire_tag(self) -> UInt32` — mapeia o escopo para seu rótulo wire `0..=6`.
- `from_wire_tag(tag: UInt32) -> Maybe<PermissionScope>` — mapeamento inverso; retorna `Maybe.None` para rótulos não reconhecidos.

### `PermissionDecision` e `PermissionDenied` {#permissiondecision-and-permissiondenied}

```verum
mount core.security.permission.{PermissionDecision, PermissionDenied, PermissionScope};

public type PermissionDecision is
    | Allow
    | Deny;

public type PermissionDenied is {
    scope: PermissionScope,
    target_id: UInt64,
    policy: Maybe<Text>,
};
```

`PermissionDenied` mantém seus campos `scope`, `target_id` e `policy` privados; chamadores formatam recusas via `.message(self) -> Text`.

| Tipo | Método | Assinatura | Comportamento |
|---|---|---|---|
| `PermissionDecision` | `is_allow` | `fn(self) -> Bool` | `true` para `Allow`, `false` para `Deny` |
| `PermissionDecision` | `is_deny` | `fn(self) -> Bool` | `true` para `Deny`, `false` para `Allow` |
| `PermissionDenied` | `new` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDenied` | Constrói uma recusa com `policy: Maybe.None` |
| `PermissionDenied` | `with_policy` | `fn(scope: PermissionScope, target_id: UInt64, policy: Text) -> PermissionDenied` | Constrói uma recusa atribuindo uma regra de política nomeada |
| `PermissionDenied` | `message` | `fn(self) -> Text` | Formata `"permission denied: <Scope>(<target_id>)"` mais atribuição de regra quando presente |

### Verificações de roteamento e auxiliares de ID de alvo {#routing-checks-and-target-id-helpers}

| Função | Assinatura | Propósito |
|---|---|---|
| `check_permission` | `fn(scope: PermissionScope, target_id: UInt64) -> Result<(), PermissionDenied>` | Portão de permissão idiomático compatível com `?` |
| `permission_decision` | `fn(scope: PermissionScope, target_id: UInt64) -> PermissionDecision` | Resultado tipado `Allow` / `Deny` sem construir `PermissionDenied` |
| `is_permitted` | `fn(scope: PermissionScope, target_id: UInt64) -> Bool` | Verificação booleana rápida quando nenhum contexto de erro é necessário |
| `permission_check_wire` | `fn(scope_tag: UInt32, target_id: UInt64) -> UInt32` | `@intrinsic("permission_check_wire")` de baixo nível retornando `0_u32` (Allow) ou `1_u32` (Deny) |
| `stable_path_id` | `fn(path: &Text) -> UInt64` | Hash FNV-1a de 64 bits não criptográfico determinístico de uma string de caminho |
| `stable_address_id` | `fn(host: &Text, port: UInt16) -> UInt64` | Hash FNV-1a de 64 bits sem alocação de `"host:port"` |

### Observabilidade do roteador — `PermissionStats` {#router-observability-permissionstats}

`PermissionStats` lê cinco contadores em tempo de execução do roteador sem
alocar, permitindo que testes e auditorias de produção verifiquem o
comportamento de cache e confirmem se uma política do hospedeiro foi exercitada.

```verum
mount core.security.permission.{
    PermissionStats, PermissionScope,
    permission_stats, permission_clear_stats,
    permission_decision, is_permitted, stable_path_id,
};

public type PermissionStats is {
    total: UInt64,
    last_entry_hits: UInt64,
    map_hits: UInt64,
    policy_invocations: UInt64,
    denials: UInt64,
};

fn audit_permission_checks(path: &Text) -> Bool {
    permission_clear_stats();
    let target = stable_path_id(path);
    let _decision = permission_decision(PermissionScope.FileSystem, target);
    let _allowed = is_permitted(PermissionScope.FileSystem, target);

    let stats: PermissionStats = permission_stats();
    let _hits: UInt64 = stats.cache_hits();
    let _rate_bps: UInt64 = stats.cache_hit_rate_bps(); // 0..=10000 pontos-base
    stats.observed_active_policy()
}
```

`PermissionStats` mantém seus cinco campos contadores privados; chamadores externos os inspecionam por meio de `cache_hits()`, `cache_hit_rate_bps()`, `observed_active_policy()` ou `permission_stats_read_wire(0..=4)` bruto:

| Item | Assinatura | Notas |
|---|---|---|
| `permission_stats` | `fn() -> PermissionStats` | Captura um instantâneo dos cinco contadores do roteador (`total`, `last_entry_hits`, `map_hits`, `policy_invocations`, `denials`) em um `PermissionStats` opaco |
| `permission_clear_stats` | `fn()` | Reinicia todos os cinco contadores para zero preservando o cache de decisões `(scope, target_id)` |
| `PermissionStats.cache_hits` | `fn(self) -> UInt64` | Retorna `last_entry_hits + map_hits` |
| `PermissionStats.cache_hit_rate_bps` | `fn(self) -> UInt64` | Taxa de acerto de cache em pontos-base (`0..=10000`; retorna `0` quando `total == 0`) |
| `PermissionStats.observed_active_policy` | `fn(self) -> Bool` | `true` quando `policy_invocations > 0` ou `denials > 0` |
| `permission_stats_read_wire` / `permission_stats_clear_wire` | `fn(selector: UInt32) -> UInt64` / `fn()` | Seletor de contador `@intrinsic` de baixo nível (`0..=4`; fora do intervalo retorna `0`) e reinicialização |

### Semântica e armadilhas {#semantics-and-pitfalls}

- **O roteador padrão permite tudo.** A menos que o incorporador ou runtime do
  hospedeiro instale uma política explícita, `check_permission` retorna
  `Result.Ok(())`. Não presuma que `check_permission` nega operações sem
  configurar uma política de hospedeiro.
- **Cache em caminho quente.** Verificações repetidas para o mesmo
  `(scope, target_id)` acertam o cache rápido de uma entrada ou o mapa de
  suporte. Chamar `permission_clear_stats()` reinicia apenas os contadores;
  decisões em cache permanecem ativas.
- **Hashes de alvo não criptográficos.** `stable_path_id` e `stable_address_id`
  usam FNV-1a de 64 bits para chaves de cache determinísticas rápidas. Normalize
  caminhos (resolvendo `.`, `..` e links simbólicos) antes de calcular o hash
  para que caminhos equivalentes mapeiem para o mesmo `target_id`.

---

## Restrições de capacidade em valores {#capability-restrictions-on-values}

A linguagem fornece uma forma separada de tipo com restrição de capacidade,
`T with [Read, Write]`, que descreve restrições sobre um valor existente em
vez de conceder autoridade a uma função. Veja
[atenuação de capacidades](/pt-br/docs/architecture/overview#9-a-capability-may-be-given-away-never-acquired)
e [tipos com restrição de capacidade](/pt-br/docs/language/types#capability-restricted-types).

Restrições de capacidade em nível de valor não autenticam usuários nem derivam
permissões de rótulos de segurança em tempo de execução. O código de aplicação
deve validar credenciais e impor políticas de autorização explicitamente antes
de executar operações privilegiadas.

## Rótulos em tempo de execução e desclassificação {#runtime-labels-and-declassification}

[`core.security.labels`](/pt-br/docs/stdlib/security/labels) fornece rótulos
de classificação em tempo de execução. Um `Labeled<T>` mantém um campo `Label`
em tempo de execução em vez de um parâmetro de rótulo no nível de tipos, e não
exporta extrator `declassify` nem hook automático de auditoria. Seu callback
`combine` recebe valores brutos e não é impedido de registrá-los em log nem de
exportá-los; revise diretamente os efeitos colaterais do callback.

## Anotações de classificação do compilador {#compiler-classification-annotations}

O tratamento pelo compilador de `@classification` e `@declassify` é separado
tanto de `core.security.permission` quanto dos rótulos `Labeled<T>` em tempo
de execução. No analisador de fluxo descendente de classificação, `@declassify`
em uma função faz o corpo dessa função ser ignorado; ele não desempacota um
`Labeled<T>`, não exige verificação de permissão em tempo de execução e não
prova que liberar dados seja seguro.

O pipeline comum de compilação impõe verificações de declaração e de fronteira
de contexto sob um `mls_level` elevado. O analisador de classificação de
chamadas não está integrado a esse pipeline, e seu arquivo auxiliar de
classificação não oferece rastreamento léxico nem de assinaturas importadas.
Passar nas verificações de declaração portanto não estabelece não interferência
nem evita toda divulgação interprocedural.

O leitor e o analisador de anotações residem em
[`verum_types::infer`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/mod.rs)
e
[`infer/env.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/infer/env.rs).
Trate o roteamento de permissões em tempo de execução (`core.security.permission`),
tipos de capacidade em nível de valor, comparações de `Label` em tempo de
execução e anotações de classificação do compilador como mecanismos separados
durante a revisão de segurança.

## Veja também {#see-also}

- [`core.security.labels`](/pt-br/docs/stdlib/security/labels) — rótulos de classificação em tempo de execução, `flows_to` e `join`
- [`core.security.regions`](/pt-br/docs/stdlib/security/regions) — modelo de cálculo de regiões de Tofte-Talpin
- [Guia de segurança](/pt-br/docs/guides/security) — práticas de segurança de aplicações
- [Tipos com restrição de capacidade](/pt-br/docs/language/types#capability-restricted-types) — sintaxe de tipo `T with [...]` em nível de valor
- [Registro de atributos](/pt-br/docs/reference/attribute-registry) — atributos reconhecidos pelo compilador
