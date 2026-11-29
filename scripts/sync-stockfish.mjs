import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const stockfishPkgPath = path.join(projectRoot, 'node_modules', 'stockfish', 'package.json');
const stockfishBinDir = path.join(projectRoot, 'node_modules', 'stockfish', 'bin');
const publicEngineDir = path.join(projectRoot, 'public', 'engine');
const generatedAssetsFile = path.join(projectRoot, 'src', 'engine', 'engineAssets.ts');

if (!fs.existsSync(stockfishBinDir)) {
  console.error('[sync-stockfish] Diretório node_modules/stockfish/bin não encontrado. Execute npm install primeiro.');
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(stockfishPkgPath, 'utf8'));
const binFiles = fs.readdirSync(stockfishBinDir);

const jsFile = binFiles.find((file) => /^stockfish-.*-lite-single\.js$/i.test(file));
if (!jsFile) {
  console.error('[sync-stockfish] Build lite-single (.js) não encontrada em node_modules/stockfish/bin.');
  process.exit(1);
}

const wasmFile = jsFile.replace(/\.js$/i, '.wasm');
if (!binFiles.includes(wasmFile)) {
  console.error(`[sync-stockfish] Par WASM correspondente (${wasmFile}) não encontrado em node_modules/stockfish/bin.`);
  process.exit(1);
}

fs.mkdirSync(publicEngineDir, { recursive: true });

// Remove versões antigas caso o pacote stockfish seja atualizado no futuro
for (const existing of fs.readdirSync(publicEngineDir)) {
  if (/^stockfish-.*\.(js|wasm)$/i.test(existing) && existing !== jsFile && existing !== wasmFile) {
    fs.unlinkSync(path.join(publicEngineDir, existing));
  }
}

for (const file of [jsFile, wasmFile]) {
  const srcPath = path.join(stockfishBinDir, file);
  const dstPath = path.join(publicEngineDir, file);

  const shouldCopy =
    !fs.existsSync(dstPath) ||
    fs.statSync(srcPath).size !== fs.statSync(dstPath).size;

  if (shouldCopy) {
    fs.copyFileSync(srcPath, dstPath);
  }
}

fs.mkdirSync(path.dirname(generatedAssetsFile), { recursive: true });

const assetsContent = `// Arquivo gerado automaticamente por scripts/sync-stockfish.mjs
// Mantém o par exato (.js + .wasm) para resolução automática de caminho no Web Worker.

const baseUrl = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : \`\${import.meta.env.BASE_URL}/\`;

export const STOCKFISH_PACKAGE_VERSION = '${pkg.version}';
export const STOCKFISH_VARIANT = 'lite-single';
export const STOCKFISH_SCRIPT_FILE = '${jsFile}';
export const STOCKFISH_WASM_FILE = '${wasmFile}';

export const STOCKFISH_WORKER_URL = \`\${baseUrl}engine/\${STOCKFISH_SCRIPT_FILE}\`;
export const STOCKFISH_WASM_URL = \`\${baseUrl}engine/\${STOCKFISH_WASM_FILE}\`;
`;

const previousContent = fs.existsSync(generatedAssetsFile)
  ? fs.readFileSync(generatedAssetsFile, 'utf8')
  : null;

if (previousContent !== assetsContent) {
  fs.writeFileSync(generatedAssetsFile, assetsContent, 'utf8');
}

const wasmSizeMb = (fs.statSync(path.join(publicEngineDir, wasmFile)).size / (1024 * 1024)).toFixed(2);
console.log(`[sync-stockfish] OK: ${jsFile} + ${wasmFile} (${wasmSizeMb} MB) sincronizados em public/engine/`);
