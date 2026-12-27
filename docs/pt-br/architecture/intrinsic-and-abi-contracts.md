---
sidebar_position: 20
title: "Contratos de Intrínsecos, Cópia de Valores e ABI"
description: "Invariantes do compilador e do runtime que regem o despacho de intrínsecos VBC, referências retornadas, cópia de valores, buffers de bytes FFI, rebaixamento cross-target e travessia limitada de pilha."
locale: "pt-br"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/pt-br/docs/architecture/intrinsic-and-abi-contracts"
---

# Contratos de Intrínsecos, Cópia de Valores e ABI {#intrinsic-value-copy-abi-contracts}

O Verum executa cada programa por meio de uma única representação intermediária — [bytecode VBC](/pt-br/docs/architecture/vbc-bytecode) — consumida tanto pelo interpretador de Nível 0 quanto pelo backend AOT LLVM de Nível 1. Como ambos os níveis devem observar semântica idêntica sem camadas intermediárias ocultas em tempo de execução, a fronteira entre declarações da linguagem, opcodes VBC, layouts de memória e ABIs estrangeiras é regida por seis contratos arquiteturais estritos:

1. **Despacho de Intrínsecos VBC-First** — um único registro detém a identidade das primitivas; não existem camadas intermediárias em C/C++ de autoria do projeto em nenhum nível.
2. **Lei de Travessia Limitada e Sem Expansão de Pilha** — os passes do compilador e do runtime utilizam listas de trabalho explícitas e limitadas sobre pilhas comuns de threads do sistema operacional.
3. **Contrato de Referência Retornada (`&T`)** — produtores nativos efetivamente selecionados e recibos de local de chamada determinam se um registrador carrega um endereço ou um valor pré-carregado.
4. **Contrato de Cópia de Valores** — `CloneTyped` copia o armazenamento próprio de acordo com declarações resolvidas ao longo de sete fronteiras sintáticas de cópia.
5. **Contrato de Buffer de Bytes FFI** — buffers empacotados `[Byte; N]`, fatias `FatRef<T>` com passo reservado (*reserved-stride*) e layouts `sockaddr` sensíveis ao alvo atravessam a ABI C de forma limpa.
6. **Invariante de Rebaixamento Cross-Target** — toda decisão de geração de código específica de plataforma lê a tripla de destino (*target triple*) do módulo LLVM, nunca o sistema operacional ou a arquitetura do host do compilador.

```mermaid
flowchart LR
    Src["Código-fonte Verum (.vr)"] --> VBC["Bytecode VBC + TypeRef"]
    Reg["Registro de Intrínsecos<br/>(verum_vbc::intrinsics)"] -. "identidade e aridade" .-> VBC
    VBC --> T0["Nível 0: Interpretador VBC<br/>manipuladores diretos de opcode"]
    VBC --> T1["Nível 1: Rebaixamento LLVM AOT<br/>target_triple.rs + recibos nativos"]
    T0 --> OS["ABI de SO documentada<br/>(syscalls / libSystem / Win32)"]
    T1 --> OS
```

---

## Início rápido {#quick-start}

