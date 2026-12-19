---
sidebar_position: 5
title: concurrency
description: "Procesos del cálculo π y tipos de sesión — fundamentos formales de concurrencia."
status: regression-only
locale: "es"
canonicalId: "stdlib/concurrency"
canonicalSha256: "2f753be395ade1f7"
slug: "/es/docs/stdlib/concurrency"
---

# `core.concurrency` — Álgebra de procesos y tipos de sesión {#core-concurrency-process-algebra-session-types}

Modelos formales para la computación concurrente: el **cálculo π** (para
semántica de procesos) y los **tipos de sesión** (para descripciones estructuradas
de protocolos). Utilizados internamente por el compilador para análisis de ausencia
de interbloqueos (deadlock-freedom) y por código de usuario que razona sobre protocolos
a nivel de tipos.

| Archivo | Contenido |
|---|---|
| `process.vr` | `Process` (cálculo π), `substitute` |
| `session.vr` | `Protocol` (tipos de sesión), `dual`, `compatible` |

Para la concurrencia en tiempo de ejecución (hilos, tareas, canales), véanse
[`async`](/es/docs/stdlib/async) y [`sync`](/es/docs/stdlib/sync).

---

## Cálculo π — `process.vr` {#π-calculus-process-vr}

### Álgebra de términos `Process` {#process-term-algebra}

```verum
type Process is
    | Zero                                                               // 0 — proceso inerte
    | Par      { left: Heap<Process>, right: Heap<Process> }             // P | Q   — paralelo
    | Restrict { name: Text, body: Heap<Process> }                       // (νx) P  — restricción de nombre
    | Send     { channel: Text, message: Text, cont: Heap<Process> }     // x⟨y⟩. P — enviar por x el valor y
    | Recv     { channel: Text, binder: Text, cont: Heap<Process> }      // x(z). P — recibir por x, ligar z
    | Replicate{ inner: Heap<Process> };                                 // !P      — replicación infinita
```

### Constructores inteligentes {#smart-constructors}

```verum
proc_zero() -> Process
proc_par(p: Process, q: Process) -> Process
proc_restrict(name: Text, body: Process) -> Process
proc_send(channel: Text, message: Text, cont: Process) -> Process
proc_recv(channel: Text, binder: Text, cont: Process) -> Process
proc_replicate(inner: Process) -> Process
```

### Sustitución {#substitution}

```verum
substitute(p: Process, from: Text, to: Text) -> Process   // evita captura
```

### Regla COMM {#comm-rule}

La reducción característica del cálculo π:

```
x⟨y⟩. P  |  x(z). Q   →   P  |  Q[y/z]
```

Se traduce directamente: `proc_par(proc_send("x", "y", P), proc_recv("x", "z", Q))`
se reduce a `proc_par(P, substitute(Q, "z", "y"))` cuando los nombres de canal coinciden.

---

## Tipos de sesión — `session.vr` {#session-types-session-vr}

Describen protocolos de comunicación a nivel de tipos. Un tipo de sesión es
un «contrato» que un canal promete seguir.

### `Protocol` {#protocol}

```verum
type Protocol is
    | Send   { payload: Text, rest: Heap<Protocol> }       // !T. Rest — enviar T, luego Rest
    | Recv   { payload: Text, rest: Heap<Protocol> }       // ?T. Rest — recibir T, luego Rest
    | Offer  { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ & S₂ — ofrecer una elección
    | Select { left: Heap<Protocol>, right: Heap<Protocol> }  // S₁ ⊕ S₂ — realizar una elección
    | End;                                                  // fin del protocolo
```

### Constructores inteligentes {#smart-constructors-1}

```verum
send(payload: Text, rest: Protocol) -> Protocol
recv(payload: Text, rest: Protocol) -> Protocol
offer(left: Protocol, right: Protocol) -> Protocol
select(left: Protocol, right: Protocol) -> Protocol
end() -> Protocol
```

### Dualidad y compatibilidad {#duality-and-compatibility}

```verum
dual(p: Protocol) -> Protocol
    // send ↔ recv, offer ↔ select, end ↔ end
compatible(a: Protocol, b: Protocol) -> Bool
    // compatible si y solo si b == dual(a)
protocols_equal(a: Protocol, b: Protocol) -> Bool
```

### Ejemplo — protocolo de inicio de sesión seguido de consulta {#example-login-then-query-protocol}

```verum
// Vista del cliente
let client = send("Credentials",
               offer(
                 recv("UserData", end()),         // rama de éxito
                 recv("ErrorCode", end())));       // rama de fallo

// La vista del servidor debe ser exactamente dual(client):
let server = recv("Credentials",
               select(
                 send("UserData", end()),
                 send("ErrorCode", end())));

assert(compatible(client, server));
```

El compilador utiliza los tipos de sesión en el módulo `verum_types.session_types`
para comprobar el uso de canales en código `async` — detectando interbloqueos,
saludos iniciales (handshakes) olvidados y violaciones de protocolo en tiempo
de compilación.

---

## Por qué los modelos formales viven aquí {#why-formal-models-live-here}

El cálculo π y los tipos de sesión son **fundamentos semánticos**, no primitivas
de tiempo de ejecución. Se exponen como tipos de datos de Verum para que pueda:

