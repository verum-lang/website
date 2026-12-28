---
sidebar_position: 10
title: "Segurança de Memória (CBGR)"
description: Construa uma lista duplamente encadeada de três formas para compreender referências de Nível 0, Nível 1 e Nível 2.
locale: "pt-br"
canonicalId: "tutorials/memory-safety"
canonicalSha256: "01831f109dd367d0"
slug: "/pt-br/docs/tutorials/memory-safety"
---

# Tutorial: Segurança de Memória com CBGR {#tutorial-memory-safety-with-cbgr}

CBGR — referências geracionais baseadas em capacidades — é o sistema de segurança de memória de Verum. Em vez de um único modelo de posse (como Rust) ou de um coletor de lixo (como Go), o CBGR oferece **três níveis de referência** com diferentes compromissos entre custo e segurança.

Este tutorial percorre um pequeno projeto: **uma lista duplamente encadeada (DLL)** implementada de três maneiras, uma para cada nível. Ao final, você verá quando cada nível é apropriado e como o compilador promove entre eles automaticamente.

**Tempo: 45 minutos.**

**Pré-requisitos:** [Olá, Mundo](/pt-br/docs/getting-started/hello-world), familiaridade básica com `&T`.

## Os níveis de referência em resumo {#the-reference-tiers-at-a-glance}

| Nível | Sintaxe     | Custo em tempo de execução      | Invariante garantida por          |
|-------|-------------|---------------------------------|-----------------------------------|
| 0     | `&T`        | meta de projeto < 15 ns         | Contador de geração CBGR          |
| 1     | `&checked T`| 0 ns                            | Análise de escape do compilador   |
| 2     | `&unsafe T` | 0 ns                            | Você, com `// SAFETY: …`          |

Consulte [language/references](/pt-br/docs/language/references) para a referência normativa.

## Passo 1 — Configure o projeto {#step-1-set-up-the-project}

```bash
$ verum new dll --profile systems
$ cd dll
```

Crie `src/lib.vr`:

```verum
public type Node<T> is {
    public value: T,
    public next:  Maybe<Int>,
    public prev:  Maybe<Int>,
};

public type DllT0<T> is {       // nível 0 — &T simples em toda parte
    public(cog) nodes: List<Node<T>>,
    public(cog) head:  Maybe<Int>,
    public(cog) tail:  Maybe<Int>,
};
```

Uma lista duplamente encadeada possui *duas* ligações por nó (para frente e para trás) — um exemplo clássico em que grafos de ponteiros com dono único ficam complicados. Armazenar os nós em uma `List<Node<T>>` de suporte com ligações por índice mantém a posse única e inequívoca enquanto toda travessia produz referências simples de Nível 0 `&Node<T>` e `&T`.

## Passo 2 — Nível 0: a DLL gerenciada {#step-2-tier-0-the-managed-dll}

Implemente a `DllT0` padrão em `src/t0.vr`:

```verum
// src/t0.vr
mount cog.lib.*;

implement<T> DllT0<T> {
    public fn new() -> Self {
        Self { nodes: List.new(), head: Maybe.None, tail: Maybe.None }
    }

    public fn len(&self) -> Int {
        self.nodes.len()
    }

    public fn push_front(&mut self, value: T) {
        let idx = self.nodes.len();
        self.nodes.push(Node {
            value,
            next: self.head,
            prev: Maybe.None,
        });

        match self.head {
            Maybe.Some(old_head) => {
                self.nodes[old_head].prev = Maybe.Some(idx);
            }
            Maybe.None => {
                self.tail = Maybe.Some(idx);
            }
        }
        self.head = Maybe.Some(idx);
    }

    public fn iter(&self) -> implement Iterator<Item = &T> {
        gen{
            &node.value for node in self.node_iter()
        }
    }

    fn* node_iter(&self) -> &Node<T> {
        let mut current = self.head;
        while let Maybe.Some(idx) = current {
            let node = &self.nodes[idx];
            yield node;
            current = node.next;
        }
    }
}
```

Conecte os módulos em `src/main.vr` para que o projeto compile e execute:

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;

fn sum(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}

fn main() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(10);
    list.push_front(20);
    list.push_front(30);
    print(f"len = {list.len()}, sum = {sum(&list)}");
}
```

Execute:

```bash
$ verum run
len = 3, sum = 60
```

Cada `&self` e cada `&Node<T>` em `node_iter` é uma **referência de nível 0** — protegida por uma verificação de geração e época do CBGR (com meta de projeto < 15 ns). Para uma travessia de DLL, isso protege você contra use-after-free e invalidação enquanto evita anotações manuais de tempo de vida.

### Inspecione o código gerado {#check-the-generated-code}

```bash
$ verum analyze --escape
  -> Promotion Opportunities:
  -> push_front (main.vr)
    1 of 2 refs promoted to &checked T (0ns)
    Promotion rate: 50.0%
  -> sum (main.vr)
    1 of 3 refs promoted to &checked T (0ns)
    Promotion rate: 33.3%

  ! References Kept at Tier 0 (~1.5ns CBGR):
  ! sum (main.vr)
    2 ref(s) at Tier 0
      - Escapes scope: 2
