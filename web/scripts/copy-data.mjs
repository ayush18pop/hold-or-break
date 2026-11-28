// Copies the real launch paths and the Read table into the app. Sources: design/build.py and backtest/read_table.py.
import { copyFileSync } from 'node:fs';
const root = new URL('../../', import.meta.url);
copyFileSync(new URL('design/launch-paths.json', root), new URL('src/data/launch-paths.json', root.href + 'web/'));
copyFileSync(new URL('backtest/read_table.json', root), new URL('src/data/read-table.json', root.href + 'web/'));
console.log('copied launch-paths.json and read-table.json');
