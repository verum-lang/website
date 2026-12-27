---
sidebar_position: 5
title: "Tour pela Linguagem"
description: "Um tour de dez minutos por Verum — tipos, protocolos, refinamentos, referências, contextos, concorrência, verificação e metaprogramação."
locale: "pt-br"
canonicalId: "getting-started/tour"
canonicalSha256: "75e9e73fb11b47dc"
slug: "/pt-br/docs/getting-started/tour"
---

# Tour pela Linguagem {#language-tour}

Dez minutos. Onze recursos centrais. Sem enrolação. Um panorama rápido da
sintaxe — cada trecho é Verum real, não pseudocódigo, embora várias seções
posteriores sejam abreviadas para manter um recurso em foco.

## Experimente em 30 segundos {#try-it-in-30-seconds}

Copie este programa autossuficiente para `tour.vr` e execute `verum run --interp tour.vr`:

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}

fn main() {
    let a = Vec2 { x: 3.0, y: 4.0 };
    let b = Vec2 { x: 2.0, y: -1.0 };
    assert_eq(dot(a, b), 2.0);
    print(f"dot = {dot(a, b)}\n");
}
```

Trate as onze seções abaixo como um mapa; siga o capítulo vinculado no
final da página para ver a versão completa e executável de cada recurso.

## 1. Tipos e funções {#1-types-and-functions}

```verum
type Vec2 is { x: Float, y: Float };

fn dot(a: Vec2, b: Vec2) -> Float {
    a.x * b.x + a.y * b.y
}
```

- `type T is { ... }` declara um registro.
- Corpos de função são expressões; a última expressão é retornada.
- Sem ponto e vírgula final na expressão de retorno.

## 2. Tipos soma {#2-sum-types}

```verum
type Tree<T> is
    | Leaf
    | Node { value: T, left: Heap<Tree<T>>, right: Heap<Tree<T>> };

fn depth<T>(t: &Tree<T>) -> Int {
    match t {
        Tree.Leaf => 0,
        Tree.Node { left, right, .. } => 1 + max(depth(left), depth(right)),
    }
}
```

- `type T is A | B | ...` declara um tipo soma.
- `Heap<T>` é uma alocação no heap com posse exclusiva. `Tree<T>` é
  autorreferencial e, portanto, indireto.
- `match` em um tipo soma com vinculação coringa de campos `..`.

## 3. Genéricos e protocolos {#3-generics-and-protocols}

```verum
type Eq is protocol {
    fn eq(&self, other: &Self) -> Bool;
    fn ne(&self, other: &Self) -> Bool { !self.eq(other) }
};

implement<T: Eq> Eq for List<T> {
    fn eq(&self, other: &List<T>) -> Bool {
        self.len() == other.len() &&
        self.iter().zip(other.iter()).all(|(a, b)| a.eq(b))
    }
}
```

- `type P is protocol { ... }` é uma interface.
- `implement<T: Bound> P for X { ... }` fornece a implementação.
- `&Self` é o tipo do receptor; sem ruído de `self:`.

## 4. Tipos de refinamento {#4-refinement-types}

```verum
type Percentage is Float { 0.0 <= self && self <= 100.0 };
type UserId     is (Int) { self > 0 };

fn average(x: Percentage, y: Percentage) -> Percentage {
    (x + y) / 2.0     // O SMT descarrega o refinamento no resultado
}
```

Predicados de refinamento fazem parte do tipo. Eles são verificados nas
fronteiras onde valores fluem de não restringidos para refinados, e apagados
em tempo de execução quando a prova tem sucesso. O roteador de capacidades SMT
(`verum_smt::SmtBackendSwitcher`) escolhe o backend — um único adaptador ou um
portfólio — com base na combinação de teorias do predicado.

## 5. Referências em três níveis {#5-three-tier-references}

```verum
fn managed(x: &T)         { /* verificação CBGR com meta < 15 ns */ }
fn proven (x: &checked T) { /* 0 ns — verificado pelo compilador */ }
fn escape (x: &unsafe T)  { /* 0 ns — prova manual de segurança exigida */ }
```

Comece com `&T`. Faça o perfil de desempenho. Quando a análise de escape provar
que uma referência não pode ficar pendente, promova-a para `&checked T`. Use
`&unsafe T` apenas quando tiver uma obrigação que o compilador não consegue
verificar e você estiver disposto a descarregá-la por inspeção. A verificação
CBGR reside em `verum_cbgr` com um orçamento de projeto de `< 15 ns`.

## 6. Contextos explícitos {#6-explicit-contexts}

```verum
public context Database { fn load(auth: Int) -> Int; }
public context Logger { fn info(msg: &Text); }
public context Clock { fn now() -> Int; }
public context RateLimiter { fn check(ip: &Text); }

