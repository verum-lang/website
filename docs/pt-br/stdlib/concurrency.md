---
sidebar_position: 5
title: concorrência
description: Processos em cálculo π e tipos de sessão — fundamentos formais de concorrência.
status: partial
status_detail: "Testes de conformidade do interpretador passam em core-tests/concurrency/{process,session} cobrindo termos do cálculo pi, nomes livres, substituição com prevenção de captura, alfa-equivalência, Clone/Eq, dualidade de Protocol de sessão, compatibilidade e igualdade estrutural. A paridade com AOT nativo é acompanhada separadamente."
locale: "pt-br"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/pt-br/docs/stdlib/concurrency"
---

# `core.concurrency` — Álgebra de processos e tipos de sessão {#core-concurrency-process-algebra-session-types}

Modelos formais para computação concorrente: o **cálculo π** (para
semântica de processos) e os **tipos de sessão** (para descrições
estruturadas de protocolos). Ambos os módulos são o espelho voltado ao
usuário dos núcleos `verum_types::pi_calculus` e
`verum_types::session_types` do compilador, fornecendo tipos de dados
algébricos para modelar e raciocinar sobre protocolos concorrentes
diretamente em Verum.

| Arquivo | O que contém |
|---|---|
| `process.vr` | `Process` (cálculo π), construtores inteligentes, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (tipos de sessão), construtores inteligentes, `dual`, `compatible`, `protocols_equal` |

Para concorrência em tempo de execução (threads, tarefas, canais), veja
[`async`](/pt-br/docs/stdlib/async) e [`sync`](/pt-br/docs/stdlib/sync).

## Escolhendo um módulo de concorrência {#choosing-a-concurrency-module}

| Objetivo | Módulo | O que oferece |
|---|---|---|
| Criar tarefas assíncronas, cancelamento estruturado, canais, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, canais limitados/ilimitados, `select` |
| Bloqueios de thread do SO, atômicos, barreiras, primitivas wait-free | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Modelar e comparar processos concorrentes em cálculo π | `core.concurrency.process` | AST `Process`, `free_names`, `substitute` com prevenção de captura, `alpha_eq` |
| Especificar e verificar protocolos de comunicação entre duas partes | `core.concurrency.session` | AST `Protocol` de sessão, `dual`, `compatible`, `protocols_equal` estrutural |

## Início rápido {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. A α-equivalência do cálculo π ignora grafias de canais vinculados
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. A dualidade de tipos de sessão verifica protocolos cliente/servidor complementares
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## Cálculo π — `process.vr` {#π-calculus-process-vr}

### Álgebra de termos `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — processo inerte
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — paralelo
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — restrição de nome
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — enviar em x, valor y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — receber em x, vincular z
    | Replicate { inner: Heap<Process> };                                // !P      — replicação infinita
```

`Process` implementa `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`. Observe
que `PartialEq` / `Eq` verificam a igualdade **estrutural (sintática)**:
`(νx) P` e `(νy) P[x:=y]` são avaliados como diferentes sob `==`. Use
`alpha_eq` para α-equivalência.

### Construtores inteligentes {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Nomes livres, substituição e α-equivalência {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // evita captura
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // α-equivalência por níveis de de Bruijn
```

- `free_names` coleta todo nome de canal, mensagem ou objeto que ocorre
  fora do escopo de um vinculador `Restrict` ou `Recv` envolvente.
- `substitute` substitui ocorrências livres de `from` por `to`,
  α-renomeando qualquer vinculador (`Restrict` ou `Recv`) que de outra
  forma capturaria `to`.
- `alpha_eq` compara dois processos a menos de renomeação consistente de
  nomes vinculados, percorrendo ambas as árvores em paralelo com níveis de
  de Bruijn.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // Eq estrutural compara literalmente a grafia dos vinculadores
```

### Regra COMM {#comm-rule}

A redução característica do cálculo π:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Traduz-se diretamente: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
reduz-se para `proc_par(p, substitute(q, "z", "y"))` quando os nomes dos
canais coincidem.

---

## Tipos de sessão — `session.vr` {#session-types-session-vr}

Descreva protocolos de comunicação em nível de tipo. Um tipo de sessão é
um contrato que uma extremidade de canal promete seguir.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — enviar T, depois Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — receber T, depois Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — oferecer uma escolha
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — fazer uma escolha
    | End;                                                    // fim do protocolo
```

`Protocol` implementa `PartialEq`, `Eq`, `Clone`, `Display` e `Debug`.

### Construtores inteligentes {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Dualidade e compatibilidade {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // compatível sse protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Exemplo — protocolo de login seguido de consulta {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Visão do cliente
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // ramo de sucesso
                 recv("ErrorCode", end())));       // ramo de falha

// A visão do servidor é dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

O módulo `verum_types::session_types` do compilador usa essa álgebra de
tipos de sessão para analisar protocolos de canal — detectando impasses
(deadlocks), handshakes esquecidos e incompatibilidades de protocolo
estaticamente.

---

## Por que os modelos formais ficam aqui {#why-formal-models-live-here}

