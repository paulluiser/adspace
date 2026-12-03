// Generates the InfoDotNet logo SVGs, favicons and PWA icons into public/.
// Run: npm run icons
import { Resvg } from '@resvg/resvg-js';
import { writeFileSync } from 'node:fs';

const COBALT = '#2B4BFF';
const SUNBEAM = '#FFC93C';
const PAPER = '#F7F6F2';

// The mark on a 160×120 grid: a screen with its top-right corner peeled over.
export const BLUE = 'M24 0H112L160 48V96A24 24 0 0 1 136 120H24A24 24 0 0 1 0 96V24A24 24 0 0 1 24 0Z';
export const FOLD = 'M112 0L160 48H112Z';

const mark = (x = 0, y = 0, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path fill="${COBALT}" d="${BLUE}"/><path fill="${SUNBEAM}" d="${FOLD}"/></g>`;

const svg = (w, h, body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ''}${body}</svg>`;

// Square canvas with the mark centred at a given share of the width.
const square = (size, share, bg, radius = 0) => {
  const s = (size * share) / 160;
  const x = (size - 160 * s) / 2;
  const y = (size - 120 * s) / 2;
  const back = bg ? `<rect width="${size}" height="${size}" rx="${radius}" fill="${bg}"/>` : '';
  return svg(size, size, back + mark(x, y, s));
};

const out = (name, data) => writeFileSync(new URL(`../public/${name}`, import.meta.url), data);
const png = (name, svgText, size) => out(name, new Resvg(svgText, { fitTo: { mode: 'width', value: size } }).render().asPng());

out('logo-mark.svg', svg(160, 120, mark()));
out('favicon.svg', square(160, 1, null));
png('favicon-32.png', square(32, 1, null), 32);
png('apple-touch-icon.png', square(180, 0.7, PAPER), 180);
png('icon-192.png', square(192, 0.72, PAPER, 40), 192);
png('icon-512.png', square(512, 0.72, PAPER, 108), 512);
png('icon-maskable-512.png', square(512, 0.56, PAPER), 512);
png('og-image.png', svg(1200, 630, `<rect width="1200" height="630" fill="${PAPER}"/>` + mark(440, 165, 2)), 1200);

out(
  'manifest.webmanifest',
  JSON.stringify(
    {
      name: 'InfoDotNet',
      short_name: 'InfoDotNet',
      description: 'Run every screen from one place.',
      start_url: '/',
      display: 'standalone',
      background_color: PAPER,
      theme_color: COBALT,
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  ),
);
console.log('icons written');
