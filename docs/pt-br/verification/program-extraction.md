---
sidebar_position: 14
title: "Extração de programas"
description: "Elevação de Curry-Howard de provas construtivas para código executável (Verum / OCaml / Lean / Coq), com wrappers de vinculação nativa via realize=."
locale: "pt-br"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/pt-br/docs/verification/program-extraction"
---

# Extração de programas {#program-extraction}

`verum extract` percorre cada marcador `@extract` / `@extract_witness` /
`@extract_contract` no seu projeto e emite o
**conteúdo computacional** de cada declaração marcada como código executável
na linguagem-alvo. Ele é o complemento operacional de `verum
export` (que exporta `typed-ir` e `owl2-fs`, enquanto recusa formatos de
certificado de assistentes de prova externos com código de saída `106`;
consulte [Exportação de provas](./proof-export.md)).

## Início rápido {#quick-start}

Extraia código executável diretamente de uma função pura formalmente verificada
cujas obrigações de prova são apagadas em tempo de execução:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Fundamento teórico — a correspondência de Curry-Howard {#1-theoretical-underpinning-the-curry-howard-correspondence}

A identificação fundacional da teoria dos tipos entre *provas* e
*programas* é o que dá sentido à extração:

```text
                  Lado lógico                   Lado computacional
      ----------------------------       ------------------------------
      Proposição          A              Tipo                      A
      Prova de A          a : A          Termo de tipo A           a : A
      Implicação          A → B          Tipo de função            A → B
      Conjunção           A ∧ B          Tipo produto              A × B
      Disjunção           A ∨ B          Tipo soma                 A + B
      Quant. universal    ∀ x:A. P(x)    Função dependente    Π x:A. P(x)
      Quant. existencial  ∃ x:A. P(x)    Par dependente       Σ x:A. P(x)
      Negação             ¬A             Função para ⊥             A → Empty
      Igualdade (HoTT)    a = b          Tipo de caminho           Path<A>(a,b)
      Refinamento         {x:A | P(x)}   Sigma sobre Bool     Σ x:A. P(x)
```

Uma prova de `∀x. ∃y. P(x, y)` é, portanto, uma função que, dado qualquer
`x`, produz tanto um `y` quanto a evidência de que `P(x, y)` é válido. O
*conteúdo computacional* é a própria função `λ x → y`; todo o
restante é a evidência do verificador.

`verum extract` marca o tipo de extração no comentário de cabeçalho emitido
(`@extract` / `@extract_witness` / `@extract_contract`) e emite um
andaime para o alvo que você escolher. (No emissor atual, todos os três
marcadores usam o mesmo rebaixamento de corpo `emit_scaffold` e ainda não
sintetizam asserções de contrato em tempo de execução para `@extract_contract`
nem extraem um corpo de prova para `@extract_witness`.)

### Por que isso importa na prática {#why-this-matters-in-practice}

- O código enviado para produção *já foi provado correto* no
  verificador do Verum. A extração não é uma etapa de prova separada —
  é a projeção do termo verificado sobre uma superfície
  executável.
- O código extraído não depende do Verum em tempo de execução; você
  pode distribuí-lo para qualquer ambiente que compile OCaml / Lean / Coq
  ou que execute Verum diretamente.
- A superfície de bugs encolhe para *o abaixador (lowerer)*, o *compilador-alvo*
  e o *runtime* — nenhum dos quais faz parte da TCB de prova.

## 2. Os três modos de extração {#2-the-three-extraction-modes}

| Marcador | O que é emitido | Uso típico |
|--------|-------------------|-------------|
| `@extract` | corpo da declaração (núcleo puro abaixado ou andaime) | algoritmos concretos com pré/pós-condições verificadas |
| `@extract_witness` | expressão da proposição da declaração (marcada como `@extract_witness` no cabeçalho) | especificações construtivas de existência |
| `@extract_contract` | corpo da declaração marcado como `@extract_contract` no cabeçalho (a síntese de asserções de contrato em tempo de execução ainda não é emitida) | declarações de fronteira marcadas para preservação de contrato |

Cada marcador aceita:

- Um **alvo** posicional opcional: `verum` (padrão), `ocaml`,
  `lean` ou `coq`.
- Uma palavra-chave opcional **`realize="<fn_name>"`** que delega para uma
  função nativa escrita à mão em vez de sintetizar o corpo.

Uma única declaração pode carregar múltiplos marcadores `@extract`; todos os
alvos gravam em um único diretório de saída plano (`extracted/<decl>.<ext>`).

### 2.1 `@extract` — extração de corpo completo {#2-1-extract-full-body-extraction}

Use quando a função ou teorema tiver um conteúdo computacional
significativo que você deseja como código executável:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

Após `verum extract`, `extracted/factorial.vr` emite o andaime do alvo
Verum. Para alvos não Verum (`ocaml`, `lean`, `coq`), `emit_scaffold`
atualmente emite andaimes unitários sem argumentos (`let factorial () = …`,
`def factorial : Unit := …`, `Definition factorial := … .`) sem
abaixar listas de parâmetros ou tipos de retorno, portanto declarações
parametrizadas exigem conectar os parâmetros antes de compilar sob
`dune`, `lake` ou `coqc`.

### 2.2 `@extract_witness` — extração somente de testemunha {#2-2-extractwitness-witness-only-extraction}

Use para marcar teoremas construtivos para extração de testemunha. No
emissor atual, `collect_extract_requests` abaixa a expressão `proposition`
do teorema para um andaime sem argumentos marcado com `@extract_witness`
em vez de sintetizar uma testemunha executável a partir do corpo `proof`:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — extração com preservação de contrato {#2-3-extractcontract-contract-preserving-extraction}

Marca uma declaração cujo refinamento destina-se a ser verificado em
uma fronteira FFI ou menos tipada:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

No emissor atual (`emit_scaffold`), `@extract_contract` registra
o tipo do marcador no comentário de cabeçalho do arquivo e emite o mesmo
andaime de corpo abaixado que `@extract` — a injeção automática de
asserções em tempo de execução ainda não é gerada.

## 3. Alvos e convenções por alvo {#3-targets-and-per-target-conventions}

| Alvo | Extensão | Comentário | Sintaxe de bloco | Formato de módulo |
|--------|-----------|---------|--------------|--------------|
| `verum` | `.vr` | `//` | `{ … }` | reverificar com `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

Os caminhos de saída têm como padrão `<project>/extracted/<decl-name>.<ext>`;
substitua com `--output <dir>`.

### 3.1 Matriz de cobertura {#3-1-coverage-matrix}

Os abaixadores (lowerers) para OCaml / Lean / Coq têm *cobertura parcial por projeto* —
eles traduzem o núcleo puramente funcional de forma idiomática e recuam para
um andaime com comentário de metadados para formas fora de seu vocabulário.
O alvo `verum` é estrutural (assinatura + corpo literalmente) e
cobre tudo o que `verum check` aceita.

| Construção | Verum | OCaml | Lean 4 | Coq |
|-----------|:-----:|:-----:|:------:|:---:|
| Literais (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Variáveis / caminhos | ✓ | ✓ (mangled) | ✓ | ✓ |
| Ops binárias (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Comparação (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Bit a bit (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / etc. | `&&&` / `\|\|\|` | ✗ (apenas prefixo) |
| Lógicas && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Concatenação `++` | ✓ | `@` | `++` | `++` |
| Unárias `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Chamadas de função | ✓ | ✓ | ✓ | ✓ |
| Chamadas de método `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Acesso a campo `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Pipeline `\|>` | ✓ | ✓ (nativo) | ✓ (nativo) | `(f x)` (reescrita) |
| Tuplas `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| TupleIndex `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Índice `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (padrão necessário) |
| NullCoalesce `a ?? b` | ✓ | match-em-Option | match-em-`some` | match-em-`Some` |
| Expressões `match` | ✓ | ✓ | ✓ | ✓ |
| Closures `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Guardas de braço de `match` | ✓ | ✗ | ✗ | ✗ |
| Closures com `async` / `move` / contexto | ✓ | ✗ | ✗ | ✗ |
| Métodos genéricos com `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Mutação, async, await | ✓ | ✗ | ✗ | ✗ |
| Padrões de registro / fatia / intervalo | ✓ | ✗ | ✗ | ✗ |

Quando uma subforma não é suportada, o abaixador retorna `None` e
o emissor recua para um comentário de metadados contendo o
código-fonte Verum original para tradução manual:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Isso mantém o arquivo estruturalmente bem formado (compila como um stub)
sem emitir silenciosamente código incorreto.

### 3.2 Mangling de identificadores {#3-2-identifier-mangling}

OCaml possui regras de identificadores mais estritas que Verum:

- Identificadores Verum são alfanuméricos + sublinhado — já são válidos
  em OCaml.
- Nomes Verum que começam com um dígito recebem o prefixo `_`
  (por exemplo, `1foo` → `_1foo`).
- Caracteres não alfanuméricos em nomes definidos pelo usuário são mapeados para `_`
  (por exemplo, `plus.comm` → `plus_comm`).
- Nomes de vinculação OCaml de nível superior (`mangle_ocaml_ident`)
  adicionam o prefixo `_` a nomes iniciados por letra maiúscula ASCII e
  convertem a letra inicial para minúscula (por exemplo, `Foo` → `_foo`),
  enquanto `ocaml_lower::mangle_ident` em nível de expressão preserva
  construtores de variante em maiúscula.

Os emissores de Lean e Coq não aplicam mangling a identificadores.

### 3.3 Escapamento de strings {#3-3-string-escaping}

As convenções de aspas e escape de cada alvo são respeitadas:

| Alvo | `"` | `\` | quebra de linha | não-ASCII |
|--------|-----|-----|-----------------|-----------|
| OCaml  | `\"` | `\\` | `\n` | passagem direta (UTF-8) |
| Lean   | `\"` | `\\` | `\n` | passagem direta (UTF-8) |
| Coq    | `""` | passagem direta | passagem direta | passagem direta |

## 4. A diretiva `realize="<fn_name>"` {#4-the-realize-directive}

`realize=` faz curto-circuito no caminho de síntese de corpo: em vez de
abaixar o termo de prova, o emissor gera um wrapper fino que
delega para a função nativa nomeada. A assinatura verificada da superfície
é preservada; o corpo torna-se uma única chamada de delegação.

Esse é o padrão canônico para vincular uma especificação verificada
a uma intrínseca de runtime, um wrapper de syscall estrangeira ou uma primitiva
SIMD/assembly escrita à mão — sem perder os tipos verificados por prova
na fronteira.

### 4.1 Quando usá-la {#4-1-when-to-use-it}

- A prova captura o *contrato* de uma primitiva que já
  existe em outro runtime (libc, OpenSSL, uma intrínseca de hardware).
- O corpo em Verum é um placeholder ou pseudocódigo que não é o
  caminho de runtime pretendido.
- Você deseja que o verificador imponha um refinamento no local de chamada,
  mas a computação real deve atingir uma implementação ajustada manualmente.

### 4.2 Formas de wrapper por alvo {#4-2-per-target-wrapper-shapes}

| Alvo | Wrapper |
|--------|---------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 Exemplo prático — vinculação nativa `realize` {#4-3-worked-example-x25519-binding}

```verum
// Vinculação ilustrativa `@extract(ocaml, realize = ...)` para um wrapper
// de multiplicação escalar X25519 (na stdlib, `core/security/ecc/x25519.vr`
// vincula diretamente via `@intrinsic("verum.x25519.scalar_mult")` em vez
// de `@extract`). Passar `ocaml` explicitamente seleciona saída `.ml`;
// omitir o alvo assume `verum` (`.vr`) por padrão.

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // O corpo é um placeholder — a vinculação realize assume o controle
    // no momento da extração. O verificador ainda checa os tipos da
    // superfície, de modo que os chamadores obtêm a assinatura checada por prova
    // sem pagar pela porta de referência em Verum.
    ...
}
```

Após `verum extract`, a saída em OCaml é:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Você pode combinar um alvo explícito com `realize=`:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Múltiplos alvos, uma vinculação {#4-4-multiple-targets-one-binding}

Empilhe marcadores `@extract` para distribuir uma única vinculação realize entre
famílias de alvos:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. Fluxo de trabalho na CLI — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argumento | Significado |
|----------|---------|
| (sem args) | percorre todos os `.vr` sob o diretório do manifesto |
| `<file.vr>` | analisa apenas o arquivo nomeado |
| `--output <dir>` | grava em `<dir>/` (padrão `extracted/`) |

Códigos de saída:

- `0` — executado até o fim (inclusive quando nenhum marcador é encontrado
  ou quando arquivos individuais não analisáveis são contabilizados como `skipped`).
- diferente de zero — erro de E/S ou erro estrito de argumento de CLI.

`discover_vr_files` percorre a árvore do projeto via `walkdir::WalkDir`
(em ordem do sistema de arquivos, não ordenada) e grava um arquivo por
declaração extraída em `<output>/<decl>.<ext>`.

## 6. Trilha de auditoria e fronteira de confiança {#6-audit-trail-and-trusted-boundary}

Todo arquivo emitido carrega um cabeçalho que nomeia:

1. O tipo de extração (`@extract` / `@extract_witness` /
   `@extract_contract`).
2. O alvo.
3. O arquivo-fonte `.vr` de onde a declaração veio.
4. Se há uma vinculação `realize=` em vigor e o nome da função nativa
   vinculada.
5. Se o abaixamento do corpo teve sucesso ou recuou para o
   andaime com comentário de metadados.

Essas cinco linhas são estáveis, legíveis por máquina e pensadas para serem
pesquisáveis via grep por auditores a jusante:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Vinculações realize fazem parte da fronteira de confiança — o verificador
provou a *superfície*, não a implementação nativa. Rastreie-as
explicitamente em sua auditoria de cadeia de suprimentos.

## 7. Comparação — extract vs. export {#7-comparison-extract-vs-export}

| Eixo | `verum extract` | `verum export` |
|------|-----------------|----------------|
| Saída | código executável / andaimes | IR tipada versionada (`typed-ir`) ou ontologia OWL 2 Functional Syntax (`owl2-fs`) |
| Alvo padrão | Verum (reverificável) | nenhum (deve passar `--to`) |
| Alvos suportados | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (formatos de assistentes de prova externos `dedukti`, `coq`, `lean`, `agda`, `metamath` são recusados com código de saída `106` antes da gravação) |
| Direcionador por declaração | attrs tipados `@extract*` | arquivo único verificado (`typed-ir`) ou atributos `@owl2_*` do projeto (`owl2-fs`) |
| Caminho de saída padrão | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) ou `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| Suporte a `realize=` | sim | não |

Use `verum extract` quando quiser **código executável** derivado de
declarações verificadas. Use `verum export --to typed-ir` ou
`--to owl2-fs` para artefatos de AST tipada ou ontologia OWL 2; para
certificados de prova nativos verificados (`verum-native/1` / `.vproof`),
consulte [Exportação de provas](./proof-export.md) e
[Reprodução de provas nativas](../tooling/native-proof-replay.md).

## 8. Padrões comuns e receitas {#8-common-patterns-and-recipes}

### 8.1 Extração multialvo {#8-1-multi-target-extraction}

Emita a mesma definição verificada em múltiplas linguagens-alvo
empilhando marcadores `@extract`:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Pipeline de CI (após conectar assinaturas de parâmetros em quaisquer andaimes unitários não Verum):

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 Marcando exportações FFI com `@extract_contract` {#82-refinement-preserving-ffi-export}

Marque declarações de fronteira com `@extract_contract` para que a revisão
e as ferramentas a jusante saibam que o refinamento é portador de contrato
(lembrando que o `emit_scaffold` atual registra `@extract_contract` no
comentário de cabeçalho sem sintetizar asserções em tempo de execução ainda):

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 Especificação verificada, implementação ajustada manualmente {#8-3-verified-spec-hand-tuned-implementation}

Vincule uma superfície verificada a uma rotina ajustada manualmente sem perder a
assinatura checada por prova:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // O corpo em Verum prova a pós-condição; a vinculação realize
    // roteia chamadas em tempo de execução para a primitiva SIMD.
    ...
}
```

### 8.4 Extração seletiva {#8-4-selective-extraction}

Percorra apenas um arquivo:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Útil para ciclos internos curtos de CI nos quais percorrer o projeto inteiro
seria exagero.

## 9. Armadilhas comuns {#9-common-pitfalls}

- **Fallback do abaixador não é falha.** Um andaime com comentário de metadados
  na saída OCaml/Lean/Coq significa que a construção saiu do
  subconjunto de cobertura parcial; o código-fonte Verum verificado é preservado
  no comentário. Traduza manualmente ou permaneça no alvo
  Verum.
- **`realize=` ignora completamente o abaixamento do corpo.** Se você definir
  `realize="..."`, o corpo é substituído pelo wrapper de delegação
  incondicionalmente — o abaixador nunca é consultado. Use
  isso quando você *quiser* explicitamente a vinculação.
- **A sintaxe de destino é idiomática por alvo, não Verum literal.**
  `Eq` é abaixado para `=` em OCaml, `==` em Lean (igualdade em tempo de execução
  Decidable), `=?` em Coq (igualdade Bool do mathcomp). Leia a
  tabela de cobertura na §3.1 antes de depender de uma superfície específica.
- **Identificadores com mangling (apenas OCaml).** A saída OCaml de nível
  superior transforma `plus.comm` em `plus_comm` e `Foo` iniciado por
  maiúscula em `_foo`. Os emissores de Lean e Coq preservam nomes de
  identificadores Verum literalmente sem mangling.
- **Guardas de `match` acionam fallback.** Um braço `match` com uma guarda `when`
  retorna `None` do abaixador (fallback gracioso).
  Reestruture como `if` aninhado dentro do corpo para que o abaixador
  parcial possa tratá-lo.

## 10. Veja também {#10-see-also}

- **[Referência → Registro de atributos](/pt-br/docs/reference/attribute-registry#program-extraction)** — tabela completa de atributos.
- **[Referência → Comandos da CLI](/pt-br/docs/reference/cli-commands#verum-extract-file-output-dir)** — referência de flags.
- **[Verificação → Exportação de provas](/pt-br/docs/verification/proof-export)** — exportando *certificados de prova* (em vez de conteúdo de programa).
- **[Verificação → Fluxo de trabalho na CLI](/pt-br/docs/verification/cli-workflow)** — superfície completa da CLI de verificação.
- **[Linguagem → atributos](/pt-br/docs/language/attributes)** — guia de uso de atributos.
