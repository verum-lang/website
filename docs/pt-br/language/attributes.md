---
sidebar_position: 18
title: Atributos
description: "Anotações em tempo de compilação @name em Verum: derivações, layout de memória, verificação, FFI, otimização, testes e compilação condicional."
locale: "pt-br"
canonicalId: "language/attributes"
canonicalSha256: "dcc57fdaa9cb0238"
slug: "/pt-br/docs/language/attributes"
---

# Atributos {#attributes}

Atributos (escritos como `@name` ou `@name(args)`) são anotações em tempo de compilação anexadas à declaração, bloco, campo, variante, ramo de `match` ou laço que os segue imediatamente. Eles controlam derivação de protocolos, layout de memória, estratégia de verificação, vinculação FFI, dicas de otimização, testes e compilação condicional.

Esta página é o guia de uso. Para a tabela completa por atributo e códigos de validação, veja o
**[Registro de atributos](/pt-br/docs/reference/attribute-registry)**.

## Início rápido {#quick-start}

Combine `@derive(Clone, PartialEq, Eq)`, `@repr(C)` e `@inline(always)` em um
tipo e uma função auxiliar em um único arquivo executável:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type PacketHeader is {
    version: UInt16,
    flags: UInt16,
};

@inline(always)
fn is_v2(h: &PacketHeader) -> Bool {
    h.version == 2_u16
}

fn main() {
    let hdr = PacketHeader { version: 2_u16, flags: 1_u16 };
    let copy = hdr.clone();
    assert(hdr == copy);
    assert(is_v2(&copy));
    print(f"attributes ok: v={copy.version}");
}
```

## Sintaxe {#syntax}

```verum
@derive(Clone, PartialEq)                  // em um tipo
@verify(thorough)                          // em uma função
@cfg(feature = "gpu")                      // em qualquer item ou bloco
@test                                      // marca um teste unitário
public fn api_entry() { ... }
```

Formas:

- `@name` — atributo simples.
- `@name(arg1, arg2)` — argumentos posicionais.
- `@name(key = value)` ou `@name(key: value)` — argumentos nomeados (`=` é preferível em código novo; tanto `=` quanto `:` são aceitos pela gramática).

Atributos sempre se anexam ao item **seguinte**. Atributos no nível do módulo (como `@profile(systems)`, `@no_implicit_prelude` ou `@cfg(...)`) são posicionados diretamente acima do cabeçalho `module`. Verum usa o prefixo `@` uniformemente e não possui sintaxe de atributos entre colchetes.

## Famílias comuns de atributos {#common-attribute-families}

### Derivações — `@derive(...)` {#derives-derive}

```verum
@derive(Clone, PartialEq, Eq, Hash, Ord, Default)
type Config is {
    retries: Int,
    timeout_ms: Int,
};
```

No caminho comum de compilação a partir do código-fonte, o compilador expande:

- `Clone` (com `@clone(copy)` opcional em campos `Copy`), `PartialEq`, `Eq` e `Hash` para tipos registro nominais e tipos soma.
- `Ord` e `Default` para registros de projeto não vazios (`PartialOrd` é fornecido automaticamente pela implementação abrangente da biblioteca padrão para `Ord`).

Solicitar um protocolo sem suporte em `@derive(...)` emite o aviso `W0507`; implemente esse protocolo explicitamente com `implement Proto for T { ... }`. Veja
**[Implementações de protocolos derivados](/pt-br/docs/language/meta/derives)**.

### Layout — `@repr`, `@align`, `@packed`, `@bitfield` {#layout-repr-align-packed-bitfield}

```verum
@repr(C)           type CStruct is { x: Int32, y: Int32 };  // layout compatível com C
@repr(transparent) type Wrapper is (Int);                   // layout idêntico ao interno
@repr(align(16))   type Aligned is { data: [Byte; 16] };    // força alinhamento de 16 bytes
@repr(packed)      type Packed  is { tag: Byte, val: Int }; // remove preenchimento entre campos