```

Toda referência que a análise consegue provar local é **promovida para o nível 1** gratuitamente; as que ela mantém no nível 0 vêm acompanhadas do motivo pelo qual não puderam ser promovidas — aqui, elas escapam do escopo. O relatório é por função e é executado sobre um projeto, não sobre um único arquivo.

## Passo 3 — Nível 1: `&checked` explícito {#step-3-tier-1-explicit-checked}

Às vezes você quer afirmar o nível 1 explicitamente, para tornar visível a análise de escape:

```verum
// src/t1.vr
mount cog.lib.DllT0;
mount cog.t0.*;

public fn sum_t1(list: &checked DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() {
        total += *v;
    }
    total
}
```

`&checked DllT0<Int>` exige que a análise de escape do compilador prove que a referência não pode escapar de seu escopo. Se a análise de escape não puder provar localidade, a compilação falha com um diagnóstico; execute `verum analyze --escape` para inspecionar por que uma referência permaneceu no Nível 0.

## Passo 4 — Nível 2: `&unsafe` e ponteiros brutos para o caminho C-ABI {#step-4-tier-2-unsafe-and-raw-pointers-for-the-c-abi-path}

Para um layout de DLL que compila para uma estrutura compatível com a C-ABI, desça para ponteiros brutos (`*mut T`) e referências `&unsafe` de Nível 2:

```verum
// src/t2.vr
mount core.base.protocols.Drop;
mount core.intrinsics.memory.{null_ptr_mut, ptr_is_null, ptr_read, ptr_write};
mount core.mem.{Layout, cbgr_alloc, cbgr_dealloc};

@repr(C)
public type RawNode<T> is {
    value: T,
    next:  *mut RawNode<T>,
    prev:  *mut RawNode<T>,
};

@repr(C)
public type RawDll<T> is {
    head: *mut RawNode<T>,
    tail: *mut RawNode<T>,
    len:  Int,
};

implement<T> RawDll<T> {
    public fn new() -> Self {
        Self {
            head: null_ptr_mut<RawNode<T>>(),
            tail: null_ptr_mut<RawNode<T>>(),
            len: 0,
        }
    }

    public fn len(&self) -> Int {
        self.len
    }

    // SAFETY: chamada com acesso exclusivo a `self`; nenhum ponteiro externo
    //         faz aliasing com `self.head`; nós alocados são liberados em `Drop` via `cbgr_dealloc`.
    public unsafe fn push_front(&mut self, value: T) {
        let layout = Layout.new<RawNode<T>>();
        let (raw, _, _) = cbgr_alloc(layout.size(), layout.align()).unwrap();
        let new_node: *mut RawNode<T> = raw as *mut RawNode<T>;
        ptr_write(new_node, RawNode {
            value,
            next: self.head,
            prev: null_ptr_mut<RawNode<T>>(),
        });

        if !ptr_is_null(self.head as *const RawNode<T>) {
            (*self.head).prev = new_node;
        } else {
            self.tail = new_node;
        }
        self.head = new_node;
        self.len += 1;
    }
}

implement<T> Drop for RawDll<T> {
    fn drop(&mut self) {
        let mut cur = self.head;
        while !ptr_is_null(cur as *const RawNode<T>) {
            // SAFETY: cada nó na lista foi alocado por `cbgr_alloc` e
            //         inicializado com `ptr_write`; `RawDll` possui cada nó
            //         exclusivamente, portanto lê-lo executa o destrutor de `T`
            //         antes de liberar o bloco de suporte com `cbgr_dealloc`.
            unsafe {
                let node = ptr_read(cur as *const RawNode<T>);
                let next = node.next;
                let _ = cbgr_dealloc(cur as &unsafe Byte);
                cur = next;
            }
        }
        self.head = null_ptr_mut<RawNode<T>>();
        self.tail = null_ptr_mut<RawNode<T>>();
        self.len = 0;
    }
}
```

Referências de Nível 2 `&unsafe T` / `&unsafe mut T` e ponteiros brutos `*const T` / `*mut T` têm custo zero de verificação CBGR em tempo de execução. Toda desreferência exige um bloco `unsafe` ou `unsafe fn`, e você documenta a invariante de segurança com comentários `// SAFETY:`.

Use o nível 2 quando:

- Você precisar de um layout de memória específico (`@repr(C)`) para FFI.
- Você estiver implementando uma estrutura de dados de baixo nível (por exemplo, uma fila lock-free) em que a própria verificação do CBGR é o que você está *tentando substituir*.
- Você detiver a prova de segurança e souber articulá-la.

## Passo 5 — Quando o compilador promove automaticamente {#step-5-when-the-compiler-promotes-automatically}

O passo CBGR de Verum executa a análise de escape em todo `&T`. Se a referência não puder escapar do escopo da função que a envolve, ela é promovida para o nível 1 silenciosamente:

```verum
fn in_scope() -> Int {
    let x = 42;
    let r: &Int = &x;        // automaticamente nível 1
    *r
}                            // r não pode escapar — 0 ns
```

