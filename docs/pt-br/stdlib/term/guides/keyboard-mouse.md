---
sidebar_position: 4
title: Teclado e mouse
description: Tratamento de entrada em todos os níveis — da correspondência de padrões com KeyCode ao mouse SGR.
locale: "pt-br"
canonicalId: "stdlib/term/guides/keyboard-mouse"
canonicalSha256: "fa3cbab54158e0cb"
slug: "/pt-br/docs/stdlib/term/guides/keyboard-mouse"
status: partial
status_detail: "Guia de tratamento de teclado e mouse SGR em core.term.event; core-tests/term/event/{keys, types} passam no interpretador (partial), enquanto a análise de entrada em TTY ao vivo e a paridade AOT nativa exigem validação separada."
---

# Teclado e mouse {#keyboard-mouse}

## Início rápido {#quick-start}

Construa valores `KeyEvent` e `ResizeEvent` e inspecione os auxiliares de modificadores, nome de tecla e tipo de evento:

```verum
mount core.term.event.keys.{KeyCode, Modifiers};
mount core.term.event.types.{Event, KeyEvent, ResizeEvent};

fn main() {
    let quit_key = KeyEvent.with_mods(KeyCode.Char('q'), Modifiers.CTRL);
    let enter_key = KeyEvent.press(KeyCode.Enter);
    let ev = Event.Key(enter_key);
    let resize = ResizeEvent.new(120, 40);
    assert(ev.is_key());
    assert(enter_key.is_enter());
    assert_eq(resize.columns(), 120);
    assert_eq(KeyCode.Enter.name(), "Enter");
    let _q = quit_key;
    print(f"term keys ok: {resize.columns()}x{resize.rows()}");
}
```

## Eventos de teclado {#key-events}

Uma entrada de teclado chega como `Event.Key(ke)`. Leia seu código de tecla com
`ke.code()` e teste suas flags de modificadores com `ke.modifiers()`. O
`InputParser` ANSI emite `KeyEventKind.Press` para as sequências de teclas
reconhecidas.

### Correspondência {#matching}

```verum
match event {
    Event.Key(ke) => match ke.code() {
        KeyCode.Char('q') if ke.modifiers().is_empty() => quit(),
        KeyCode.Char('s') if ke.modifiers().contains(Modifiers.CTRL) => save(),
        KeyCode.Fn(5) => refresh(),        // a variante é `Fn`, não `F`
        KeyCode.Escape | KeyCode.Char('q') => quit(),
        _ => {}
    },
    _ => {}
}
```

### Padrões comuns {#common-patterns}

* **Navegação estilo Vim** — `KeyCode.Char('j') | KeyCode.Down` em um único braço.
* **Atalhos globais** — intercepte antes do despacho por modo em `handle_event`:
  ```verum
  if let Event.Key(ke) = &event {
      if ke.is_ctrl_c() { return Some(Msg.Quit); }
  }
  ```
* **Alternância de modos** — armazene um `Mode` no seu modelo e faça a correspondência sobre ele primeiro.

## Eventos de mouse {#mouse-events}

No modo SGR, um relatório de mouse chega como `Event.Mouse(me)`. O parser
converte a coluna e a linha baseadas em 1 do terminal para uma posição baseada em zero.
Use `me.kind()` para distinguir ações de botão, movimento e entrada da roda de rolagem. Shift,
Alt e Ctrl continuam disponíveis através de `me.modifiers()`.

Variantes de `MouseEventKind`:

* `Down(button)` / `Up(button)` / `Drag(button)` com `button: Left | Right | Middle`
* `Moved` — ponteiro sobre o terminal sem botão pressionado
* `ScrollUp` / `ScrollDown` / `ScrollLeft` / `ScrollRight`

### Teste de área (hit testing) {#hit-testing}

```verum
let r = some_widget_area;
let (column, row) = me.position();
if r.contains(column, row) {
    // clicou dentro do widget
}
```

### Tratamento de arrasto {#drag-handling}

Mantenha uma flag `dragging: Bool` no estado e use `Drag(button)` enquanto ela
estiver ativa. `SplitState.handle_mouse` demonstra esse padrão.

## Eventos de colagem {#paste-events}

`RawTerminal.set_bracketed_paste(true)` alterna o Modo 2004 (`?2004h` / `?2004l`),
mas `Terminal.enter()` não habilita o Modo 2004 automaticamente e `InputParser`
atualmente emite `Event.Paste(Text)` apenas ao decodificar respostas de área de transferência OSC 52
em vez de sequências de colagem entre colchetes (bracketed paste) CSI `200~` / `201~`.

## Eventos de foco {#focus-events}

`Event.FocusGained` / `Event.FocusLost` em terminais que suportam o modo 1004.
Útil para:

* pausar animações / temporizadores quando a janela está em segundo plano
* escrever um marcador de "editando atualmente" para prompts de shell
* atualizar dados que possam ter mudado enquanto a janela estava sem foco

## Despachantes padrão {#default-dispatchers}

Tipos de estado de widgets interativos expõem auxiliares de tratamento de teclado retornando `Bool`:

| Tipo de estado | Método e atalhos |
|---|---|
| `TextInputState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Estilo Emacs (veja a [referência](../reference/api-widgets.md#textinput)) |
| `TextAreaState` | `handle_key(&mut self, ke: KeyEvent) -> Bool` — Emacs simplificado + Enter insere quebra de linha |
| `DropdownState` | `handle_key(&mut self, d: &Dropdown<T>, ke: KeyEvent) -> Bool` — Up/Down/PgUp/PgDn/Home/End/Enter/Esc/Backspace para busca |
| `SplitState` | `handle_resize_key(&mut self, split: &TermSplit, area: Rect, ke: KeyEvent, step: Int) -> Bool` — Redimensionamento com Ctrl+Seta |

Seu `handle_event` deve:

1. Despachar atalhos globais primeiro.
2. Rotear para o `handle_key` do widget focado.
3. Recorrer às ações no nível da aplicação.

```verum
fn handle_event(&self, event: Event) -> Maybe<Msg> {
    let Event.Key(ke) = event else { return None; };

    // Global
    if ke.is_ctrl_c() { return Some(Msg.Quit); }

    // Por widget focado
    match self.focus {
        FocusSearch => Some(Msg.SearchKey(ke)),
        FocusList   => match ke.code() {
            KeyCode.Up   => Some(Msg.ListUp),
            KeyCode.Down => Some(Msg.ListDown),
            _ => None,
        },
    }
}
```

Então em `update`:

```verum
Msg.SearchKey(ke) => {
    let _ = self.search.handle_key(ke);
    none()
}
```
