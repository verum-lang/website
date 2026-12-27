---
sidebar_position: 17
title: Protocolo de tácticas con LLM
description: "Documentación de Verum: Protocolo de tácticas con LLM."
locale: "es"
canonicalId: "tooling/llm-tactic"
canonicalSha256: "a0f791f7cf0f8395"
slug: "/es/docs/tooling/llm-tactic"
---

# `verum llm-tactic` — Proponente de pruebas con LLM de estilo LCF con cierre ante fallos {#verum-llm-tactic-lcf-style-fail-closed-llm-proof-proposer}

Verum es el primer asistente de pruebas donde la asistencia por LLM está
garantizada como sólida *por construcción*. Un LLM puede proponer secuencias de
tácticas para cualquier objetivo, pero la propuesta es **siempre recomprobada por
el núcleo** antes de confirmarse. Si el núcleo rechaza cualquier
paso, la propuesta se descarta y la pista de auditoría registra el
rechazo.

El LLM nunca elude al núcleo. Este es el principio LCF,
generalizado: cada término es comprobado por el núcleo sin importar
quién o qué lo propuso.

## Inicio rápido {#quick-start}

Un objetivo aritmético verificado cuya transcripción de prueba puede proponerse, auditarse y reproducirse mediante `verum llm-tactic`:

```verum
/// A verified arithmetic goal whose proof transcript can be proposed and audited via `verum llm-tactic`.
theorem sum_nonneg_pair(a: Int, b: Int)
    requires a >= 0 && a < 1_000_000 && b >= 0 && b < 1_000_000
    ensures a + b >= 0
{
    proof by auto
}

fn combine_scores(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let total = combine_scores(42, 58);
    assert_eq(total, 100);
    print(f"llm-tactic verified score: {total}");
}
```

## Modelo mental {#mental-model}

El protocolo consta de cuatro piezas:

1. **Resumen del objetivo** — una proyección tipada del estado de prueba
   enfocado (nombre del teorema + proposición + hipótesis + lemas en
   ámbito + historial reciente de tácticas + axiomas de marco en ámbito).
2. **Adaptador de LLM** — propone una secuencia de tácticas para el objetivo.
   Devuelve el identificador del modelo + un hash del prompt + un hash de la
   respuesta completada + la secuencia de tácticas analizada.
3. **Comprobador del núcleo** — recomprueba cada paso propuesto contra el
   objetivo. Con cierre ante fallos (*fail-closed*): cualquier paso que el comprobador no pueda *demostrar* que es sólido
   es rechazado.
4. **Pista de auditoría** — registro de eventos de solo adición (*append-only*) indexado por identificador de modelo +
   hash del prompt + hash de la respuesta completada para que cada prueba sea reproducible
   a partir del registro.

`verum llm-tactic propose` orquesta una ronda del protocolo
de principio a fin.

## Referencia de subcomandos {#subcommand-reference}

```bash
verum llm-tactic propose --theorem <T> --goal <G> \
                         [--lemma name:::signature]… \
                         [--hyp name:type]… \
                         [--history step]… \
                         [--model <ID>] \
                         [--hint <TEXT>] \
                         [--persist] [--audit <PATH>] \
                         [--format plain|json]

verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]

verum llm-tactic models [--format plain|json]
```

### `propose` {#propose}

Ejecuta una ronda: solicita una secuencia de tácticas al adaptador configurado;
recomprueba cada paso a través de la puerta; emite el veredicto. Pasar
`--hint <TEXT>` ejecuta el adaptador `echo` (etiquetado con `--model`,
cuyo valor por defecto es `mock`); omitir `--hint` ejecuta el adaptador
`mock` con su secuencia por defecto (`intro`, `auto`).

```bash
$ verum llm-tactic propose \
    --theorem succ_pos_thm \
    --goal "succ(x) > 0" \
    --lemma "succ_pos:::forall x. x > 0 -> succ(x) > 0" \
    --hint "intro
apply succ_pos
auto"
Theorem      : succ_pos_thm
Goal         : succ(x) > 0
Model        : mock
Prompt hash  : 3ac10fee5b9d4a3a699af43b61366a8119d7906ae1adc36d454807b1031794fd

Verdict      : ACCEPTED (3 step(s) kernel-checked)
```

