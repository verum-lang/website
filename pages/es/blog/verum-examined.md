---
id: "page:/es/blog/verum-examined"
slug: "/es/blog/verum-examined"
title: "¿Qué puede demostrar Verum sobre un número de puerto?"
description: "Un script de Verum detecta un error en el puerto 65535. Descubre qué comprueban los tests, los contratos y la revisión de una demostración."
publishedAt: "2026-04-17"
authors: ["Equipo de Verum"]
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
locale: "es"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "64173d0d8e3501cc"
---

# ¿Qué puede demostrar Verum sobre un número de puerto? {#verum-examined-making-program-intent-checkable}

[Blog de ingeniería de Verum](/es/blog) · 1 / 3 · *Publicado el 2026-04-17 · Equipo de Verum*

Un compañero cambia la validación de la configuración. En desarrollo, el servidor sigue arrancando en el puerto 443. Un cliente que usa el 65535 ya no consigue desplegar el mismo servicio. Cada equipo hizo la prueba con su puerto habitual. ¿Cómo podríamos haber detectado la diferencia antes de publicar la versión?

El servicio debe escuchar en **un puerto fijo del 1 al 65535, ambos inclusive**. En algunos sistemas se puede indicar cero para que el sistema operativo elija un puerto libre. Descartamos esa posibilidad porque los clientes necesitan conocer la dirección de antemano.

## Empezar con un script {#a-language-surface-that-exposes-intent}

Verum también es un lenguaje de scripting. Guarda este código en `port.vr` con la línea que empieza por `#!` en primer lugar.

```verum
#!/usr/bin/env verum
fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }
assert(!valid_port(0));
assert(valid_port(1));
assert(valid_port(443));
assert(valid_port(65535));
assert(!valid_port(65536));
print("ports checked");
```

```bash
verum port.vr
```

Si todo va bien, el script imprime `ports checked` y termina con código 0. Cada `assert` detiene la ejecución si su condición es falsa. El operador `!` invierte el valor lógico, así que la primera comprobación exige que la función rechace el cero.

Verum reconoce el script por la primera línea y ejecuta las instrucciones en orden. Puedes prescindir del manifiesto del proyecto y de la función `main`. La [guía de scripts](/es/docs/getting-started/script-mode) explica también cómo pasar código por la línea de comandos o por la entrada estándar.

Cada ejemplo tiene un propósito. El puerto 443 representa un caso corriente. En cada extremo probamos un valor válido y el valor inválido más próximo. Cambia `n < 65536` por `n < 65535`. La cuarta comprobación detecta el fallo que encontró el cliente. Restablece la comparación original.

## Expresar el requisito como contrato {#types-and-contracts-make-requirements-inspectable}

Guarda esta declaración en un archivo aparte, `policy.vr`. Al contener únicamente la función, permite comprobarla por separado.

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

El parámetro de tipo `Int` admite incluso valores que la función debe rechazar. El tipo `Bool` indica cómo interpretar la respuesta. La [poscondición](/es/docs/verification/contracts) que sigue a `ensures` determina exactamente cuándo debe ser verdadera. La igualdad es importante. Si solo exigiéramos que todo puerto aceptado estuviera dentro del intervalo, una función que rechazara todos los puertos cumpliría el requisito.

El cuerpo usa una cota superior exclusiva. El contrato incluye el límite superior, tal como pide el requisito. Al revisar el código podemos cotejar el contrato con la petición original y dejar que el verificador compruebe la equivalencia de las expresiones.

## Comprobar que el error sale a la luz {#verification-results-have-different-meanings}

```bash
verum check policy.vr
verum verify policy.vr
```

`check` detecta errores de código y de tipos. `verify` comprueba si la poscondición se cumple para todas las entradas que contempla el modelo. Para la versión original de `valid_port`, busca una obligación demostrada en el informe. Si falta el solucionador, se agota el tiempo o la herramienta no comprueba ninguna obligación, la cuestión sigue abierta.

Cambia de nuevo la última cifra, esta vez **solo en el cuerpo** de `policy.vr`. Deja intacta la cláusula `ensures`. La expresión sigue siendo de tipo `Bool`. Ahora `verify` presenta un contraejemplo con `n = 65535` y `result = false`. Puedes comprobarlo a mano. El cuerpo pregunta si 65535 es menor que sí mismo, mientras que el contrato admite la igualdad. Si el verificador acepta ambas versiones, investiga el motivo. Después, restaura el cuerpo original.

