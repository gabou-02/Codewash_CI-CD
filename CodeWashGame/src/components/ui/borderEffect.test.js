// Freezes the border rule as SkillCard applied it before the extraction, so
// both card types keep drawing exactly what the Cosmetics drawer promises.
import { describe, it, expect } from "vitest";
import { DEFAULT_BORDER_COLOR, getBorderEffect } from "./borderEffect";

const none = { className: "", style: {} };

describe("getBorderEffect", () => {
  it("leaves side cards alone", () => {
    expect(getBorderEffect(false, "fire", "#123456")).toEqual(none);
  });

  it("leaves the card alone when no effect is selected", () => {
    expect(getBorderEffect(true, "", "#123456")).toEqual(none);
    expect(getBorderEffect(true, null, "#123456")).toEqual(none);
  });

  it("draws 'solid' in locked gold, whatever colour was picked", () => {
    expect(getBorderEffect(true, "solid", "#123456")).toEqual({
      className: "",
      style: {
        borderColor: DEFAULT_BORDER_COLOR,
        boxShadow: `0 0 20px ${DEFAULT_BORDER_COLOR}, 0 0 40px ${DEFAULT_BORDER_COLOR}`,
      },
    });
  });

  it("draws 'solid-picker' in the picked colour, gold if none", () => {
    expect(getBorderEffect(true, "solid-picker", "#123456").style).toEqual({
      borderColor: "#123456",
      boxShadow: "0 0 20px #123456, 0 0 40px #123456",
    });
    expect(getBorderEffect(true, "solid-picker", "").style.borderColor).toBe(
      DEFAULT_BORDER_COLOR,
    );
  });

  it("uses the effect's CSS class for animated borders", () => {
    expect(getBorderEffect(true, "fire", "#123456")).toEqual({
      className: "border-effect-fire",
      style: {},
    });
  });

  it.each(["gradient", "sparkle"])(
    "passes the picked colour to '%s' as a CSS variable, gold if none",
    (effect) => {
      expect(getBorderEffect(true, effect, "#123456")).toEqual({
        className: `border-effect-${effect}`,
        style: { "--border-color": "#123456" },
      });
      expect(getBorderEffect(true, effect, null).style).toEqual({
        "--border-color": DEFAULT_BORDER_COLOR,
      });
    },
  );
});
