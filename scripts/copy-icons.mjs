// Copies only the Shoelace icons that the app references into public/.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';

const sources = ['index.html', 'src/ui/main.ts', 'src/ui/editor.ts'];
const names = new Set(
    sources.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/<sl-icon name="([a-z0-9-]+)"/g)].map(m => m[1])),
);
const from = 'node_modules/@shoelace-style/shoelace/dist/assets/icons';
mkdirSync('public/shoelace/assets/icons', { recursive: true });
for (const name of names) {
    copyFileSync(`${from}/${name}.svg`, `public/shoelace/assets/icons/${name}.svg`);
}
