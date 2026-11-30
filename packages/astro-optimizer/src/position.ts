import type { Anchor } from '@bunny.net/optimizer-core';

export function toSharpPosition({ x, y }: Anchor): string {
  const horizontal = ['left', '', 'right'][Math.round(x * 2)];
  const vertical = ['top', '', 'bottom'][Math.round(y * 2)];

  return [horizontal, vertical].filter(Boolean).join(' ') || 'center';
}
