const NAMED_ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };

/**
 * Decodes the entities in an HTML attribute, for parsers that return values as written. WordPress writes `&` in URLs as
 * `&#038;`, so numeric entities are decoded as well as the named ones a URL can hold.
 */
export function decodeEntities(value: string): string {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|quot|apos|lt|gt));/gi, (entity, decimal, hex, name) => {
    if (name) {
      return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
    }

    const codePoint = decimal ? Number(decimal) : Number.parseInt(hex, 16);

    return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
  });
}
