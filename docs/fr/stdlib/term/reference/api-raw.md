---
sidebar_position: 6
title: "Référence API — terminal brut"
description: "RawTerminal, EscapeWriter, TermCapabilities, CursorShape, presse-papiers."
locale: "fr"
canonicalId: "stdlib/term/reference/api-raw"
canonicalSha256: "311e40c74654ea7c"
slug: "/fr/docs/stdlib/term/reference/api-raw"
status: partial
status_detail: "core-tests/term/raw/capabilities est complete et core-tests/term/raw/{clipboard, cursor, escape, mod} disposent d'une couverture partielle sous l'interpréteur ; les backends TTY POSIX/Windows en direct et la parité AOT native sont suivis séparément."
---

# Référence API — terminal brut {#api-reference-raw-terminal}

Tous les types résident dans `core.term.raw`. Il s'agit de la couche la plus
basse : si vous avez besoin des garanties du framework (restauration à la
sortie, Mode 2026, détection de capacités) sans sa boucle Elm, c'est votre
niveau.

## Démarrage rapide {#quick-start}

Construisez des valeurs `TerminalSize`, `CursorShape`, `ClearMode` et `ColorSupportLevel` depuis `core.term.raw` :

```verum
mount core.term.raw.{ClearMode, CursorShape, TerminalSize};
mount core.term.raw.capabilities.ColorSupportLevel;

fn main() {
    let size = TerminalSize {
        columns: 120,
        rows: 40,
        pixel_width: Maybe.None,
        pixel_height: Maybe.None,
    };
    let shape = CursorShape.SteadyBar;
    let mode = ClearMode.All;
    let color = ColorSupportLevel.TrueColor;
    assert_eq(size.columns, 120);
    assert_eq(size.rows, 40);
    assert(shape is CursorShape.SteadyBar);
    assert(mode is ClearMode.All);
    assert(color is ColorSupportLevel.TrueColor);
    print(f"term raw ok: {size.columns}x{size.rows}\n");
}
```

## `RawTerminal` {#rawterminal}

`TerminalMode` conserve le mode sauvegardé utilisé par les backends de
terminal brut. Ses champs sont restreints à `core.term.raw`. Les applications
modifient les modes au moyen des méthodes de `RawTerminal`. `TerminalSize` est
une structure publique retournée par `size()` ; les appelants peuvent lire sa
grille de cellules ainsi que ses dimensions optionnelles en pixels.

```verum
public type TerminalSize is {
    public columns: Int,
    public rows: Int,
    public pixel_width: Maybe<Int>,
    public pixel_height: Maybe<Int>,
};

// Each shape is a BLINKING/STEADY pair; the third pair is `Bar`.
public type CursorShape is
    | BlinkingBlock     | SteadyBlock
    | BlinkingUnderline | SteadyUnderline
    | BlinkingBar       | SteadyBar;

public type ClearMode is
    | All          | Purge
    | AfterCursor  | BeforeCursor
    | CurrentLine  | UntilNewLine;

// One setter per mode taking a Bool — there is no enable_/disable_
// pair for mouse capture, bracketed paste, or focus events.
public type RawTerminal is protocol extends Read + Write {
    fn enable_raw_mode(&mut self) -> IoResult<()>;
    fn disable_raw_mode(&mut self) -> IoResult<()>;
    fn enter_alternate_screen(&mut self) -> IoResult<()>;
    fn leave_alternate_screen(&mut self) -> IoResult<()>;
    fn size(&self) -> IoResult<TerminalSize>;
    fn is_tty(&self) -> Bool;
    fn set_mouse_capture(&mut self, enable: Bool) -> IoResult<()>;
    fn set_focus_events(&mut self, enable: Bool) -> IoResult<()>;
    fn set_bracketed_paste(&mut self, enable: Bool) -> IoResult<()>;
    fn set_cursor_shape(&mut self, shape: CursorShape) -> IoResult<()>;
    fn set_cursor_visible(&mut self, visible: Bool) -> IoResult<()>;
};
```

## `PosixTerminal` {#posixterminal}

```text
PosixTerminal.new()                 -> IoResult<PosixTerminal>
PosixTerminal.from_fd(fd: FileDesc) -> IoResult<PosixTerminal>
PosixTerminal.flush(&mut self)      -> IoResult<()>
PosixTerminal.write_bytes(&mut self, data: &[Byte]) -> IoResult<Int>
PosixTerminal.write_str(&mut self, s: &Text)        -> IoResult<()>

// Protocol implementations: RawTerminal, EscapeWriter, Read, Write, Drop
```

