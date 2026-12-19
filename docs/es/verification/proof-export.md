---
sidebar_position: 9
title: Exportación de pruebas
description: "Documentación de Verum: Exportación de pruebas."
locale: "es"
canonicalId: "verification/proof-export"
canonicalSha256: "f1d710e5d2eacbc7"
slug: "/es/docs/verification/proof-export"
---

# Exportación de pruebas {#proof-export}

Actualmente, `verum export` **rechaza** los destinos de prueba Lean, Coq, Dedukti, Metamath y Agda
antes de crear archivos de salida. El exportador del proyecto todavía no
transporta el enunciado fuente tipado exacto hasta estos renderizadores. Imprimir
`axiom name : Prop`, `sorry`, `Admitted` o un cuerpo de prueba desconocido no
demostraría ese enunciado. Una cita de origen o un archivo complementario de procedencia no pueden reparar
esa traducción faltante.

El rechazo preserva la salida existente seleccionada por el usuario y emite un diagnóstico explícito
de no compatibilidad. Repetir el comando no sobrescribe un artefacto
antiguo ni lo reemplaza silenciosamente por un esqueleto. Los esqueletos históricos permanecen como
entradas de migración sin terminar dondequiera que se hubieran almacenado previamente.

## Artefactos diferenciados {#distinct-artifacts}

| Artefacto | Significado |
|---|---|
| Juicio `verum-native/1` | Enunciado nativo exacto y certificado reproducido por el verificador portátil |
| Juicio `verum-native-funext/1` | Reproducción nativa bajo extensionalidad funcional dependiente seleccionada explícitamente |
| Portador `verum-source-pi-id/1` | Código fuente real más la declaración seleccionada, elaborado bajo un perfil lógico explícito |
| Portador `verum-source-finite/1` | Cuerpo y contratos reales de función finita, elaborados en un juicio nativo sobre todas las entradas |
| `.vproof` | Certificado cerrado mínimo aceptado por `check-proof` bajo su propio contrato de entrada |
| `SmtCertificate` | Envoltorio del solucionador con una frontera de confianza de reproducción separada; la reproducción estructural no otorga autoridad de prueba |
| IR tipado | Representación del programa, no una prueba de teorema externa |
| Salida OWL 2 | Representación ontológica, no automáticamente una prueba de los contratos fuente |
| Archivo complementario histórico de procedencia | Atribución de origen, no un certificado de teorema |

Los renderizadores externos conservados son componentes de implementación, no rutas
habilitadas de admisión de pruebas del proyecto. Las aplicaciones admitidas preservan cada argumento
explícito. Un renderizador rechaza proposiciones intermedias, enlaces con ámbito o
instanciaciones genéricas que no pueda traducir fielmente; no puede omitir esos
pasos y probar únicamente la conclusión final. Las pruebas de formato por sí solas no
demuestran la aceptación del verificador de destino. Un control independiente específico en Lean comprueba
una aplicación real renderizada y rechaza la misma aplicación con un
argumento incorrecto. Esto no demuestra la solidez general de la traducción. Para verificación de origen/nativa hoy en día, utilice el
[perfil del sistema de conocimiento](./knowledge-systems.md) o el
[perfil explícito de funciones fuente finitas](../tooling/native-proof-replay.md#finite-source-function-contracts).

## Condiciones para habilitar un destino de pruebas {#conditions-for-enabling-a-proof-target}

Una traducción completa debe preservar el enunciado fuente íntegro: ligadores,
universos, tipos dependientes, premisas, definiciones y axiomas admitidos. Un término de
prueba debe habitar su enunciado traducido; una proposición en sí misma no es su
prueba. El verificador de destino debe reproducir ese término sin suposiciones no declaradas
ni huecos admitidos. Deben conservarse las identidades de origen/destino y los resultados del verificador.

La preservación de pruebas es más débil que la conservatividad, la fidelidad o la equivalencia
de fundamentos. Esas propiedades requieren sus propias demostraciones. Una sola etiqueta de
marco de trabajo no puede demostrar ninguna de ellas.

La puerta de admisión del proyecto se encuentra en
[`commands/export.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/export.rs).
El elaborador de origen independiente se encuentra en
[`verum_source_proof`](https://github.com/verum-lang/verum/tree/main/crates/verum_source_proof).
