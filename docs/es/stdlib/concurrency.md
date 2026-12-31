---
sidebar_position: 5
title: concurrency
description: "Procesos del cálculo π y tipos de sesión — fundamentos formales de concurrencia."
status: partial
status_detail: "Las pruebas de conformidad del intérprete pasan en core-tests/concurrency/{process,session}, cubriendo términos del cálculo pi, nombres libres, sustitución que evita captura, equivalencia alfa, Clone/Eq, dualidad de Protocol de sesión, compatibilidad e igualdad estructural. La paridad con AOT nativo se sigue por separado."
locale: "es"
canonicalId: "stdlib/concurrency"
canonicalSha256: "f4ba07ebacb86dc8"
slug: "/es/docs/stdlib/concurrency"
---

# `core.concurrency` — Álgebra de procesos y tipos de sesión {#core-concurrency-process-algebra-session-types}

Modelos formales para la computación concurrente: el **cálculo π** (para
semántica de procesos) y los **tipos de sesión** (para descripciones estructuradas
de protocolos). Ambos módulos son el espejo orientado al usuario de los núcleos
`verum_types::pi_calculus` y `verum_types::session_types` del compilador, y
ofrecen tipos de datos algebraicos para modelar y razonar sobre protocolos
concurrentes directamente en Verum.

| Archivo | Contenido |
|---|---|
| `process.vr` | `Process` (cálculo π), constructores inteligentes, `free_names`, `substitute`, `alpha_eq` |
| `session.vr` | `Protocol` (tipos de sesión), constructores inteligentes, `dual`, `compatible`, `protocols_equal` |

Para la concurrencia en tiempo de ejecución (hilos, tareas, canales), véanse
[`async`](/es/docs/stdlib/async) y [`sync`](/es/docs/stdlib/sync).

## Elección de un módulo de concurrencia {#choosing-a-concurrency-module}

| Objetivo | Módulo | Qué proporciona |
|---|---|---|
| Lanzar tareas asíncronas, cancelación estructurada, canales, select | [`core.async`](./async.md) | `Nursery`, `Future`, `Stream`, canales acotados/no acotados, `select` |
| Bloqueos de hilos del SO, atómicos, barreras y primitivas *wait-free* | [`core.sync`](./sync.md) | `Mutex`, `RwLock`, `AtomicInt`, `Once`, `Barrier`, `Condvar` |
| Modelar y comparar procesos concurrentes del cálculo π | `core.concurrency.process` | AST `Process`, `free_names`, `substitute` que evita captura, `alpha_eq` |
| Especificar y verificar protocolos de comunicación entre dos partes | `core.concurrency.session` | AST `Protocol` de sesión, `dual`, `compatible`, `protocols_equal` estructural |

## Inicio rápido {#quick-start}

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};
mount core.concurrency.session.{Protocol, send, recv, end, dual, compatible};

fn client_proto() -> Protocol {
    send("Request", recv("Reply", end()))
}

fn main() {
    // 1. La α-equivalencia del cálculo π ignora la escritura de canales ligados
    let p = proc_restrict("x", proc_send("x", "ping", proc_zero()));
    let q = proc_restrict("y", proc_send("y", "ping", proc_zero()));
    assert(alpha_eq(&p, &q));

    // 2. La dualidad de tipos de sesión verifica protocolos complementarios de cliente/servidor
    let server = dual(client_proto());
    assert(compatible(client_proto(), server));
}
```

---

## Cálculo π — `process.vr` {#π-calculus-process-vr}

### Álgebra de términos `Process` {#process-term-algebra}

```verum
public type Process is
    | Zero                                                               // 0 — proceso inerte
    | Par       { left: Heap<Process>, right: Heap<Process> }            // P | Q   — paralelo
    | Restrict  { name: Text, body: Heap<Process> }                      // (νx) P  — restricción de nombre
    | Send      { channel: Text, message: Text, cont: Heap<Process> }    // x⟨y⟩. P — enviar por x el valor y
    | Recv      { channel: Text, binder: Text, cont: Heap<Process> }     // x(z). P — recibir por x, ligar z
    | Replicate { inner: Heap<Process> };                                // !P      — replicación infinita