Una propuesta inválida:

```bash
$ verum llm-tactic propose --theorem t --goal P \
    --hint "completely_invalid_step"
Theorem      : t
Goal         : P
Model        : mock
Prompt hash  : 7ef935c142f7d30b8f10757742bc366df6633c2dbe63ec2ef24fe43cf2a90ea4

Verdict      : REJECTED
  failed at step #1
  reason : unrecognised tactic shape 'completely_invalid_step' — accept only `apply NAME` or canonical tactics
```

(El rechazo del núcleo produce un código de salida distinto de cero; la CI detecta esto
automáticamente.)

### `audit-trail` {#audit-trail}

Lee todos los eventos registrados desde el disco:

```bash
$ verum llm-tactic audit-trail --format json
{
  "schema_version": 1,
  "path": "target/.verum_cache/llm-proofs.jsonl",
  "count": 4,
  "events": [
    { "kind": "LlmInvoked", "model_id": "mock", "theorem": "thm_0",
      "prompt_hash": "...", "completion_hash": "...",
      "tactic_count": 2, "elapsed_ms": 0, "timestamp": 1714478400 },
    { "kind": "KernelAccepted", "model_id": "mock", "theorem": "thm_0",
      ..., "steps_checked": 2, "timestamp": 1714478400 },
    ...
  ]
}
```

Cada evento lleva **model_id + prompt_hash +
completion_hash** para que la prueba sea reproducible: volver a ejecutar el
adaptador con el mismo prompt debería producir la misma respuesta,
la cual el núcleo recomprueba de forma idéntica.

### `models` {#models}

Lista los adaptadores disponibles:

```bash
$ verum llm-tactic models
Available LLM tactic adapters (V0):

  mock
    Deterministic mock adapter — returns a canned tactic sequence.
    Used for tests + golden-CI shape pinning.
  echo
    Echo adapter — emits the user-supplied --hint text as the tactic
    sequence.  Useful when you have a pre-computed sequence and want
    the LCF-style kernel re-check loop without an actual model in the
    loop.

Production cloud / on-device adapters plug in via the same trait
without CLI changes.
```

## Los cuatro tipos de eventos {#the-four-event-kinds}

Cada ronda del protocolo genera 1–2 eventos de auditoría:

| Evento | Cuándo |
|---|---|
| `LlmInvoked` | Se consultó al adaptador y devolvió una propuesta (independientemente del resultado del núcleo). |
| `KernelAccepted` | El núcleo recomprobó todos los pasos con éxito. |
| `KernelRejected` | El núcleo rechazó al menos un paso (incluye `failed_step_index` + `reason`). |
| `ProtocolError` | El propio adaptador falló (transporte / configuración / rechazo). |

Las rondas exitosas emiten `LlmInvoked` + `KernelAccepted`. Las rondas
rechazadas emiten `LlmInvoked` + `KernelRejected`. Los fallos del adaptador emiten
únicamente `ProtocolError`.

## Contrato de validación — `verum llm-tactic propose` {#validation-contract}

| Regla | Error |
|---|---|
| `--theorem` vacío | `--theorem must be non-empty` |
| `--goal` vacío | `--goal must be non-empty` |
| `--format` no es `plain`/`json` | `--format must be 'plain' or 'json', got '<value>'` |
| `--lemma` mal formado (sin `:::`) | ``--lemma must be `name:::signature`, got `<value>` `` |
| `--lemma` con nombre o signatura vacíos | `--lemma name + signature must be non-empty` |
| `--hyp` mal formado (sin `:`) | ``--hyp must be `name:type`, got `<value>` `` |
| `--hyp` con nombre o tipo vacíos | `--hyp name + type must be non-empty` |
| El núcleo rechazó la propuesta | salida distinta de cero, `kernel rejected the LLM proposal` |

## Persistencia {#persistence}

Por defecto, la pista de auditoría permanece en memoria durante la duración de una
llamada a `propose`. Pase `--persist` para volcar los eventos a disco:

```bash
verum llm-tactic propose --theorem foo --goal P \
    --persist --audit target/.verum_cache/llm-proofs.jsonl
```

