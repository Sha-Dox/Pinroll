// node build.mjs: pinroll.js -> bookmarklet.txt + index.html
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const min = execSync('npx --yes terser@5.39.0 pinroll.js --compress negate_iife=false,expression=false --mangle --format quote_style=1,wrap_iife=true', { encoding: 'utf8' }).trim().replace(/;?$/, ';');
const url = 'javascript:' + min;
if (/[%#\n]/.test(url)) throw new Error('unsafe character in bookmarklet URL');
if (!url.startsWith('javascript:(function(){')) throw new Error('unexpected wrapper: ' + url.slice(0, 40));
writeFileSync('bookmarklet.txt', url + '\n');
const attr = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
writeFileSync('index.html', readFileSync('template.html', 'utf8').replace('{{URL}}', () => attr));
console.log(url.length + ' characters');
