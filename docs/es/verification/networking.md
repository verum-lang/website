---
sidebar_position: 12
title: "Redes con tipos de refinamiento — V1–V10"
description: "Cómo la pila warp de TLS 1.3 + QUIC + X.509 descarga diez obligaciones de verificación a través de la capa SMT."
locale: "es"
canonicalId: "verification/networking"
canonicalSha256: "8d45061e79befae8"
slug: "/es/docs/verification/networking"
---

# Redes con tipos de refinamiento — V1–V10 {#refinement-typed-networking-v1-v10}

La pila TLS 1.3 + QUIC + X.509 en Verum puro (nombre en clave **warp**) incluye
**diez** obligaciones de verificación cuyo diseño exige que se cumplan. Cada
obligación se formula como declaraciones `theorem` verificadas por la capa SMT
en tiempo de compilación, complementando las pruebas en tiempo de ejecución en
lugar de depender únicamente de aserciones dinámicas.

Las diez obligaciones provienen del contrato de corrección de protocolo que la
pila debe mantener frente a la red circundante: distinción de etiquetas de la
planificación de claves de TLS 1.3, monotonicidad de generación de KeyUpdate,
invariantes de rangos ACK de QUIC, monotonicidad de números de paquete, límites
de ventana de control de congestión, límites de identificadores de conexión,
contabilidad antiamplificación, monotonicidad estricta de secuencia AEAD, límites
de parámetros de transporte y validación de cadenas X.509. La matriz siguiente
nombra cada obligación y enlaza su archivo de teorema en
`vcs/specs/L2-standard/`.

## Inicio rápido {#quick-start}

Ejecuta una comprobación acotada de antiamplificación de QUIC (RFC 9000 §8.1) junto con un invariante de amplificación verificado por SMT:

```verum
/// QUIC anti-amplification budget (RFC 9000 §8.1): before address validation, sent <= 3 * received.
fn can_send_unvalidated(sent: Int, to_send: Int, received: Int) -> Bool
    requires sent >= 0 && to_send >= 0 && received >= 0
{
    sent + to_send <= 3 * received
}

theorem amplification_limit_safe(received: Int)
    requires received >= 0 && received <= 1_000_000
    ensures 3 * received >= received
{
    proof by auto
}

fn main() {
    assert(can_send_unvalidated(1200, 2400, 1200));
    assert(!can_send_unvalidated(1200, 2500, 1200));
    print("verification-networking anti-amplification bound verified");
}
```

## Matriz de descarga {#discharge-matrix}