Sin `--audit`, la ruta por defecto es
`target/.verum_cache/llm-proofs.jsonl` (relativa al directorio
del manifiesto del proyecto).

## El contrato de cierre ante fallos {#the-fail-closed-contract}

El invariante definitorio del protocolo: **el veredicto del núcleo es
autoritativo**. Sin importar lo que proponga el LLM ni lo que
diga la pista de auditoría, la única forma de confirmar una secuencia de tácticas en
su cuerpo de prueba es que el núcleo acepte cada paso.

Esto significa:

- Un LLM defectuoso (que alucina tácticas que no existen) siempre
  produce eventos `KernelRejected`. El cuerpo de la prueba permanece intacto.
- Un adaptador malicioso (que intenta inyectar `apply axiom_of_choice` para
  demostrar `False`) no puede tener éxito a menos que `axiom_of_choice` ya sea
  una cita de marco legítima en ámbito — momento en el cual el
  usuario es responsable de esa confianza.
- Un fallo de red (LLM en la nube inaccesible) produce un evento
  `ProtocolError`. El cuerpo de la prueba permanece intacto; el usuario
  puede reintentar o cambiar de adaptador.

En todo modo de fallo, **el núcleo es la fuente de verdad**.

### Frontera de comprobación {#checking-boundary}

En la CLI, `verum llm-tactic propose` ejecuta `PatternKernelChecker`
de `verum_verification::llm_tactic`, que valida la cabecera de táctica
de cada paso frente al repertorio canónico de tácticas y verifica que
cada destino de `apply NAME` aparezca en la lista `--lemma` proporcionada.
Los consumidores de biblioteca y del compilador que disponen de un
`verum_kernel::AxiomRegistry` activo pueden usar `KernelInferChecker` para exigir
una resolución de `apply NAME` atestiguada por el núcleo frente a axiomas y
definiciones registrados; la descarga semántica completa de pruebas se ejecuta mediante
`verum verify` y `verum elaborate-proof`.

## Local frente a nube {#local-vs-cloud}

La CLI incluye actualmente dos adaptadores de referencia (`mock` para
ejecuciones de prueba deterministas y `echo` para secuencias suministradas
manualmente mediante `--hint`). Los adaptadores externos locales en dispositivo
o HTTP remotos se integran a través de la misma interfaz Rust
`verum_verification::llm_tactic::LlmTacticAdapter` y pasan por la misma
recomprobación `KernelGate` y el registro JSONL `AuditTrail`
(`model_id`, `prompt_hash` y `completion_hash`).

## Uso en CI {#ci-usage}

Fije el conteo de eventos de la pista de auditoría para un corpus de pruebas de regresión de modo que una
futura regresión en las propuestas aflore de inmediato:

```bash
# Tras registrar propuestas con `verum llm-tactic propose --persist`:
EXPECTED_ACCEPTS=42
ACCEPTS=$(verum llm-tactic audit-trail --format json \
          | jq '[.events[] | select(.kind == "KernelAccepted")] | length')
[ "$ACCEPTS" -eq "$EXPECTED_ACCEPTS" ] || exit 1
```

La pista de auditoría es también la línea base para la **auditoría del historial de
pruebas**: un revisor puede ejecutar `verum llm-tactic audit-trail` para
ver exactamente qué pasos fueron propuestos por qué modelo, permitiendo
decisiones de confianza informadas sobre pruebas asistidas por LLM en el corpus.

## Referencias cruzadas {#cross-references}

- **[Catálogo de tácticas](/es/docs/tooling/tactic-catalogue)** — la
  superficie de combinadores que toda táctica propuesta debe respetar.
- **[Redacción asistida de pruebas](/es/docs/tooling/proof-drafting)** — ruta de
  sugerencias clasificadas sin LLM; útil para paneles emergentes en el IDE donde
  no se desea un modelo en el bucle.
- **[Reparación de pruebas](/es/docs/tooling/proof-repair)** — cuando el núcleo
  rechaza, solicite al motor de reparación correcciones estructuradas y clasificadas.
- **[Verificación → contraejemplos](/es/docs/verification/counterexamples)**
  — cuando SMT devuelve SAT en un paso rechazado por el núcleo, el modelo es
  el detalle del fallo.
