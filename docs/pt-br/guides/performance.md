---
sidebar_position: 5
title: Desempenho
description: Medindo, compreendendo e melhorando o desempenho em Verum.
locale: "pt-br"
canonicalId: "guides/performance"
canonicalSha256: "90884741bec6061b"
slug: "/pt-br/docs/guides/performance"
---

# Desempenho {#performance}

O código Verum já começa rápido (LLVM AOT, análise de escape CBGR) e pode se
tornar muito rápido com esforço direcionado. Este guia aborda como
medir e onde concentrar esse esforço.

## Início rápido {#quick-start}

Promova explicitamente parâmetros de fatia ou array fixo em laços internos
críticos para referências `&checked` de Nível 1, de modo que a análise de escape
garanta sobrecarga zero de verificação CBGR:

```verum
fn dot_checked(a: &checked [Float; 4], b: &checked [Float; 4]) -> Float {
    let mut acc = 0.0;
    for i in 0..4 {
        acc += a[i] * b[i];
    }
    acc
}

fn main() {
    let lhs = [1.0, 2.0, 3.0, 4.0];
    let rhs = [2.0, 0.5, 1.0, 0.25];
    let total = dot_checked(&checked lhs, &checked rhs);
    assert_eq(total, 7.0);
    print(f"performance ok: dot={total}");
}
```

## A velocidade do Verum {#the-speed-of-verum}

Espere, de imediato:

| Carga de trabalho | Patamar vs. C |
|---|---|
| Laços numéricos apertados | 1× — paridade |
| Estruturas intensivas em ponteiros | 1× — paridade (checagens CBGR eliminadas pela análise de nível) |
| Servidores assíncronos / limitados por E/S | comparável ao tokio em Rust |
| Operações matemáticas / de tensores | ≥1× com SIMD |
| Cargas intensivas em alocação | classe Mimalloc |

Paridade com C é o patamar de aceitação para toda classe de carga de trabalho — um
benchmark abaixo de 1× é um defeito em correção, nunca uma meta
publicada. Resultados acima da paridade são o objetivo de projeto onde a
otimização em nível de programa inteiro (fusão, desvirtualização, eliminação de
checagem de limites) enxerga mais do que um compilador C consegue.

A variação dentro da faixa acompanha quão bem a análise de escape CBGR
promove referências no seu código específico.

## Meça primeiro {#measure-first}

```bash
verum bench                              # executa todas as funções @bench
verum profile --cpu [file.vr]            # tempo decorrido do compilador
verum profile --memory [file.vr]         # níveis de referência do compilador e modelo de custo estático
verum profile --compilation [file.vr]    # tempos de compilação por fase
verum analyze --escape                   # relatório de promoção de nível de referência
verum analyze --refinement               # cobertura de refinamentos
verum build --timings                    # tempo de compilação por fase
```

Escreva benchmarks como funções `@bench` sem argumentos (descobertas em
`benches/`, `tests/` e `src/` por `verum bench`):

```verum
const ITERS: Int = 200;

@bench
fn bench_sort_10k() {
    let data = generate_test_list(10_000);
    let mut i = 0;
    while i < ITERS {
        let _ = data.sorted();
        i += 1;
    }
}
```

`verum bench` invoca cada função `@bench` sem argumentos ao longo de fases de
aquecimento e medição e calcula mediana e intervalos de confiança. (Para
estruturas de temporização programáticas dentro do código fora de `verum bench`,
`core.runtime.Bencher` fornece `Bencher.new()` e `.iter(...)`.)

Nunca micro-otimize antes de fazer o profiling. Em particular:

- **A sobrecarga de CBGR frequentemente é zero** (promovida para `&checked T`).
- **O LLVM faz inline agressivamente** em `[optimization] level = 3` (compilações release).
- **`Iterator.fold` é geralmente tão rápido quanto um laço escrito à mão.**

## Os 5 principais ganhos {#the-top-5-wins}

### 1. Ative o modo release {#1-turn-on-release-mode}

```bash
verum build --release
```

Compilações debug padrão são 2–20× mais lentas. Este é o maior ganho
isolado; meça sempre em compilações release.

### 2. Habilite LTO no perfil release {#2-enable-lto-on-the-release-profile}

```toml
[profile.release]
opt_level = 3
lto = true
codegen_units = 1      # menos unidades de tradução = melhor inlining

[lto]
enabled = true
mode = "thin"          # ou "full" para um por cento a mais com custo de compilação muito maior
```

`thin` LTO entrega a maior parte do benefício com ~2× o tempo de compilação sem
LTO. `full` LTO acrescenta alguns pontos percentuais extras com 5–10× o tempo de compilação.

### 3. CPU específica do alvo {#3-target-specific-cpu}

```toml
[llvm]
target_cpu = "native"       # para máquinas onde você fará o deploy
# ou para uma linha de base de ISA específica:
target_cpu = "x86_64-v3"
```