- **Modelar** sistemas concurrentes simbólicamente antes de implementarlos.
- **Verificar** que una implementación concreta refina su especificación.
- **Traducir** entre sistemas que utilizan diferentes cálculos de concurrencia
  (CSP ↔ cálculo π ↔ actores).
- **Demostrar propiedades** (ausencia de interbloqueos, ausencia de uso de canales
  tras el cierre, progreso) usando el álgebra de términos y tácticas estándar de bisimulación.

El propio módulo `verum_types.session_types` del compilador utiliza estos datos
para **comprobar los tipos del uso de canales** en código `async`: los interbloqueos,
los handshakes olvidados y las violaciones de protocolo se detectan en tiempo de
compilación cuando el programador declara el protocolo de un canal.

## Patrones comunes {#common-patterns}

### Un protocolo cliente-servidor con recursión {#a-client-server-protocol-with-recursion}

```verum
// Servidor de eco: recibir Int, devolver Int en bucle.
fn echo_protocol() -> Protocol {
    let rec = Protocol.Recv { payload: "Int", rest: Heap.new(/* tail */) };
    // Sin una primitiva de recursión real, represente el número de repeticiones
    // como replicación o como un prefijo finito desplegado.
    recv("Int", send("Int", recv("Int", send("Int", end()))))
}
```

### Ramificación: «o bien tiene éxito o bien falla» {#branching-either-succeed-or-fail}

```verum
// El cliente envía credenciales; luego el servidor ofrece:
//   - éxito: enviar datos de usuario, finalizar
//   - fallo: enviar código de error, finalizar
let client = send("Credentials",
    offer(
        recv("UserData", end()),
        recv("ErrorCode", end()),
    ));
let server = dual(&client);
assert(compatible(&client, &server));
```

`offer` frente a `select`:

- **`offer(a, b)`** — «la otra parte elige; yo manejo cualquiera de las dos»
  (elección externa).
- **`select(a, b)`** — «yo elijo; la otra parte maneja cualquiera de las dos»
  (elección interna).

`dual` intercambia `offer` ↔ `select` para coincidir con la inversión de dirección.

### Comprobación de linealidad {#linearity-checking}

Los tipos de sesión codifican **linealidad**: cada manejador de canal puede usarse
exactamente una vez antes de consumirse. El verificador garantiza que:

- Ningún canal se utiliza después de `end`.
- Ningún canal queda sin usar (salvo los protocolos `End`).
- No hay doble envío ni doble recepción sobre un mismo manejador.

## Interacción con el tiempo de ejecución {#interaction-with-the-runtime}

En tiempo de ejecución, el código con tipos de sesión se compila en operaciones
de canal ordinarias: `send`, `recv`, coincidencia de patrones sobre etiquetas
`Select`/`Offer`. El tipo de sesión se **borra**; lo que queda es un protocolo
directo de canal tipado con sobrecarga cero más allá de un par ordinario
(`Sender<T>`, `Receiver<T>`).

Véase [`stdlib/async`](/es/docs/stdlib/async) para la capa de tiempo de ejecución, y
[cookbook/channels](/es/docs/cookbook/channels) para el uso cotidiano.

## Formas extendidas {#extended-forms}

### Reducciones del cálculo π {#π-calculus-reductions}

La regla COMM es la única reducción estructural; las congruencias la extienden:

```
P | 0 ≡ P                                (identidad)
P | Q ≡ Q | P                            (conmutatividad)
(P | Q) | R ≡ P | (Q | R)                (asociatividad)
(νx)(P | Q) ≡ (νx)P | Q       if x ∉ fv(Q)   (extrusión de alcance)
(νx)(νy)P ≡ (νy)(νx)P                    (la restricción conmuta)
!P ≡ P | !P                              (la replicación se despliega)
```

Estas congruencias son definicionales. El módulo proporciona el álgebra de términos
y `substitute` que evita captura; no suministra un reductor ni un oráculo de
congruencias. Construya esas operaciones a partir de `substitute` y de la coincidencia
de patrones sobre `Process`.

### Tipos de sesión multiparte {#multi-party-session-types}

La dualidad de una sola parte basta para protocolos de 2 partes; para protocolos
de N partes, utilice **tipos globales**: estos se proyectan en el tipo local de cada
rol. El modelo actual de Verum solo admite tipos de sesión binarios; las extensiones
multiparte son experimentales (véase `vcs/specs/L3-extended/multi_party/`).

## Referencias cruzadas {#cross-references}

- **[async](/es/docs/stdlib/async)** — la implementación en tiempo de ejecución
  de los canales (`Sender`/`Receiver`).
- **[sync](/es/docs/stdlib/sync)** — primitivas de sincronización de más bajo nivel.
- **[logic](/es/docs/stdlib/logic)** — lógica lineal, la metateoría que respalda
  los tipos de sesión (los tipos de sesión son proposiciones de lógica lineal bajo
  la correspondencia de tipo Curry–Howard).
- **[control](/es/docs/stdlib/control)** — continuaciones delimitadas; pueden
  usarse para codificar protocolos de sesión.
- **[cookbook/channels](/es/docs/cookbook/channels)** — uso cotidiano de canales.
- **[language/async-concurrency](/es/docs/language/async-concurrency)** —
  superficie de tiempo de ejecución.
