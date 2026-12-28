---
sidebar_position: 1
title: FAQ
description: Respostas às perguntas que você fez antes de instalar.
locale: "pt-br"
canonicalId: "guides/faq"
canonicalSha256: "6693dc85d640b143"
slug: "/pt-br/docs/guides/faq"
---

# Perguntas frequentes {#frequently-asked-questions}

## Início rápido {#quick-start}

Combine um tipo de refinamento (`MetricValue`), coleções semânticas
(`List<T>`) e referências emprestadas padrão de Nível 0 (`&List<MetricValue>`)
em um exemplo mínimo executável:

```verum
type MetricValue is Int { self >= 0 };

fn total_cost(items: &List<MetricValue>) -> Int {
    let mut sum = 0;
    for item in items {
        sum += *item;
    }
    sum
}

fn main() {
    let items: List<MetricValue> = List.from([10, 20, 12]);
    assert_eq(total_cost(&items), 42);
    print(f"faq ok: total={total_cost(&items)}");
}
```

## Linguagem {#language}

### Qual é a estabilidade atual? {#what-is-the-current-stability}

O conjunto de recursos principais documentado está implementado e exercitado
pela suíte de conformidade: tipos de refinamento, tipos dependentes, HoTT
cúbico, verificação SMT, interpretador VBC e LLVM AOT são todos distribuídos
em um único binário `verum`. Ainda existem arestas em torno de recursos mais
recentes (normalização cúbica, GPU via MLIR). Espere atritos típicos de
adoção inicial.

### Qual é a velocidade? {#how-fast-is-it}

Compilações LLVM-AOT mantêm um **patamar de paridade com C nativo (1×)** —
uma carga de trabalho executada abaixo da paridade é tratada como um defeito
a ser corrigido, não como uma faixa aceitável. O
[modelo de referências CBGR](/pt-br/docs/language/cbgr) tem uma **meta de
projeto de `< 15 ns`** para desreferências Nível 0 não promovidas —
imperceptível na maioria dos códigos e eliminada inteiramente (`0 ns`) onde
a análise de escape promove referências para `&checked T`.

### Posso usá-la para trabalho embarcado / bare-metal? {#can-i-use-it-for-embedded-bare-metal-work}

