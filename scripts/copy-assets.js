/* eslint-disable @typescript-eslint/no-var-requires */
// 构建后把非 TS 资源（如节点图标 .svg）复制到 dist，保持目录结构。
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC_DIRS = ['nodes', 'credentials'];
const OUT = path.join(ROOT, 'dist');
const ASSET_EXT = new Set(['.svg', '.png', '.jpg', '.json']);

function walk(dir, cb) {
	if (!fs.existsSync(dir)) return;
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(full, cb);
		else cb(full);
	}
}

let copied = 0;
for (const src of SRC_DIRS) {
	const srcRoot = path.join(ROOT, src);
	walk(srcRoot, (file) => {
		if (!ASSET_EXT.has(path.extname(file).toLowerCase())) return;
		const rel = path.relative(ROOT, file);
		const dest = path.join(OUT, rel);
		fs.mkdirSync(path.dirname(dest), { recursive: true });
		fs.copyFileSync(file, dest);
		copied++;
		console.log('copied asset:', rel);
	});
}
console.log(`done. ${copied} asset(s) copied to dist.`);