O cálculo π e os tipos de sessão são **fundamentos semânticos**, não
primitivas de tempo de execução. Eles são expostos como tipos de dados
Verum para que você possa:

- **Modelar** sistemas concorrentes simbolicamente antes de implementá-los.
- **Verificar** que uma implementação concreta refina sua especificação.
- **Traduzir** entre sistemas que usam diferentes cálculos de concorrência
  (CSP ↔ cálculo π ↔ atores).
- **Provar propriedades** (ausência de deadlock, nenhum uso de canal após
  fechamento, progresso) usando a álgebra de termos e técnicas padrão de
  bissimulação.

## Padrões comuns {#common-patterns}

### Um protocolo cliente-servidor com desdobramento finito {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Prefixo finito desdobrado de um servidor de eco: recebe Int, envia Int de volta, repete.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Ramificação: "ter sucesso ou falhar" {#branching-either-succeed-or-fail}

```verum
mount core.concurrency.session.{Protocol, send, recv, offer, end, dual, compatible};

fn login_client() -> Protocol {
    send("Credentials",
        offer(
            recv("UserData", end()),
            recv("ErrorCode", end()),
        ))
}

let server = dual(login_client());
assert(compatible(login_client(), server));
```

`offer` vs `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — "ofereça uma escolha à outra parte; eu
  trato qualquer ramo que ela escolher" (escolha externa).
- **`select(a, b)`** (`S₁ & S₂`) — "eu seleciono o ramo; a outra parte
  trata qualquer ramo que eu escolher" (escolha interna).

`dual` troca `offer` ↔ `select` e `send` ↔ `recv` para corresponder à
inversão direcional, e `dual(dual(p)) == p`.

### Verificação de linearidade {#linearity-checking}

Os tipos de sessão codificam **linearidade** — cada manipulador de canal
é usado exatamente uma vez por passo antes de avançar para o protocolo de
continuação:

- Nenhum canal é usado após `End`.
- Nenhum canal é deixado sem uso enquanto restarem passos.
- Nenhum envio duplo ou recebimento duplo em um único manipulador de passo.

## Interação com o runtime {#interaction-with-the-runtime}

Em tempo de execução, código tipado por sessão compila para operações
comuns de canal — `send`, `recv` e correspondência em etiquetas
`Select`/`Offer`. O tipo de sessão é **apagado**; o que permanece é um
protocolo de canal tipado sem sobrecarga além de um par comum
(`Sender<T>`, `Receiver<T>`).

Veja [`stdlib/async`](/pt-br/docs/stdlib/async) para a camada de tempo de
execução e [cookbook/channels](/pt-br/docs/cookbook/channels) para o uso
cotidiano.

## Formas estendidas {#extended-forms}

### Congruências do cálculo π {#π-calculus-congruences}

A regra COMM é a redução estrutural central; congruências estruturais
padrão a estendem:

```
P | 0 ≡ P                                (identidade)
P | Q ≡ Q | P                            (comutatividade)
(P | Q) | R ≡ P | (Q | R)                (associatividade)
(νx)(P | Q) ≡ (νx)P | Q       se x ∉ fv(Q)   (extrusão de escopo)
(νx)(νy)P ≡ (νy)(νx)P                    (restrição comuta)
!P ≡ P | !P                              (replicação se desdobra)
```

Essas congruências são definicionais. `core.concurrency.process` fornece
a álgebra de termos, `free_names`, `substitute` com prevenção de captura
e `alpha_eq`; construa redutores ou verificadores de congruência sobre
essas primitivas fazendo correspondência de padrões em `Process`.

### Tipos de sessão binários vs. multipartite {#binary-vs-multi-party-session-types}

`core.concurrency.session` modela tipos de sessão **binários** (duas
partes), nos quais a dualidade de uma única parte (`dual`) determina a
compatibilidade. Protocolos multipartite (N partes) são tratados
projetando uma especificação global de protocolo em tipos de sessão locais
por papel.

## Status {#status}

| Arquivo | Status | Suíte de conformidade |
|---|---|---|
| `mod.vr` | **partial** | — (reexportações guarda-chuva) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Referências cruzadas {#cross-references}

- **[async](/pt-br/docs/stdlib/async)** — a implementação em tempo de
  execução de canais (`Sender`/`Receiver`).
- **[sync](/pt-br/docs/stdlib/sync)** — primitivas de sincronização de
  nível mais baixo.
- **[logic](/pt-br/docs/stdlib/logic)** — lógica linear, a metateoria que
  sustenta os tipos de sessão (tipos de sessão correspondem a proposições
  da lógica linear sob a correspondência de Curry–Howard).
- **[control](/pt-br/docs/stdlib/control)** — continuações delimitadas;
  podem ser usadas para codificar protocolos de sessão.
- **[cookbook/channels](/pt-br/docs/cookbook/channels)** — uso cotidiano de
  canais.
- **[language/async-concurrency](/pt-br/docs/language/async-concurrency)** —
  superfície em tempo de execução.
