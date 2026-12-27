---
sidebar_position: 1
title: Cookbook
description: Receitas orientadas a tarefas — código real para tarefas comuns em Verum.
slug: "/pt-br/docs/cookbook"
locale: "pt-br"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# Cookbook {#cookbook}

Receitas curtas e diretas para as coisas que você realmente faz. Cada
receita é autocontida — copie-a para o seu projeto como ponto de partida.

Procurando construções guiadas mais longas? Consulte **[Tutoriais](/pt-br/docs/tutorials)**.

## Início rápido {#quick-start}

Cada receita do cookbook é autocontida e executável com `verum run`:

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## Lendo dados {#getting-data-in}

- **[Ler um arquivo, linha por linha](/pt-br/docs/cookbook/file-io)** — `BufReader`,
  variantes assíncronas, escrita segura.
- **[Analisar e validar JSON](/pt-br/docs/cookbook/json)** — análise
  estrita em tempo de execução para `JsonValue`, decodificação explícita
  de registros tipados, tratamento de erros e JSON Lines.
- **[Validar nas fronteiras](/pt-br/docs/cookbook/validation)** — tipos de
  refinamento nas bordas do sistema; respostas de erro tipadas.
- **[Expressões regulares](/pt-br/docs/cookbook/regex)** — compilação de
  padrões com `Regex.new`, extração de correspondências e capturas,
  substituição e divisão.

## Conversando com o mundo {#talking-to-the-world}

- **[Cliente HTTP](/pt-br/docs/cookbook/http-client)** — respostas tipadas,
  retentativas, configuração TLS.
- **[Servidor HTTP](/pt-br/docs/cookbook/http-server)** — servidor tipado
  mínimo com roteamento, injeção de dependência baseada em contextos e mocks
  de teste.
- **[Sockets TCP](/pt-br/docs/cookbook/tcp)** — servidor echo,
  enquadramento, tratamento de meio-fechamento (*half-close*).
- **[Consultas DNS](/pt-br/docs/cookbook/dns)** — registros A/AAAA, SRV, MX,
  tempos limite.
- **[Cliente QUIC](/pt-br/docs/cookbook/quic-client)** — anúncio do cliente
  QUIC e parâmetros de transporte.
- **[Servidor QUIC](/pt-br/docs/cookbook/quic-server)** — parâmetros de
  transporte do servidor QUIC e API de escuta.
- **[Cliente HTTP/3](/pt-br/docs/cookbook/h3-client)** — configurações de
  `H3Client`, requisições e respostas sobre QUIC.
- **[Servidor HTTP/3](/pt-br/docs/cookbook/h3-server)** — endpoint UDP com
  callback ou tratador HTTP/3 assíncrono.

## Executando código {#running-code}

- **[Fundamentos de assincronia](/pt-br/docs/cookbook/async-basics)** — `spawn`,
  `.await`, `select`, cancelamento.
- **[Canais](/pt-br/docs/cookbook/channels)** — MPSC, broadcast, one-shot
  com contrapressão.
- **[Geradores](/pt-br/docs/cookbook/generators)** — iteradores síncronos
  `fn*` e assíncronos `async fn*`.
- **[Concorrência estruturada com `nursery`](/pt-br/docs/cookbook/nursery)** —
  busca paralela, paralelismo limitado, semântica de cancelamento.
- **[Resiliência](/pt-br/docs/cookbook/resilience)** — retentativas,
  circuit breakers, políticas de supervisão.
- **[Escalonador](/pt-br/docs/cookbook/scheduler)** — laços `TimerInterval`
  e `Interval`, temporizadores com jitter, agendas `CronExpr` e heaps de
  prazos.

## Coleções e estado {#collections-state}

- **[Idiomas de coleções](/pt-br/docs/cookbook/collections)** — agrupamento,
  contagem, ordenação, padrões com `Map.entry`.
- **[Mutabilidade interior](/pt-br/docs/cookbook/interior-mutability)** —
  árvore de decisão entre `Cell` / `RefCell` / `OnceCell` / `LazyCell`.
