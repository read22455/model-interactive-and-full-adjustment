function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ]
}

export function tint(hex: string, ratio: number): string {
  const [r, g, b] = parseHex(hex)
  const mix = (channel: number) => Math.round(channel * ratio + 255 * (1 - ratio))
  return `rgb(${mix(r)} ${mix(g)} ${mix(b)})`
}
