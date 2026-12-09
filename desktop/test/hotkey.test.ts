import { describe, expect, it } from "vitest";
import { formatHotkey, hotkeyFromEvent, hotkeyKeycaps } from "../src/lib/hotkey";

describe("hotkey labels", () => {
  it("shows the character on a punctuation key, not its code name", () => {
    // KeyboardEvent.code -> the character printed on the key.
    const cases: [string, string][] = [
      ["Minus", "-"],
      ["Equal", "="],
      ["BracketLeft", "["],
      ["BracketRight", "]"],
      ["Backslash", "\\"],
      ["Semicolon", ";"],
      ["Quote", "'"],
      ["Backquote", "`"],
      ["Comma", ","],
      ["Period", "."],
      ["Slash", "/"],
    ];
    for (const [code, char] of cases) {
      // The last keycap is the key itself, on both platforms.
      expect(hotkeyKeycaps(`Meta+Shift+${code}`, "mac").at(-1)).toBe(char);
      expect(hotkeyKeycaps(`Ctrl+Shift+${code}`, "windows").at(-1)).toBe(char);
    }
    // The whole label, matching the issue's examples.
    expect(formatHotkey("Meta+Shift+BracketLeft", "mac")).toBe("⌘⇧[");
    expect(formatHotkey("Ctrl+Shift+BracketLeft", "windows")).toBe("Ctrl+Shift+[");
    expect(formatHotkey("Meta+Shift+Slash", "mac")).toBe("⌘⇧/");
  });

  it("still labels letters, digits, numpad and editing keys", () => {
    expect(formatHotkey("Meta+KeyR", "mac")).toBe("⌘R");
    expect(formatHotkey("Ctrl+Digit2", "windows")).toBe("Ctrl+2");
    expect(hotkeyKeycaps("Meta+Shift+Numpad1", "mac")).toEqual(["⌘", "⇧", "Num 1"]);
    expect(formatHotkey("Meta+ArrowUp", "mac")).toBe("⌘↑");
  });
});

describe("shortcut capture", () => {
  const event = (overrides: Record<string, unknown> = {}) => ({
    key: "r",
    code: "KeyR",
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    ...overrides,
  }) as Parameters<typeof hotkeyFromEvent>[0];

  it("captures Ctrl and Shift combinations", () => {
    expect(hotkeyFromEvent(event({ ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+KeyR");
  });

  it("ignores modifier-only and unmodified keys", () => {
    expect(hotkeyFromEvent(event({ key: "Control", ctrlKey: true }))).toBeNull();
    expect(hotkeyFromEvent(event())).toBeNull();
  });

  it("ignores IME composition and WebKit composition-confirming Enter", () => {
    expect(hotkeyFromEvent(event({ key: "Enter", code: "Enter", ctrlKey: true, isComposing: true }))).toBeNull();
    expect(hotkeyFromEvent(event({ key: "Enter", code: "Enter", ctrlKey: true, keyCode: 229 }))).toBeNull();
  });
});
