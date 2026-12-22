/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { Config } from '@/config.js';
import { mcpTools } from './tools.js';

/** 利用できるツールが必要とするスコープ。まだツールのないスコープは、許可を求めさせないよう含めない */
export const mcpToolScopes = [...new Set(mcpTools.map(tool => tool.scope))];

/** MCPサーバーを表すリソース識別子 (RFC 8707) */
export function getMcpResourceUrl(config: Pick<Config, 'url'>): string {
	return `${config.url}/mcp`;
}

/** Protected Resource MetadataのURL。リソース識別子のパスを末尾に付ける (RFC 9728 3.1) */
export function getMcpResourceMetadataUrl(config: Pick<Config, 'url'>): string {
	return `${config.url}/.well-known/oauth-protected-resource/mcp`;
}

/** Protected Resource Metadata (RFC 9728) */
export function generateMcpResourceMetadata(config: Pick<Config, 'url'>) {
	return {
		resource: getMcpResourceUrl(config),
		authorization_servers: [config.url],
		scopes_supported: mcpToolScopes,
		bearer_methods_supported: ['header'],
	};
}