versus:

```verum
fn escapes() -> Shared<Int> {
    let x = 42;
    Shared.new(x)            // escapa — mas via movimentação (move), não empréstimo
}
```

ou:

```verum
fn escapes_via_ref(out: &mut &Int) {
    let x = 42;
    *out = &x;               // REJEITADO — &x escapa, x é descartado
}                            // o compilador captura isso
```

O compilador imprime os motivos de promoção/rejeição via `verum analyze --escape`.

## Passo 6 — Compile e faça benchmark {#step-6-build-and-benchmark}

Conecte os três níveis em `src/main.vr` juntamente com um teste unitário e um
benchmark para que `verum run`, `verum test` e `verum bench` exercitem o
Nível 0, o Nível 1 (`sum_t1`) e o Nível 2 (`RawDll`):

```verum
// src/main.vr
mount cog.lib.DllT0;
mount cog.t0.*;
mount cog.t1.sum_t1;
mount cog.t2.RawDll;

fn sum_t0(list: &DllT0<Int>) -> Int {
    let mut total = 0;
    for v in list.iter() { total += *v; }
    total
}

fn main() {
    let mut managed: DllT0<Int> = DllT0.new();
    managed.push_front(10);
    managed.push_front(20);
    managed.push_front(30);

    let mut raw: RawDll<Int> = RawDll.new();
    // SAFETY: `raw` possui posse exclusiva por `main`; os nós são recuperados por `Drop`.
    unsafe { raw.push_front(10); raw.push_front(20); raw.push_front(30); }

    print(f"t0={sum_t0(&managed)}, t1={sum_t1(&checked managed)}, t2_len={raw.len()}");
}

@test
fn all_three_tiers_agree() {
    let mut list: DllT0<Int> = DllT0.new();
    list.push_front(7);
    list.push_front(35);
    assert_eq(sum_t0(&list), 42);
    assert_eq(sum_t1(&checked list), 42);
}

@bench
fn bench_sum_dll() {
    let mut list: DllT0<Int> = DllT0.new();
    for i in 0..1_000 { list.push_front(i); }
    let _ = sum_t0(&list);
}
```

Configure a política de CBGR do projeto em `verum.toml` sob `[runtime]`, ou sobrescreva-a pela CLI com `--refs` / `--cbgr`:

```toml
# verum.toml
[runtime]
cbgr_mode = "mixed"       # managed | checked | mixed | unsafe
```

Compare os três modos seguros com `verum build` e `verum bench`:

```bash
$ verum build --refs managed --release
$ verum build --refs mixed --release
$ verum build --refs checked --release
$ verum bench --cbgr managed
$ verum bench --cbgr mixed
$ verum bench --cbgr checked
```

- `managed` mantém todo `&T` no Nível 0 com validação CBGR em tempo de execução (projetada para um teto de verificação < 15 ns).
- `mixed` (o padrão) promove referências comprovadamente não-escapantes para o Nível 1 (`0 ns`) automaticamente enquanto mantém as referências escapantes no Nível 0.
- `checked` exige que a análise de escape prove que todo `&T` é seguro em tempo de compilação e rejeita referências que não possam ser promovidas.

## O que você aprendeu {#what-you-learned}

- **Nível 0** (`&T`) é o padrão — validação de geração/época do CBGR em tempo de execução (meta de projeto < 15 ns), adequado para código geral sem anotações manuais de tempo de vida.
- **Nível 1** (`&checked T`) é aquilo para o qual o nível 0 **compila** quando a análise de escape é bem-sucedida. Use a forma explícita quando quiser garantir que a assinatura de uma função tenha custo zero.
- **Nível 2** (`&unsafe T`) e ponteiros brutos (`*const T` / `*mut T`) destinam-se a FFI e código de baixo nível que assume sua própria prova de segurança.
- O **passo CBGR** do compilador promove onde é seguro e relata o resultado via `verum analyze --escape`.
- O campo de manifesto `[runtime].cbgr_mode` e as flags de CLI `--refs` / `--cbgr` selecionam a política por compilação ou execução de benchmark.

## Leitura adicional {#further-reading}

- **[language/memory-model](/pt-br/docs/language/memory-model)** — a história da posse de memória.
- **[language/references](/pt-br/docs/language/references)** — a gramática e a semântica completas de referências.
- **[language/cbgr](/pt-br/docs/language/cbgr)** — o funcionamento do CBGR.
- **[architecture/cbgr-internals](/pt-br/docs/architecture/cbgr-internals)** — layout de `ThinRef` / `FatRef`, semântica de contadores de geração.
- **[cookbook/references](/pt-br/docs/cookbook/references)** — receitas orientadas a tarefas para referências.
- **[cookbook/arenas](/pt-br/docs/cookbook/arenas)** — arenas bump de bytes com crescimento fixado em blocos (chunked pinning) e reinicialização de geração em O(1), uma alternativa à alocação por nó no heap.
- **[cookbook/shared-ownership](/pt-br/docs/cookbook/shared-ownership)** — `Shared<T>`, `Weak<T>`.
