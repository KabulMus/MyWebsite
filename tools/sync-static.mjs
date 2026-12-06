/**
 * 把 MyStatic 的公共样式、脚本和 SVG 图标源同步到站点目录。
 *
 * 公共样式的唯一真源（../MyStatic）。若兄弟目录可用，构建前会自动同步；
 * 独立 CI 构建可使用仓库中已提交的同步产物。
 * 用法：
 *   node tools/sync-static.mjs          写入
 *   node tools/sync-static.mjs --check  只校验（CI 用），不一致则退出码 1
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STATIC_DIR = process.env.STATIC_DIR ?? resolve(ROOT, '..', 'MyStatic');
const TARGET = join(ROOT, 'vendor', 'site.css');
const SCRIPT_TARGET = join(ROOT, 'js', 'site.js');
const THEME_INIT_TARGET = join(ROOT, 'vendor', 'theme-init.js');
const ICONS_TARGET = join(ROOT, 'vendor', 'site-icons.json');
const check = process.argv.includes('--check');
const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 12);

const dist = join(STATIC_DIR, 'dist');
const manifestPath = join(dist, 'manifest.json');
if (!existsSync(manifestPath) && process.argv.includes('--if-available')) {
	if (process.env.STATIC_DIR) {
		throw new Error(`STATIC_DIR 未包含 dist/manifest.json：${STATIC_DIR}`);
	}
	const targets = [TARGET, SCRIPT_TARGET, THEME_INIT_TARGET, ICONS_TARGET, join(ROOT, 'vendor', 'static-fonts.json')];
	const missingTargets = targets.filter((target) => !existsSync(target));
	if (missingTargets.length > 0) {
		throw new Error(`MyStatic/dist 不存在，且缺少已提交的同步产物：${missingTargets.join(', ')}`);
	}
	console.log('MyStatic/dist 不存在；构建将使用仓库中已提交的公共资源');
	process.exit(0);
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const source = join(dist, manifest.cssPath.replace(/^\/+/, ''));
const css = readFileSync(source);
const scriptSource = join(dist, manifest.jsPath.replace(/^\/+/, ''));
const script = readFileSync(scriptSource);
const themeInitSource = join(dist, manifest.themeInitPath.replace(/^\/+/, ''));
const themeInit = readFileSync(themeInitSource);
const iconsSource = join(dist, manifest.iconsPath.replace(/^\/+/, ''));
const icons = readFileSync(iconsSource);

if (sha(css) !== manifest.cssHash) {
	throw new Error(`manifest 哈希不匹配：${manifest.cssHash} != ${sha(css)}`);
}
if (sha(script) !== manifest.jsHash) {
	throw new Error(`脚本 manifest 哈希不匹配：${manifest.jsHash} != ${sha(script)}`);
}
if (sha(themeInit) !== manifest.themeInitHash) {
	throw new Error(`主题初始化脚本哈希不匹配：${manifest.themeInitHash} != ${sha(themeInit)}`);
}
if (sha(icons) !== manifest.iconsHash) {
	throw new Error(`图标 manifest 哈希不匹配：${manifest.iconsHash} != ${sha(icons)}`);
}

if (check) {
	let current = '';
	let currentScript;
	let currentThemeInit;
	let currentIcons;
	try {
		current = readFileSync(TARGET);
		currentScript = readFileSync(SCRIPT_TARGET);
		currentThemeInit = readFileSync(THEME_INIT_TARGET);
		currentIcons = readFileSync(ICONS_TARGET);
	} catch {
		console.error('缺少公共样式、脚本或图标，先运行 npm run sync:static');
		process.exit(1);
	}
	if (sha(current) !== manifest.cssHash) {
		console.error(`vendor/site.css 已过期（${sha(current)} != ${manifest.cssHash}），运行 npm run sync:static`);
		process.exit(1);
	}
	if (sha(currentScript) !== manifest.jsHash) {
		console.error(`js/site.js 已过期（${sha(currentScript)} != ${manifest.jsHash}），运行 npm run sync:static`);
		process.exit(1);
	}
	if (sha(currentThemeInit) !== manifest.themeInitHash) {
		console.error(`vendor/theme-init.js 已过期（${sha(currentThemeInit)} != ${manifest.themeInitHash}），运行 npm run sync:static`);
		process.exit(1);
	}
	if (sha(currentIcons) !== manifest.iconsHash) {
		console.error(`vendor/site-icons.json 已过期（${sha(currentIcons)} != ${manifest.iconsHash}），运行 npm run sync:static`);
		process.exit(1);
	}
	console.log(`公共样式、脚本、主题初始化代码与图标和 ethan-static v${manifest.version} 一致`);
	process.exit(0);
}

mkdirSync(dirname(TARGET), { recursive: true });
writeFileSync(TARGET, css);
mkdirSync(dirname(SCRIPT_TARGET), { recursive: true });
writeFileSync(SCRIPT_TARGET, script);
mkdirSync(dirname(THEME_INIT_TARGET), { recursive: true });
writeFileSync(THEME_INIT_TARGET, themeInit);
mkdirSync(dirname(ICONS_TARGET), { recursive: true });
writeFileSync(ICONS_TARGET, icons);

// 共享字体的最终 URL（内容寻址），供 <link rel="preload"> 使用
const fontMap = Object.fromEntries(manifest.fonts.map((f) => [f.file, f.url]));
writeFileSync(join(ROOT, 'vendor', 'static-fonts.json'), `${JSON.stringify(fontMap, null, 2)}\n`);

console.log(`synced ethan-static v${manifest.version} -> vendor/site.css, js/site.js, vendor/theme-init.js, vendor/site-icons.json`);
