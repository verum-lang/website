---
sidebar_position: 2
title: Tu primera hora
description: "Abre un espacio de trabajo en Studio, ejecuta un programa y un script, y verifica un contrato de función acotado."
locale: "es"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/es/docs/getting-started/first-hour"
---

# Tu primera hora con Verum {#your-first-hour-with-verum}

Usa Studio para editar e inspeccionar tu código fuente y luego emplea la misma
cadena de herramientas de Verum para ejecutarlo y verificar el contrato de una
función. Cada ejemplo a continuación es un archivo completo.

## Abre un espacio de trabajo {#open-a-workspace}

[Instala Verum](/es/docs/getting-started/installation), crea un directorio vacío
y ábrelo:

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

Abre la URL que imprime el comando. Mantén en privado su credencial de sesión.
Si tu instalación no incluye el comando Studio, sigue las
[instrucciones de compilación independiente de Studio](/es/docs/tooling/studio#start-a-workspace).

Studio presenta un explorador de archivos, un editor y un panel de resultados.
Pasa el cursor sobre un icono de acción para ver su etiqueta y su atajo. Abre
la configuración para cambiar el idioma de la interfaz o los atajos de teclado.
Studio se ejecuta localmente y corre los programas con los permisos de tu cuenta;
utiliza un espacio de trabajo cuyo código sea de tu confianza.

## Ejecuta un programa completo {#run-a-complete-program}

Guarda lo siguiente como `main.vr` en tu espacio de trabajo, actualiza el
Explorador y ábrelo:

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

Elige **Check source** (el botón **Check**) y luego **Run source** (**Run**). El programa imprime `49`. Con el editor
enfocado, Command/Ctrl + Shift + Enter ejecuta **Check source** y Command/Ctrl + Enter
ejecuta **Run source**. Ambas acciones utilizan el búfer enviado desde el editor, por lo que
una edición sin guardar puede tener su propio resultado. Command/Ctrl + S guarda
el código fuente en disco.

Los comandos de terminal equivalentes usan el archivo guardado:

```bash
verum check main.vr
verum run --interp main.vr
```

Cambia el argumento a `8` y vuelve a ejecutar: la salida pasa a ser `64`.
Revisa la identidad de origen y el estado de la ejecución seleccionada en
Resultados antes de usar un resultado anterior para evaluar tu código actual.
Una ejecución exitosa establece lo ocurrido con esa entrada; no demuestra la
función para todo entero.

## Experimenta con un script {#experiment-with-a-script}

Guarda esto como `experiment.vr` y ábrelo en Studio:

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

Elige **Run source** (**Run**) para imprimir `42`. El shebang selecciona el análisis sintáctico de
scripts, lo que permite sentencias de nivel superior sin `fn main()`. El mismo
script guardado se ejecuta directamente:

```bash
verum experiment.vr
```

Los scripts comparten el lenguaje y la biblioteca estándar de Verum con las
aplicaciones. Consulta el [modo script](/es/docs/getting-started/script-mode)
para conocer los argumentos, permisos y motores de ejecución.

## Verifica un contrato acotado {#verify-a-bounded-contract}

Guarda este programa completo como `increment.vr`:

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

La precondición limita la entrada aceptada de `0` a `99`, donde sumar uno no
puede desbordar `Int`. La poscondición exige que el valor devuelto sea mayor
que la entrada. En la terminal, solicita la verificación de esta función:

```bash
verum verify increment.vr --function increment --timeout 15
```

La línea de resumen informa cada categoría de resultado por separado — para este archivo:
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
(donde `1 without obligations` es `main`). Comprueba que `proved` sea `1` y
que `failed`, `timeout` y `skipped` sean todos `0`. Este es
un resultado del motor de verificación formal para la función seleccionada y su
contrato declarado bajo el modelo del verificador. No constituye una prueba de
toda la aplicación, del compilador ni de todo el comportamiento en tiempo de
ejecución. Un agotamiento de tiempo o una obligación omitida no es una prueba
exitosa.

Reemplaza `value + 1` por `value - 1` y ejecuta el mismo comando de verificación.
La poscondición falla; el informe proporciona un contraejemplo y el comando
termina con un error. Restaura la implementación original antes de continuar.

La acción **Check a declaration** de Studio (Alt + Shift + Enter) comprueba
declaraciones de **Logical theorem** y declaraciones de **Finite function contract**
(funciones booleanas y de variantes sin campos). Usa el comando CLI `verum verify`
anterior para contratos de funciones de aritmética entera como `increment`; la
comprobación del módulo y la ejecución exitosa no sustituyen a la verificación formal.

## Sigue aprendiendo {#continue-learning}

- [Recorrido por el lenguaje](/es/docs/getting-started/tour) — tipos, funciones y flujo de control.
- [Studio](/es/docs/tooling/studio) — navegación de proyectos, diagnósticos, ediciones de agente revisadas y resultados vinculados al código fuente.
- [REPL](/es/docs/tooling/repl) — una sesión de terminal para experimentos breves.
- [Verificación gradual](/es/docs/verification/gradual-verification) — contratos y niveles de verificación.
