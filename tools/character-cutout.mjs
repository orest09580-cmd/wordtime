// Needs @imgly/background-removal-node installed in its own folder (it clashes with sharp). Then run tools/character-cutout-finish.cjs.
// Background removal only (no sharp here): writes <name>-cut.png next to the originals.
import { removeBackground } from '@imgly/background-removal-node';
import fs from 'node:fs';
const MKT = 'E:/Проекты/newwordtime/marketing/characters/';
const NAMES = (process.argv[2] ?? 'me,ash,albert,penny,clerk,rusty,gary').split(',');
for (const name of NAMES) {
  const buf = fs.readFileSync(`${MKT}${name}-original.webp`);
  const blob = await removeBackground(new Blob([buf], { type: 'image/webp' }), { model: process.env.M ?? 'medium', output: { format: 'image/png' } });
  fs.writeFileSync(`${MKT}${name}-cut.png`, Buffer.from(await blob.arrayBuffer()));
  console.log('cut', name);
}