`native` desbloqueia AVX2 / AVX-512 / BMI / FMA / o que o alvo
tiver. Para binários release distribuídos a hardware heterogêneo, use
`@multiversion` nas funções críticas (veja abaixo).

### 4. Promoção de nível CBGR {#4-cbgr-tier-promotion}

Se `verum analyze --escape` mostrar uma taxa de promoção baixa em uma função
crítica, reescreva para que o compilador consiga provar o escopo local. Causas comuns
de escape:

- Armazenar uma referência em um registro que sobrevive ao escopo (use
  `Heap<T>` para possuir ou `Shared<T>` para compartilhar).
- Passar uma referência para uma função opaca (o compilador não consegue ver
  o que acontece com ela).
- Retornar uma referência de uma função cujas entradas são todas possuídas
  (a referência não tem de onde tomar emprestado).

Após a reescrita, solicite `&checked T` explicitamente — o compilador
confirmará que a promoção foi possível.

### 5. Escolha a estrutura de dados certa {#5-choose-the-right-data-structure}

- **Varreduras lineares para n pequeno**: `List<T>` vence `Set<T>` até que o conjunto
  seja grande o bastante para amortizar o hashing. Regra prática: < 16 itens,
  prefira `List`.
- **Iteração ordenada + busca**: `BTreeMap` em vez de `Map`. Mesmo compromisso
  O(log n) vs. O(1) do Rust.
- **Produtor/consumidor**: prefira `channel` (MPSC) em vez de `Mutex<List<T>>`
  + `Condvar`.

## Otimizações direcionadas {#targeted-optimisations}

### SIMD explícito via `core.simd` {#explicit-simd-via-core-simd}

SIMD explícito requer um alvo de implantação conhecido. A consulta de recursos
de CPU da plataforma não tem implementação executável, portanto
`@cfg(target_has_feature("avx2"))` não consegue estabelecer que o alvo suporta
AVX2. Escolha instruções apenas quando o alvo de implantação as garantir.

Veja [`simd`](/pt-br/docs/stdlib/simd).

### Despacho de CPU em tempo de execução com `@multiversion` {#runtime-cpu-dispatch-with-multiversion}

```verum
@multiversion(avx2 = "avx2,fma", avx512 = "avx512f,avx512vl")
fn hot_kernel(data: &[Float]) -> Float { ... }
```

:::caution{title="Compilação de versão única"}

`@multiversion` exige pelo menos uma entrada nomeada `variant = "features"`;
suas variantes são registradas pelo front end, mas o compilador emite um único
corpo compilado sem despacho por CPUID em tempo de execução. Escreva a
implementação padrão de forma que seja completa e correta por si só, pois ela
é a única versão executada.

:::

### `@inline(always)` e `@hot` / `@cold` {#inline-always-and-hot-cold}

```verum
@inline(always)
fn bounds_check<T>(xs: &[T], i: Int) { assert(i < xs.len()); }

@hot
fn ray_intersect(...) { ... }

@cold
fn handle_unlikely_error(e: Error) { ... }
```

Use com moderação — as próprias heurísticas do LLVM são muito boas. Reserve estes
para casos em que o profiling mostrar relevância.

### Dicas de desenrolamento de laço e vetorização {#loop-unrolling-and-vectorisation-hints}

```verum
@unroll(4)                  // contagem posicional N, ou @unroll(full)
fn reduce_chunks(xs: &[Int]) -> Int {
    let mut s = 0;
    for x in xs { s += x; }
    s
}

@vectorize(width = 8)       // ou posicional @vectorize(8)
fn saxpy(alpha: Float, x: &[Float], y: &mut [Float]) {
    for i in 0..x.len() { y[i] += alpha * x[i]; }
}
```

### Otimização guiada por perfil {#profile-guided-optimisation}

Otimização guiada por perfil (`--pgo`) não é suportada por `verum build`. Para
compilações release, use otimização em tempo de link e perfis de compilação:

```bash
verum build --release --lto full
verum build --profile release --lto thin
```

`verum build` expõe `--release`, `--profile <NAME>`, `--lto thin|full` e as
flags de inspeção `--emit-*` (`--emit-llvm`, `--emit-asm`, `--emit-bc`, `--emit-vbc`);
nem `--pgo` nem `--opt-level` são aceitos na linha de comando.

## Memória / alocação {#memory-allocation}

### Use `Shared<T>` / `Heap<T>` deliberadamente {#use-shared-heap-deliberately}

Todo `Heap.new` / `Shared.new` é uma alocação. Para um caminho crítico
que cria muitos valores de heap de curta duração, considere:

1. **Um buffer local** reutilizado entre iterações.
2. **Uma arena** (`core.mem.arena.GenerationalArena`) — uma arena de
   alocação sequencial de bytes não genérica com crescimento por blocos
   fixados e reinicialização em massa O(1).