Verifique leituras de campos emprestados e cópia explícita de valores através de uma fronteira de registro em um trecho executável:

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. Contrato de Despacho de Intrínsecos VBC-First {#vbc-intrinsic-dispatch}

### Modelo Mental {#mental-model}

As primitivas da linguagem e da biblioteca padrão são **intrínsecos VBC**. O registro de intrínsecos (`crates/verum_vbc/src/intrinsics/`) detém a identidade canônica e a aridade de cada operação. O interpretador de Nível 0 executa a instrução VBC diretamente; o backend de Nível 1 rebaixa a mesma instrução VBC para instruções de máquina do alvo ou para LLVM IR.

:::caution{title="Sem Camadas Intermediárias em C/C++ de Autoria Própria"}
Nenhum nível de execução pode implementar uma primitiva Verum chamando código C ou C++ escrito pelo projeto, compilando um shim em C para bitcode ou arquivo estático, ou substituindo por um atalho opaco em Rust do host. Vínculos do host do compilador com LLVM, LLD e TableGen, juntamente com ABIs de SO documentadas na fronteira da plataforma (consulte a [Arquitetura Sem libc](/pt-br/docs/architecture/no-libc-architecture)), são distintos do rebaixamento de operações Verum.
:::

A biblioteca padrão declara intrínsecos em duas formas legais:

```verum
// Forma 1: Wrapper com corpo usando a forma de chamada @intrinsic(...)
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Forma 2: Declaração sem corpo carregando um nome intrínseco canônico do LLVM
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### `@intrinsic` no Corpo vs. Autoridade da Tabela {#body-intrinsic-vs-table-authority}

Toda função pública da biblioteca padrão cujo corpo é uma única chamada `@intrinsic("...", args)` **não deve** também ser pré-registrada em `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`).

- A chamada `@intrinsic(...)` no corpo do código-fonte é a única autoridade de despacho.
- A tabela de pré-registro é reservada exclusivamente para aliases de métodos sem corpo (como métodos de runtime de `Duration`, `Instant`, `Stopwatch`, `PerfCounter` e `DeadlineTimer`) que não possuem um corpo Verum paralelo.
- A identidade chamável vem de `intrinsic_name`, enquanto a titularidade de código-fonte executável vem de `has_source_body`. Chamadas diretas e chamadas por meio de valores de função de primeira classe mantêm identidade, aridade e verificações de capacidade idênticas.
- Implementações nativas vinculam-se estritamente por meio da identidade canônica do registro e da ABI verificada — um nome de símbolo coincidente por si só não concede vínculo intrínseco, e declarações de intrínsecos sem suporte falham explicitamente em vez de fabricar valores padrão `Unit`.

### Requisito de Alias Canônico do LLVM {#llvm-canonical-alias-requirement}

Toda declaração sem corpo `@intrinsic("llvm.<name>.<width>")` em `core/` deve possuir um alias correspondente em `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`. Sem esse mapeamento, o rebaixamento de chamada não consegue interceptar a declaração e recai em uma chamada vazia sem corpo que retorna `Unit`.

| Atributo Canônico do LLVM | Entrada Canônica do Registro |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Disciplina de Aridade no Local de Chamada {#call-site-arity-discipline}

Todo local de chamada `@intrinsic("...", args)` deve passar uma contagem de argumentos igual ao `param_count` da entrada do registro. Por exemplo, rotações de dois operandos (`rotl`, `rotr`) despacham para `@intrinsic("rotate_left", x, n)` e `@intrinsic("rotate_right", x, n)`, enquanto deslocamentos em funil (*funnel shifts*) de três operandos (`fshl`, `fshr`) passam todos os três operandos (`@intrinsic("fshl", a, b, c)`). Preenchimento silencioso com registradores zerados ou truncamento de operandos é proibido.

### Arquitetura de Célula de Suporte para `static mut` {#static-mut-backing-cell-architecture}

Uma declaração `static` comum detém uma célula de suporte estável durante toda a vida do programa; uma `@thread_local static` detém uma célula de suporte estável por thread nativa do SO. Obter um endereço bruto de uma variável estática nomeada rebaixa diretamente para opcodes de endereço de célula, em vez de fabricar um padrão de bits de referência codificado em registrador:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — codifica o registrador de destino e um slot de declaração relocado de 16 bits.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — adiciona uma largura em bytes em linha para alocações planas mais largas.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Rebaixa para StaticMutAddr (0x40) apontando para a célula de suporte estável.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Ambos os níveis de execução preservam os mesmos invariantes de armazenamento:

- Leituras gerenciadas, atribuições, referências emprestadas (`StaticSlotRef`) e conversões para ponteiro bruto observam exatamente a mesma célula de suporte alinhada na largura declarada — preservando inteiros com sinal estreitos, codificação em byte de `Bool` e padrões de bits IEEE de `Float32`/`Float64`.
- A inicialização do programa executa construtores estáticos na ordem de declaração após a inicialização do runtime; cada thread nativa executa seus próprios inicializadores `@thread_local` de forma preguiçosa (*lazily*) na primeira entrada. Um inicializador concluído retém seu valor na reentrada, enquanto um inicializador que falhou pode tentar novamente após o desenrolamento (*unwinding*).
- Instâncias separadas do interpretador possuem células estáticas independentes.

### Marcação de Referências CBGR e Despacho em Três Níveis {#cbgr-reference-tagging-three-tier-dispatch}

O [modelo de referências em três níveis](/pt-br/docs/architecture/cbgr-internals) do Verum rebaixa empréstimos de acordo com garantias de análise de escape e prova de segurança:

| Nível | Sintaxe | Sobrecarga Alvo | Imposição |
|---|---|---|---|
| Nível 0 | `&T`, `&mut T` | `< 15 ns` | Verificação em runtime de geração + época + capacidade |
| Nível 1 | `&checked T`, `&checked mut T` | `0 ns` | Segurança de escape provada pelo compilador |
| Nível 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Obrigação explícita de prova `unsafe` |

No Nível 0, o interpretador representa referências em três formatos distintos de runtime — além de projeções revogáveis de slot de heap (`RefField`, `RefFieldNamed`, `RefListElement`):

1. **Referência de registrador CBGR discriminada (`Value::cbgr_regref`)** — emitida para empréstimos de registradores de quadro (`&x`). Empacotada dentro de `TAG_UNIT` (`0x3`) com o bit 47 de carga útil como marcador discriminador, o bit 46 como mutabilidade, os bits 24–45 como o contador de geração de 22 bits e os bits 0–23 como o índice absoluto de registrador de 24 bits (`crates/verum_vbc/src/value.rs`). Como `TAG_UNIT` com o bit 47 definido é completamente disjunto tanto de `TAG_INTEGER` quanto de `Value::unit()` (carga útil 0), nenhum inteiro do usuário — independentemente de sinal ou magnitude — pode colidir com ou forjar uma referência de registrador. Cada busca valida tanto os limites do quadro de registradores ativo (`registers.is_live_slot`) quanto a igualdade de geração (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Ponteiro interior de heap / projeção de slot** — emitido ao emprestar um campo de registro ou elemento de contêiner (`&record.field`, `&xs[i]`). Projeções gerenciadas de campo emitem tíquetes revogáveis de heap que registram exatamente o proprietário, a extensão do campo, a geração, a época e as capacidades; liberar o proprietário revoga imediatamente todos os tíquetes pendentes.
3. **`ThinRef<T>`** — estrutura heap/CBGR de 16 bytes (`ptr`, `generation`, `epoch_and_caps`).

Todo local de desenvelopamento no interpretador (`resolve_arg_value`, despacho de método, indexação) deve lidar com todos os formatos de referência simetricamente para que um escalar emprestado, um campo emprestado e um elemento de fatia emprestado se comportem de forma idêntica.

### Chaves Canônicas de Fatia e Simetria de Representação {#canonical-slice-keys-representation-symmetry}

Dois invariantes complementares de despacho evitam divergência entre níveis:

- **Chave canônica de despacho de fatia (`Slice`)**: `implement<T> [T]` em `core/collections/slice.vr` registra todo método de fatia sob o prefixo `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Toda camada de resolução de métodos — codegen VBC, despacho de Nível 0 e `lower_call_method` de Nível 1 — normaliza `[T]`, `&[T]`, `&mut [T]`, `&checked [T]` e `&unsafe [T]` para `Slice`, mantendo arranjos fixos `[T; N]` distintos. A análise de alcançabilidade também preserva métodos `Slice.*` mesmo que fatias sejam criadas por `RefSlice` em vez de `New`/`NewG`.
- **Titularidade de layout entre construtor e métodos**: qualquer interceptação em runtime que substitua o layout de heap de um tipo da biblioteca padrão por um layout personalizado deve deter **tanto** a construção quanto as leituras de método sob um único predicado (`WellKnownType::has_builtin_constructor_intercept`), ou não deter nenhum dos dois. Tipos como `Channel<T>` e `Once` executam seus corpos declarados na biblioteca padrão de ponta a ponta quando nenhuma interceptação unificada de layout cobre todas as operações.

---

## 2. Lei de Travessia Limitada e Sem Expansão de Pilha {#bounded-traversal}

ASTs recursivas, instanciações genéricas aninhadas, definições de tipos cíclicas e grafos profundos de valores nunca devem ameaçar o estouro da pilha de chamadas do host.

:::warning{title="Soluções Alternativas de Expansão de Pilha São Proibidas"}
`stacker`, troca dinâmica de pilha (*dynamic stack switching*), pilhas segmentadas e o aumento do tamanho das pilhas de threads do sistema operacional são proibidos em todo o compilador, pré-compilador e runtime. A amplificação recursiva da pilha do host deve ser substituída por filas de trabalho explícitas alocadas no heap e operações estruturalmente limitadas.
:::

Todo domínio recursivo segue três regras:

1. **Listas de trabalho iterativas explícitas**: unificação de tipos, planejamento de cópia de valores (`copy_plan`), análise de fluxo de dados sobre CFG e serialização percorrem pilhas ou filas explícitas e limitadas, em vez de fazer recursão na pilha de chamadas nativa.
2. **Orçamentos finitos de recursos**: todo passe limitado define tetos explícitos cujo esgotamento produz um diagnóstico limpo ou um recuo conservador — nunca comportamento indefinido ou falha de pilha.
3. **Validação em pilha comum**: tanto entradas válidas profundamente aninhadas quanto caminhos de rejeição por limite de recursos são testados em pilhas padrão de threads do sistema operacional (incluindo a thread de trabalho autônoma `verum_stdlib_precompiler`).

| Subsistema | Estrutura Limitada | Limites Explícitos | Comportamento ao Esgotar |
|---|---|---|---|
| Cópia tipada de valores (`verum_vbc::copy_plan`) | Pilha de trabalho explícita + livro-razão transacional | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (carga útil/suporte) | `CopyFailure::WorkLimit` ou `AllocationLimit` determinístico + reversão completa (*rollback*) |
| Recibos de emissão nativa (`verum_codegen`) | Tabelas compactas de local/corpo por compilação | `131,072` locais, `524,288` palavras de argumento, `1,024` args/local, `262,144` instrs/corpo | Descarta evidências de forma limpa; recua de maneira conservadora |
| Análise nativa de projeção (`verum_codegen`) | Lista de trabalho ordenada de CFG + árvore simbólica pré-alocada | `512` nós simbólicos (profundidade `16`), `4,096` nós de fatos vivos, `256` regs, `64` objetos novos, `64` estados CFG pendentes, `16,384` instrs/corpo, `32` corpos recursivos ativos, `2,000,000` instruções totais | Produz `Unknown` (nenhuma leitura especulativa é emitida) |

---

## 3. Contrato de Referência Retornada (`&T`) {#returned-reference-contract}

### Modelo Mental {#mental-model-1}

Considere um acessor padrão que retorna uma referência para o armazenamento de propriedade do seu receptor:

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

Em tempo de execução, o tipo de superfície `&Text` por si só não informa ao backend nativo de Nível 1 qual palavra física de 64 bits está no registrador de destino do chamador:

- **Convenção de ENDEREÇO de slot (*Slot ADDRESS*)**: o registrador contém o endereço do slot de armazenamento que guarda o manipulador `Text`; um leitor de campo ou consumidor de método precisa realizar uma leitura (*load*) antes de aplicar um layout, ao passo que `*r` ou retornar `r` adiante consome o endereço diretamente.
- **Convenção de VALOR pré-carregado (*Pre-loaded VALUE*)**: o registrador já contém o valor de elemento carregado (marcado como `InteriorReference::LoadedElement`); um leitor de campo lê diretamente desse valor, e uma leitura extra desreferenciaria dados do usuário como se fossem um ponteiro.

### Os Quatro Produtores Nativos {#the-four-native-producers}

Como a sintaxe por si só não determina univocamente o opcode VBC emitido para um empréstimo, o contrato classifica os produtores de referência pela instrução VBC:

| Forma de Origem | Instrução VBC | Representação em Registrador no Nível 0 | Representação Nativa no Nível 1 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Tíquete revogável de slot de heap | **ENDEREÇO** de slot |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | Slot gerenciado ou **ENDEREÇO** de byte da ABI estrangeira | **ENDEREÇO** de campo |
| `&self.items[i]` (compartilhada) | `CbgrExtended::RefListElement` (`0x0B`, acesso `1`) | Referência de elemento revogável verificada | **VALOR** de elemento pré-carregado (`LoadedElement`) |
| `&mut self.items[i]` (gravável) | `CbgrExtended::RefListElement` (`0x0B`, acesso `2`) | Referência de elemento gravável verificada | **ENDEREÇO** de armazenamento + largura física do elemento |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | **VALOR** de elemento pré-carregado | **ENDEREÇO** de armazenamento |

:::note{title="Por que DerefValue Difere Entre os Níveis"}
`DerefValue` (`0x1E`) declara que um ponteiro bruto imutável endereça um único slot `Value` do Verum (não um arranjo em linha de registros com layout C). No Nível 0, `Deref` genérico não consegue distinguir um endereço marcado como inteiro de um valor inteiro, portanto `DerefValue` executa a leitura no produtor. No Nível 1, `Deref` já lê através de um endereço bruto, portanto `DerefValue` preserva o endereço e evita uma dupla desreferência. Empréstimos mutáveis (`&mut *p`) sempre mantêm seu endereço em ambos os níveis para que as escritas alcancem o armazenamento de suporte.
:::

### Por que `&T` Declarado Não é Autoridade por Si Só {#why-declared-t-alone-is-not-authority}

O rebaixamento nativo não pode depender da assinatura declarada `&T` — nem mesmo da leitura isolada de um corpo VBC — para decidir se deve emitir uma leitura (*load*):

1. **Mesma grafia, portadores diferentes**: `SliceIter.next` (`RefListElement`) e iteradores de ponteiro bruto (`RefRawAddr` / `0x0D`) ambos declaram `-> Maybe<&T>`, mas podem carregar palavras de carga útil opostas.
2. **Referências encapsuladas (`Maybe<&T>`)**: quando uma referência atravessa uma fronteira de retorno dentro de uma carga útil de tipo soma (`GetVariantData` / `GetVariantDataRef`), a autoridade de extração deve ter escopo restrito ao proprietário exato do tipo soma, à etiqueta da variante e ao campo. Uma remoção incondicional em `Result<&T, E>` corromperia `Err` (que também ocupa o campo 0), e descascar `Maybe<&mut T>` perderia o armazenamento de escrita direta (*write-through*).
3. **Substituição em runtime invalida premissas do corpo VBC**: se o rebaixamento nativo redireciona uma chamada para um intrínseco ou auxiliar de runtime em vez do corpo VBC de origem, ler o corpo VBC não executado inferiria um endereço de slot sobre um resultado escalar.

### Recibos Compartilhados de Chamada Nativa (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

Métodos resolvidos estaticamente rebaixam para `Call { func_id }`, chamadas genéricas rebaixam para `CallG`, e chamadas dinâmicas ou de método de protocolo rebaixam para `CallM`. Todos os três caminhos de emissão registram um único **recibo de emissão nativa** compartilhado que representa a chamada efetivamente emitida:

```mermaid
flowchart TD
    Emit["Emissão de Call / CallG / CallM"] --> Receipt["Recibo de Emissão Nativa<br/>• corpo LLVM selado do chamado<br/>• posições de args pós-adaptação<br/>• portador de resultado normalizado"]
    Receipt --> Check{"Corpo selado e<br/>produtor provado?"}
    Check -- "Não (substituído / opaco / cíclico / orçamento esgotado)" --> Noop["Unknown → não emite leitura especulativa"]
    Check -- "SlotAddress + chamador quer o conteúdo" --> Load["Emite leitura única no local de chamada"]
    Check -- "SlotAddress + chamador desreferencia / escreve / retorna" --> Pass["Mantém endereço de slot"]
    Check -- "LoadedElement" --> Mark["Registra InteriorReference::LoadedElement"]
```

- **Rigor assimétrico da travessia**: a travessia reversa pelo lado do chamado a partir de `Ret` deve ser **sólida** (*sound*) — qualquer instrução ilegível, substituição opaca ou retorno misto atua como barreira produzindo `Unknown` (um falso positivo desreferenciaria um não-ponteiro). A travessia progressiva pelo lado do chamador é **não destrutiva** (*non-killing*) entre ramos de fluxo de controle mutuamente exclusivos, de modo que um empréstimo mutável retornado (como `MapEntry.or_insert_with`) nunca seja confundido com uma leitura local de conteúdo.
- **Referências de campo passadas como argumentos**: o rebaixamento nativo de `RefField` pode reter um valor de campo carregado para leitores locais enquanto mantém uma estrutura auxiliar (*sidecar*) de runtime por alias contendo o endereço original do campo (limpa na sobrescrita, propagada em `Mov`). Parâmetros de referência escalar, referência `unsafe` e mutáveis somente escrita recebem o endereço original do campo para que substituições no local (*in-place*, como `swap`, `replace`) atualizem o campo do registro proprietário diretamente.
- **Adaptadores genéricos e passos estreitos**: um único adaptador polimórfico como `EnumerateIter.next` ou `SkipIter.next` despacha dinamicamente sobre iteradores internos heterogêneos (`List<Int>` com slots de 8 bytes vs. `&[Byte]` com passo de 1 byte). Nenhuma regra estática no local de chamada pode recuperar um passo estreito apagado através de uma profundidade arbitrária de adaptadores; o transporte de referência de elemento estreito requer metadados de largura no nível do portador, em vez de adivinhação no local de chamada.

---

## 4. Contrato de Cópia de Valores {#value-copy-contract}

### Modelo Mental {#mental-model-2}

No Verum, copiar um valor preserva a origem e concede ao destino propriedade independente de cada componente próprio. As fronteiras de propriedade são determinadas exclusivamente por **declarações de tipo resolvidas** (`TypeRef` carregado por `CloneTyped` para `verum_vbc::copy_plan`), nunca inferidas a partir de nomes curtos de tipo, cabeçalhos de heap ou formatos de ponteiro bruto.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Cópia de lugar -> CloneTyped:
                                            //   title e tags copiados profundamente;
                                            //   owner retém a mesma alocação Shared<Text>.
    let fresh = Document {                  // Temporário novo -> move diretamente, sem cópia extra.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Cópia de lugar de Shared<Text> -> retenção atômica (+1).
    };
    (independent, fresh)
}
```

### Regras Centrais de Cópia {#core-copy-rules}

1. **Lugares copiam, temporários transferem**: vinculações nomeadas (incluindo `self`) e desreferências explícitas (`*r`) copiam quando seu tipo permite cópia; temporários recém-criados movem diretamente para seu destino. Proprietários afins e lineares transferem sua obrigação em vez de invocar `CloneTyped`.
2. **Componentes próprios copiam pelo tipo declarado**: registros, tuplas, cargas úteis ativas de tipos soma, arranjos fixos, `Text`, `List<T>`, `Deque<T>` e `Map<K, V>` alocam armazenamento próprio independente e copiam cada filho próprio recursivamente por meio de `copy_plan`.
3. **Propriedade compartilhada permanece compartilhada**: copiar `Shared<T>` retém a alocação existente via `RetainCopy` (incremento atômico de 1). Copiar `Weak<T>` adiciona um observador (incremento atômico de 2, preservando o bit baixo de reivindicação do grupo forte usado durante a destruição da carga útil). Um `Weak<T>` ainda pode ser copiado após o último manipulador forte ser descartado e sempre faz upgrade para `Maybe.None`.
4. **Referências permanecem referências**: copiar `&T`, `&checked T` ou `&unsafe T` copia o descritor da referência e seus qualificadores sem duplicar ou estender o tempo de vida do referente.
5. **A permissão precede a cópia**: um recurso afim ou linear, referência mutável, declaração de tipo não resolvida ou closure com ambiente capturado não próprio nunca ganha permissão de cópia a partir de sua representação em runtime. A cópia comum de valores nunca invoca um método arbitrário `Clone` definido pelo usuário.

### As Sete Posições Sintáticas de Cópia {#the-seven-syntactic-copy-positions}

A geração de código VBC emite `CloneTyped` carregando declaração em sete fronteiras sintáticas (além de chamadas estruturais verificadas `.clone()` quando nenhuma sobrescrita de método do usuário se aplica):

| # | Posição de Cópia | Exemplo Verum | Semântica |
|---|---|---|---|
| 1 | Vinculação local | `let b = a;` | Copia o lugar `a`; transfere temporários novos |
| 2 | Atribuição | `b = a;` | Copia o lugar `a` para o slot de destino `b` |
| 3 | Campo de registro / forma abreviada | `Holder { value }` | Copia o lugar nomeado para o armazenamento próprio do campo |
| 4 | Carga útil de tipo soma / campo de variante | `Choice.Value(value)` | Copia a carga útil para o armazenamento da variante ativa |
| 5 | Argumento de chamada ávida por valor | `fn consume(v: Holder)` / `async fn` / `CallM` | Copia lugar copiável na fronteira da chamada; o chamado inventaria e limpa parâmetros de valor |
| 6 | Resultado de parâmetro projetado | `fn take_item(h: Holder) -> Item { h.item }` | Copia o campo/elemento projetado antes que a limpeza do parâmetro envolvente seja executada |
| 7 | Repasse genérico próprio e repetição de arranjo | `[seed; count]` (`count > 1`) ou lugar genérico `T` | Copia cada slot sob testemunha de tipo concreto; repetição de elemento único move diretamente |

O repasse de cauda de bloco é regido por `ResultDemand`: quando uma expressão envolvente consome o valor de cauda de um bloco e essa cauda nomeia uma vinculação local, a vinculação transfere-se para o registrador de resultado sem acionar `DropRef` léxico prematuro; quando o valor de um bloco é descartado (como uma instrução de expressão ou corpo de laço), o local retém a limpeza normal de escopo.

### Operações de Armazenamento e Garantias Transacionais {#storage-operations-transactional-guarantees}

| Formato Declarado | Operação de Armazenamento de `CloneTyped` |
|---|---|
| Escalar ou codec imediato de `Text` | Preserva o valor portador sem alocação no heap |
| Registro de heap `Text` | Aloca registro e buffer de bytes independentes para o prefixo inicializado (capacidade excedente omitida); verificado pelo recibo de armazenamento do produtor |
| Referência (`&T`, `&checked T`, `&unsafe T`) | Preserva referência e qualificadores sem percorrer o referente |
| Chamável (`fn(...) -> ...`) | Verifica produtor exato com ambiente vazio e assinatura semântica antes de preservar o portador; rejeita capturas não próprias |
| Registro ou tupla | Aloca armazenamento independente e copia cada campo próprio |
| Tipo soma | Copia a carga útil declarada da variante ativa para armazenamento independente |
| Arranjo fixo `[T; N]` | Copia exatamente `N` elementos sob a declaração do elemento (verificando permissão de leitura, extensão ativa, formato e comprimento exato) |
| `List<T>` ou `Deque<T>` registrado | Aloca armazenamento de suporte independente e copia os elementos inicializados |
| `Map<K, V>` registrado | Aloca tabela independente e copia chaves e valores ocupados |
| `Shared<T>` / `Weak<T>` registrado | Aloca wrapper superficial de manipulador e retém o contador atomicamente via `RetainCopy` (preservando permissões de escrita de slot ao longo do rebaixamento nativo) |

Toda execução de `CloneTyped` é **transacional**:

- A validação de armazenamento e todas as novas alocações de carga útil são concluídas **antes** da execução de qualquer incremento de retenção de manipulador compartilhado.
- Os resultados são publicados somente depois que todas as retenções forem bem-sucedidas; em qualquer falha, o armazenamento recém-alocado é liberado e apenas os incrementos de retenção da transação atual são revertidos.
- Filhos próprios repetidos copiam independentemente; ciclos através de armazenamento próprio são rejeitados (`CopyFailure::OwnedCycle`), enquanto ciclos através de `Shared<T>` ou referências não são percorridos.
- Códigos de falha (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) nunca recaem em aliasing superficial.
- Escritas de memória bruta de largura fixa (`store_byte`, `store_i32`, `store_i64` e `*ptr = v` bruto) rastreiam o destino do slot endereçado e impõem permissões locais de empréstimo somente leitura nativamente tanto no Nível 1 AOT quanto no Nível 0, rejeitando escritas através de ponteiros derivados de empréstimos imutáveis.

---

## 5. Contrato de Buffer de Bytes FFI {#ffi-byte-buffer-contract}

### Modelo Mental {#mental-model-3}

APIs estrangeiras em C e do SO esperam bytes brutos contíguos (`void*`, `const uint8_t*`), ao passo que contêineres genéricos Verum armazenam slots `Value` de 8 bytes empacotados em NaN (*NaN-boxed*). Atravessar a fronteira FFI com segurança requer **arranjos de bytes empacotados**, **fatias com passo reservado** e **assinaturas de wrapper que aceitam fatias**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Regra: wrappers FFI aceitam &[Byte] / &mut [Byte] e extraem o ponteiro bruto internamente.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Regra: anote explicitamente [Byte; N] para alocar armazenamento empacotado TypeId::U8.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### `[Byte; N]` Empacotado vs. `List<Byte>` NaN-Boxed {#packed-byte-n-vs-nan-boxed-list}

| Forma | Representação de Suporte | Passo do Elemento | Seguro para `void*` em C? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | `NewByteArray` empacotado (`0x30`, `TypeId::U8`) | `1 byte` contíguo | **Sim** |
| `let mut b = [0_u8; N];` (sem anotação) | `List` genérica (`TypeId::LIST`) | `8 bytes` (slots `Value` NaN-boxed) | **Não** (quebra AOT; exige marshalling) |

O Nível 0 e o Nível 1 também posicionam metadados de alocação de forma diferente ao redor de arranjos empacotados:

- **Interpretador de Nível 0**: `heap.alloc` prefixa um `ObjectHeader`; a referência ao objeto aponta para a base do cabeçalho, e a carga útil contígua de bytes começa em `base + OBJECT_HEADER_SIZE`.
- **LLVM AOT de Nível 1**: `verum_cbgr_allocate` posiciona o `AllocationHeader` de 32 bytes **atrás** do ponteiro de usuário retornado (`user_ptr - 32`). Deslocamentos positivos a partir do ponteiro de usuário leem os bytes da carga útil diretamente, e o comprimento em tempo de compilação `N` de `[T; N]` é dobrado (*folded*) pelo frontend em `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]` e `&a`.

### Layout de `FatRef<T>` com Passo Reservado {#reserved-stride-fatref-layout}

Fatias sem tamanho fixo viajam pelo VBC como descritores `FatRef<T>` de 32 bytes (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Desloc.  Tam.   Campo              Significado
------   ----   -----              -----------
0x00     8 B    ptr                Ponteiro de dados contíguos (base + cabeçalho ou dados de suporte)
0x08     4 B    generation         Geração CBGR esperada da alocação
0x0C     4 B    epoch_and_caps     Bits 0..15: capacidades | Bits 16..31: época
0x10     8 B    metadata           Contagem de elementos (fatias) ou ponteiro da vtable (dyn)
0x18     4 B    offset_from_base   Deslocamento em bytes a partir da base da alocação (subfatias)
0x1C     4 B    reserved           Formato de armazenamento: 0 = slots Value, 1/2/4/8 = inteiros empacotados,
                                   0x84/0x88 = Float32/Float64 empacotados
```

