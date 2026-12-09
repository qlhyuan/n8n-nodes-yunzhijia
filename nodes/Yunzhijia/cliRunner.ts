import { spawn, execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

export interface YzjRunOptions {
	/** CLI 凭据/配置隔离空间，对应 --profile */
	profile?: string;
	/** 覆盖 API 端点，对应 --endpoint（仅 HTTPS） */
	endpoint?: string;
	/** 可选的二进制/脚本路径覆盖 */
	binaryPath?: string;
	/** 追加 --debug */
	debug?: boolean;
}

export interface YzjRunResult {
	/** 进程退出码 */
	code: number;
	/** 解析后的成功信封 data 字段（失败时为 undefined） */
	data?: any;
	/** 完整成功信封 */
	envelope?: any;
	/** 解析后的错误对象（失败时） */
	error?: {
		type?: string;
		subtype?: string;
		message?: string;
		hint?: string;
		code?: string | number;
	};
	/** 原始 stdout */
	stdout: string;
	/** 原始 stderr */
	stderr: string;
}

type Entry =
	| { type: 'node'; script: string }
	| { type: 'bin'; cmd: string; shell: boolean };

let cachedEntry: Entry | undefined;

/**
 * 定位 yzj-cli 的可执行入口。
 *
 * 优先级：
 *  1. 显式 binaryPath（.js 结尾走 node 执行，否则作为二进制）
 *  2. `npm root -g` 下的 @yunzhijia/cli/scripts/run.js（跨平台、无需 shell、args 数组安全）
 *  3. 回退到 PATH 中的 yzj-cli（Windows 用 .cmd + shell）
 */
function resolveEntry(binaryPath?: string): Entry {
	if (binaryPath && binaryPath.trim()) {
		const bp = binaryPath.trim();
		if (bp.toLowerCase().endsWith('.js')) {
			return { type: 'node', script: bp };
		}
		const isWin = process.platform === 'win32';
		const needShell = isWin && /\.(cmd|bat)$/i.test(bp);
		return { type: 'bin', cmd: bp, shell: needShell };
	}

	if (cachedEntry) return cachedEntry;

	try {
		const npmRoot = execSync('npm root -g', {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
		}).trim();
		if (npmRoot) {
			const script = path.join(npmRoot, '@yunzhijia', 'cli', 'scripts', 'run.js');
			if (fs.existsSync(script)) {
				cachedEntry = { type: 'node', script };
				return cachedEntry;
			}
		}
	} catch {
		// npm 不可用或未全局安装，走回退
	}

	const isWin = process.platform === 'win32';
	cachedEntry = { type: 'bin', cmd: isWin ? 'yzj-cli.cmd' : 'yzj-cli', shell: isWin };
	return cachedEntry;
}

/**
 * 组装全局参数（--profile / --endpoint / --debug）+ 业务命令参数。
 */
function buildArgs(commandArgs: string[], options: YzjRunOptions): string[] {
	const globalArgs: string[] = [];
	if (options.profile && options.profile !== 'default') {
		globalArgs.push('--profile', options.profile);
	} else if (options.profile === 'default') {
		// 显式传 default 也无害，保持一致
		globalArgs.push('--profile', 'default');
	}
	if (options.endpoint && options.endpoint.trim()) {
		globalArgs.push('--endpoint', options.endpoint.trim());
	}
	if (options.debug) {
		globalArgs.push('--debug');
	}
	return [...globalArgs, ...commandArgs];
}

/**
 * 执行一次 yzj-cli 命令。始终使用参数数组，避免 shell 注入。
 */
export function runYzjCli(
	commandArgs: string[],
	options: YzjRunOptions = {},
): Promise<YzjRunResult> {
	const entry = resolveEntry(options.binaryPath);
	const args = buildArgs(commandArgs, options);

	let cmd: string;
	let finalArgs: string[];
	let useShell: boolean;

	if (entry.type === 'node') {
		cmd = process.execPath;
		finalArgs = [entry.script, ...args];
		useShell = false;
	} else {
		cmd = entry.cmd;
		finalArgs = args;
		useShell = entry.shell;
	}

	return new Promise((resolve) => {
		let stdout = '';
		let stderr = '';

		let child;
		try {
			child = spawn(cmd, finalArgs, {
				shell: useShell,
				windowsHide: true,
			});
		} catch (e: any) {
			resolve({
				code: -1,
				stdout: '',
				stderr: String(e?.message || e),
				error: {
					type: 'spawn',
					message: `无法启动 yzj-cli：${e?.message || e}`,
					hint: '请确认已执行 `npm install -g @yunzhijia/cli`，或在凭据中填写正确的 Binary Path。',
				},
			});
			return;
		}

		child.stdout?.on('data', (d) => (stdout += d.toString()));
		child.stderr?.on('data', (d) => (stderr += d.toString()));

		child.on('error', (err) => {
			resolve({
				code: -1,
				stdout,
				stderr: stderr || String(err.message),
				error: {
					type: 'spawn',
					message: `无法启动 yzj-cli：${err.message}`,
					hint: '请确认已执行 `npm install -g @yunzhijia/cli`，或在凭据中填写正确的 Binary Path。',
				},
			});
		});

		child.on('close', (code) => {
			const result: YzjRunResult = {
				code: code ?? -1,
				stdout: stdout.trim(),
				stderr: stderr.trim(),
			};

			if (result.code === 0) {
				// 成功：stdout 为 JSON 信封；部分空回执命令可能无输出
				if (result.stdout) {
					try {
						const envelope = JSON.parse(result.stdout);
						result.envelope = envelope;
						result.data = envelope && envelope.data;
					} catch {
						// 非 JSON 输出，原样返回
						result.data = result.stdout;
					}
				}
			} else {
				// 失败：stderr 为单行错误 JSON
				result.error = parseError(result.stderr, result.code);
			}

			resolve(result);
		});
	});
}

function parseError(stderr: string, code: number): YzjRunResult['error'] {
	const fallbackHint = hintForCode(code);
	if (stderr) {
		// stderr 可能混有 tracing 日志，尝试抓取最后一个 JSON 行
		const lines = stderr.split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
		const jsonLine = lines[lines.length - 1];
		if (jsonLine) {
			try {
				const parsed = JSON.parse(jsonLine);
				const err = parsed.error || parsed;
				return {
					type: err.type,
					subtype: err.subtype,
					message: err.message || stderr,
					hint: err.hint || fallbackHint,
					code: err.code,
				};
			} catch {
				// 落到下面
			}
		}
		return { type: 'unknown', message: stderr, hint: fallbackHint };
	}
	return { type: 'unknown', message: `yzj-cli 退出码 ${code}`, hint: fallbackHint };
}

function hintForCode(code: number): string | undefined {
	switch (code) {
		case 1:
			return 'API 业务错误，请检查参数与资源是否存在（error.subtype=rate_limit 表示触发流控，稍后重试）。';
		case 2:
			return '参数校验失败，请修正节点参数后重试。';
		case 3:
			return '认证/授权/配置错误，请在运行 n8n 的机器上执行 `yzj-cli --profile <profile> auth login` 重新登录。';
		case 4:
			return '网络错误（连接失败/超时/HTTP 4xx/5xx），检查网络后重试。';
		case 5:
			return 'CLI 内部错误，请上报，不建议重试。';
		case 10:
			return '该操作为高危命令，需要确认。请在节点中开启 “Confirm (--yes)” 后重试。';
		default:
			return undefined;
	}
}