@bitfield
@endian(big)
type Flags is {
    @bits(1) @offset(0) enabled: Bool,
    @bits(3) @offset(4) mode: UInt,
};
```

`@repr` é válido **apenas em tipos** (nunca em funções). `@bitfield` não pode ser combinado com `@repr` ou `@packed`.

### Verificação — `@verify` {#verification-verify}

```verum
@verify(runtime)           // apenas asserções em tempo de execução
@verify(static)            // verificações estáticas no nível de tipos e CBGR
@verify(formal)            // verificação SMT completa (padrão recomendado para produção)
@verify(fast)              // timeout curto; pode desistir em objetivos difíceis
@verify(proof)             // prova por táticas fornecida pelo usuário, reverificada pelo núcleo
@verify(thorough)          // corrida em portfólio com timeout estendido + verificações de terminação
@verify(reliable)          // thorough + concordância unânime de duplo solucionador
@verify(certified)         // reliable + certificado de prova exportável reverificado pelo núcleo
@verify(synthesize)        // sintetiza um termo a partir da especificação
@verify(complexity_typed)  // verificação polinomial de aritmética limitada
@verify(coherent_static)   // verificações estáticas de coerência operacional
@verify(coherent_runtime)  // coherent_static + emissão de monitor em tempo de execução
@verify(coherent)          // verificação completa bidirecional de coerência estática + em tempo de execução
```

A estratégia controla **que tipo de garantia** você deseja; o subsistema de solucionadores escolhe **qual backend** descarrega a obrigação por meio do roteador de capacidades.

**Semântica das estratégias:**

| Estratégia | SMT? | Multiplicador de timeout | Validação cruzada | Exportação de cert. | Quando usar |
|---|:---:|:---:|:---:|:---:|---|
| `runtime` | — | n/a | — | — | dev / depuração, aceitar custo em tempo de execução |
| `static` | — | n/a | — | — | verificações estruturais / apenas CBGR |
| `formal` | ✓ | 1× | — | — | padrão para obrigações de refinamento |
| `proof` | ✓ / tática | 1× | reverificação no núcleo | — | provas por táticas fornecidas pelo usuário |
| `fast` | ✓ | 0.3× | — | — | IDE / ao digitar, aceitar cobertura parcial |
| `thorough` | ✓ | 2× | portfólio | — | compilações de lançamento, invariantes obrigatórias e terminação |
| `reliable` | ✓ | 2× | concordância de duplo solucionador | — | código de alta garantia exigindo concordância entre solucionadores |
| `certified` | ✓ | 3× | portfólio + reprodução no núcleo | ✓ | entrega de certificados de prova exportáveis |
| `synthesize` | ✓ | 5× | — | — | derivar corpos de função a partir de especificações |
| `complexity_typed` | ✓ | limitado | — | — | fragmentos polinomiais de aritmética limitada |
| `coherent_static` | ✓ | 1× | — | — | verificações de coerência operacional em tempo de compilação |
| `coherent_runtime` | ✓ | 1× | — | — | `coherent_static` mais emissão de monitor em tempo de execução |
| `coherent` | ✓ | 2× | bidirecional | — | validação completa de coerência estática + em tempo de execução |

Botões de ajuste do lado do solucionador (timeouts, limites de memória, estratégia de quantificadores, cache) ficam em `verum.toml` sob `[verify.solver]` — veja
**[verificação → ajuste do solucionador](/pt-br/docs/verification/solver-tuning)** e
**[verificação → roteamento SMT](/pt-br/docs/verification/smt-routing)**.

**Precedência** (maior → menor):

1. Flag de CLI (`verum verify --mode thorough` ou `-m thorough`).
2. `[verify.profiles.<name>]` se `--verify-profile <name>` estiver definido.
3. Atributo `@verify(<strategy>)` no item.
4. `[verify].default_strategy` no nível superior.
5. Padrão embutido (`formal`).

:::note{title="Sobrescritas por módulo no manifesto"}
`[verify.modules."<path>"]` é aceita pelo analisador de manifesto de `verum.toml`
como uma seção reservada para uso futuro, mas o despacho por módulo ainda não
está conectado ao pipeline de verificação. Use atributos `@verify(...)` no
nível de item ou perfis nomeados `[verify.profiles.<name>]` com
`--verify-profile` para sobrescritas ativas.
:::

`@verify` não é repetível (`W0403` se empilhado duas vezes no mesmo item). Encadeie estratégias de fallback em um único atributo (`@verify([proof, static, runtime])`):

```verum
@verify(certified)
fn signature_verify(msg: &Bytes, sig: &Bytes, pk: &PublicKey) -> Bool {
    // ... corpo da prova formal ...
}
```

A verificação de fallback para todo o projeto é configurada em `verum.toml` por
meio de `[verify].default_strategy` (para o pipeline de verificação) e
`[profile.<name>].verification` (para perfis de compilação):

```toml
[verify]
default_strategy = "formal"       # qualquer uma das 13 estratégias da gramática

