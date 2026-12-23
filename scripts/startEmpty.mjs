/**
 * Uygulamayı Expo Go'da boş bir test veritabanıyla başlatır (src/data/testMode.ts).
 * Gerçek notlar ayrı dosyada kalır; normal görünüme dönmek için `npm start`.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

console.log('Boş test modu: gerçek notların açılmaz ve değişmez. Dönmek için: npm start\n');

const cli = fileURLToPath(new URL('../node_modules/expo/bin/cli', import.meta.url));
const child = spawn(process.execPath, [cli, 'start', '--go', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_TEST_RUN: String(Date.now()) },
});
child.on('exit', (code) => process.exit(code ?? 0));
