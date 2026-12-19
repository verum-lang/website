---
sidebar_position: 9
title: Límites de confianza del núcleo
description: "El comprobador de términos de prueba, la infraestructura más amplia de CoreTerm y las garantías exactas de la reproducción de certificados, las atestaciones de solucionadores y los registros de auditoría."
locale: "es"
canonicalId: "architecture/trusted-kernel"
canonicalSha256: "0c211b3592854380"
slug: "/es/docs/architecture/trusted-kernel"
---

# Límites de confianza del núcleo {#kernel-trust-boundaries}

Verum separa la construcción de pruebas de la comprobación de pruebas. El límite es
un contrato ejecutable: un comprobador concreto acepta un término concreto
con un tipo concreto. El nombre `verum_kernel` por sí solo no identifica
ese contrato; el crate contiene tanto el pequeño cálculo de términos de prueba como
una colección más amplia de mecanismos de verificación y auditoría.

El objetivo arquitectónico es un lenguaje de sistemas en el que las pruebas, los programas
ejecutables y las suposiciones explícitas permanezcan conectados. Una conexión fiable
exige distinguir las siguientes superficies.

| Superficie | Entrada y autoridad | Qué establece la aceptación |
|---|---|---|
| `proof_checker::Certificate::verify` | `Term` cerrado y `claimed_type` | El par supera las reglas implementadas de función dependiente, par, identidad e inducción ordinaria |
| `proof_checker_nbe::verify_certificate` | El mismo lenguaje de certificados | Un segundo algoritmo de comprobación emite su veredicto sobre el mismo par |
| `infer` / `verify_full` | `CoreTerm` más amplio, contexto y registros | Aceptación bajo las reglas de esa API y las suposiciones registradas |
| `replay_smt_cert_with_obligation` | Envoltorio SMT y hash de obligación esperado | Comprobaciones del envoltorio y asociación de meta, seguidas de un rechazo explícito hasta que haya reconstrucción comprobada |
| Registros de auditoría | Manifiestos de reglas, citas y requisitos declarados | Dependencias registradas y comprobaciones de políticas, con su cobertura declarada |