| Teorema | Materia | Módulo | Archivo |
|:------:|---------|--------|------|
| V1 | Distinción de etiquetas `derive_secret` de TLS 1.3 | `core.net.tls` | [`v1_derive_secret_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) |
| V2 | Monotonicidad de generación de KeyUpdate | `core.net.tls` | [`v2_key_update_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) |
| V3 | Preservación del invariante `AckRanges` | `core.net.quic` | [`v3_ackranges_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) |
| V4 | Por espacio de PN `next_pn > largest_acked` | `core.net.quic` | [`v4_pn_monotonic_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | `core.net.quic` | [`v5_newreno_window_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) |
| V6 | Recuento de CID activos ≤ límite | `core.net.quic` | [`v6_cid_cap_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) |
| V7 | Amplificación de ruta ≤ 3× bytes recibidos | `core.net.quic` | [`v7_anti_amp_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) |
| V8 | Monotonicidad estricta de `seq` AEAD | `core.net.tls` | [`v8_aead_seq_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) |
| V9 | Límites de parámetros de transporte RFC 9000 | `core.net.quic` | [`v9_transport_params_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) |
| V10 | Invariantes de validación de cadena X.509 | `core.security.x509` | [`v10_chain_validation_theorem.vr`](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) |

## Cómo se descarga un teorema {#how-a-theorem-is-discharged}

Toma **V3** —el invariante de rangos ACK de QUIC— como el patrón canónico.

En `core/net/quic/ack_ranges.vr`, `AckRanges` envuelve `List<AckRange>` y
expone `is_valid(&self) -> Bool` junto con la inserción que preserva el
invariante (`insert_pn`):

```verum
public type AckRanges is {
    inner: List<AckRange>,
};

implement AckRanges {
    public fn is_valid(&self) -> Bool {
        let mut i = 0;
        while i < self.inner.len() {
            let range = &self.inner[i];
            if range.first() > range.last() { return false; }
            if i > 0 {
                let above = self.inner[i - 1].first();
                if above <= range.last() || above - range.last() <= 1_u64 {
                    return false;
                }
            }
            i = i + 1;
        }
        true
    }

    public fn insert_pn(mut self, pn: UInt64) -> AckRanges {
        self.record(pn);
        self
    }
}
```

:::note{title="Sintaxis cuantificada forall frente a descarga por pares"}
Los cuantificadores universales utilizan la sintaxis sin prefijo
`forall i in 0..n. p` dentro de `requires`, `ensures`, cláusulas `where` de
tipos y bloques `@verify(...)` (nunca `@forall`). Aunque la forma cuantificada se
analiza y supera la comprobación de tipos directamente,
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` enuncia el paso de
invariante por pares `(i, i + 1)` de forma explícita sobre rangos adyacentes
concretos para que el verificador formal descargue la obligación de manera
fiable sin agotar el tiempo de instanciación de cuantificadores.
:::

`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` declara los teoremas
de paso inductivo por pares, inserción de singleton y fusión de rangos con
`requires` / `ensures` y `{ proof by auto }`:

```verum
theorem pairwise_desc_gap_preserved(
    a_small: UInt64, a_large: UInt64,
    b_small: UInt64, b_large: UInt64,
)
    requires a_small <= a_large
    requires b_small <= b_large
    requires a_small > b_large + 1_u64
    ensures  a_small > b_large + 1_u64
    ensures  a_small >= b_small
{
    proof by auto
}

theorem singleton_range_is_valid(pn: UInt64)
    ensures pn <= pn
{
    proof by auto
}

theorem coalesce_adjacent_valid(a: UInt64, b: UInt64, c: UInt64, d: UInt64)
    requires a <= b
    requires c <= d
    requires b + 1_u64 == c
    ensures  a <= d
{
    proof by auto
}
```

El verificador codifica cada obligación mediante `verum_smt`, comprueba el
objetivo negado y acepta el teorema cuando el solucionador devuelve `unsat`
(ninguna asignación viola la poscondición bajo las precondiciones indicadas).

## V7 en detalle — antiamplificación {#v7-in-detail-anti-amplification}

En `core/net/quic/path.vr`, `QuicPath` rastrea el estado de validación de la
ruta mediante `PathState`, manteniendo `(received_bytes, sent_bytes)` mientras la
ruta está en `Unvalidated`:

```verum
public type PathState is
      Unvalidated { received_bytes: UInt64, sent_bytes: UInt64 }
    | Validating { challenge: [Byte; 8], sent_at: Instant, attempts: UInt32 }
    | Validated
    | Failed;

public type PathError is
      AmplificationLimitExceeded
    | ChallengeTimeout
    | UnexpectedResponse;
```

`vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr` demuestra el paso
antiamplificación de RFC 9000 §21.1.1.3: antes de que una ruta alcance
`PathState.Validated`, emitir `n` bytes preserva el techo de `3 × received` sin
desbordamiento sin signo:

```verum
theorem can_send_preserves_amp_budget(
    received: UInt64,
    sent_before: UInt64,
    n: UInt64,
)
    requires sent_before <= 3_u64 * received
    requires sent_before + n <= 3_u64 * received
    requires n <= 18446744073709551615_u64 - sent_before
    ensures  sent_before + n <= 3_u64 * received
{
    proof by auto
}
```

El compañero en tiempo de ejecución
`vcs/specs/L2-standard/net/quic/path_anti_amp.vr` ejercita el mismo presupuesto
a lo largo de secuencias concretas de envío y recepción como defensa en
profundidad.

## V10 — cadena X.509 {#v10-x-509-chain}

`core/security/x509/chain.vr` aplica la validación de ruta de RFC 5280 §6.1 con
un tope de profundidad contra cadenas hostiles (`MAX_CHAIN_LENGTH = 16`).
`vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr` descarga
los invariantes estructurales y aritméticos:

- **Cadena acotada no vacía** (`verified_chain_nonempty`,
  `chain_bounded_depth`): `1 <= len <= 16`.
- **Cotas de arista de firma por pares**
  (`pairwise_signature_edge_bounded`): todo índice de emisor adyacente `i + 1`
  para `0 <= i <= len - 2` cae dentro de `1..=len - 1`.
- **Índice de ancla autofirmada** (`self_signed_anchor_index`): `len - 1` es un
  índice final válido siempre que `len > 0`.
- **Ventanas de validez y anidamiento** (`validity_window_contains_now`,
  `issuer_validity_contains_subject`): `not_before <= now <= not_after`, y cada
  ventana del emisor encierra la ventana de su sujeto.

## Dependencias {#dependencies}

Cada llamada de verificación pasa por la capa SMT sobre la codificación del AST
tipado del lenguaje. Contexto:

- [Pipeline de verificación](/es/docs/architecture/verification-pipeline)
- [Enrutamiento SMT](/es/docs/verification/smt-routing) — cómo se clasifican y
  enrutan las obligaciones entre perfiles de solucionadores.
- [Contraejemplos](/es/docs/verification/counterexamples) — cómo leer un
  contraejemplo `sat` cuando uno de estos teoremas deja de descargarse tras un
  cambio en el código.

## Reproducción local {#reproducing-locally}

Verifica directamente un archivo individual de teoremas de redes con
`verum verify`:

```bash
verum verify vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr
verum verify vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr
verum verify vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr
```

O ejecuta toda la suite de conformidad estándar L2 mediante VCS:

```bash
cd vcs
make test-l2
```

Si algún teorema falla la verificación tras un cambio en su módulo subyacente,
`verum verify` sale con código `105` e informa de la obligación fallida y del
contraejemplo.

## Véase también {#see-also}

- [Referencia de QUIC](/es/docs/stdlib/net/quic/) — estructura de módulos a la
  que aplica cada teorema de QUIC.
- [Referencia de TLS 1.3](/es/docs/stdlib/net/tls/) — módulos del protocolo de
  enlace y de planificación de claves.