[profile.release]
verification = "certified"        # qualquer estratégia ou "none" (em minúsculas, sem sublinhados)
```

| Configuração | Padrão | Valores aceitos |
|---|---|---|
| `[verify].default_strategy` | `"formal"` | Qualquer uma das 13 estratégias da gramática (`runtime`, `static`, `formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, `synthesize`, `complexity_typed`, `coherent_static`, `coherent_runtime`, `coherent`). |
| `[profile.<name>].verification` | `"runtime"` | `"none"` ou qualquer nível de verificação serializado em minúsculas (`runtime`, `static`, `fast`, `formal`, `proof`, `thorough`, `reliable`, `certified`, `synthesize`, `complexitytyped`, `coherentstatic`, `coherentruntime`, `coherent`). |

### Determinismo — `@deterministic_fp` {#determinism-deterministicfp}

```verum
@deterministic_fp                 // aviso em callee não determinístico (padrão)
fn cptp_step(rho: &Matrix7x7, h_eff: &Matrix7x7, dt: Float) -> Matrix7x7 { ... }

@deterministic_fp(strict)         // erro em callee não determinístico
fn consensus_state_root(state: &State) -> [Byte; 32] { ... }
```

`@deterministic_fp` é um **contrato estrutural de determinismo de ponto flutuante** que fixa a função a uma semântica de ponto flutuante reprodutível bit a bit:

1. **Modo de arredondamento** — arredondar para o par mais próximo (*round-to-nearest-even*); o corpo não pode abrir um escopo `with_rounding(...)`.
2. **Sem contração FMA** — a geração de código emite instruções `mul` + `add` separadas mesmo em hardware com FMA nativo.
3. **Restrição da biblioteca matemática** — chamadas transcendentais ficam limitadas ao subconjunto canônico [`core.math.ieee754_deterministic`](/pt-br/docs/stdlib/math). Chamadas a funções `libm` da plataforma são sinalizadas.

A propriedade se propaga: chamar um *callee* não determinístico em ponto flutuante emite um aviso sob `@deterministic_fp` e um erro fatal sob `@deterministic_fp(strict)`.

#### Por que isso é separado de `pure fn` {#why-this-is-separate-from-pure-fn}

`pure fn` (e seu alias `@pure`) declara a propriedade computacional em tempo de compilação `Pure` (sem efeitos colaterais, custo zero em tempo de execução). O determinismo de ponto flutuante é um eixo independente: uma função pode ser pura e ainda assim dependente de hardware (usando FMA ou `libm` da plataforma), ou impura e ainda assim determinística em ponto flutuante (registrando logs enquanto restringe operações de ponto flutuante ao subconjunto determinístico).

| Caminho | Recomendação |
|---|---|
| Cálculo de hash de bloco / raiz de estado de consenso | `@deterministic_fp(strict)` |
| Passo CPTP / Lindbladiano em matrizes de densidade holon | `@deterministic_fp(strict)` |
| Geração de polinômios de traço STARK / Halo2 | `@deterministic_fp(strict)` |
| Núcleo numérico com compilação reprodutível | `@deterministic_fp(strict)` |
| Renderização de UI limitada por desempenho, laços quentes de simulação | deixar sem anotação (FMA + matemática nativa permitidos) |

### FFI — `@extern` {#ffi-extern}

