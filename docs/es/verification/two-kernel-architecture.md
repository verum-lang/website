---
sidebar_position: 8
title: "Verificación diferencial de núcleos"
description: "Comprobación de pruebas directa y por NbE, una envoltura de políticas respaldada por manifiesto y el alcance de la verificación entre implementaciones."
slug: "/es/docs/verification/two-kernel-architecture"
locale: "es"
canonicalId: "verification/two-kernel-architecture"
canonicalSha256: "9c5c17d3f51316e3"
---

# Verificación diferencial de núcleos {#differential-kernel-verification}

El registro de Verum ejecuta múltiples mecanismos de verificación sobre el mismo
certificado. El comprobador directo y el comprobador NbE utilizan algoritmos
diferentes. La ranura `kernel_v0` envuelve al comprobador directo con
comprobaciones adicionales de manifiesto y de políticas de metateoría. Esta distinción
determina qué tipos de defectos compartidos puede exponer una comparación.

## Inicio rápido {#quick-start}

Verifica una identidad aritmética cerrada que tanto el comprobador por sustitución de Verum como el comprobador NbE validan de forma idéntica:

```verum
/// Closed arithmetic claim checked identically by both the substitution and NbE checkers.
theorem add_zero_left_right(n: Int)
    ensures 0 + n == n + 0
{
    proof by auto
}

fn main() {
    assert_eq(0 + 73, 73 + 0);
    print("two-kernel-architecture identity verified: 0 + 73 == 73 + 0");
}
```

## 1. ¿Por qué múltiples núcleos? {#1-why-multiple-kernels}

Implementaciones independientes pueden discrepar debido a un defecto de sustitución,
conversión, tipado o manejo de universos. Compararlas sobre certificados válidos
e inválidos hace que dichas discrepancias sean reproducibles.
El acuerdo no descarta un error de especificación compartido, un fallo en un auxiliar
compartido o un caso no ejercitado.

La unidad de comparación es un certificado dentro del fragmento soportado, no
cada característica representada por el crate más amplio `verum_kernel`. Un resultado
debe identificar las implementaciones participantes y si sus comprobaciones
finalizaron dentro de los límites seleccionados.

## 2. El núcleo de base confiable — Algoritmo A {#2-the-trusted-base-kernel-algorithm-a}

`verum_kernel::proof_checker` comprueba un lenguaje `Term` de de Bruijn con
funciones dependientes, pares dependientes, expresiones de nivel de universo y
tipos de identidad con el eliminador de transporte implementado. Realiza
desplazamiento/sustitución explícitos y comprobación de conversión.

Un `Certificate` cerrado contiene el término y su tipo declarado.
`Certificate::verify` comprueba el tipo declarado y el término en el contexto
vacío. Los nodos arbitrarios de SMT, refinamiento, cúbicos y de axiomas de marco no
forman parte de este lenguaje. Véase la [referencia de reglas](./trusted-kernel.md).

## 3. El núcleo NbE — Algoritmo B {#3-the-nbe-kernel-algorithm-b}

`verum_kernel::proof_checker_nbe` comprueba el mismo lenguaje de términos usando
Normalización por Evaluación (NbE). Los términos se evalúan a valores y clausuras;
la citación reconstruye las formas normales para su comparación.

Los algoritmos de evaluación y manejo de ligadores difieren de los del comprobador
directo. Las implementaciones comparten la sintaxis, las representaciones de niveles y
los tipos de error, incluidos los auxiliares de nivel. Por lo tanto, un defecto en la
normalización de universos compartida puede afectar a ambos. «Algoritmo diferente» es una propiedad
de ingeniería útil, no una afirmación de independencia total de implementación.

## 4. El verificador de manifiesto kernel_v0 — Algoritmo C {#4-the-kernelv0-manifest-verifier-algorithm-c}

`KernelV0Kernel::verify` realiza estas operaciones:

1. Llama a `Certificate::verify`, el comprobador directo.
2. Comprueba la política de estado de descarga del manifiesto de arranque (*bootstrap*).
3. Comprueba los requisitos de metateoría declarados frente a un techo configurado.
4. Comprueba los resultados correspondientes de despacho estricto de intrínsecos.

Esta envoltura puede detectar desviaciones de manifiesto o de política. No puede refutar
de forma independiente un veredicto erróneo sobre un término ya compartido con su primer paso. Tampoco
compila ni ejecuta el corpus de arranque en lenguaje Verum como un comprobador de pruebas
separado. La etiqueta «Algoritmo C» nombra una ranura de registro, no una tercera
implementación independiente de la conversión.