### Prefira `&[T]` a `List<T>` em parâmetros {#prefer-t-over-list-in-parameters}

Receber `&List<T>` exige que o chamador tenha uma `List` concreta; receber
`&[T]` é mais geral e permite que o chamador passe uma fatia (*slice*), um array
ou um subintervalo de uma `List`.

### Pré-aloque quando o tamanho for conhecido {#pre-allocate-when-size-is-known}

```verum
let mut out = List.with_capacity(expected);
for x in iter { out.push(transform(x)); }
```

vs.

```verum
let out: List<_> = iter.map(transform).collect();   // também dimensiona corretamente via size_hint()
```

A segunda forma pode ser equivalente se o iterador tiver um `size_hint`
preciso. Faça o profiling de ambas.

## Desempenho assíncrono {#async-performance}

### Não faça `await` dentro de um guarda de `Mutex` {#don-t-await-inside-a-mutex-guard}

`core.sync.mutex.Mutex.lock()` é síncrono e bloqueia a thread do sistema
operacional. Segurar seu `MutexGuard` através de um ponto `.await` bloqueia a
thread worker e serializa outras tarefas. Colete o trabalho de que você
precisa, solte o guarda e então faça `await`:

```verum
// Não faça
type CacheEntry is { url: Text, data: Maybe<List<Byte>> };

implement CacheEntry {
    async fn fetch_or_load(&mut self) -> List<Byte> { remote_fetch(self.url.clone()).await }
    fn take_request_info(&mut self) -> Text { self.url.clone() }
    fn commit(&mut self, data: List<Byte>) { self.data = Maybe.Some(data); }
}

let mut guard = mu.lock().unwrap();
let data = guard.fetch_or_load().await;     // bloqueia a thread worker através do .await
guard.commit(data);

// Faça
let info;
{
    let mut g = mu.lock().unwrap();
    info = g.take_request_info();
}
let data = remote_fetch(info).await;
{
    let mut g = mu.lock().unwrap();
    g.commit(data);
}
```

### Use `spawn_blocking` para trabalho limitado por CPU {#use-spawnblocking-for-cpu-bound-work}

```verum
let result = spawn_blocking(|| heavy_compute(data)).await;
```

Reserva uma thread do pool de threads para que o executor assíncrono continue
processando outras tarefas.

### Escolha o executor certo {#pick-the-right-executor}

Configure o escalonador assíncrono em `[runtime].async_scheduler` no
`verum.toml`. `work_stealing` é o padrão (`multi_threaded` também está
disponível). Para cargas de trabalho *single-threaded* sensíveis à latência
(jogos, GUIs, embarcado), selecione `single_threaded` — ele remove a sobrecarga
de sincronização entre threads a cada despertar de tarefa.

## Desempenho de verificação {#verification-performance}

### Armazene provas SMT em cache {#cache-smt-proofs}

Habilitado por padrão — os resultados são indexados pela impressão digital SMT-LIB
da obrigação. Entre compilações, uma taxa de acerto de ~85% é típica. Verifique:

```bash
verum smt-stats
```

### Evite quantificadores ilimitados {#avoid-unbounded-quantifiers}

`forall x: Int. P(x)` força o resolvedor a sintetizar gatilhos (*triggers*).
Sempre que possível, limite o quantificador: `forall x in 0..n. P(x)`.

### Reflita predicados comuns {#reflect-common-predicates}

Em vez de embutir um predicado de 10 linhas em 50 refinamentos diferentes,
extraia-o para uma função refletida. O resolvedor reutiliza o axioma entre
obrigações.

## Desempenho em tempo de compilação {#compile-time-performance}

Se `verum build` estiver lento em compilações limpas:

```toml
[profile.dev]
codegen_units = 256      # mais paralelismo
lto = false
incremental = true

[profile.release]
codegen_units = 16
lto = true

[lto]
enabled = true
mode = "thin"
```

`verum build --timings` mostra onde o tempo é gasto. Gargalos típicos:

- Análise semântica e análise de escape CBGR em código com uso intenso de genéricos.
- Verificação formal quando muitas funções `@verify(formal)` carregam obrigações
  grandes.
- Rebaixamento nativo AOT (VBC para LLVM) quando LTO está em `full`.

## Veja também {#see-also}

- **[intrinsics](/pt-br/docs/stdlib/intrinsics)** — primitivas de desempenho
  de baixo nível.
- **[simd](/pt-br/docs/stdlib/simd)** — vetorização portátil.
- **[Solução de problemas](/pt-br/docs/guides/troubleshooting)** — quando o desempenho está
  catastroficamente ruim.
- **[Arquitetura → níveis de execução](/pt-br/docs/architecture/runtime-tiers)**
  — o modelo de execução do interpretador / AOT, níveis de segurança CBGR e
  os cinco perfis de runtime.