public type Request is { path: Text, client_ip: Text, auth: Int };
public type Response is { body: Text };

fn build_response(user: Int, req: Request) -> Response {
    Response { body: f"{user}: {req.path}" }
}

fn handle(req: Request) -> Response
    using [Database, Logger, Clock, RateLimiter]
{
    let now = Clock.now();
    Logger.info(&f"request at {now}: {req.path}");
    RateLimiter.check(&req.client_ip);
    let user = Database.load(req.auth);
    build_response(user, req)
}
```

Sem globais. Sem `@Autowired`. Contextos são declarados na assinatura,
propagados pelo grafo de chamadas e apagados quando resolvidos estaticamente.

## 7. Async + concorrência estruturada {#7-async-structured-concurrency}

```verum
async fn fetch_all(ids: &List<Id>) -> List<Data>
    using [Http, Logger]
{
    nursery {
        let handles = ids.iter()
            .map(|id| spawn fetch_one(*id))
            .collect();
        join_all(handles).await
    }
}
```

- `async fn` e `.await`.
- `nursery { ... }` é um escopo de concorrência estruturada: todas as tarefas
  iniciadas com `spawn` são aguardadas (`join`) ou canceladas antes que
  `nursery` retorne.
- Contextos fluem automaticamente através de `spawn`.

## 8. Verificação {#8-verification}

```verum
@verify(formal)
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    where ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()
        decreases hi - lo
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

- `where ensures ...` é uma pós-condição.
- `invariant` e `decreases` fazem o laço ser descarregado automaticamente.
- `@verify(formal)` solicita verificação em nível SMT. Verum fornece
  **13 estratégias de verificação** ao longo de uma escala monotônica — `runtime`,
  `static`, `fast`, `complexity_typed`, `formal`, `proof`, `thorough`,
  `reliable`, `certified`, `coherent_static`, `coherent_runtime`,
  `coherent` e `synthesize` — além da válvula de escape `assume` rastreada
  por auditoria (inspecione inventários de provas e axiomas com
  `verum audit --proof-honesty` e postulados externos com
  `verum audit --framework-axioms`). Consulte
  [Verificação gradual](/pt-br/docs/verification/gradual-verification).

## 9. Tipos dependentes e teoremas {#9-dependent-types-and-theorems}

Tipos dependentes permitem que tipos dependam de valores, e declarações
`theorem` permitem enunciar e verificar propriedades algébricas ao lado do
código comum:

```verum
/// Par dependente (tipo Σ): um vetor indexado por comprimento.
type SizedVec is n: Int, data: [Int; n];

/// Função dependente (tipo Π): o tipo de retorno depende do valor do argumento.
fn replicate(n: Int { self >= 0 }, x: Int) -> [Int; n] {
    [x; n]
}

@verify(formal)
fn clamp_nonneg(x: Int, limit: Int) -> Int
    requires x >= 0 && limit >= 0
    ensures result >= 0 && result <= limit
{
    if x > limit { limit } else { x }
}

theorem double_nonneg(n: Int)
    requires n >= 0
    ensures n + n >= 0
{
    proof by omega
}
```

- Tipos Σ (`n: Int, data: [Int; n]`) e tipos Π (`[Int; n]`) coexistem com
  tipos de refinamento e genéricos comuns.
- `requires` / `ensures` anexam contratos verificados diretamente a funções e
  teoremas.
- `proof by ...` invoca táticas embutidas — incluindo `trivial`,
  `assumption`, `contradiction`, `intro`/`intros`, `exact`, `apply`,
  `simp`, `unfold`, `rewrite`, `omega`, `ring`, `field`, `induction`,
  `cases`, `blast`, `auto`, `smt` e táticas de domínio de nível mais alto
  (`cubical`, `category_simp`, `category_law`, `descent_check`). Consulte o
  [Catálogo de Táticas](/pt-br/docs/reference/tactics).

## 10. Metaprogramação {#10-metaprogramming}