Tanto `RefSlice` quanto os consumidores de fatia (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) consultam um único classificador unificado de contêineres (`emit_container_view`) cobrindo células canônicas de fatia de 24 bytes (`{data@0, len@8, elem@16}`), pacotes marcados `BYTE_SLICE` (produzidos por `Text.as_bytes()`) e objetos `List`, enquanto respeitam o passo estático de elemento emitido pelo frontend sempre que o tipo do arranjo é estaticamente conhecido.

### Extração de Ponteiro, Unsizing e Empréstimo de Registros {#pointer-extraction-unsizing-and-record-borrowing}

- **Coerção para subfatia**: um `&arr` / `&mut arr` simples sobre qualquer `[T; N]` sofre unsizing via `RefSlice` para exatamente o mesmo `FatRef` marcado com passo que `&arr[..]` / `&mut arr[..]`. Escrever `&buf[..]` / `&mut buf[..]` continua sendo a grafia mais clara em fronteiras FFI.
- **`.as_ptr()` / `.as_mut_ptr()`**: retorna o ponteiro contíguo de dados do primeiro elemento tanto em subfatias `&[Byte]` / `&mut [Byte]` quanto em arranjos empacotados `[Byte; N]`.
- **Nunca faça `transmute` de uma fatia**: `transmute(slice)` reinterpreta os bits do descritor `FatRef` de 32 bytes em vez de extrair `slice.ptr`, fazendo com que escritas em C corrompam o descritor em vez do buffer.
- **Aceite fatias, nunca ponteiros brutos, em wrappers seguros**: auxiliares FFI seguros recebem `&[Byte]` / `&mut [Byte]` e invocam `.as_ptr()` / `.as_mut_ptr()` dentro do wrapper.
- **Escalares e registros não são buffers de bytes sem tipo**: nunca converta `&scalar as &unsafe Byte` ou `&record as &unsafe Byte` para uma carga útil bruta `void*` — serialize bytes sem tipo em um `[Byte; N]` empacotado. Para structs C tipadas, declare `@repr(C)`: acessos a campos de ponteiro `(*p).field` usam o deslocamento em bytes da ABI de destino, e chamadas estrangeiras de assinatura fixa que emprestam um registro `@repr(C)` concreto de campos booleanos e inteiros empacotam seus slots de palavra Verum em um temporário C alinhado e copiam campos mutáveis de volta no retorno.
- **Parâmetros de saída mutáveis para aliases de ponteiro bruto**: obter `&mut handle as *mut Handle` sobre uma variável local ou parâmetro mutável cujo tipo é um alias de ponteiro bruto (como `type Handle is *mut Byte;` ou `PthreadT`) endereça o slot de pilha da vinculação em vez do valor de ponteiro armazenado, permitindo que parâmetros de saída C (`*mut Handle`) gravem manipuladores de volta de forma limpa em ambos os níveis, preservando as verificações de empréstimo imutável sobre `&ptr`.