```verum
@extern("C")
fn c_function(x: Int) -> Int;

@extern("C", calling_convention = "stdcall")
fn windows_call(handle: Int) -> Int;
```

### Otimização — `@inline`, `@cold`, `@hot`, `@vectorize`, `@unroll` {#optimisation-inline-cold-hot-vectorize-unroll}

```verum
@hot
@inline
fn tight_inner_loop(x: Int) -> Int { x * 2 + 1 }

@cold
fn error_path() { panic("unexpected state"); }

@vectorize(width: 8)
fn sum(xs: &[Float]) -> Float {
    let mut total = 0.0;
    for x in xs {
        total = total + *x;
    }
    total
}

fn process(xs: &[Int]) -> Int {
    let mut acc = 0;
    @unroll(4)
    for x in xs {
        acc = acc + *x;
    }
    acc
}
```

- `@vectorize` aceita `@vectorize`, `@vectorize(force)` ou `@vectorize(width: N)` em laços ou funções.
- `@unroll(N)` e `@unroll(full)` aplicam-se a **laços** (`@no_unroll` desabilita o desenrolamento).
- Pares conflitantes (`@cold` + `@hot`, `@cold` + `@inline`, `@likely` + `@unlikely`, `@vectorize` + `@no_vectorize`, `@unroll` + `@no_unroll`) emitem `W0402`.

### Testes — `@test`, `@property`, `@bench` {#testing-test-property-bench}

```verum
@test
fn foo_works() {
    assert_eq(1 + 1, 2);
}

@property
fn sort_is_idempotent(xs: List<Int>) {
    let once = sorted(&xs);
    let twice = sorted(&once);
    assert_eq(once, twice);
}

@property(runs = 500, seed = 0x1234)
fn reverse_involution(xs: List<Int>) {
    assert_eq(reversed(&reversed(&xs)), xs);
}

@bench
fn throughput_bench() {
    let _ = work(1024);
}
```

### Compilação condicional — `@cfg` {#conditional-compilation-cfg}

Condições empilhadas em uma declaração precisam ser todas satisfeitas. Uma condição em um caso de tipo soma controla se o caso existe. Uma condição em um campo nomeado de carga útil controla os campos disponíveis para construtores e padrões.

```verum
public type Packet is
    Data { always: Int, @cfg(target_os = "windows") extra: Bool }
    | @cfg(target_arch = "aarch64") @cfg(target_os = "windows") ArmWindows
    | @cfg(target_os = "macos") Darwin;
```

No macOS, `Data` tem um campo e `Darwin` está disponível. No Windows, `Data` também tem `extra`, e `ArmWindows` está disponível em AArch64.

`@cfg` não se restringe a declarações. Ele também condiciona um **bloco de instruções**, um **método dentro de um bloco `implement`**, e pode ser lido como um **valor `Bool`**:

```verum
fn tune() {
    // Bloco de instruções: blocos excluídos NÃO são compilados E NÃO são
    // verificados por tipos, então podem referenciar nomes específicos da plataforma.
    @cfg(target_arch = "x86_64") {
        let _ = arch_prctl(ARCH_SET_FS, tcb);
    }

    // Posição de valor: o próprio valor-verdade do predicado.
    let wide: Bool = @cfg(target_pointer_width = "64");
}
```

Um bloco condicionado é uma **instrução** e não produz valor, portanto uma cadeia de blocos `@cfg` não pode ser a expressão final de uma função:

```verum
// ERRADO — o corpo consiste em duas instruções, então `pick` produz Unit:
fn pick() -> Text {
    @cfg(target_os = "windows")      { ";" }
    @cfg(not(target_os = "windows")) { ":" }
}
```

Use instruções `return` explícitas (com uma expressão final de fallback para plataformas não listadas), ou eleve o predicado para uma expressão `if` quando os ramos forem valores:

```verum
fn pick() -> Text {
    if @cfg(target_os = "windows") { ";" } else { ":" }
}

fn page_size() -> Int {
    @cfg(target_os = "linux") { return 4096; }
    @cfg(target_os = "macos") { return getpagesize(); }
    4096
}
```

