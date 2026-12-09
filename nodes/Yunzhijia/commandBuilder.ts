import type { IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

/**
 * 根据 resource + operation 组装 yzj-cli 命令参数（不含全局参数）。
 * 抽成独立函数以避免 execute 中 `this` 被标注为 IExecuteFunctions 导致的成员访问冲突。
 */
export function buildCommandArgs(context: IExecuteFunctions, index: number): string[] {
	const resource = context.getNodeParameter('resource', index) as string;
	const operation = context.getNodeParameter('operation', index) as string;

	const p = (name: string): any => context.getNodeParameter(name, index, undefined);
	const str = (name: string): string => {
		const v = p(name);
		return v === undefined || v === null ? '' : String(v);
	};
	const jsonParam = (name: string): string => {
		const v = p(name);
		if (v === undefined || v === null || v === '') return '';
		return typeof v === 'string' ? v : JSON.stringify(v);
	};

	const args: string[] = [];
	const flag = (name: string, value: string) => {
		if (value !== undefined && value !== null && String(value) !== '') args.push(name, String(value));
	};
	const multi = (name: string, value: any) => {
		if (value === undefined || value === null || value === '') return;
		const parts = Array.isArray(value) ? value : String(value).split(',');
		for (const raw of parts) {
			const v = String(raw).trim();
			if (v) args.push(name, v);
		}
	};
	const boolFlag = (name: string, value: any) => {
		if (value) args.push(name);
	};

	switch (resource) {
		// ---------------- Contact ----------------
		case 'contact':
			if (operation === 'searchUser') {
				args.push('contact', 'user', 'search');
				flag('--keyword', str('keyword'));
			} else if (operation === 'getUser') {
				args.push('contact', 'user', 'get');
				multi('--open-id', p('openIds'));
			} else if (operation === 'getDept') {
				args.push('contact', 'dept', 'get');
				flag('--org-id', str('orgId'));
			} else if (operation === 'whoami') {
				args.push('whoami');
			}
			break;

		// ---------------- IM ----------------
		case 'im':
			if (operation === 'sendMessage') {
				const msgType = str('msgType') || 'text';
				args.push('im', 'message', 'send', '--msg-type', msgType);
				flag('--group-id', str('groupId'));
				flag('--to-open-id', str('toOpenId'));
				if (msgType !== 'file') flag('--content', str('content'));
				if (msgType === 'file') flag('--file-id', str('fileId'));
				if (msgType === 'richText') multi('--image', p('imageIds'));
				if (msgType !== 'file') multi('--at-open-id', p('atOpenIds'));
				if (msgType !== 'file') boolFlag('--at-all', p('atAll'));
				if (msgType !== 'file') flag('--reply-msg-id', str('replyMsgId'));
			} else if (operation === 'recallMessage') {
				args.push('im', 'message', 'recall');
				flag('--msg-id', str('msgId'));
				flag('--group-id', str('groupId'));
				flag('--to-open-id', str('toOpenId'));
			} else if (operation === 'listMessages') {
				args.push('im', 'message', 'list');
				flag('--group-id', str('groupId'));
				flag('--type', str('listType') || 'newest');
				flag('--limit', str('limit'));
				flag('--msg-id', str('msgId'));
			} else if (operation === 'searchMessages') {
				args.push('im', 'message', 'search');
				flag('--keyword', str('keyword'));
				flag('--group-id', str('groupId'));
				flag('--sender-open-id', str('senderOpenId'));
				flag('--start', str('start'));
				flag('--end', str('end'));
			} else if (operation === 'recentGroups') {
				args.push('im', 'group', 'recent');
				flag('--limit', str('limit'));
				flag('--page', str('page'));
			} else if (operation === 'searchGroups') {
				args.push('im', 'group', 'search');
				flag('--keyword', str('keyword'));
			} else if (operation === 'listGroupMembers') {
				args.push('im', 'group', 'members', 'list');
				flag('--group-id', str('groupId'));
			}
			break;

		// ---------------- File ----------------
		case 'file':
			if (operation === 'upload') {
				args.push('file', 'upload');
				flag('--file', str('localFilePath'));
			} else if (operation === 'download') {
				args.push('file', 'download');
				flag('--id', str('fileId'));
				flag('--output', str('outputPath'));
				boolFlag('--overwrite', p('overwrite'));
			}
			break;

		// ---------------- Doc ----------------
		case 'doc':
			if (operation === 'workspaceList') {
				args.push('doc', 'workspace', 'list');
				flag('--type', str('workspaceType'));
			} else if (operation === 'list') {
				args.push('doc', 'list');
				flag('--workspace', str('workspace'));
				flag('--parent-id', str('parentId'));
			} else if (operation === 'get') {
				args.push('doc', 'get');
				flag('--id', str('docId'));
			} else if (operation === 'create') {
				args.push('doc', 'create');
				flag('--workspace', str('workspace'));
				flag('--title', str('title'));
			} else if (operation === 'folderCreate') {
				args.push('doc', 'folder', 'create');
				flag('--workspace', str('workspace'));
				flag('--title', str('title'));
			} else if (operation === 'write') {
				args.push('doc', 'write');
				flag('--id', str('docId'));
				flag('--content', str('content'));
				flag('--mode', str('mode') || 'overwrite');
			} else if (operation === 'search') {
				args.push('doc', 'search');
				flag('--keyword', str('keyword'));
				flag('--workspace', str('workspace'));
			} else if (operation === 'blockList') {
				args.push('doc', 'block', 'list');
				flag('--id', str('docId'));
			} else if (operation === 'download') {
				args.push('doc', 'download');
				flag('--id', str('docId'));
				flag('--output', str('outputPath'));
			} else if (operation === 'delete') {
				args.push('doc', 'delete');
				flag('--id', str('docId'));
				boolFlag('--yes', p('confirm'));
			}
			break;

		// ---------------- Sheet ----------------
		case 'sheet':
			if (operation === 'create') {
				args.push('sheet', 'create');
				flag('--workspace', str('workspace'));
				flag('--title', str('title'));
			} else if (operation === 'get') {
				args.push('sheet', 'get');
				flag('--id', str('docId'));
				boolFlag('--lite', p('lite'));
			} else if (operation === 'tableGet') {
				args.push('sheet', 'table', 'get');
				flag('--id', str('docId'));
				flag('--table-id', str('tableId'));
			} else if (operation === 'recordList') {
				args.push('sheet', 'record', 'list');
				flag('--id', str('docId'));
				flag('--table-id', str('tableId'));
				flag('--filter', jsonParam('filter'));
				flag('--text-value', str('textValue'));
			} else if (operation === 'recordCreate') {
				args.push('sheet', 'record', 'create');
				flag('--id', str('docId'));
				flag('--table-id', str('tableId'));
				flag('--records', jsonParam('records'));
			} else if (operation === 'recordUpdate') {
				args.push('sheet', 'record', 'update');
				flag('--id', str('docId'));
				flag('--table-id', str('tableId'));
				flag('--records', jsonParam('records'));
			} else if (operation === 'recordDelete') {
				args.push('sheet', 'record', 'delete');
				flag('--id', str('docId'));
				flag('--table-id', str('tableId'));
				multi('--record-ids', p('recordIds'));
				boolFlag('--yes', p('confirm'));
			}
			break;

		// ---------------- Calendar ----------------
		case 'calendar':
			if (operation === 'eventList') {
				args.push('calendar', 'event', 'list');
				flag('--start', str('start'));
				flag('--end', str('end'));
			} else if (operation === 'eventGet') {
				args.push('calendar', 'event', 'get');
				flag('--id', str('eventId'));
			} else if (operation === 'eventCreate') {
				args.push('calendar', 'event', 'create');
				flag('--title', str('title'));
				flag('--start', str('start'));
				flag('--end', str('end'));
				multi('--open-id', p('openIds'));
				multi('--meet-organizer-open-ids', p('organizerOpenIds'));
			} else if (operation === 'eventUpdate') {
				args.push('calendar', 'event', 'update');
				flag('--id', str('eventId'));
				flag('--title', str('title'));
				flag('--start', str('start'));
				flag('--end', str('end'));
			} else if (operation === 'eventParticipants') {
				args.push('calendar', 'event', 'participants');
				flag('--id', str('eventId'));
			} else if (operation === 'roomFind') {
				args.push('calendar', 'room', 'find');
				flag('--start', str('start'));
				flag('--end', str('end'));
				flag('--open-id', str('openId'));
			} else if (operation === 'eventDelete') {
				args.push('calendar', 'event', 'delete');
				flag('--id', str('eventId'));
				boolFlag('--yes', p('confirm'));
			}
			break;

		// ---------------- Approval ----------------
		case 'approval':
			if (operation === 'flowList') {
				args.push('approval', 'flow', 'list');
				flag('--type', str('approvalType') || 'todo');
				flag('--keyword', str('keyword'));
				flag('--serial-no', str('serialNo'));
			} else if (operation === 'flowGet') {
				args.push('approval', 'flow', 'get');
				flag('--form-def-id', str('formDefId'));
				flag('--form-inst-id', str('formInstId'));
			}
			break;

		// ---------------- Attendance ----------------
		case 'attendance':
			if (operation === 'recordList') {
				args.push('attendance', 'record', 'list');
				flag('--start', str('start'));
				flag('--end', str('end'));
				multi('--open-id', p('openIds'));
			}
			break;

		// ---------------- Workreport ----------------
		case 'workreport':
			if (operation === 'reportList') {
				args.push('workreport', 'report', 'list');
				flag('--type', str('reportType'));
				flag('--open-id', str('openId'));
			} else if (operation === 'reportGet') {
				args.push('workreport', 'report', 'get');
				multi('--id', p('reportIds'));
			} else if (operation === 'templateList') {
				args.push('workreport', 'template', 'list');
			} else if (operation === 'templateGet') {
				args.push('workreport', 'template', 'get');
				flag('--form-code-id', str('formCodeId'));
			} else if (operation === 'reportSubmit') {
				args.push('workreport', 'report', 'submit');
				flag('--form-def-id', str('formDefId'));
				flag('--widget-value', jsonParam('widgetValue'));
			}
			break;

		// ---------------- Lightcloud ----------------
		case 'lightcloud':
			if (operation === 'appList') {
				args.push('lightcloud', 'app', 'list');
				flag('--keyword', str('keyword'));
			} else if (operation === 'formList') {
				args.push('lightcloud', 'form', 'list');
				flag('--lightcloud-app-id', str('lightcloudAppId'));
				flag('--keyword', str('keyword'));
			} else if (operation === 'formSchema') {
				args.push('lightcloud', 'form', 'schema');
				flag('--form-code-id', str('formCodeId'));
			} else if (operation === 'recordList') {
				args.push('lightcloud', 'record', 'list');
				flag('--lightcloud-app-id', str('lightcloudAppId'));
				flag('--form-code-id', str('formCodeId'));
				flag('--keyword', str('keyword'));
				flag('--start', str('start'));
				flag('--end', str('end'));
			}
			break;

		default:
			throw new NodeOperationError(context.getNode(), `不支持的资源：${resource}`);
	}

	// 可选的 --jq 过滤（仅读命令支持）
	const jqFilter = str('jqFilter');
	if (jqFilter) args.push('--jq', jqFilter);

	return args;
}