### Layout de `sockaddr` por Plataforma {#per-platform-sockaddr-layout}

A serialização de endereços de socket (`serialize_socket_addr` e `deserialize_socket_addr` em `core/net/udp.vr` e `core/net/tcp.vr`) deve corresponder ao layout de bytes do kernel de destino:

| Deslocamento | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` para IPv4, `28` para IPv6) | byte baixo de `sin_family` (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | byte alto de `sin_family` (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 octetos IPv4) | `sin_addr` (4 octetos IPv4) |
| `8..15` | `sin_zero` (8 bytes zero) | `sin_zero` (8 bytes zero) |

Ler o byte `0` no macOS retorna `sin_len` (`16`), não `AF_INET`; ramos protegidos por plataforma `@cfg(target_os = ...)` garantem que tanto a serialização quanto a desserialização concordem com o kernel.

---

## 6. Invariante de Rebaixamento Cross-Target (`target_triple.rs`) {#cross-target-lowering}

Toda decisão específica de plataforma na emissão de LLVM IR — números de syscall, layouts de `sockaddr`, constantes de opções de socket, acessores de `errno`, primitivas futex e pisos de heap para plausibilidade de ponteiro — **deve inspecionar a tripla de destino (*target triple*) do módulo LLVM**, nunca diretivas `#[cfg(target_os = "...")]` ou `#[cfg(target_arch = "...")]` do Rust do host.