La autoridad es visible en
[`kernel_registry.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/kernel_registry.rs).

## 5. La puerta diferencial {#5-the-differential-gate}

Ejecútese desde una copia de trabajo de Verum con el binario previsto seleccionado:

```bash
verum audit --differential-kernel --format json
```

La auditoría utiliza la batería canónica de
`verum_kernel::canonical_battery`. El registro informa aceptación unánime,
rechazo unánime o discrepancia con los diagnósticos de los comprobadores
participantes. La batería incluye casos de rechazo esperado:
aceptar toda entrada es un defecto, no una auditoría exitosa.

`verum check-proof file.vproof` utiliza el comprobador directo. No ejecuta
implícitamente todo el registro. Los consumidores que requieran múltiples comprobaciones
deben invocar su perfil de comparación seleccionado y conservar su resultado.

Un error de un comprobador puede reflejar una entrada no soportada, un límite de recursos
o una restricción de política. Investigue el resultado concreto antes de afirmar
que otro comprobador aceptó un teorema inválido. Un certificado mal formado
y una proposición matemática falsa son también afirmaciones diferentes.

## 6. Capa de fuzzing por mutación {#6-mutation-fuzz-layer}

```bash
verum audit --differential-kernel-fuzz --format json
```

La auditoría por mutación explora cambios en certificados semilla y conserva
contraejemplos de acuerdo. La cobertura depende del corpus semilla,
las operaciones de mutación y el presupuesto. Una discrepancia minimizada es una evidencia
útil de regresión; la ausencia de discrepancia no es una verificación exhaustiva
del cálculo ni de sus implementaciones.

Para la comparación entre lenguajes:

```bash
verum audit --differential-lean-checker --format json
```

Esto ejecuta un comprobador de referencia de Verum ejecutable escrito en Lean. Es
distinto de demostrar la corrección del comprobador en Lean, y distinto a su vez de
exportar cada prueba de Verum como una derivación en la propia teoría de tipos de Lean.
Véase [el protocolo de comparación con Lean](../architecture/differential-lean-checker.md).

## 7. Ancla de actividad — la propia comprobación de la auditoría {#7-liveness-pin-the-audit-s-own-check}

Un comprobador deliberadamente siempre-acepta es un doble de prueba útil: debe
discrepar en los controles de rechazo. Esto comprueba que el arnés compara
resultados reales. Los controles positivos impiden además que una implementación rota
que siempre rechaza parezca exitosa.

Mantenga estos controles separados de la autoridad de producción. Un doble de prueba
puede ejercitar la auditoría; nunca debe aportar un voto que autorice
un teorema.

## 8. Por qué esto importa en la práctica {#8-why-this-matters-in-practice}

Para un sistema de gestión de teorías, un recibo de comparación identifica un artefacto,
los mecanismos que lo comprobaron, sus resultados y cualquier discrepancia.
Respalda informes de regresión precisos y la recomprobación tras una actualización del comprobador.
El [perfil de Noesis](./knowledge-systems.md) mantiene esta evidencia separada
de los supuestos fundacionales y de las afirmaciones de traducción.

Esta técnica tiene precedentes. La propia documentación de Lean describe
implementaciones independientes de comprobadores; la contribución de Verum debe juzgarse
por su cobertura implementada y su integración útil, más que por afirmar
que otros sistemas carecen de comprobación independiente.
[Documentación del núcleo de Lean](https://lean-lang.org/doc/reference/latest/Elaboration-and-Compilation/).

## 9. La delegación de confianza {#9-the-trust-delegation}

Cada certificado aceptado permanece condicionado a la corrección del comprobador
seleccionado, del decodificador y del entorno de ejecución. Comparar algoritmos
reduce la exposición a algunos errores de implementación. No elimina el código
compartido ni las dependencias de compilador o hardware, y no demuestra la correspondencia
entre el enunciado formal y la afirmación externa prevista.

Las entradas de manifiesto y las citas de marco documentan supuestos adicionales;
no pueden sustituir a una derivación faltante. Mantenga diferenciados la comprobación de pruebas,
los inventarios de supuestos y la evidencia de preservación de la compilación.

## 10. Contrato de autoalojamiento {#10-self-hosting-contract}

Un comprobador autoalojado necesitaría una implementación ejecutable en Verum,
una ruta de arranque/compilador fijada y pruebas de comparación sobre el mismo
lenguaje de certificados. Su propia compilación y metateoría seguirían
requiriendo un argumento de confianza explícito. La envoltura de manifiesto existente no
establece esas propiedades leyendo declaraciones redactadas en Verum.

## 11. Referencias cruzadas {#11-cross-references}

- [Reglas de términos de prueba](./trusted-kernel.md)
- [Fronteras de confianza del núcleo](../architecture/trusted-kernel.md)
- [Protocolo diferencial en proceso](../architecture/three-kernel-differential.md)
- [Reproducción de pruebas de demostradores externos](../architecture/external-prover-verification.md)
- [Perfil de verificación de sistemas de conocimiento](./knowledge-systems.md)
