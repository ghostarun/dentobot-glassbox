#!/usr/bin/env node
/**
 * DentoBot Glass-Box v4 — Zero-Server Single-File Portable HTML Builder
 *
 * Emits: dist-portable/DentoBot-GlassBox-v4-Portable.html
 *
 * Guarantees:
 *   1. Compiles the full React + Three.js + 5-Lab app as a single IIFE script (zero ES module file:// CORS blocks).
 *   2. Inlines all CSS and base64-encodes /images/dentobot-hero.jpg & /images/dentobot-math-bg.jpg.
 *   3. Parses the final inlined JS via node:vm to verify 0 syntax corruption before writing HTML.
 *   4. Self-verifies zero external /assets/, /images/, or CDN links remain, and prints size + SHA-256.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'dist-portable');
const tmpDir = path.join(outDir, '.tmp');
const outputHtmlPath = path.join(outDir, 'DentoBot-GlassBox-v4-Portable.html');

function encodeImageAsDataUri(relPublicPath, mimeType = 'image/jpeg') {
  const fullPath = path.join(rootDir, 'public', relPublicPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Required public image missing: ${fullPath}`);
  }
  const b64 = fs.readFileSync(fullPath).toString('base64');
  return `data:${mimeType};base64,${b64}`;
}

function replaceAllLiteral(haystack, needle, replacement) {
  return haystack.split(needle).join(replacement);
}

async function main() {
  console.log('\n[build:portable] Building single-chunk IIFE bundle via Vite...');
  process.env.PORTABLE_SINGLEFILE = '1';

  fs.mkdirSync(outDir, { recursive: true });
  fs.rmSync(tmpDir, { recursive: true, force: true });

  await build({
    root: rootDir,
    configFile: path.join(rootDir, 'vite.config.ts'),
    logLevel: 'info'
  });

  const tmpHtmlPath = path.join(tmpDir, 'index.html');
  const assetsDir = path.join(tmpDir, 'assets');
  if (!fs.existsSync(tmpHtmlPath) || !fs.existsSync(assetsDir)) {
    throw new Error('Vite portable build did not emit expected .tmp/index.html and .tmp/assets/');
  }

  const assetFiles = fs.readdirSync(assetsDir);
  const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));
  const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));

  if (jsFiles.length !== 1) {
    throw new Error(`Expected exactly 1 inlined JS bundle, found ${jsFiles.length}: ${jsFiles.join(', ')}`);
  }

  let html = fs.readFileSync(tmpHtmlPath, 'utf8');
  let jsCode = fs.readFileSync(path.join(assetsDir, jsFiles[0]), 'utf8');
  let cssCode = cssFiles
    .map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8'))
    .join('\n');

  // Encode public backdrop images as inline base64 data URIs
  const heroDataUri = encodeImageAsDataUri('images/dentobot-hero.jpg', 'image/jpeg');
  const mathBgDataUri = encodeImageAsDataUri('images/dentobot-math-bg.jpg', 'image/jpeg');

  const imageReplacements = [
    ['/images/dentobot-hero.jpg', heroDataUri],
    ['./images/dentobot-hero.jpg', heroDataUri],
    ['images/dentobot-hero.jpg', heroDataUri],
    ['/images/dentobot-math-bg.jpg', mathBgDataUri],
    ['./images/dentobot-math-bg.jpg', mathBgDataUri],
    ['images/dentobot-math-bg.jpg', mathBgDataUri]
  ];

  for (const [needle, dataUri] of imageReplacements) {
    jsCode = replaceAllLiteral(jsCode, needle, dataUri);
    cssCode = replaceAllLiteral(cssCode, needle, dataUri);
    html = replaceAllLiteral(html, needle, dataUri);
  }

  // Verify JavaScript bundle parses cleanly with zero syntax corruption
  new vm.Script(jsCode, { filename: 'DentoBot-GlassBox-v4-Portable.inline.js' });

  // Escape closing HTML tags safely without using regex backreference substitution
  const safeCss = cssCode.replace(/<\/style/gi, '<\\/style');
  const safeJs = jsCode.replace(/<\/script/gi, '<\\/script');

  // Strip external stylesheet <link> and <script src="..."> tags
  html = html.replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, '');
  html = html.replace(/<link\b[^>]*rel=["']modulepreload["'][^>]*>/gi, '');
  html = html.replace(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>\s*<\/script>/gi, '');

  // Inject inline <style> before </head> and classic <script> before </body> (after <div id="root"></div>)
  const headCloseIdx = html.lastIndexOf('</head>');
  if (headCloseIdx === -1) {
    throw new Error('Could not locate </head> in generated index.html');
  }
  html =
    html.slice(0, headCloseIdx) +
    `    <style data-dentobot-portable="v4">\n${safeCss}\n    </style>\n  ` +
    html.slice(headCloseIdx);

  const bodyCloseIdx = html.lastIndexOf('</body>');
  if (bodyCloseIdx === -1) {
    throw new Error('Could not locate </body> in generated index.html');
  }
  html =
    html.slice(0, bodyCloseIdx) +
    `    <script data-dentobot-portable="v4">\n${safeJs}\n    </script>\n  ` +
    html.slice(bodyCloseIdx);

  fs.writeFileSync(outputHtmlPath, html, 'utf8');
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // Strict Self-Verification Gate
  const finalHtml = fs.readFileSync(outputHtmlPath, 'utf8');
  const sizeBytes = Buffer.byteLength(finalHtml, 'utf8');
  const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);
  const sha256 = crypto.createHash('sha256').update(finalHtml).digest('hex');

  const rootDivIdx = finalHtml.indexOf('<div id="root"></div>');
  const inlineScriptIdx = finalHtml.indexOf('<script data-dentobot-portable="v4">');

  const checks = [
    ['File size > 500 KB', sizeBytes > 500_000],
    ['#root precedes inline IIFE <script>', rootDivIdx > 0 && inlineScriptIdx > rootDivIdx],
    ['Zero external /assets/ or ./assets/ references', !/(?:src|href)=["'][^"']*assets\//i.test(finalHtml)],
    ['Zero un-inlined /images/ references', !finalHtml.includes('/images/dentobot-')],
    ['Zero external Google Fonts CDN links', !finalHtml.includes('fonts.googleapis.com') && !finalHtml.includes('fonts.gstatic.com')],
    ['Zero <script type="module"> CORS traps', !/<script\b[^>]*type=["']module["']/i.test(finalHtml)],
    ['Embedded base64 JPEG backdrops present', (finalHtml.match(/data:image\/jpeg;base64,/g) || []).length >= 2]
  ];

  for (const [label, ok] of checks) {
    if (!ok) {
      throw new Error(`[build:portable] Self-verification FAILED: ${label}`);
    }
    console.log(`PASS | ${label}`);
  }

  console.log(`\n[build:portable] SUCCESS!`);
  console.log(`  Output : ${outputHtmlPath}`);
  console.log(`  Size   : ${sizeMb} MB (${sizeBytes.toLocaleString('en-US')} bytes)`);
  console.log(`  SHA-256: ${sha256}\n`);
}

main().catch((err) => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.error(err);
  process.exit(1);
});