:::warning{title="Diretivas #[cfg] do Host Quebram a Compilação Cruzada"}
`#[cfg(target_os = "...")]` do host é avaliado quando o próprio `verum_codegen` é compilado, não quando o programa de um usuário é rebaixado. Um compilador no macOS visando Linux aarch64 emitiria chamadas `libSystem` do Darwin e constantes `CLOCK_MONOTONIC` do Darwin em vez de syscalls `svc #0` do Linux (`SYS_clock_gettime = 113` em aarch64 vs. `228` em x86_64); um compilador no Linux visando Darwin emitiria armadilhas brutas de kernel Linux dentro de um binário Mach-O.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` é a única API canônica de inspeção:

| API Auxiliar | Escopo | O que Seleciona |
|---|---|---|
| `target_is_linux(module)` | `Module` LLVM | Rebaixamento direto sem libc via `syscall` / `svc #0` |
| `target_is_darwin(module)` | `Module` LLVM | ABI `libSystem.B.dylib` da Apple (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | `Module` LLVM | ABI `kernel32.dll` + `ntdll.dll` |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | `Module` LLVM | Família ABI BSD (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | `Module` LLVM | Tabelas de syscalls e rebaixamento de instruções específicos da arquitetura |
| `target_supports_native_futex(module)` | `Module` LLVM | `__ulock_wait`/`__ulock_wake` do Darwin ou `SYS_futex` do Linux x86_64/aarch64 |
| `heap_floor(module)` | `Module` LLVM | Piso de plausibilidade de ponteiro (`0x1_0000_0000` no Darwin; `0x1_0000` nos demais) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | String bruta de tripla | Seleção pré-módulo de flags do vinculador e runtime |

---

## Veja Também {#see-also}

- [Bytecode VBC](/pt-br/docs/architecture/vbc-bytecode) — codificação de instruções, tabelas estendidas de opcodes e formato de transmissão do bytecode.
- [Mecanismos Internos do CBGR](/pt-br/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` e mecânica de verificação de geração.
- [Codegen](/pt-br/docs/architecture/codegen) — pipeline de rebaixamento de VBC para LLVM no Nível 1.
- [Arquitetura Sem libc](/pt-br/docs/architecture/no-libc-architecture) — fronteiras estritas de SO para programas gerados e fluxo de verificação.
- [Arquitetura em Anéis da Biblioteca Padrão](/pt-br/docs/architecture/stdlib-ring-architecture) — a camada em nove anéis de `core/` e pré-compilação `.vbca`.