## ¿Qué ocurre al recargar la configuración? {#memory-safety-has-an-explicit-cost-model}

La función recibe un entero por valor. Puede terminar su trabajo aunque el servicio sustituya la configuración justo después de la llamada. Imagina que, en cambio, conservas una referencia a la configuración anterior y la usas tras la recarga.

El [mecanismo CBGR de Verum](/es/docs/language/cbgr) asocia cada referencia a una generación de la asignación de memoria y a unos permisos de acceso. Reutilizar la dirección para otro objeto no devuelve la validez a la referencia antigua. Las referencias ordinarias `&T` pueden requerir comprobaciones durante la ejecución. Para `&checked T` el compilador debe establecer la seguridad de forma estática. Con `&unsafe T`, esa responsabilidad recae en quien programa. Pasar solo el puerto evita que la validación dependa de la vida útil de la configuración.

## Separar la decisión de la operación {#dependencies-computation-and-architecture-answer-different-questions}

Un puerto válido puede estar ocupado. Conviene separar la validación del código que abre el socket. Este último necesita acceder al sistema operativo y comunicar un posible fallo al vincular el socket al puerto. La cláusula `using [...]` permite declarar qué proveedores de contexto necesita.

Así es más fácil reproducir los fallos. Puedes comprobar el número 65535 sin abrir ningún socket. Para averiguar cómo responde el servicio cuando otro proceso ocupa el puerto, ejecuta una prueba de integración en el sistema de destino.

## Ejecutar el mismo script de dos maneras {#one-compilation-architecture-separately-validated-executions}

```bash
verum run --interp port.vr
verum run --aot port.vr
```

El [compilador](/es/docs/architecture/compilation-pipeline) genera bytecode de Verum (VBC). El intérprete ejecuta esas instrucciones. La compilación anticipada (AOT) las convierte en código nativo mediante LLVM. Compara el mensaje y el código de salida de ambas ejecuciones. Si reintroduces el error, las dos deberían detenerse en el mismo `assert`. Así puedes contrastar cómo ejecutan las operaciones de este script en tu máquina.

## Volver a comprobar una demostración más pequeña {#packages-and-foundations-need-an-auditable-trust-boundary}

Supongamos que ya hemos comparado el número con ambos límites. Los dos resultados lógicos admiten cuatro combinaciones. Guarda este modelo por separado en `decision.vr`.

```verum
fn accept(lower: Bool, upper: Bool) -> Bool
    ensures result == (lower && upper)
{
    if lower { upper } else { false }
}
```

En [Verum Studio](/es/docs/tooling/studio), con el proceso de verificación de demostraciones configurado, abre **Execution options**. Elige **Finite function contract** en **Proof scope**, escribe `accept` en **Proof declaration** y pulsa **Check a declaration**. El núcleo [vuelve a comprobar la demostración](/es/docs/tooling/native-proof-replay) para la representación formal de la declaración. Si cambias `else { false }` por `else { true }`, el contrato falla siempre que `lower` sea falso.

El modelo abarca incluso el caso en que fallan ambas comprobaciones, algo imposible para un entero en este intervalo. Los límites 1 y 65535 no aparecen en el modelo. Por eso la demostración de `accept` puede ser válida aunque haya un error al comparar los números antes de la llamada.

## Revisar el cambio con un agente {#the-platform-we-are-building}

Crea un punto de control en Studio antes de pedirle a un agente de IA que modifique la validación. Dale los casos límite y pídele primero un ejemplo que reproduzca el fallo. Compara los cambios con el punto de control. Si el agente modificó tanto la comparación como el resultado esperado, averigua si el requisito también había cambiado.

Supón que el servicio confirma que ha guardado la versión 42 de la configuración. ¿Qué versión cargará después de un corte de luz? El [segundo artículo](/es/blog/architecture-as-types) examina en qué momento de la escritura en la base de datos se puede dar esa confirmación. El [tercero](/es/blog/ai-agents-tests-and-proofs) muestra cómo revisar los cambios de un agente de forma independiente aunque todas las pruebas devuelvan los valores esperados.