```verum
@derive(Clone, Eq, Hash, Ord, Default)
type Version is { major: Int, minor: Int, patch: Int };

meta fn make_getter(field: Ident) -> TokenStream {
    quote { fn get_${field}(&self) -> Int { self.${field} } }
}

fn trace_location() {
    print(f"reached {@file()}:{@line()}");
}
```

- `@derive(...)` gera implementações determinísticas de protocolo para
  `Clone`, `PartialEq`, `Eq`, `Hash` e (para registros não vazios) `Ord` e
  `Default`. Consulte [Implementações derivadas](/pt-br/docs/language/meta/derives).
- `meta fn` executa em tempo de compilação com a mesma sintaxe e sistema de
  tipos de Verum; `quote { ... }` constrói fragmentos de AST de forma higiênica.
- Metafunções embutidas de tempo de compilação (`@file()`, `@line()`,
  `@stringify(...)`, `@const(...)`, `@cfg(...)`) usam todas o prefixo `@` —
  nunca `!` ao estilo Rust.

## 11. O núcleo confiável {#11-the-trusted-kernel}

Todo trabalho de prova — táticas, descarregamento SMT, reduções cúbicas e
axiomas `@framework(id, "citation")` citados explicitamente — produz termos de
prova verificados pelo `verum_kernel`, o núcleo no estilo LCF que é o
**único** verificador confiável na pilha de Verum. Ele é mantido dentro de um
orçamento de auditoria de revisor único / sessão única e traz uma suíte extensa
de testes de biblioteca que fixa cada regra de tipagem.

```bash
$ verum audit --framework-axioms    # enumera quaisquer axiomas externos postulados
$ cargo test -p verum_kernel        # reexecuta a suíte de testes do núcleo confiável
```

Qualquer erro fora do núcleo manifesta-se como "recusou um programa válido" ou
"reprodução de certificado falhou", nunca como "teorema falso aceito". Consulte
**[Arquitetura → núcleo confiável](/pt-br/docs/architecture/trusted-kernel)**.

## Indo mais fundo: provas formais e HoTT cúbica {#going-deeper-formal-proofs-cubical-hott}

Depois de estar confortável com o Verum do dia a dia (registros, protocolos,
refinamentos, contextos e contratos `requires` / `ensures`), você pode ativar
camadas mais profundas de verificação formal sempre que um domínio exigir:

- **[Provas Formais](/pt-br/docs/verification/proofs)** — indução estruturada,
  cadeias calculacionais (`calc`), passos `have` / `show` e táticas
  personalizadas.
- **[Cúbica e HoTT](/pt-br/docs/verification/cubical-hott)** — tipos de caminho
  (`HottPath<T>(a, b)`), `transport`, `hcomp` e univalência computacional para
  raciocínio equacional superior.
- **[Axiomas de Framework](/pt-br/docs/verification/framework-axioms)** —
  postulados matemáticos externos marcados com citação e auditados com
  `verum audit --framework-axioms`.

## Para onde ir agora {#where-to-next}

Cada recurso acima possui um capítulo dedicado:

- **Modelo Mental e Pedra de Roseta**: [/docs/getting-started/mental-model](/pt-br/docs/getting-started/mental-model)
- **Tipos**: [/docs/language/types](/pt-br/docs/language/types)
- **Tipos de refinamento**: [/docs/language/refinement-types](/pt-br/docs/language/refinement-types)
- **Tipos dependentes**: [/docs/language/dependent-types](/pt-br/docs/language/dependent-types)
- **Referências e memória**: [/docs/language/memory-model](/pt-br/docs/language/memory-model)
- **Sistema de contextos**: [/docs/language/context-system](/pt-br/docs/language/context-system)
- **Async**: [/docs/language/async-concurrency](/pt-br/docs/language/async-concurrency)
- **Verificação gradual** (13 estratégias + `assume`, despacho em 2 camadas): [/docs/verification/gradual-verification](/pt-br/docs/verification/gradual-verification)
- **Provas formais**: [/docs/verification/proofs](/pt-br/docs/verification/proofs)
- **Cúbica e HoTT**: [/docs/verification/cubical-hott](/pt-br/docs/verification/cubical-hott)
- **Axiomas de framework** (fronteira confiável): [/docs/verification/framework-axioms](/pt-br/docs/verification/framework-axioms)
- **Núcleo confiável** (TCB no estilo LCF): [/docs/architecture/trusted-kernel](/pt-br/docs/architecture/trusted-kernel)
- **Metaprogramação**: [/docs/language/meta/overview](/pt-br/docs/language/meta/overview)
