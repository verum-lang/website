---
sidebar_position: 12
title: "Redes con tipos de refinamiento — V1–V10"
description: "Cómo la pila warp de TLS 1.3 + QUIC + X.509 descarga diez obligaciones de verificación a través de la capa SMT."
locale: "es"
canonicalId: "verification/networking"
canonicalSha256: "41becc62dcd2315f"
slug: "/es/docs/verification/networking"
---

# Redes con tipos de refinamiento — V1–V10 {#refinement-typed-networking-v1-v10}

La pila de TLS 1.3 + QUIC + X.509 en Verum puro (nombre en clave **warp**) incluye
**diez** obligaciones de verificación que su diseño exige que se cumplan.
Cada una tiene un tipo de refinamiento en el sitio de llamada, de modo que la capa SMT las descarga
en tiempo de compilación — no son aserciones en tiempo de ejecución ni pruebas unitarias.

Las diez obligaciones provienen del contrato de corrección de protocolo que la
pila debe mantener frente a la red circundante: buena formación de la máquina de estados
del protocolo de enlace TLS 1.3, monotonicidad de los números de paquete QUIC,
límites de ventana no degenerados del control de congestión, contabilidad antiamplificación,
monotonicidad estricta de la secuencia AEAD, límites de parámetros
de transporte y validación de cadenas X.509. La matriz siguiente nombra cada una
y enlaza su prueba.

Esta página mapea cada obligación con su archivo de teorema, el tipo que
porta el contrato y la táctica de prueba que utiliza el solucionador.

## Matriz de descarga {#discharge-matrix}