Sim. A biblioteca padrão separa alvos *freestanding* e mínimos com
`@cfg(runtime = "embedded")` (somente pilha, sem heap) e
`@cfg(runtime = "none")` (sem runtime, `core/sys/no_runtime.vr`); em
`verum.toml`, `[runtime]` configura o comportamento do runtime (`cbgr_mode`,
`async_scheduler`, `heap_policy`, etc.) em vez de receber uma chave de string
`runtime = "..."` — consulte
[Níveis e perfis de runtime](/pt-br/docs/architecture/runtime-tiers#axis-3-runtime-profiles)
para a matriz exata de perfis e as limitações atuais do seletor na CLI.
Programas AOT gerados exigem chamadas de sistema diretas no Linux/FreeBSD,
libSystem no macOS, kernel32/ntdll no Windows e facilidades bare-metal para
alvos embarcados. Ainda há lacunas na implementação nativa; consulte o
[estado do AOT sem libc](/pt-br/docs/architecture/no-libc-architecture)
antes de depender de um artefato para implantação *freestanding*. A CLI do host
e o interpretador têm um requisito separado de compatibilidade com SO limpo e
podem usar libc.

### Ela possui coleta de lixo (garbage collection)? {#does-it-have-garbage-collection}

Não. CBGR é o modelo de memória: propriedade única (`Heap<T>`),
compartilhamento com contagem atômica de referências (`Shared<T>`) e referências
emprestadas (`&T`) que carregam um contador de geração verificado na desreferência
(meta de projeto `< 15 ns`, ou `0 ns` quando promovida pela análise de escape).
Sem pausas de GC.

### E quanto à programação assíncrona (async)? {#what-about-async}

De primeira classe: `async fn`, `.await`, executor *work-stealing*, canais,
broadcast e semáforos, concorrência estruturada via `nursery`, e
`select` como expressão de palavra-chave (junto com `Mutex` e `RwLock`
síncronos em `core.sync`). Veja
[async](/pt-br/docs/stdlib/async).

### Funciona no Windows / macOS / Linux? {#does-it-work-on-windows-macos-linux}

Nos três, além de WASM, embarcado e *no-runtime*. Os alvos iOS e Android
ainda não são suportados.

---

## Verificação {#verification}

### Trata-se de um provador de teoremas? {#is-this-a-theorem-prover}

Ela é *capaz de* realizar provas no nível de um provador de teoremas (veja
[provas](/pt-br/docs/verification/proofs)), mas você não precisa usar isso.
A maior parte do código usa [tipos de refinamento](/pt-br/docs/language/refinement-types) +
`@verify(formal)`, o que se sente como uma "verificação de tipos muito forte", não
como "prova de teoremas".

### Preciso provar tudo? {#do-i-have-to-prove-everything}

Não. A verificação é um [espectro](/pt-br/docs/foundations/gradual-verification).
Os perfis `application` e `systems` usam `runtime` por padrão (enquanto o
perfil `research` usa `formal` por padrão em `dev`/`test` e `certified`
em `release`, e `[verify].default_strategy` usa `"formal"` por padrão).
Você opta por `@verify(static)`, `@verify(formal)` ou mais forte apenas
onde importa.

### Qual resolvedor SMT ela utiliza? {#which-smt-solver-does-it-use}

A camada da linguagem é agnóstica em relação ao backend. A toolchain empacota
adaptadores de resolvedores atrás do roteador de capacidades — diferentes teorias
(LIA / vetores de bits / arrays vs. strings, aritmética não linear, SyGuS,
busca de modelos finitos) são roteadas para adaptadores distintos; `@verify(thorough)`
faz validação cruzada entre eles.
Veja [roteamento SMT](/pt-br/docs/verification/smt-routing).

### O que acontece quando o resolvedor excede o tempo limite? {#what-happens-when-the-solver-times-out}

O padrão é de 10 s por obrigação (`solver_timeout_ms = 10000`). Ao expirar o
tempo limite, o mecanismo de fallback tenta novamente com outro resolvedor.
Configurável em `verum.toml [verify]` por meio de `solver_timeout_ms` e
perfis nomeados `[verify.profiles.<name>]` (selecionados com
`--verify-profile <name>`; note que `[verify.modules.*]` é analisado como
recurso futuro e ainda não está conectado ao despacho).

### Posso verificar provas de uma biblioteca externa sem re-verificar? {#can-i-check-proofs-of-an-external-library-without-re-verifying}

Sim — código portador de prova (*proof-carrying code*). Um arquivo VBC incorpora
`ProofCertificate`s para suas obrigações; um consumidor verifica o pacote offline
sem executar o compilador completo. Veja
[provas → PCC](/pt-br/docs/stdlib/proof#proof-carrying-code-pcc-vr).

---

## Tipos {#types}

### Os tipos de refinamento realmente têm custo zero em tempo de execução? {#do-refinement-types-really-have-zero-runtime-cost}

Sim. Todo refinamento é apagado após a verificação de tipos. O valor é apenas
um `Int` (ou qualquer que seja o tipo base) em tempo de execução.

### Posso usá-los para modelagem de domínio? {#can-i-use-them-for-domain-modelling}

Esse é o uso principal:

```verum
type Port        is Int     { 1 <= self && self <= 65535 };
type AsciiToken  is Text    { self.len() > 0 && self.is_ascii() };
type NonEmpty<T> is List<T> { self.len() > 0 };
```

Para formatos completos com expressões regulares, como endereços de e-mail,
valide na fronteira com `core.text.regex.Regex.new` e envolva o resultado
em um newtype. Veja [padrões de refinamento](/pt-br/docs/cookbook/refinements).

### Qual é a diferença entre `List<T>` e `Vec<T>`? {#what-s-the-difference-between-list-and-vec}

Não existe `Vec`. [Honestidade semântica](/pt-br/docs/foundations/semantic-honesty):
tipos descrevem significado, não layout de memória. `List<T>` representa o significado
de coleção ordenada. A implementação padrão é um buffer contíguo expansível;
amanhã pode ser diferente — sem alterações no código-fonte.

### Ainda posso fazer programação de baixo nível com `unsafe`? {#can-i-still-do-unsafe-low-level-stuff}

Sim: `&unsafe T`, `*const T`, `*mut T`, `*volatile T`, `unsafe fn`,
blocos `extern "C"`. Usados para FFI, E/S mapeada em memória, implementações de
alocadores e primitivas dentro de `core.mem`.

---

## Ferramental {#tooling}

### Suporte a IDEs? {#ide-support}

LSP 3.17 completo. Extensão para VS Code ([Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode)),
configuração para Neovim e configuração para Emacs `lsp-mode` em
[Instalação](/pt-br/docs/getting-started/installation).
Recursos: diagnósticos em tempo real com contraexemplos, autocompletar,
dicas inline de tipo, dicas de nível de referência CBGR, dicas de refinamento
e correções rápidas (*quick fixes*).

### Depurador? {#debugger}

`verum dap` implementa o Debug Adapter Protocol. Funciona com qualquer
front-end compatível com DAP (VS Code, nvim-dap, IntelliJ).

### Registro de pacotes? {#package-registry}

`verum package publish`, `search` e `install` usam a URL `[registry].index`
do projeto. O serviço de registro e o fluxo completo de publicação até a
compilação estão em desenvolvimento. A publicação de código-fonte aceita
dependências versionadas do registro; dependências locais e Git devem ser
substituídas explicitamente antes da publicação. O manifesto da CLI rejeita
campos de dependência IPFS. Veja
[Pacotes Cog](/pt-br/docs/tooling/cog-packages) para comandos suportados e limitações.

### Posso escrever um binário que chame código C? {#can-i-write-one-binary-that-calls-out-to-c}

Sim. Bloco `extern "C"` com um contrato de fronteira (pré-condições,
efeitos de memória, segurança entre threads, transferência de propriedade,
protocolo de erro). Veja [FFI](/pt-br/docs/language/ffi).

### Onde está o `cargo add`? {#where-s-cargo-add}

`verum deps add <dep>`. Comandos completos da toolchain: veja
[Referência da CLI](/pt-br/docs/reference/cli-commands).

---

## Aprendizado {#learning}

### Por onde eu começo? {#where-do-i-start}

1. [Instalação](/pt-br/docs/getting-started/installation) (`curl ... | sh`).
2. [Olá, Mundo](/pt-br/docs/getting-started/hello-world) (5 minutos).
3. [Tour pela linguagem](/pt-br/docs/getting-started/tour) (10 minutos).
4. Escolha uma [receita do cookbook](/pt-br/docs/cookbook) parecida com a sua tarefa.
5. Leia a [filosofia](/pt-br/docs/foundations/principles) quando quiser
   entender o *porquê*.

### Eu conheço Rust / TypeScript / Go. Onde está a tabela de referência rápida? {#i-know-rust-typescript-go-where-s-the-quick-reference-table}

- [Vindo de Rust](/pt-br/docs/migrating/from-rust)
- [Vindo de TypeScript](/pt-br/docs/migrating/from-typescript)
- [Vindo de Go](/pt-br/docs/migrating/from-go)

### Qual é a ordem recomendada de estudo para os recursos avançados? {#what-s-the-recommended-study-order-for-the-advanced-features}

1. **Tipos de refinamento** — usados em toda parte; comece por aqui.
2. **Sistema de contextos** — `using [...]` substitui variáveis globais.
3. **Concorrência estruturada** — `nursery`, `select`.
4. **Referências em três níveis** — o CBGR é invisível no início; quando o
   desempenho importar, promova para `&checked T`.
5. **`@verify(formal)`** — anote uma função crítica; veja o que o
   resolvedor diz a você.
6. **Tipos dependentes / cúbicos** — recorra a eles quando tiver um
   motivo concreto.

---

## Design {#design}

### Por que não existe `null`? {#why-no-null}

Porque referências anuláveis por padrão levam a erros bilionários.
`Maybe<T>` torna a ausência um caso explícito que o compilador força
você a tratar.

### Por que três níveis de referência? {#why-three-reference-tiers}

Porque um único nível ou paga a verificação sempre (meta de projeto `< 15 ns`
— pequeno, mas não gratuito em um laço crítico) ou não verifica nada sempre
(inseguro demais como padrão). A análise de escape promove automaticamente `&T`
para `&checked T` quando provadamente seguro; você mantém a ergonomia, e o
compilador faz o trabalho.

### Por que `@` em vez de `!` para macros? {#why-not-for-macros}

Porque `!` é reservado para negação lógica (NOT) e para o tipo *never*, o
Verum usa o prefixo `@` uniformemente para constructos em tempo de compilação
(`@derive`, `@cfg`, `@verify` e macros definidas pelo usuário, como `@sql_query`),
enquanto operações integradas como `print(...)` e `assert(...)` são funções
comuns e `f"..."` é um literal de formatação.

### Por que chamar o gerenciador de pacotes de `cog`? {#why-name-the-package-manager-cog}

Porque "package" é sobrecarregado, "crate" já foi escolhido, e uma **cog**
(engrenagem) é algo que se encaixa a outras peças para mover um mecanismo maior.
A metáfora fez jus ao nome.

### Por que latim? {#why-latin}

*Verum* significa "verdade". A linguagem é construída para tornar as verdades
de um programa mecanicamente verificáveis. E é o nome distinto mais curto
que conseguimos encontrar.

---

## Veja também {#see-also}

- **[Solução de problemas](/pt-br/docs/guides/troubleshooting)** — quando algo
  dá errado.
- **[Boas práticas](/pt-br/docs/guides/best-practices)** — como usuários
  experientes estruturam código.
- **[Filosofia](/pt-br/docs/foundations/principles)** — a justificativa de design.
