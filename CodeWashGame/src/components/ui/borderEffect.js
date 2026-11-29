/**
 * The cosmetic border of the centred carousel card, chosen in the Cosmetics
 * drawer. Extracted from SkillCard so every card (skills and trivia) draws the
 * same border from the same rule, instead of each copying it.
 *
 * Returns { className, style }:
 * - "solid" is a locked gold glow; "solid-picker" uses the picked colour;
 * - any other effect is a CSS class `border-effect-<name>` (GlobalStyles.jsx),
 *   and "gradient" / "sparkle" also read the picked colour as --border-color;
 * - side cards, or no effect selected, get nothing: the card keeps its own
 *   border.
 */
export const DEFAULT_BORDER_COLOR = "#FFD700";

const NONE = { className: "", style: {} };

export const getBorderEffect = (isCenter, selectedBorder, borderColor) => {
  if (!isCenter || !selectedBorder) return NONE;

  if (selectedBorder === "solid" || selectedBorder === "solid-picker") {
    const color =
      selectedBorder === "solid"
        ? DEFAULT_BORDER_COLOR
        : borderColor || DEFAULT_BORDER_COLOR;
    return {
      className: "",
      style: {
        borderColor: color,
        boxShadow: `0 0 20px ${color}, 0 0 40px ${color}`,
      },
    };
  }

  const usesColor =
    selectedBorder === "gradient" || selectedBorder === "sparkle";
  return {
    className: `border-effect-${selectedBorder}`,
    style: usesColor
      ? { "--border-color": borderColor || DEFAULT_BORDER_COLOR }
      : {},
  };
};