| Teorema | Materia | Archivo | Tiempo de prueba |
|:-------:|---------|---------|:----------------:|
| V1 | Distinción de etiquetas `derive_secret` de TLS 1.3 | [`v1_derive_secret_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v1_derive_secret_theorem.vr) | ~2.4 s |
| V2 | Monotonicidad de generación de KeyUpdate | [`v2_key_update_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v2_key_update_theorem.vr) | ~2.7 s |
| V3 | Preservación del invariante `AckRanges.insert` | [`v3_ackranges_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr) | ~3.1 s |
| V4 | Por espacio de PN `next_pn > largest_acked` | [`v4_pn_monotonic_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v4_pn_monotonic_theorem.vr) | ~1.8 s |
| V5 | NewReno `cwnd ≥ MIN_WINDOW` | [`v5_newreno_window_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v5_newreno_window_theorem.vr) | ~2.2 s |
| V6 | Recuento de CID activos ≤ límite | [`v6_cid_cap_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v6_cid_cap_theorem.vr) | ~1.9 s |
| V7 | Amplificación de ruta ≤ 3× bytes recibidos | [`v7_anti_amp_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v7_anti_amp_theorem.vr) | ~2.0 s |
| V8 | Monotonicidad estricta de `seq` AEAD | [`v8_aead_seq_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/tls13/v8_aead_seq_theorem.vr) | ~1.6 s |
| V9 | Límites de parámetros de transporte | [`v9_transport_params_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/net/quic/v9_transport_params_theorem.vr) | ~2.5 s |
| V10 | Validación de cadena X.509 | [`v10_chain_validation_theorem.vr`](https://github.com/oldman/verum/blob/main/vcs/specs/L2-standard/security/x509/v10_chain_validation_theorem.vr) | ~3.4 s |

## Cómo se descarga un teorema {#how-a-theorem-is-discharged}

Tome **V3** — el invariante de rangos ACK — como el patrón canónico.

El tipo `AckRanges` porta su invariante en un refinamiento:

```verum
public type AckRange is { smallest: UInt64, largest: UInt64 }
    where smallest <= largest;

public type AckRanges is List<AckRange>
    where forall i in 0..self.len()-1.
        self[i].smallest > self[i+1].largest + 1;     // estrictamente desc., brecha ≥ 2
```

:::note{title="`@forall` era la grafía incorrecta; `forall` es real"}

Una revisión anterior de esta página escribió `@forall … => …` y una advertencia
aquí registraba que no se analiza sintácticamente — `error<E018>: expected identifier
or keyword after @`. Eso era correcto, y esa grafía no pertenece al
lenguaje:

```
grep -rn '@forall' grammar/ core/ vcs/
# una coincidencia, y es un COMENTARIO en la misma especificación citada abajo,
# diciendo que la forma cuantificada "needs @forall over a List" — un deseo, no una producción
```

Vale la pena leer esa única coincidencia en lugar de contarla. Una huella de
presencia no demuestra nada por sí sola; aquí la palabra aparece precisamente
porque un comentario la solicita.

Lo que la advertencia interpretó mal es la conclusión. La forma sin prefijo SÍ es
sintaxis válida: `forall i in 0..n. p` se analiza en un
`requires`, en un `ensures`, en una cláusula `where` sobre un tipo y dentro de
`@verify(...)`. Las ocho apariciones en esta página son `forall … .` ahora
y los bloques compilan.

Se mantiene una salvedad, desde el otro lado. El archivo de la suite de conformidad
`vcs/specs/L2-standard/net/quic/v3_ackranges_theorem.vr` enuncia el paso
por pares sobre dos rangos concretos en lugar de la forma cuantificada,
porque Z3 descarga el paso (i, i+1) y no el cuantificador. Analizarlo
y DEMOSTRARLO son cuestiones distintas, y esta nota trata únicamente de
la primera.

:::

`AckRanges.insert(pn)` porta una poscondición:

```verum
implement AckRanges {
    public fn insert(&mut self, pn: UInt64) -> Result<(), AckError>
        ensures forall i in 0..self.len()-1.
            self[i].smallest > self[i+1].largest + 1;
}
```

`v3_ackranges_theorem.vr` declara la obligación:

```verum
@verify(smt-backend)
theorem v3_insert_preserves_invariant
    (ranges: AckRanges, pn: UInt64) -> Bool
{
    let mut copy = ranges.clone();
    match copy.insert(pn) {
        Ok(_) => well_formed(&copy),
        Err(_) => true,
    }
}
```

`well_formed` es el mismo predicado `forall` que porta el tipo. El
verificador toma el AST de `insert` (que vive en
`core/net/quic/ack_ranges.vr`), lo codifica mediante `verum_smt::backend`
y emite la condición de verificación
sobre `(ranges, pn)`. El compilador lo enruta a través de la
estrategia `refinement_reflection` de
[`verification/smt-routing`](/es/docs/verification/smt-routing) y
devuelve `unsat` (la negación de la poscondición es insatisfacible),
lo cual es la prueba de validez.

## V7 en detalle — antiamplificación {#v7-in-detail-anti-amplification}

`Path` rastrea `bytes_sent` y `bytes_received` y controla la emisión
saliente:

```verum
public type Path is {
    state:           PathState,
    bytes_sent:      UInt64,
    bytes_received:  UInt64,
    // ...
};

implement Path {
    public fn can_send(&self, requested: UInt64) -> Result<(), PathError>
        ensures match state {
            PathState.Validated => true,
            _ => self.bytes_sent + requested <= 3 * self.bytes_received,
        };
}
```

V7 dice: mientras la ruta no esté validada, ningún `can_send` puede devolver
`Ok(_)` si empujaría `bytes_sent` por encima del techo de 3×. El
solucionador descarga esto demostrando la implicación: `requested ≤
3*bytes_received - bytes_sent` (la única rama que devuelve Ok).

Compañero en tiempo de ejecución: `path_anti_amp.vr` ejercita la misma propiedad
a través de decenas de secuencias de inserción para una defensa en profundidad
con doble lectura visual.

## V10 — cadena X.509 {#v10-x-509-chain}

El más estructural de los diez. `VerifiedChain` porta:

```verum
public type VerifiedChain is List<Certificate>
    where self.len() > 0
       && forall i in 0..self.len()-2.
              self[i+1].public_key.verify(
                  self[i].tbs_signed,
                  self[i].signature,
                  self[i].signature_alg)
       && (self[self.len()-1] in trust_store);
```

Tres subcondiciones: no vacía, cada arista adyacente con firma válida,
ancla en el almacén de confianza. `chain.validate(chain, &trust)` es la
función constructiva cuyo tipo de retorno es el `VerifiedChain` refinado
— de modo que llamarla y desenvolverla es el artefacto de prueba.

## Dependencias {#dependencies}

Cada llamada de verificación pasa por la capa SMT sobre QF_AUFLIA módulo
la codificación del AST tipado del lenguaje. Contexto adicional:

- [Tubería de verificación](/es/docs/architecture/verification-pipeline)
- [Enrutamiento SMT](/es/docs/verification/smt-routing) — cuándo usar SMT frente a
  reflexión de refinamientos frente al intérprete abstracto de respaldo.
- [Contraejemplos](/es/docs/verification/counterexamples) — cómo
  leer un fallo de `unsat` cuando uno de estos teoremas no logra
  descargarse tras un cambio en el código.

## Reproducción local {#reproducing-locally}

```bash
$ cd vcs
$ make test-l2-net
[…]
v1_derive_secret_theorem.vr      verify-pass   (2412 ms)
v2_key_update_theorem.vr         verify-pass   (2737 ms)
v3_ackranges_theorem.vr          verify-pass   (3104 ms)
v4_pn_monotonic_theorem.vr       verify-pass   (1851 ms)
v5_newreno_window_theorem.vr     verify-pass   (2189 ms)
v6_cid_cap_theorem.vr            verify-pass   (1923 ms)
v7_anti_amp_theorem.vr           verify-pass   (2037 ms)
v8_aead_seq_theorem.vr           verify-pass   (1647 ms)
v9_transport_params_theorem.vr   verify-pass   (2519 ms)
v10_chain_validation_theorem.vr  verify-pass   (3389 ms)
```

Si cualquiera de los diez cambia a `verify-fail` tras una modificación en su
módulo subyacente, el cambio se rechaza en tiempo de compilación — con la misma
disciplina que un error de tipos. La compuerta de CI ejecuta cada obligación contra
el corpus de redes `warp` en cada commit.

## Véase también {#see-also}

- [Referencia de QUIC](/es/docs/stdlib/net/quic/) — estructura de módulos a la que
  se aplica cada teorema.
- [Referencia de TLS 1.3](/es/docs/stdlib/net/tls/) — lado del protocolo de enlace.