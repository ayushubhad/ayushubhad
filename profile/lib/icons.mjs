import * as simpleIcons from 'simple-icons';

const iconBySlug = new Map();
for (const entry of Object.values(simpleIcons)) {
  if (entry && typeof entry === 'object' && entry.slug && entry.path) {
    iconBySlug.set(entry.slug, entry);
  }
}

// Clean 24x24 line/geometric fallback icons for slugs not bundled in simple-icons
const FALLBACK_ICONS = {
  java: {
    type: 'stroke',
    paths: [
      'M8 14h8v2a4 4 0 0 1-8 0v-2Z',
      'M16 14.5h1.5a1.5 1.5 0 0 1 0 3H16',
      'M6 20h12',
      'M10 10c0-1.5 2-2 2-3.5',
      'M14 10c0-1.5 2-2 2-3.5',
    ],
  },
  amazonwebservices: {
    type: 'stroke',
    paths: [
      'M7 14.5a4 4 0 0 1 .4-7.98A5 5 0 0 1 17 8a3.5 3.5 0 0 1 .5 6.96',
      'M5 17.5c4.5 2.5 9.5 2.5 14 0',
      'M17.5 16l2 1.2-1 2.1',
    ],
  },
  linkedin: {
    type: 'stroke',
    paths: [
      'M4 4h16v16H4z',
      'M8 11v5',
      'M8 8v.5',
      'M12 16v-5',
      'M12 13a2.5 2.5 0 0 1 5 0v3',
    ],
  },
  githubactions: {
    type: 'stroke',
    paths: [
      'M6 6h4v4H6z',
      'M14 6h4v4h-4z',
      'M10 14h4v4h-4z',
      'M10 8h4',
      'M8 10v6h2',
      'M16 10v6h-2',
    ],
  },
};

/**
 * Renders an icon centered at (x, y) with given size and color.
 */
export function renderIcon(slug, { x, y, size, color }) {
  const si = iconBySlug.get(slug);
  if (si) {
    const scale = size / 24;
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${si.path}" fill="${color}"/></g>`;
  }

  const fb = FALLBACK_ICONS[slug] ?? FALLBACK_ICONS.githubactions;
  const scale = size / 24;
  const strokes = fb.paths
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`
    )
    .join('');
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${strokes}</g>`;
}
