/** Like `object-position` percentages: 0 is left or top, 0.5 the centre, 1 right or bottom. */
export interface Anchor {
  x: number;
  y: number;
}

const KEYWORDS: Record<string, { axis?: keyof Anchor; value: number }> = {
  left: { axis: 'x', value: 0 },
  right: { axis: 'x', value: 1 },
  top: { axis: 'y', value: 0 },
  bottom: { axis: 'y', value: 1 },
  center: { value: 0.5 },
  centre: { value: 0.5 },
};

export const CENTER: Anchor = { x: 0.5, y: 0.5 };

export function parsePosition(position = ''): Anchor | undefined {
  const tokens = position
    .toLowerCase()
    .trim()
    // Hyphens join keywords like `top-left`, but a leading one is a negative percentage.
    .split(/\s+|(?<=[a-z])-+(?=[a-z])/)
    .filter(Boolean);

  if (tokens.length === 0 || tokens.length > 2) {
    return undefined;
  }

  const anchor: Partial<Anchor> = {};
  const axislessValues: number[] = [];

  for (const token of tokens) {
    const keyword = KEYWORDS[token];
    // CSS allows `0` without a unit, so `0 0` is the top left.
    const percentage = /^(-?\d+(\.\d+)?%|0)$/.test(token) ? Number.parseFloat(token) / 100 : undefined;

    if (keyword?.axis) {
      anchor[keyword.axis] = keyword.value;
    } else if (keyword || percentage !== undefined) {
      axislessValues.push(keyword?.value ?? (percentage as number));
    } else {
      return undefined;
    }
  }

  for (const value of axislessValues) {
    const axis = anchor.x === undefined ? 'x' : 'y';
    anchor[axis] = clamp(value);
  }

  return { x: anchor.x ?? 0.5, y: anchor.y ?? 0.5 };
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