- **[Compartilhando estado entre tarefas](/pt-br/docs/cookbook/shared-state)** —
  `Shared<T>`, atômicos, `Mutex<T>`, `RwLock<T>` e atores baseados em canais.
- **[Posse compartilhada](/pt-br/docs/cookbook/shared-ownership)** — semântica
  de `Shared<T>`, quebrando ciclos com `Weak<T>`.

## Tipos que provam coisas {#types-that-prove-things}

- **[Padrões de refinamento](/pt-br/docs/cookbook/refinements)** — positivo /
  não nulo / dentro do intervalo, coleções indexadas por comprimento, texto
  validado por padrão, refinamentos entre parâmetros.
- **[Arrays com formato seguro](/pt-br/docs/cookbook/shape-safe)** —
  `StaticVector` / `StaticMatrix` com verificações de dimensão em tempo de
  compilação e `DynTensor<T>` com formato em tempo de execução.
- **[Provas com `calc`](/pt-br/docs/cookbook/calc-proofs)** — raciocínio
  equacional dentro do corpo de uma função.
- **[Adicionando `@verify(formal)`](/pt-br/docs/cookbook/adding-verification)** —
  promovendo verificações em tempo de execução para invariantes provados por SMT.
- **[Predicados amigáveis à reflexão](/pt-br/docs/cookbook/logic-functions)** —
  escrevendo funções puras que o verificador desdobra automaticamente.
- **[Depurando falhas SMT](/pt-br/docs/cookbook/smt-debug)** — diagnósticos
  de contraexemplo, tempos limite, escalonamento de estratégia.
- **[Raciocínio OWL 2](/pt-br/docs/cookbook/owl2-reasoning)** —
  classificação de ontologias, verificações de consistência, `count_o` e
  ida e volta com Functional-Style Syntax.

## Memória {#memory}

- **[Referências na prática](/pt-br/docs/cookbook/references)** — quando usar
  `&T` vs `&checked T` vs `&unsafe T`.
- **[Arenas](/pt-br/docs/cookbook/arenas)** — `GenerationalArena`,
  instantâneos e reinicialização em lote, `MemStackAllocator` e contextos
  de alocação com escopo.

## Metaprogramação {#metaprogramming}

- **[Escrevendo um `@derive(...)`](/pt-br/docs/cookbook/write-a-derive)** — um
  passo a passo completo de `@derive(DisplayAll)` e `@derive(Getters)`.

## Sistemas {#systems}

- **[Ferramenta CLI](/pt-br/docs/cookbook/cli-tool)** — aplicações e
  subcomandos `core.cli`, arquivos de configuração TOML, cadeias de
  erros, códigos de saída e spinners.
- **[TUI com o laço Elm](/pt-br/docs/cookbook/tui)** — framework de terminal
  em 7 camadas, cenas, tratamento de eventos.
- **[FFI](/pt-br/docs/cookbook/ffi)** — chamando bibliotecas C, contratos de
  fronteira, transferência de posse.
- **[Scripting de shell](/pt-br/docs/cookbook/shell-scripting)** — escape
  seguro por tipo, concorrência estruturada, DSLs tipadas de comandos.

## Testes e lint {#testing-linting}

- **[Receitas de testes](/pt-br/docs/cookbook/testing-recipes)** — testes
  `@property`, `@test_case`, contextos simulados (*mocked*), `catch_unwind`
  e linhas de base de benchmark.
- **[Receitas do linter](/pt-br/docs/cookbook/linter-recipes)** — linhas de
  base, hooks de pré-commit, portões exclusivos de PR e regras AST
  personalizadas.

## Veja também {#see-also}

- **[Tutoriais](/pt-br/docs/tutorials)** — construções completas mais longas
  para um encurtador de URLs, combinador de parser, estrutura de dados
  verificada, pipeline ETL e classificador MNIST.
- **[Guias](/pt-br/docs/guides/best-practices)** — FAQ, desempenho,
  segurança, solução de problemas.
