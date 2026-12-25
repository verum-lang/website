---
sidebar_position: 13
title: "regions — cálculo de regiões de Tofte-Talpin"
description: "Tipos de dados algébricos e funções de verificação de escape para modelar regiões de Tofte-Talpin, ambientes de tempo de vida e conjuntos de regiões."
status: unverified
status_detail: "Anel 5 (domínio). core-tests/security/regions permanece não verificado no inventário de conformidade; as arenas geracionais em tempo de execução residem em core.mem.arena."
locale: "pt-br"
canonicalId: "stdlib/security/regions"
canonicalSha256: "25e8b737b05c1dbe"
slug: "/pt-br/docs/stdlib/security/regions"
---

# `core.security.regions` — cálculo de regiões {#core-security-regions-region-calculus}

**Anel 5 (`domain`) — Modelo algébrico do cálculo de regiões de Tofte-Talpin**

## O que é este módulo, na prática? {#what-is-this-module-really}

Este módulo **não** é um alocador de regiões em tempo de execução e **não** é uma
passagem automática do compilador. Ele é um **kit de ferramentas algébrico** independente de
tipos de dados comuns de Verum e funções puras que permitem *modelar*
tempos de vida de Tofte-Talpin, conjuntos de regiões, ambientes de tempo de vida e a
verificação de solidez contra escape de forma programática.