```

`Process` implementa `PartialEq`, `Eq`, `Clone`, `Display` y `Debug`. Tenga en cuenta
que `PartialEq` / `Eq` comprueban la igualdad **estructural (sintáctica)**:
`(νx) P` y `(νy) P[x:=y]` resultan distintos bajo `==`. Utilice `alpha_eq`
para la equivalencia α.

### Constructores inteligentes {#smart-constructors}

```verum
public fn proc_zero() -> Process;
public fn proc_par(p: Process, q: Process) -> Process;
public fn proc_restrict(name: Text, body: Process) -> Process;
public fn proc_send(channel: Text, message: Text, cont: Process) -> Process;
public fn proc_recv(channel: Text, binder: Text, cont: Process) -> Process;
public fn proc_replicate(inner: Process) -> Process;
```

### Nombres libres, sustitución y equivalencia α {#free-names-substitution-and-α-equivalence}

```verum
public fn free_names(p: &Process, out: &mut Set<Text>);
public fn substitute(p: Process, from: Text, to: Text) -> Process; // evita captura
public fn alpha_eq(p: &Process, q: &Process) -> Bool;              // equivalencia α por niveles de De Bruijn
```

- `free_names` recopila cada nombre de canal, mensaje u objeto que aparece
  fuera del alcance de un ligador envolvente `Restrict` o `Recv`.
- `substitute` reemplaza las apariciones libres de `from` por `to`,
  renombrando por α cualquier ligador (`Restrict` o `Recv`) que de otro modo
  capturaría a `to`.
- `alpha_eq` compara dos procesos módulo renombramiento coherente de nombres
  ligados recorriendo ambos árboles en paralelo con niveles de De Bruijn.

```verum
mount core.concurrency.process.{proc_restrict, proc_send, proc_zero, alpha_eq};

let p = proc_restrict("x", proc_send("x", "msg", proc_zero()));
let q = proc_restrict("y", proc_send("y", "msg", proc_zero()));
assert(alpha_eq(&p, &q));
assert(p != q); // el Eq estructural compara literalmente la grafía de los ligadores
```

### Regla COMM {#comm-rule}

La reducción característica del cálculo π:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Se traduce directamente: `proc_par(proc_send("x", "y", p), proc_recv("x", "z", q))`
se reduce a `proc_par(p, substitute(q, "z", "y"))` cuando los nombres de canal coinciden.

---

## Tipos de sesión — `session.vr` {#session-types-session-vr}

Describen protocolos de comunicación a nivel de tipos. Un tipo de sesión es
un contrato que un extremo de canal promete seguir.

### `Protocol` {#protocol}

```verum
public type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }          // !T. Rest — enviar T, luego Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }          // ?T. Rest — recibir T, luego Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — ofrecer una elección
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — realizar una elección
    | End;                                                    // fin del protocolo
```

`Protocol` implementa `PartialEq`, `Eq`, `Clone`, `Display` y `Debug`.

### Constructores inteligentes {#smart-constructors-1}

```verum
public fn send(payload: Text, rest: Protocol) -> Protocol;
public fn recv(payload: Text, rest: Protocol) -> Protocol;
public fn offer(left: Protocol, right: Protocol) -> Protocol;
public fn select(left: Protocol, right: Protocol) -> Protocol;
public fn end() -> Protocol;
```

### Dualidad y compatibilidad {#duality-and-compatibility}

```verum
public fn dual(p: Protocol) -> Protocol;
    // send ↔ recv, offer ↔ select, end ↔ end
public fn compatible(a: Protocol, b: Protocol) -> Bool;
    // compatible si y solo si protocols_equal(dual(a), b)
public fn protocols_equal(a: Protocol, b: Protocol) -> Bool;
```

### Ejemplo — protocolo de inicio de sesión seguido de consulta {#example-login-then-query-protocol}

```verum
mount core.concurrency.session.{send, recv, offer, select, end, compatible};

// Vista del cliente
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // rama de éxito
                 recv("ErrorCode", end())));       // rama de fallo

// La vista del servidor es dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

El módulo `verum_types::session_types` del compilador utiliza esta álgebra de
tipos de sesión para analizar protocolos de canales, detectando interbloqueos,
saludos iniciales (*handshakes*) olvidados y desajustes de protocolo de forma
estática.

---

## Por qué los modelos formales viven aquí {#why-formal-models-live-here}

El cálculo π y los tipos de sesión son **fundamentos semánticos**, no primitivas
de tiempo de ejecución. Se exponen como tipos de datos de Verum para que pueda:

- **Modelar** sistemas concurrentes simbólicamente antes de implementarlos.
- **Verificar** que una implementación concreta refina su especificación.
- **Traducir** entre sistemas que utilizan diferentes cálculos de concurrencia
  (CSP ↔ cálculo π ↔ actores).
- **Demostrar propiedades** (ausencia de interbloqueos, ausencia de uso de canales
  tras el cierre, progreso) usando el álgebra de términos y técnicas estándar de
  bisimulación.

