import type { ICredentialType, INodeProperties } from 'n8n-workflow';

/**
 * 云之家 CLI 凭据。
 *
 * 认证本身由官方 CLI 完成（浏览器授权 / 设备码），密钥存储在操作系统密钥链中，
 * 配置位于 `~/.yzj-cli/config.json`。因此这里不直接收集 appSecret / accessToken，
 * 只引用 CLI 的 profile（多凭据隔离空间）、可选端点覆盖，以及可选的二进制路径。
 *
 * 使用前需在运行 n8n 的机器上执行：
 *   npm install -g @yunzhijia/cli
 *   yzj-cli --profile <profile> auth login      # 或 auth login --device
 *   yzj-cli --profile <profile> whoami          # 验证登录态
 */
export class YunzhijiaCli implements ICredentialType {
	name = 'yunzhijiaCliApi';

	displayName = 'Yunzhijia CLI Account';

	documentationUrl = 'https://www.npmjs.com/package/@yunzhijia/cli';

	properties: INodeProperties[] = [
		{
			displayName: 'Profile',
			name: 'profile',
			type: 'string',
			default: 'default',
			description:
				'CLI 凭据/配置隔离空间（对应 `yzj-cli --profile <name>`）。请先用该 profile 完成 `auth login`。',
		},
		{
			displayName: 'Endpoint',
			name: 'endpoint',
			type: 'string',
			default: '',
			placeholder: 'https://www.yunzhijia.com',
			description: '可选，覆盖 API 端点（对应 `--endpoint`，仅 HTTPS）。留空则使用 CLI 默认端点。',
		},
		{
			displayName: 'Binary Path',
			name: 'binaryPath',
			type: 'string',
			default: '',
			placeholder: 'yzj-cli',
			description:
				'可选。留空时自动通过 `npm root -g` 定位 @yunzhijia/cli，或回退到 PATH 中的 yzj-cli。' +
				'Windows 上若自动定位失败，可填 `yzj-cli.cmd` 或其绝对路径。',
		},
	];
}