O alocador real por ponteiro de incremento (bump-pointer) em tempo de execução vive em
**[`core.mem.arena`](/pt-br/docs/stdlib/mem)** (`GenerationalArena`), e
o pool de arenas por requisição do Weft vive em
[`core.net.weft.arena_pool`](/pt-br/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` é o modelo algébrico complementar
— útil para análises, testes, DSLs e ferramentas de verificação personalizadas que
raciocinam sobre conjuntos de regiões como valores explícitos.

### Duas coisas diferentes que recebem o nome de «regiões» {#two-things-that-both-get-called-regions}

| Conceito | Onde | O que é |
|---|---|---|
| **Arena geracional em tempo de execução** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Um alocador ativo por ponteiro de incremento com invalidação em massa O(1) via incremento de geração. Usado em tempo de execução. |
| **Modelo de cálculo de regiões** | `core.security.regions` (este módulo) | Álgebra de Tofte-Talpin como tipos de dados comuns em tempo de execução: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` e `check_no_escape`. |

Se você está escrevendo código de aplicação comum e quer um
escopo alocado em arena, use os alocadores em tempo de execução em
[`core.mem.arena`](/pt-br/docs/stdlib/mem) ou
[`arena_pool` do Weft](/pt-br/docs/stdlib/net/weft/overview).

Se você está construindo um analisador estático, uma DSL ou uma suíte de testes que modela
valores tipados por região e verifica condições de escape explicitamente, este
módulo fornece essas estruturas de dados.

## Cálculo de Tofte-Talpin — revisão de 30 segundos {#tofte-talpin-calculus-30-second-refresher}

Em um cálculo de regiões, cada alocação é marcada com um nome de *região*
e referências nunca podem viver além da região que detém seu destino.
Originalmente introduzido por Tofte & Talpin (1997) para ML, o cálculo
clássico gira em torno de três conceitos:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // region ρ is deallocated here
```

1. **Tempos de vida** — nomes simbólicos para regiões (`ρ`, `σ`, …).
2. **Conjuntos de regiões** — as regiões das quais um tipo depende.
3. **Verificação de escape** — um valor retornado cujo tipo depende da região `ρ`
   só é válido quando o ambiente do chamador inclui `ρ`.

`core.security.regions` representa cada um desses conceitos como tipos
comuns de Verum. Verum em si **não** expõe sintaxe `letregion` nem uma
passagem de região `@lifetime` imposta pelo compilador; chamadas a `check_no_escape`
são chamadas explícitas de biblioteca feitas pelo seu código de análise.

---

## API {#api}

Todos os quatro tipos registro (`Lifetime`, `LifetimeSet`, `LifetimeEnv` e
`LifetimeType`) mantêm seus campos privados a `core.security.regions`.
Código externo os constrói e manipula exclusivamente por meio das
funções exportadas abaixo, e inspeciona resultados de escape por correspondência de
padrões em `EscapeVerdict`.

### Tempos de vida e conjuntos de regiões {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Uma região abstrata — um tempo de vida nomeado (o campo `name` é privado).
public type Lifetime is { name: Text };

/// Constrói um tempo de vida a partir de seu nome.
public fn region(name: Text) -> Lifetime;

/// Um conjunto de regiões apoiado por um List<Lifetime> (o campo `regions` é privado).
/// União e inserção em ambiente preservam a ordem de inserção e deduplicam por nome.
public type LifetimeSet is { regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Ambientes de tempo de vida — «quais regiões estão no escopo agora» {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Insere uma nova região no escopo — modela a entrada em um escopo de região.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Valores tipados com tempo de vida {#lifetime-typed-values}

```verum
/// Um tipo pareado com o conjunto de regiões de que depende.
/// `payload` é uma representação imprimível ("List<Int>", "Tree"),
/// mantida como Text para que o modelo permaneça agnóstico ao sistema de tipos analisado.
public type LifetimeType is {
    payload: Text,
    regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Verificação de escape — a barreira de solidez {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { region: Lifetime, returned_type: Text };

/// Retorna Ok sse toda região de que o tipo depende estiver no
/// ambiente do chamador. Escape relata a região infratora e
/// o tipo que a carregaria para fora do escopo.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

## Exemplo rápido — modelando uma verificação de escape {#quick-example-modelling-an-escape-check}

```verum
mount core.security.regions.{
    region, region_set, region_env, region_type,
    check_no_escape, EscapeVerdict,
};

fn main() {
    // O ambiente do chamador contém as regiões ρ e σ.
    let env = region_env([
        region("ρ"),
        region("σ"),
    ]);

    // O valor sendo retornado depende da região τ — que NÃO está
    // no ambiente do chamador.
    let returned = region_type(
        "List<Int>",
        region_set([region("τ")]),
    );

    match check_no_escape(returned, env) {
        EscapeVerdict.Ok =>
            print("safe: no escape"),
        EscapeVerdict.Escape { region: _, returned_type: t } =>
            print(f"ERROR: {t} would carry an out-of-scope region"),
    }
}
// → ERROR: List<Int> would carry an out-of-scope region
```

Combine `region_env_push` com `region_set_union` para modelar a entrada
e saída de escopos aninhados, ou compute o conjunto de regiões de um tipo produto
como a união dos conjuntos de regiões de seus componentes.

---

## Quando usar isso diretamente? {#when-do-i-use-this-directly}

Código de aplicação raramente chama `core.security.regions` diretamente.
Usos diretos legítimos incluem:

- **Escrever uma ferramenta de análise ou verificação** que modela escapes
  de região — compute valores `LifetimeType` e consulte `check_no_escape`.
- **Implementar uma DSL** que rastreia escopos abstratos de região em espaço
  de usuário.
- **Trabalho educacional ou de métodos formais** — experimentar com
  predicados de escape de Tofte-Talpin em Verum.

Para alocação com escopo apoiada em arena no dia a dia, use
[`core.mem.arena`](/pt-br/docs/stdlib/mem) (`GenerationalArena`) ou
[`core.net.weft.arena_pool`](/pt-br/docs/stdlib/net/weft/overview)
(`ArenaPool`).

---

## Relação com CBGR e arenas de memória {#relationship-to-cbgr-and-memory-arenas}

As disciplinas vivas de segurança de memória de Verum são os três níveis de referência do CBGR
(referências geracionais baseadas em capacidades) mais arenas geracionais em tempo de execução — separados deste módulo algébrico:

| Mecanismo | Custo por desreferência | Garantia |
|---|---|---|
| [CBGR](/pt-br/docs/language/cbgr) padrão (`&T`) | < 15 ns de orçamento de projeto (tipicamente 1–2 ns) | Segurança em tempo de execução por geração+época em tempos de vida arbitrários |
| `&checked T` promovida | 0 ns | Não-escape em tempo de compilação provado por análise de escape |
| `&unsafe T` bruta | 0 ns | Segurança jurada pelo chamador; válvula de escape explícita |
| `core.mem.arena.GenerationalArena` | Reinício em massa O(1) | Arena por ponteiro de incremento verificada por geração em tempo de execução |
| `core.security.regions` (este módulo) | Chamada explícita | Modelo de dados de Tofte-Talpin em nível de biblioteca; não imposto implicitamente pelo compilador |

Tokens de tempo de vida como `'a` são aceitos pelo parser em assinaturas de função para
legibilidade ou migração, mas são descartados pelo compilador e não
acionam verificação de regiões. Não confie na sintaxe de tempo de vida nem nos
tipos de `core.security.regions` para evitar referências pendentes por conta
própria — confie em `&T`, `&checked T` e arenas geracionais.

---

## Perspectiva de segurança — por que regiões ficam em `core.security` {#security-angle-why-regions-live-in-core-security}

Arenas com escopo e raciocínio sobre escape abordam uma classe recorrente de
vazamentos por reutilização de memória:

1. **Limpeza local ao escopo.** Reiniciar uma `GenerationalArena` por
   requisição avança sua geração de modo que handles obsoletos falhem
   nas verificações de geração em vez de lerem a memória de outra requisição.
2. **Modelagem explícita de escape.** Ferramentas construídas sobre `core.security.regions`
   podem verificar se um valor marcado com regiões de escopo de requisição
   cruzaria para um ambiente de vida mais longa antes de admitir o fluxo.
3. **Separação clara de responsabilidades.** Arenas em tempo de execução realizam alocação
   e invalidação; `core.security.regions` fornece o predicado abstrato
   de escape ao lado de [`core.security.labels`](/pt-br/docs/stdlib/security/labels).

---

## Estrutura de arquivos {#file-layout}

| Arquivo | Papel |
|---|---|
| `core/security/regions.vr` | Modelo algébrico de Tofte-Talpin (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Módulos relacionados {#related-modules}

- [`core.mem.arena`](/pt-br/docs/stdlib/mem) — o alocador por ponteiro de incremento
  em tempo de execução (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/pt-br/docs/stdlib/net/weft/overview) — pool de arenas
  por requisição sobre `GenerationalArena`.
- [`labels`](/pt-br/docs/stdlib/security/labels) — rótulos de classificação em
  tempo de execução e comparações explícitas de fluxo, separados das regiões de memória.
- [`language/cbgr`](/pt-br/docs/language/cbgr) — o modelo de segurança de
  referências em três níveis.

## Referências {#references}

- Tofte & Talpin, "Region-based memory management" (1997) — o artigo
  original.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, "Region-based
  memory management in Cyclone" (2002) — o sistema de regiões do Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, "A retrospective on
  region-based memory management" (2004).