## Patrones comunes {#common-patterns}

### Un protocolo cliente-servidor con despliegue finito {#a-client-server-protocol-with-finite-unfolding}

```verum
mount core.concurrency.session.{Protocol, send, recv, end};

// Prefijo finito desplegado de un servidor de eco: recibir Int, devolver Int, repetir.
fn echo_protocol() -> Protocol {
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Ramificación: «o bien tiene éxito o bien falla» {#branching-either-succeed-or-fail}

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

`offer` frente a `select`:

- **`offer(a, b)`** (`S₁ ⊕ S₂`) — «ofrecer a la otra parte una elección; yo
  manejo cualquiera de las ramas que elija» (elección externa).
- **`select(a, b)`** (`S₁ & S₂`) — «yo selecciono la rama; la otra parte
  maneja cualquiera que yo elija» (elección interna).

`dual` intercambia `offer` ↔ `select` y `send` ↔ `recv` para coincidir con la
inversión de dirección, y `dual(dual(p)) == p`.

### Comprobación de linealidad {#linearity-checking}

Los tipos de sesión codifican **linealidad**: cada manejador de canal se usa
exactamente una vez por paso antes de avanzar al protocolo de continuación:

- Ningún canal se utiliza después de `End`.
- Ningún canal queda sin usar mientras queden pasos pendientes.
- No hay doble envío ni doble recepción sobre un mismo manejador de paso.

## Interacción con el tiempo de ejecución {#interaction-with-the-runtime}

En tiempo de ejecución, el código con tipos de sesión se compila en operaciones
de canal ordinarias: `send`, `recv` y coincidencia de patrones sobre etiquetas
`Select`/`Offer`. El tipo de sesión se **borra**; lo que queda es un protocolo
de canal tipado sin sobrecarga más allá de un par ordinario
(`Sender<T>`, `Receiver<T>`).

Véase [`stdlib/async`](/es/docs/stdlib/async) para la capa de tiempo de ejecución, y
[cookbook/channels](/es/docs/cookbook/channels) para el uso cotidiano.

## Formas extendidas {#extended-forms}

### Congruencias del cálculo π {#π-calculus-congruences}

La regla COMM es la reducción estructural central; las congruencias estructurales
estándar la extienden:

```
P | 0 ≡ P                                (identidad)
P | Q ≡ Q | P                            (conmutatividad)
(P | Q) | R ≡ P | (Q | R)                (asociatividad)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (extrusión de alcance)
(νx)(νy)P ≡ (νy)(νx)P                    (la restricción conmuta)
!P ≡ P | !P                              (la replicación se despliega)
```

Estas congruencias son definicionales. `core.concurrency.process` proporciona el
álgebra de términos, `free_names`, `substitute` que evita captura y `alpha_eq`;
construya reductores o comprobadores de congruencia sobre esas primitivas mediante
coincidencia de patrones sobre `Process`.

### Tipos de sesión binarios frente a multiparte {#binary-vs-multi-party-session-types}

`core.concurrency.session` modela tipos de sesión **binarios** (de dos partes),
donde la dualidad de una sola parte (`dual`) determina la compatibilidad. Los
protocolos multiparte (de N partes) se manejan proyectando una especificación
de protocolo global en tipos de sesión locales por rol.

## Estado {#status}

| Archivo | Estado | Suite de conformidad |
|---|---|---|
| `mod.vr` | **partial** | — (reexportaciones paraguas) |
| `process.vr` | **partial** | [core-tests/concurrency/process](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/process) |
| `session.vr` | **partial** | [core-tests/concurrency/session](https://github.com/verum-lang/verum/tree/main/core-tests/concurrency/session) |

## Referencias cruzadas {#cross-references}

- **[async](/es/docs/stdlib/async)** — la implementación en tiempo de ejecución
  de los canales (`Sender`/`Receiver`).
- **[sync](/es/docs/stdlib/sync)** — primitivas de sincronización de más bajo nivel.
- **[logic](/es/docs/stdlib/logic)** — lógica lineal, la metateoría que respalda
  los tipos de sesión (los tipos de sesión corresponden a proposiciones de lógica
  lineal bajo la correspondencia de Curry–Howard).
- **[control](/es/docs/stdlib/control)** — continuaciones delimitadas; pueden
  usarse para codificar protocolos de sesión.
- **[cookbook/channels](/es/docs/cookbook/channels)** — uso cotidiano de canales.
- **[language/async-concurrency](/es/docs/language/async-concurrency)** —
  superficie de tiempo de ejecución.
