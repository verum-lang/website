---
sidebar_position: 6
title: Verum.toml
description: "Documentação do Verum: Verum.toml."
locale: "pt-br"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/pt-br/docs/reference/verum-toml"
---

# `Verum.toml` — Referência do Manifesto {#verum-toml-manifest-reference}

O manifesto canônico de projeto é `Verum.toml`. A CLI também lê a grafia
legada `verum.toml`, dando preferência ao arquivo canônico quando ambos existem.
A geração inicial de projetos ainda grava a grafia em minúsculas. Mantenha um
único manifesto por projeto.

Esta página descreve o esquema da CLI do host. A
[API `core.cog.manifest`](/pt-br/docs/stdlib/cog#manifest) no lado do Verum possui um
esquema separado e não é o analisador usado pela CLI do host.

## Início rápido {#quick-start}

Modele as configurações dos perfis dev e release em código Verum junto ao
manifesto `Verum.toml` do seu projeto:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Exemplo mínimo {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — identidade do pacote {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # obrigatório
version     = "0.1.0"                # obrigatório
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

A seção `[cog]` destina-se apenas a metadados. `edition`, `profile`,
`rust-min`, `readme`, `documentation` e `verification` **não** são
campos reconhecidos — os conceitos correspondentes residem nas seções
abaixo.

## `[language]` — perfil da linguagem {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Perfil | Unsafe | Tipos dependentes | Público-alvo |
|--------|--------|-------------------|--------------|
| `application` (padrão) | ✗ | opcional (`opt-in`) | ~80 % dos usuários — sem `unsafe`, refinamentos + verificações em tempo de execução |
| `systems`              | ✓ | ✓ | alocadores, drivers, código de sistema operacional |
| `research`             | ✗ | ✓ + verificação obrigatória | código com foco intensivo em provas (provas formais, sem `unsafe`) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Observe a grafia com **sublinhado** (`_`): `dev_dependencies`, e não
`dev-dependencies`.

Campos detalhados de dependência: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional` e `default-features` (apelido `default_features`).
Campos desconhecidos são rejeitados, incluindo `ipfs`, `registry`, `package` e
`workspace`.

Para publicação de código-fonte, cada entrada em `[dependencies]` precisa de um
requisito de versão válido e explícito. Entradas detalhadas preservam a lista de
recursos (`features`) e ambas as opções booleanas. Campos de origem (`path`, `git`,
`branch`, `tag`, `rev`) são recusados mesmo quando uma versão está presente; a
publicação não os reescreve. Um `"*"` explícito é aceito, enquanto uma versão
ausente gera erro. Consulte
[Pacotes Cog](/pt-br/docs/tooling/cog-packages#dependencies).

### Requisitos de versão {#version-requirements}

A publicação aceita requisitos de versão compatíveis com o Cargo.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — exatamente 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — intervalo explícito.
- `0` e `^0` aceitam versões `0.x` estáveis. `^0.0` aceita versões `0.0.x` estáveis.

Especifique um único curinga (`*`, `x` ou `X`) ou até 32 comparações separadas
por vírgulas. Todas as comparações devem ser satisfeitas. Espaços ASCII são
permitidos ao redor de operadores e vírgulas. Strings vazias, `||` e `>=1.4 <2.0`
são inválidos. Consulte
[correspondência de pré-lançamento](/pt-br/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

A CLI aceita `verum build --features gpu` e `--all-features`. A publicação
preserva declarações de recursos e opções de dependência. A ativação pelo
consumidor de dependências opcionais, recursos padrão e unificação transitiva
de recursos ainda não está totalmente integrada; declarar esses campos não
garante que todas as arestas de dependência serão selecionadas corretamente.

## `[build]` — configurações básicas de compilação {#build-basic-build-settings}

```toml
[build]
# Configurações ativas
windows_subsystem = "console"        # console | gui (apenas Windows PE; --windows-subsystem na CLI tem precedência)
strict_codegen    = false            # promove omissões permissivas da classe de bugs a erros fatais (--strict-codegen tem precedência)

# Configurações futuras (analisadas e validadas, ainda não conectadas ao pipeline de compilação)
target            = "native"         # controle ativo: [llvm].target_triple ou CLI --target
opt_level         = 2                # controle ativo: [profile.<dev|release>].opt_level
incremental       = true             # futuro
lto               = false            # controle ativo: [linker].lto ou CLI --lto
codegen_units     = 16               # futuro
panic             = "unwind"         # futuro (unwind | abort)
```

:::note{title="Campos ativos vs. futuros em [build]"}
Apenas `windows_subsystem` e `strict_codegen` em `[build]` estão conectados ao
pipeline de compilação. Os demais campos (`target`, `opt_level`, `incremental`,
`lto`, `codegen_units` e `panic`) são analisados e validados pelo carregador de
manifesto, que emite um diagnóstico de depuração quando são definidos com
valores diferentes do padrão, mas ainda não afetam a geração de código. Use
`[llvm].target_triple` / `--target`, `[profile.<dev|release>].opt_level` e `[linker].lto` / `--lto` para controle ativo.
:::

`windows_subsystem` controla se executáveis Windows PE alocam uma janela de
console na inicialização (`/SUBSYSTEM:CONSOLE` vs `/SUBSYSTEM:WINDOWS`) e é
ignorado em alvos que não são Windows. A precedência é `--windows-subsystem`,
depois `[build].windows_subsystem`, depois um atributo `@gui` / `@console` em
nível de código-fonte em `fn main`, e por fim `console`.

`strict_codegen = true` promove omissões permissivas da classe de bugs durante
o rebaixamento para VBC a erros fatais de compilação, mantendo toleradas as
omissões irredutíveis. A precedência é `VERUM_STRICT_CODEGEN=1`, depois
`--strict-codegen`, depois `[build].strict_codegen` e por fim `false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Sobrescritas por perfil. Existem quatro subtabelas — `[profile.dev]`,
`[profile.release]`, `[profile.test]` e `[profile.bench]` — cada uma contendo as
mesmas dez chaves opcionais:

```toml
[profile.release]
tier             = "1"               # "0" interpreter | "1" aot (apelidos aceitos)
verification     = "certified"       # veja a tabela "níveis de verificação" abaixo
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # omita para usar a escolha do compilador
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` aceita as strings `"0"`, `"interpreter"`, `"interp"` para o modo
interpretador e `"1"`, `"aot"`, `"release"`, `"native"` para AOT.
`cbgr_checks` usa kebab-case, correspondendo ao
[modelo de referências em três níveis](/pt-br/docs/language/cbgr):
`optimized` permite que a análise de escape elimine verificações que possa
provar seguras, `proven` verifica apenas o que não pôde ser provado e
`audit-points` restringe as verificações aos pontos de fronteira. Cada chave e
cada subtabela é opcional; a ausência de `[profile.release]` recorre aos padrões
de lançamento (`release`) do compilador.

### Níveis de verificação — escada de treze estratégias {#verification-levels-fourteen-strategy-ladder}

O campo `verification` de cada subtabela `[profile.*]` aceita uma dentre
quatorze strings em minúsculas: as treze estratégias de verificação admitidas
pela gramática mais a sentinela `none`, exclusiva de ferramentas. As estratégias
são ordenadas em uma escada estritamente monótona de ordinais ν, de modo que
promoções são sempre verificadas em uma única direção (permissivo → estrito).

Como `VerificationLevel` é desserializado com nomes de variantes em minúsculas
(sem sublinhados), `[profile.*].verification` grafa as três estratégias de
múltiplas palavras sem sublinhados (`complexitytyped`, `coherentstatic`,
`coherentruntime`), ao passo que atributos `@verify(...)` no código-fonte usam
as grafias com sublinhado da gramática (`complexity_typed`, `coherent_static`,
`coherent_runtime`). `[verify].default_strategy` valida contra as nove
estratégias de solucionador/verificação (`runtime`, `static`, `formal`, `proof`,
`fast`, `thorough`, `reliable`, `certified`, `synthesize`) e rejeita
`complexity_typed`, `coherent_static`, `coherent_runtime` e `coherent`.

| `[profile.*].verification` | Grafia em `@verify(...)` | Ordinal ν | Estratégia | Quando escolher |
|----------------------------|--------------------------|:---------:|------------|-----------------|
| `none` | *(exclusivo de ferramentas)* | — | Sem verificação (sentinela exclusiva de ferramentas — não corresponde a um atributo `@verify(...)`) | Nunca selecionada automaticamente; apenas por sobrescrita explícita. |
| `runtime` | `runtime` | 0 | Asserções em tempo de execução; sem prova formal | Padrão para o perfil `application`. |
| `static` | `static` | 1 | Fluxo de dados + CBGR | Refinamentos trivialmente decidíveis sem SMT. |
| `fast` | `fast` | 2 | Roteador de capacidades com tempo limite reduzido (≤ 100 ms / meta) | Tolerante a UNKNOWN; desenvolvimento iterativo. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Verificação por aritmética limitada (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); tempo polinomial; CI ≤ 30 s | Protocolos criptográficos, tempo real, sistemas embarcados. |
| `formal` | `formal` | ω | Verificação SMT completa (estratégia padrão) | Padrão de `dev` para o perfil `research`. |
| `proof` | `proof` | ω + 1 | Bloco de táticas do usuário + reverificação pelo núcleo (domina SMT; admite indução) | Teoremas / lemas fundacionais. |
| `thorough` | `thorough` | ω · 2 | Corrida de portfólio com tempo limite estendido; `decreases` / `invariant` / `frame` obrigatórios | Captura especificações ausentes. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + concordância entre solucionadores: dois adaptadores devem retornar UNSAT | UNKNOWN em caso de divergência. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + materialização de certificado + exportação multiformato | Padrão de `release` para o perfil `research`; exigido para exportação `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Coerência operacional fraca — α-cert + afirmação ε simbólica; polinomial em `\|P\|·\|φ\|`; CI ≤ 60 s | Alternativa de produção para código que exige coerência. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Coerência operacional híbrida — α-cert + monitor ε em tempo de execução; limitada por traço; CI ≤ 5 min | Coerência híbrida; monitoramento em tempo de execução aceitável. |
| `coherent` | `coherent` | ω · 2 + 5 | Coerência operacional estrita — verificação bidirecional α/ε; exponencial simples; CI ≤ 30 min | Código crítico para segurança que exige coerência operacional completa. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Busca inversa de provas (síntese); lacunas preenchidas por adaptador SyGuS despachado pelo roteador de capacidades | Custo ilimitado — apenas mediante ativação explícita (`opt-in`). |

**Direção** — `@verify(proof)` em uma função compilada sob `@verify(runtime)` é
sempre aceito (permissivo → estrito, monótono no ordinal ν). O inverso exige
nova prova e é rejeitado pela etapa de inferência de níveis.

Consulte [Verificação gradual](/pt-br/docs/verification/gradual-verification)
para a ordenação completa de coordenadas ν, a tabela de despacho do roteador de
capacidades e o compromisso entre custo e completude por estratégia.

## `[verify]` — verificação formal {#verify-formal-verification}

```toml
[verify]
# Comportamento base
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # grava .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # futuro: analisado e validado, ainda não conectado

# Controles de orçamento / perfilamento — veja `docs/verification/performance.md` e
# `docs/verification/cli-workflow.md` para o fluxo de trabalho.
total_budget            = "120s"          # falha a compilação após este tempo real de relógio
slow_threshold          = "5s"            # sinaliza funções mais lentas que isto
profile_slow_functions  = true            # habilita o perfilador quando --profile for fornecido
profile_threshold       = "1s"            # perfila apenas funções acima deste limite

# Cache em disco
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # remove entradas mais antigas que isto

# Cache compartilhado de CI — S3 ou Redis, lê + grava provas entre execuções.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Sobrescrita futura por módulo (analisada e validada, ainda não conectada ao despacho).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Perfis nomeados — selecionados via `verum verify --verify-profile <name>`.
# Herança ativa: flag da CLI > perfil > [verify] > padrão.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Campos futuros em [verify]"}
`[verify.modules."<path>"]` e `[verify].fail_on_divergence` são analisados e
validados pelo carregador de manifesto (emitindo um rastreio de depuração quando
definidos), mas ainda não estão conectados ao pipeline de despacho de
verificação. Perfis nomeados em `[verify.profiles.<name>]`, `default_strategy`,
`solver_timeout_ms`, `enable_telemetry`, `persist_stats` e `[verify.solver.*]`
estão ativos.
:::

Multiplicadores de tempo limite específicos por estratégia: `fast 0.3×`,
`thorough 2×`, `certified 3×`, `synthesize 5×`.

Precedência ativa (mais alta → mais baixa):

1. Flag da CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `[verify.profiles.<name>]` ativo se `--verify-profile <name>` estiver definido.
3. `[verify]` de nível superior.
4. Padrão embutido.

*(Tabelas reservadas `[verify.modules."module.path"]` são analisadas, mas
ainda não são consultadas durante o despacho.)*

Durações legíveis por humanos: sufixos `s`, `m`, `h`, `d` (ou um inteiro
isolado = segundos).

### `[verify.solver]` — ajuste do motor de verificação {#verify-solver-verification-engine-tuning}

Tabelas de configuração agnósticas a solucionador para os subsistemas de
verificação formal do Verum (eliminação de quantificadores, interpolação,
eliminação estática de limites, bissimulação, lógica de separação, extração de
núcleos insatisfatíveis, otimização, portfólio paralelo e cache de verificação
entre compilações). Consulte
[Arquitetura → Integração SMT → Parâmetros de configuração](/pt-br/docs/architecture/smt-integration#configuration-knobs)
para a matriz completa e os escopos de parâmetros. Os motores de solução
subjacentes são internos do compilador e não são configurados por meio de
seções específicas de fornecedor no manifesto.

:::info{title="Uma chave grafada incorretamente aqui é um ERRO, não algo ignorado"}
`[verify.solver]` e suas subtabelas são desserializadas com
`deny_unknown_fields`. Escrever `[verify.solver.sep-logic]` (com hífen) ou
`max_unfoldng_depth` faz a análise do manifesto falhar e aponta o campo inválido,
em vez de descartá-lo silenciosamente.

Duas consequências importantes:

* **Uma tabela parcial é válida.** Todos os campos têm valores padrão, portanto
  `[verify.solver.qe] simplify_level = 0` mantém as outras seis chaves dessa
  tabela — e as tabelas irmãs — exatamente como estavam.
* **Os valores são lidos uma única vez, no início.** `verum build` e
  `verum verify` instalam esse bloco antes do início de qualquer trabalho de
  verificação; a camada de verificação recusa uma instalação posterior em vez de
  permitir que um componente execute com o manifesto e outro com os padrões.
:::

```toml
[verify.solver]
# Modo de despacho de estratégias
backend                 = "auto"          # auto | portfolio | capability (aliases: capability-based, smart)

# Eliminação de quantificadores
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Interpolação
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # se false, project_onto_shared retorna a entrada literalmente
max_projection_vars     = 100             # MBI aborta quando o conjunto de eliminação excede este limite

# Verificação estática (eliminação de limites)
[verify.solver.static]
timeout_ms              = 30_000          # global
constraint_timeout_ms   = 100             # por restrição
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Bissimulação
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Lógica de separação
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # defina false para pular o cálculo de resíduo (~30% de redução no codificador)

# Extração de núcleos insatisfatíveis
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Otimizador (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # se false, push/pop não têm efeito
max_solutions           = 100             # limite da frente de Pareto; o campo é
                                          # `Maybe<usize>`, então uma sentinela
                                          # negativa não pode ser analisada — omita
                                          # a chave para o padrão, que é 100
                                          # (`unwrap_or(100)`), e NÃO ilimitado
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Portfólio paralelo
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # porta mais ampla sobre enable_lemma_exchange
enable_lemma_exchange   = true            # efetivo apenas quando enable_sharing também for true
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Cache de verificação (reutilização de resultados de verificação entre compilações)
[verify.solver.cache]
max_size                = 2_000           # entradas
max_size_bytes          = 524_288_000     # bytes inteiros (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # tabela std::time::Duration (30 dias)
statistics_driven       = true            # armazena em cache apenas consultas custosas
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Disciplina de escopo dos parâmetros de verificação"}
Cada parâmetro ajustável desta seção está conectado a um escopo específico
dentro da camada de verificação (global de processo, por contexto ou por
consulta). O mapeamento não é intercambiável — atribuir um parâmetro no escopo
errado pode resultar em operação nula silenciosa. O verificador escolhe o
escopo correto por chave, e o manual de operação em
[Verificação → Ajuste do solucionador → Disciplina de escopo dos parâmetros](/pt-br/docs/verification/solver-tuning#parameter-scope-discipline)
documenta cada ajuste exposto pelo manifesto.
:::

### Recapitulação: como o manifesto chega ao verificador {#recap-how-the-manifest-reaches-the-verifier}

A cadeia completa quando você define um valor em `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← uma vez, antes de qualquer trabalho de verificação
    ↓ (verum_smt::config::effective)
Construtores de subsistemas (QuantifierEliminator::new, StaticVerifier,
                             SeparationLogic::new, SepLogicEncoder::new)
    ↓ (consultado pelo método verificador)
Configuração interna do motor de verificação
    ↓ (conexão por chamada em cada novo contexto de consulta)
Parâmetros do verificador por consulta
```

`Default::default()` deliberadamente NÃO é redirecionado através da
configuração instalada — apenas os construtores `new()` a consultam. Um teste
ou um chamador que solicite os padrões literais ainda os recebe,
independentemente do que um manifesto em outro lugar diga.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Forneça a URL base do seu registro sem `/api/v1`; os comandos de pacote anexam
o caminho da API. `publish`, `search` e `install` leem essa configuração do
manifesto ativo. Defina-a explicitamente porque os padrões sem projeto e com
manifesto diferem. Um manifesto inválido é relatado em vez de selecionar um
registro de reserva (`fallback`). Consulte
[Pacotes Cog](/pt-br/docs/tooling/cog-packages#configure-a-registry) para o
fluxo de publicação e seus limites.

## Seções de recursos da linguagem {#language-feature-sections}

Nove seções ortogonais controlam, cada uma, um subsistema. Cada campo assume por
padrão um valor sensato; inclua apenas aqueles que deseja alterar.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # opt-in; raro e custoso
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = contagem de CPUs lógicas
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = padrão do SO
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # caminho MLIR para código @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

Na compilação nativa, `debug_info` em `[codegen]` tem prioridade sobre `debug` no perfil selecionado. Se você omitir `debug_info`, por padrão `dev` ativa as informações de depuração e `release` as desativa. `none` as desativa explicitamente. `line` e `full` ativam as mesmas informações de depuração do LLVM. `debug_assertions` é independente.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=runtime, 1=meta fn, 2+=multi-stage
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Os comandos de arquivo (`check`, `build`, `run` e `verify`) usam o manifesto que
possui o arquivo-fonte e, em seguida, aplicam sobrescritas explícitas da CLI.
Eles usam a mesma fronteira de projeto que o carregamento de módulos: o diretório
do manifesto, seus diretórios filhos imediatos e sua árvore `src`. Um arquivo
avulso não relacionado usa configurações padrão mesmo quando o comando é
executado a partir de um diretório de projeto.

`unsafe_allowed = false` também se aplica dentro de closures, trabalho diferido
e declarações aninhadas. `ffi = false` rejeita declarações externas;
`ffi_boundary = "strict"` emite um aviso para uma declaração externa sem
`unsafe`, enquanto `"lenient"` omite esse aviso.

Um `mls_level` elevado habilita verificações de classificação em declarações e
fronteiras de contexto configuradas. Isso não constitui uma prova de segurança
de fluxo de informações ao longo do grafo de chamadas; consulte
[fronteiras de classificação](/pt-br/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC vs LLVM AOT devem concordar
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # semente hexadecimal opcional de 64 bits para reprodução (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Configuração do Debug Adapter Protocol (DAP) para integração com IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = escolha automática; usado com --transport socket
show_erased_proofs = false
```

`verum dap` recusa-se a iniciar quando `dap_enabled = false`.

## `[linker]` — vinculação nativa {#linker-native-linking}

Controle completo do vinculador (analisado por `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # padrão true em todas as plataformas
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Sobrescritas no escopo de perfil:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Configuração do backend LLVM e seções futuras de compilação nativa. Apenas
`[llvm]` é consumida ativamente pela geração de código; `[optimization]`,
`[lto]`, `[pgo]` e `[cross_compile]` são analisadas e validadas pelo
carregador de manifesto, mas ainda não estão conectadas ao pipeline de
compilação.

```toml
# Ativo: consumido pelo backend LLVM
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # target triple para geração de código LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # separados por vírgula, com prefixo `+`/`-`

# Futuro: analisado e validado, ainda não conectado à geração de código
[optimization]
level    = 3           # controle ativo: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # controle ativo: [linker].lto = "thin" | "full" ou --lto
mode    = "thin"

[pgo]
enabled      = true    # ainda não conectado ao backend LLVM/MLIR
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # controle ativo: [llvm].target_triple ou --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # ainda não conectado
linker  = "clang"                               # ainda não conectado
```

:::warning{title="Seções futuras: [optimization], [lto], [pgo] e [cross_compile]"}
O carregador de manifesto analisa e valida `[optimization]`, `[lto]`, `[pgo]` e
`[cross_compile]` (registrando um diagnóstico quando há valores diferentes do
padrão), mas nenhuma dessas quatro seções alimenta atualmente o pipeline de
compilação ou de vinculação. Use os controles ativos:

- **Target triple / compilação cruzada:** `[llvm].target_triple` ou
  `--target <TRIPLE>` (consulte
  [Instalação → Compilação cruzada de programas Verum](/pt-br/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Nível de otimização:** `[profile.<dev|release>].opt_level`. O valor padrão é `0` para `dev` e `3` para `release`. Se `debug_assertions` for omitido, as asserções de depuração só ficam ativas no nível `0`.
- **LTO:** `[linker].lto = "thin" | "full"` (ou `[profile.release.linker].lto`)
  ou `--lto thin|full`.
- **PGO, sysroot personalizado e driver de vinculação personalizado:** passe
  flags de plataforma por meio de `[linker].extra_flags` ou diretamente para o
  vinculador do seu sistema.
:::

Controles ativos do manifesto e seus equivalentes na CLI (em tempo de compilação):

| Campo TOML ativo | Flag da CLI |
|------------------|-------------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` seleciona esse perfil e mantém o valor explícito de `opt_level`, inclusive `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| emitir artefatos | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

As flags da CLI **sempre sobrescrevem** os controles ativos do manifesto na
compilação atual; os valores de `Verum.toml` descrevem a linha de base do
projeto.

## `[lint]` — política do linter {#lint-linter-policy}

A seção `[lint]` orienta `verum lint`. Ela oferece suporte a severidade por
regra, perfis, sobrescritas por arquivo, camadas arquiteturais nomeadas,
imposição de convenções de nomenclatura, além de políticas de refinamento /
capacidade / contexto / nível de CBGR / verificação exclusivas do Verum.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Esquema completo, cada ajuste, cada predefinição e a pilha de precedência:
**[Referência → Configuração do lint](/pt-br/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # exibe custos de nível de CBGR / refinamento em linha
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Gerado automaticamente. Fixa versões exatas de todas as dependências
transitivas. Faça commit para projetos binários; opcional para bibliotecas.

## Sobrescritas pela CLI (`-Z`) {#cli-overrides-z}

Qualquer valor do manifesto pode ser sobrescrito na linha de comando sem editar
o arquivo:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Precedência (baixa → alta):

1. Padrões embutidos
2. Valores de `verum.toml`
3. Flags de CLI de alto nível (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Sobrescritas `-Z KEY=VALUE`

Chaves inválidas produzem um erro descritivo listando todos os prefixos válidos.
Erros de digitação disparam sugestões do tipo "você quis dizer" via distância
de edição.

## Inspeção e validação {#inspecting-validating}

```bash
verum config show              # conjunto de recursos resolvido legível por humanos
verum config show --json       # JSON legível por máquina
verum config validate          # código de saída 0 quando válido, diferente de zero com diagnósticos
```

`verum config show` valida `verum.toml` após aplicar as opções da linha de comando. O comando mostra o valor explícito de `debug_info` levando em conta `-Z codegen.debug_info=<MODE>`. Se o valor não for informado, o comando usa `[profile.dev].debug` e mostra `line` para `true` e `none` para `false`. O campo JSON é `features.codegen.debug_info`.

## Veja também {#see-also}

- **[Pacotes Cog](/pt-br/docs/tooling/cog-packages)** — estratégia de distribuição.
- **[Sistema de compilação](/pt-br/docs/tooling/build-system)** — como o manifesto
  orienta o compilador.
- **[Comandos da CLI](/pt-br/docs/reference/cli-commands)** — subcomandos `verum`
  que consomem essas configurações.