Fuentes: [`proof_checker.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/proof_checker.rs),
[`infer.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/infer.rs),
[`support.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_kernel/src/support.rs).

## Dónde se sitúa el núcleo {#where-the-kernel-sits}

```mermaid
flowchart LR
    P["Construcción de pruebas"] --> C["Término .vproof cerrado + tipo reclamado"]
    C --> A["Comprobador directo de términos de prueba"]
    C --> B["Comprobador de comparación NbE"]
    A --> V["Veredicto de término tipado"]
    B --> D["Auditoría diferencial"]
    A --> D
    S["Resultado del solucionador + envoltorio"] --> R["Comprobaciones de envoltorio y obligación"]
    R --> W["Rechazado: sin reconstrucción de prueba comprobada"]
    F["Declaraciones de marco"] --> T["Inventario de suposiciones y fundamentos"]
```

Para la ruta mínima de certificados, no hace falta confiar en que la búsqueda por tácticas
y la elaboración produzcan términos bien tipados: el resultado se comprueba de nuevo.
Sin embargo, comprobar un término no establece que su tipo reclamado sea el
enunciado que el usuario pretendía. Vincular los enunciados fuente, las definiciones
importadas y los certificados es una obligación aparte del productor y del consumidor.

El puente de AST a meta mínima rechaza explícitamente parámetros de teoremas y
cláusulas `requires`, contratos de funciones fuente y tipos de refinamiento fuente.
Estas rutas devuelven `UnsupportedExpression` antes de construir una meta del
núcleo. Las entradas formales explícitas `VerificationGoal` siguen siendo una API separada. Véase el [límite de código fuente a meta](../verification/knowledge-systems.md#source-to-goal-boundary)
para el fragmento aceptado y los resultados de rechazo.

## El cálculo CoreTerm {#the-coreterm-calculus}

Dos lenguajes de términos cumplen funciones distintas:

- **`proof_checker::Term`** utiliza índices de de Bruijn, expresiones de
  niveles de universo, funciones y pares dependientes, tipos de identidad, reflexividad
  y un eliminador de transporte indexado por extremos. También incorpora declaraciones
  completas de tipos de datos de primer orden con campos dependientes e índices, constructores
  propios, inducción indexada y definiciones locales comprobadas. No tiene ningún
  constructor arbitrario de `Axiom`, SMT, refinamiento ni cúbico.
- **`term::CoreTerm`** es la representación más amplia con ligadores nombrados usada por
  la infraestructura de elaboración y verificación. También representa
  refinamientos, operaciones cúbicas, cocientes, inductivos, modalidades y
  axiomas registrados. La presencia de un constructor no demuestra que todo
  uso del lenguaje superficial descienda al lenguaje mínimo de certificados.

Véase la [referencia de reglas de términos de prueba](../verification/trusted-kernel.md)
para el fragmento aceptado. Los consumidores deben nombrar qué cálculo utiliza un
artefacto almacenado; ambos no pueden intercambiarse cambiando una etiqueta de formato.

## Reglas de tipado {#typing-rules}

El comprobador mínimo de certificados parte de un contexto vacío. Valida
el tipo reclamado, infiere el tipo del término de prueba y luego comprueba la conversión.
Los niveles de universo y las sustituciones dependientes forman parte de esta comprobación.
Un juicio aceptado en contexto abierto es condicional a ese contexto; no es
un teorema cerrado hasta que sus suposiciones se descargan o se abstraen.

La función con nombre `verify_full` recibe un registro de axiomas; `verify_with_inductives`
recibe además un registro de inductivos. Sus límites de confianza incluyen las
declaraciones comprobadas y las suposiciones explícitas empleadas por esas rutas. Una auditoría de registro exitosa no sustituye a la
comprobación de una prueba particular frente a su enunciado completo.

Para `CoreTerm::Refine` con nombre, la formación exige un tipo base en un universo
y un predicado abierto de tipo `Prop` en el contexto extendido por el ligador de
refinamiento. El comprobador normaliza el tipo del predicado inferido y aplica de forma
independiente la restricción de profundidad. Un booleano ordinario, un valor de datos, un tipo o una prueba
de otra proposición no pueden sustituir a la proposición misma. Un predicado fuente
booleano necesita reflexión comprobada hacia una proposición antes de este límite.
La formación establece que el refinamiento es un tipo; no aporta ningún habitante
ni demuestra ninguna instancia de su predicado. Esta regla no amplía el cálculo
separado de certificados portables con un constructor de refinamiento.

## La función substitute {#the-substitute-function}

El comprobador mínimo implementa la evitación de captura mediante desplazamiento y
sustitución de de Bruijn. La implementación más amplia de `CoreTerm` utiliza
ligadores nombrados y generación de nombres frescos. Los algoritmos operan sobre
portadores distintos y se prueban por separado.

Una prueba de sustitución puede detectar un defecto concreto de implementación. Un teorema
completo de preservación metateórica relacionaría además todas las entradas, contextos
y reducciones admisibles. Son formas distintas de evidencia.

## Igualdad definicional {#definitional-equality}

La conversión depende del comprobador elegido y del entorno del que
dispone. El normalizador más amplio puede desplegar definiciones transparentes del registro
cuando se le suministra su registro; un axioma opaco permanece opaco. Así pues,
añadir un registro puede habilitar igualdades que una llamada sin registro no puede
establecer. Compartir código de normalización no hace intercambiables los puntos de
entrada.

Un comprobador acotado puede no completar una conversión. Los consumidores deben conservar
ese resultado de recurso en lugar de inferir que la proposición es falsa.
El [perfil de sistema de conocimiento](../verification/knowledge-systems.md)
especifica cómo conservar esta distinción en la evidencia de verificación almacenada.

## `AxiomRegistry` {#axiomregistry}

El registro almacena declaraciones nombradas, tipos declarados y atribución de
marco. Las definiciones transparentes y las suposiciones opacas cumplen funciones
distintas: una definición tiene un cuerpo que comprobar; un postulado amplía lo que puede
asumirse. Una referencia bibliográfica describe la procedencia de una suposición,
no un término de prueba que establezca esa suposición.

La clasificación de perfiles fundacionales puede exponer incompatibilidades declaradas
y citas sin resolver. No demuestra consistencia relativa ni
construye una interpretación fiel entre fundamentos arbitrarios.

## El certificado SMT {#the-smt-certificate}

`SmtCertificate` transporta una versión de envoltorio, identidad del backend, bytes de traza,
hash de obligación y metadatos de diagnóstico. El núcleo ejecutable valida el
envoltorio antes de informar `UnsupportedSmtCertificate`: la salida opaca de un solucionador
no tiene reconstrucción comprobada y no puede producir un testigo de axioma ni una prueba.
Los envoltorios malformados conservan sus errores específicos de validación.

`replay_smt_cert_with_obligation` compara además el hash esperado suministrado
antes de rechazar la evidencia no soportada. Esto detecta un envoltorio correspondiente a una
obligación distinta; un hash coincidente no es ni una prueba ni permiso para
admitir el resultado del solucionador. El hash esperado debe provenir de la meta consumidora,
no del propio certificado.

La admisión requiere reconstrucción comprobada regla a regla o un procedimiento de decisión
verificado aplicado a la obligación exacta. Los diagnósticos y trazas de solucionadores siguen
siendo evidencia útil para investigar, pero no son derivaciones mínimas `.vproof`.
El inventario abstracto de reglas registra `K_Smt` como `Unsupported` y lo excluye
de las reglas de inferencia exportadas y de los agregados de teoremas.

## Enumeración de la TCB {#tcb-enumeration}

Para un certificado mínimo cerrado, el límite de ejecución incluye el
comprobador elegido, el decodificador de certificados, la cadena de herramientas/entorno de ejecución anfitrión y la máquina.
El límite de significado incluye además la correspondencia entre
`claimed_type` y el enunciado pretendido por el usuario.

Las rutas más amplias añaden sus propias suposiciones: registros, atestaciones de solucionadores,
suposiciones de pruebas externas o semántica de compilación. Mantenga estas dependencias
adjuntas al resultado. El autoalojamiento cambia el lenguaje de implementación;
por sí solo no elimina la confianza en el compilador ni establece consistencia.

`KernelV0Kernel` llama al comprobador directo de certificados antes de inspeccionar
su manifiesto de arranque y sus requisitos declarados de metateoría. Por lo tanto,
añade comprobaciones de políticas, en lugar de un tercer algoritmo independiente de comprobación de términos.
Véase [verificación diferencial](../verification/two-kernel-architecture.md).

## Cobertura de pruebas {#test-coverage}

Ejecutar desde una copia de trabajo del lenguaje Verum:

```bash
cargo test -p verum_kernel --lib
verum audit --proof-term-library --format json
verum audit --differential-kernel --format json
```

Los comandos de auditoría usan el binario `verum` en la ruta seleccionada. Registre su
identidad y conserve controles positivos y de rechazo junto con el informe. Una batería
que pasa aporta evidencia para los casos ejercitados; un manifiesto limpio o la concordancia
entre comprobadores no es una prueba de solidez de toda la implementación.

## Véase también {#see-also}

- [Perfil de verificación de sistemas de conocimiento](../verification/knowledge-systems.md)
  — comprobaciones reproducibles y un contrato de integración con Noesis.
- [Comprobador confiable de términos de prueba](../verification/trusted-kernel.md)
  — reglas, lenguaje de certificados y límites.
- [Verificación con demostradores externos](./external-prover-verification.md)
  — qué establece la aceptación de una herramienta externa.
- [Canalización de verificación](./verification-pipeline.md)
  — integración orientada al compilador.