Sous macOS et Linux (`@cfg(any(target_os = "linux", target_os = "macos"))`),
`PosixTerminal.new()` sauvegarde les attributs courants de l'entrée standard
(`fd 0`). `PosixTerminal.from_fd(fd)` sauvegarde les attributs du descripteur
fourni. Les deux constructeurs retournent une erreur d'E/S pour un descripteur
invalide ou qui n'est pas un terminal. `enable_raw_mode()` désactive l'entrée
canonique, l'écho, le traitement des signaux et le post-traitement de sortie
afin qu'une lecture bloquante puisse retourner un seul octet.
`disable_raw_mode()` restaure les attributs sauvegardés. La destruction d'un
terminal dont l'écran alternatif ou le mode brut reste actif tente également
la restauration. Appelez explicitement `disable_raw_mode()` lorsque l'appelant
doit observer une éventuelle erreur de restauration.

Sous Windows (`@cfg(target_os = "windows")`), `WindowsTerminal.new() ->
IoResult<WindowsTerminal>` implémente la même surface `RawTerminal`,
`EscapeWriter`, `Read`, `Write` et `Drop` sur l'API Windows Console avec
Virtual Terminal Processing activé.

## `EscapeWriter` {#escapewriter}

Utilisez `write_sequence` pour une séquence de contrôle UTF-8 complète.
Utilisez les méthodes typées pour les paramètres CSI ou les charges utiles OSC
et DCS. Chaque appel transfère la propriété au backend, qui peut mettre les
données en tampon. La méthode héritée `Write.write_all` accepte une tranche
d'octets empruntée.

```verum
public type EscapeWriter is protocol extends Write {
    fn write_sequence(&mut self, sequence: Text) -> IoResult<()>;
    fn write_csi(&mut self, params: List<Int>, final_byte: Byte) -> IoResult<()>;
    fn write_osc(&mut self, code: Int, data: Text) -> IoResult<()>;
    fn write_dcs(&mut self, data: Text) -> IoResult<()>;
    fn move_to(&mut self, col: Int, row: Int) -> IoResult<()>;
    fn clear(&mut self, mode: ClearMode) -> IoResult<()>;
    fn begin_sync(&mut self) -> IoResult<()>;
    fn end_sync(&mut self) -> IoResult<()>;
};
```

`core.term.raw` réexporte également des assistants autonomes pour l'écran
alternatif, la taille, le contrôle du curseur et les lectures sur descripteur
(`enter_alternate_screen`, `leave_alternate_screen`, `get_terminal_size`,
`save_position`, `restore_position`, `move_to`, `move_up`, `move_down`,
`move_right`, `move_left`, `set_shape`, `query_position`, `poll_read`,
`blocking_read`).

## `TermCapabilities` {#termcapabilities}

```verum
public type TermCapabilities is {
    color_profile: ColorSupportLevel,
    unicode_support: UnicodeSupport,
    mouse_protocol: MouseProtocol,
    has_alternate_screen: Bool,
    has_synchronized_output: Bool,
    has_bracketed_paste: Bool,
    has_focus_events: Bool,
    has_kitty_keyboard: Bool,
    has_kitty_graphics: Bool,
    has_sixel: Bool,
    has_iterm_images: Bool,
    has_hyperlinks: Bool,
    has_osc52_clipboard: Bool,
    has_cursor_shape: Bool,
    term_name: Text,
    term_program: Maybe<Text>,
    is_tmux: Bool,
    is_screen: Bool,
};

public type QueryRgb is {
    public r: UInt8,
    public g: UInt8,
    public b: UInt8,
};
```

```text
detect_capabilities(fd: FileDesc)    -> TermCapabilities
query_background_color(fd: FileDesc) -> Maybe<QueryRgb>   // blocking OSC 11 query, 100 ms timeout
```

`core.term.raw` réexporte `TermCapabilities`,
`ColorSupportLevel as ColorProfile`, `UnicodeSupport`, `MouseProtocol`,
`detect_capabilities` et `query_background_color` (`QueryRgb` et
`ColorSupportLevel` résident dans `core.term.raw.capabilities` afin que la
couche 0 ne dépende pas de `core.term.style.color.Rgb` de la couche 2).

Construit à partir d'heuristiques sur `$TERM`, `$COLORTERM`, `$TERM_PROGRAM`,
`$TMUX`, `$STY`, `$NO_COLOR`, `$LANG` et de listes de terminaux connus
(`iTerm.app`, `iTerm2.app`, `kitty`, `WezTerm`, `Alacritty`, `Rio`, `ghostty`,
`foot`, `contour`, `warp`, `vscode`).

## Presse-papiers (OSC 52) {#clipboard-osc-52}

```text
mount core.term.raw.clipboard.*;

clipboard_set(writer: &mut (dyn EscapeWriter), text: &Text) -> IoResult<()>
clipboard_get(writer: &mut (dyn EscapeWriter))              -> IoResult<()>
```

`clipboard_set` encode `text` en Base64 et émet `OSC 52 ; c ; <base64> ST`.
`clipboard_get` émet `OSC 52 ; c ; ? ST` ; la réponse arrive comme événement
d'entrée et doit être analysée par `InputParser`. La plupart des terminaux
modernes le prennent en charge avec une autorisation par application (Kitty,
iTerm2, foot, WezTerm).
