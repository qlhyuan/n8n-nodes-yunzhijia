import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { runYzjCli } from './cliRunner';
import { buildCommandArgs } from './commandBuilder';
import { propertiesPart1 } from './propertiesPart1';
import { propertiesPart2 } from './propertiesPart2';

interface YunzhijiaCredentials {
	profile?: string;
	endpoint?: string;
	binaryPath?: string;
}

export class Yunzhijia implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Yunzhijia (云之家)',
		name: 'yunzhijia',
		icon: 'file:yunzhijia.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		description:
			'通过官方 @yunzhijia/cli (yzj-cli) 操作云之家：通讯录、IM、文档、多维表格、日历、审批、考勤、汇报、轻云等',
		defaults: {
			name: 'Yunzhijia',
		},
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{
				name: 'yunzhijiaCliApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Contact', value: 'contact' },
					{ name: 'IM', value: 'im' },
					{ name: 'File', value: 'file' },
					{ name: 'Doc', value: 'doc' },
					{ name: 'Sheet', value: 'sheet' },
					{ name: 'Calendar', value: 'calendar' },
					{ name: 'Approval', value: 'approval' },
					{ name: 'Attendance', value: 'attendance' },
					{ name: 'Workreport', value: 'workreport' },
					{ name: 'Lightcloud', value: 'lightcloud' },
				],
				default: 'contact',
			},
			...propertiesPart1,
			...propertiesPart2,
			{
				displayName: 'JQ Filter',
				name: 'jqFilter',
				type: 'string',
				default: '',
				placeholder: '.data.list[].id',
				description:
					'可选，对读命令输出做 jq 过滤（对应 --jq，仅 list/get/search 类支持）。留空返回完整 JSON 信封的 data。',
			},
			{
				displayName: 'Debug',
				name: 'debug',
				type: 'boolean',
				default: false,
				description: '启用 CLI 调试输出（--debug，写入 stderr）',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const credentials = (await this.getCredentials('yunzhijiaCliApi')) as YunzhijiaCredentials;
		const runOptions = {
			profile: credentials.profile || 'default',
			endpoint: credentials.endpoint || '',
			binaryPath: credentials.binaryPath || '',
		};

		for (let i = 0; i < items.length; i++) {
			const resource = this.getNodeParameter('resource', i) as string;
			const operation = this.getNodeParameter('operation', i) as string;
			try {
				const debug = this.getNodeParameter('debug', i, false) as boolean;
				const commandArgs = buildCommandArgs(this, i);

				const result = await runYzjCli(commandArgs, { ...runOptions, debug });

				if (result.code !== 0) {
					throw new NodeOperationError(
						this.getNode(),
						`[${resource}.${operation}] ${result.error?.message || `yzj-cli 执行失败（退出码 ${result.code}）`}` +
							(result.error?.hint ? `\n提示：${result.error.hint}` : '') +
							(result.error?.code ? `\nerrorCode：${result.error.code}` : '') +
							(result.stderr ? `\nstderr：${result.stderr}` : ''),
					);
				}

				const payload =
					result.data !== undefined ? result.data : (result.envelope ?? { success: true });
				returnData.push({ json: payload as IDataObject });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message } });
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