Dentro de blocos `implement`, condicione definições de métodos por plataforma diretamente:

```verum
implement UnixStream {
    @cfg(target_os = "linux")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "macos")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }

    @cfg(target_os = "windows")
    public fn peer_cred(&self) -> Result<PeerCred, UnixError> { ... }
}
```

Um corpo excluído é descartado antes da verificação de tipos, portanto pode usar importações e intrínsecos específicos de seu alvo. Qualquer importação necessária apenas por um bloco condicionado deve carregar o `@cfg(...)` correspondente.

### Auxiliares de serialização {#serialisation-helpers}

```verum
type Message is {
    @serialize(rename = "user_id")
    id: Maybe<Int>,
    @skip_serialize
    internal_token: Text,
    payload: Bytes,
};
```

### Validação {#validation}

```verum
type User is {
    @range(min = 1, max = 120)
    age: Int,
    @pattern("^[a-z0-9]+$")
    username: Text,
};
```

### Documentação {#documentation}

Comentários `///` são açucarados para `@doc("...")`. Anexe `@doc("...")` explicitamente ao gerar documentação programaticamente.

### Extração de programas {#program-extraction}

```verum
// Extrai uma prova construtiva como código executável (alvo Verum padrão).
@extract
public fn double(n: Int) -> Int { n + n }

// Extrai para Lean 4.
@extract(lean)
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// Vincula uma especificação verificada a um intrínseco de runtime sem perder
// a assinatura de superfície verificada por prova.
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }
```

Veja **[Verificação → Extração de programas](/pt-br/docs/verification/program-extraction)**
e **[Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry#program-extraction)**.

## Alvos de atributos {#attribute-targets}

Todo atributo registrado especifica quais alvos da AST ele pode anotar (funções, tipos, campos, variantes, blocos `implement`, protocolos, módulos, laços, instruções, expressões, parâmetros ou estáticos).

O compilador impõe as regras de alvo diretamente:

- Aplicar `@repr(...)` a uma função é **incondicionalmente rejeitado** em `verum check`, `verum verify` e `verum run`:

```verum
@repr(C)
fn invalid_target() {}
// error: `@repr` controls the memory layout of a TYPE and cannot be applied to a function
//   help: move it to the type declaration, or drop it
```

- Outras incompatibilidades de alvo emitem `W0401` (`@name is not valid on <target>`), nomes de atributos desconhecidos emitem `W0400` (ou `W0402` no modo de validação estrita), conflitos emitem `W0402`, e atributos duplicados não repetíveis emitem `W0403`.

Veja o **[Registro de atributos](/pt-br/docs/reference/attribute-registry)** para os alvos permitidos de cada atributo.

## Atributos personalizados {#custom-attributes}

Manipuladores em tempo de compilação são escritos como declarações `meta fn` usando os meta-contextos padrão (`AstAccess`, `TypeInfo`, `CompileDiag`, `Hygiene`), e registrados com `@derive_macro("Name")`, `@tagged_literal("tag")` ou `@interpolation_handler("name")`. Atributos consultivos também podem ser inspecionados diretamente por meio de `core.meta.attribute.Attribute`.

```verum
mount core.meta.token.TokenStream;
mount core.meta.contexts.{AstAccess, CompileDiag};

@tagged_literal("hex")
public meta fn parse_hex(content: Text) -> TokenStream
    using [AstAccess, CompileDiag]
{
    // Valida `content` em tempo de compilação e emite tokens via `quote { ... }`.
    quote { Bytes.from_hex($content) }
}
```

Veja **[Metaprogramação](/pt-br/docs/language/meta/overview)** e
**[Os quatro tipos de macro](/pt-br/docs/language/meta/macro-kinds)** para o modelo completo de registro e expansão.

## Empilhamento {#stacking}

Múltiplos atributos se empilham de cima para baixo sobre uma declaração:

```verum
@cfg(feature = "gpu")
@verify(thorough)
@inline
public fn gpu_entry(n: Int) -> Int {
    n * 2
}
```

O compilador valida cada atributo na pilha em relação ao item-alvo e verifica conflitos e duplicatas não repetíveis.
