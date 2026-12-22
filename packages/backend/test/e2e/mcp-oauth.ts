/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'assert';
import { setTimeout } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import * as htmlParser from 'node-html-parser';
import pkceChallenge from 'pkce-challenge';
import { MiAccessToken } from '@/models/_.js';
import { api, initTestDb, origin, port, relativeFetch, role, signup } from '../utils.js';
import type { DataSource } from 'typeorm';
import type * as misskey from 'misskey-js';

const clientOrigin = `http://127.0.0.1:${port + 1}`;
const clientId = `${clientOrigin}/client.json`;
const resource = `${origin}/mcp`;
const resourceMetadataUrl = `${origin}/.well-known/oauth-protected-resource/mcp`;
/** 登録値の `http://localhost/callback` とはポート番号だけが違う */
const redirectUri = 'http://localhost:54321/callback';

type Params = Record<string, string | string[] | undefined>;

describe('MCPのOAuth', () => {
	let db: DataSource;
	let client: FastifyInstance;
	let clientMetadata: Record<string, unknown>;
	let clientHeaders: Record<string, string>;
	let clientBody: string | null;
	let clientStatus: number;
	let metadataRequests: number;
	let root: misskey.entities.SignupResponse;
	let admin: misskey.entities.SignupResponse;
	let alice: misskey.entities.SignupResponse;
	let bob: misskey.entities.SignupResponse;
	let mcpRole: misskey.entities.Role;
	let pkce: { code_challenge: string; code_verifier: string };

	async function setMcpRole(user: { id: string }, assigned: boolean) {
		const res = await api(assigned ? 'admin/roles/assign' : 'admin/roles/unassign', { roleId: mcpRole.id, userId: user.id }, root);
		assert.strictEqual(res.status, 204);
		await setTimeout(500); // キャッシュの更新はRedisのイベント経由で届く
	}

	function toSearchParams(params: Params) {
		return new URLSearchParams(Object.entries(params).flatMap(([key, value]) =>
			[value].flat().filter(v => v !== undefined).map(v => [key, v])));
	}

	function authorize(params: Params = {}) {
		return relativeFetch(`oauth/authorize?${toSearchParams({
			response_type: 'code',
			client_id: clientId,
			redirect_uri: redirectUri,
			scope: 'mcp:profile:read',
			state: 'state',
			code_challenge: pkce.code_challenge,
			code_challenge_method: 'S256',
			resource,
			...params,
		})}`, { redirect: 'manual' });
	}

	async function getMeta(res: Awaited<ReturnType<typeof relativeFetch>>) {
		assert.strictEqual(res.status, 200);
		const doc = htmlParser.parse(await res.text());
		return (name: string) => doc.querySelector(`meta[name="misskey:oauth:${name}"]`)?.attributes.content;
	}

	async function decide(user: misskey.entities.SignupResponse, params: Params = {}) {
		const meta = await getMeta(await authorize(params));
		return await relativeFetch('oauth/decision', {
			method: 'POST',
			body: toSearchParams({ transaction_id: meta('transaction-id'), login_token: user.token }),
			redirect: 'manual',
		});
	}

	async function getCode(user: misskey.entities.SignupResponse, params: Params = {}) {
		const res = await decide(user, params);
		assert.strictEqual(res.status, 302);
		const code = new URL(res.headers.get('location')!).searchParams.get('code');
		assert.ok(code);
		return code;
	}

	function exchange(code: string, params: Params = {}) {
		return relativeFetch('oauth/token', {
			method: 'POST',
			body: toSearchParams({
				grant_type: 'authorization_code',
				client_id: clientId,
				redirect_uri: redirectUri,
				code,
				code_verifier: pkce.code_verifier,
				resource,
				...params,
			}),
		});
	}

	async function getToken(user: misskey.entities.SignupResponse, params: Params = {}): Promise<string> {
		const res = await exchange(await getCode(user, params), { resource: params.resource ?? resource });
		assert.strictEqual(res.status, 200);
		return (await res.json() as any).access_token;
	}

	function getProfile(token: string | null) {
		return relativeFetch('mcp', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Accept': 'application/json, text/event-stream',
				...(token != null ? { Authorization: `Bearer ${token}` } : {}),
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_my_profile', arguments: {} } }),
		});
	}

	async function assertDirectError(res: Awaited<ReturnType<typeof relativeFetch>>, status: number, error: string) {
		assert.strictEqual(res.status, status);
		assert.strictEqual(res.headers.get('location'), null);
		assert.strictEqual((await res.json() as any).error, error);
	}

	function assertRedirectedError(res: Awaited<ReturnType<typeof relativeFetch>>, error: string) {
		assert.strictEqual(res.status, 302);
		const location = new URL(res.headers.get('location')!);
		assert.strictEqual(location.origin + location.pathname, redirectUri);
		assert.strictEqual(location.searchParams.get('error'), error);
		assert.strictEqual(location.searchParams.get('state'), 'state');
		assert.strictEqual(location.searchParams.get('iss'), origin);
		assert.strictEqual(location.searchParams.get('code'), null);
	}

	beforeAll(async () => {
		db = await initTestDb(true);
		root = await signup({ username: 'root' });
		admin = await signup({ username: 'admin1' });
		alice = await signup({ username: 'alice' });
		bob = await signup({ username: 'bob' });

		const adminRole = await role(root, { isAdministrator: true });
		assert.strictEqual((await api('admin/roles/assign', { roleId: adminRole.id, userId: admin.id }, root)).status, 204);
		mcpRole = await role(root, {}, { canUseMcp: { useDefault: false, priority: 0, value: true } });
		await setMcpRole(alice, true);

		client = Fastify();
		client.get('/client.json', (_, reply) => {
			metadataRequests++;
			reply.code(clientStatus).headers(clientHeaders).send(clientBody ?? clientMetadata);
		});
		client.get('/moved.json', (_, reply) => reply.redirect('/client.json'));
		await client.listen({ port: port + 1 });
	}, 1000 * 60 * 2);

	beforeEach(async () => {
		pkce = await pkceChallenge(128);
		clientHeaders = {};
		clientBody = null;
		clientStatus = 200;
		metadataRequests = 0;
		// Claude Codeの登録値に合わせる
		clientMetadata = {
			client_id: clientId,
			client_name: 'MCP client',
			redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
		};
	});

	afterAll(async () => {
		await client.close();
		await db.destroy();
	});

	test('401から認可サーバーをたどり、許可を得て /mcp を呼べる', async () => {
		const unauthorized = await getProfile(null);
		assert.strictEqual(unauthorized.status, 401);
		const challenge = unauthorized.headers.get('www-authenticate') ?? '';
		assert.strictEqual(challenge.match(/resource_metadata="([^"]+)"/)?.[1], resourceMetadataUrl);
		const scope = challenge.match(/scope="([^"]+)"/)?.[1];

		const metadataRes = await relativeFetch(new URL(resourceMetadataUrl).pathname.slice(1));
		assert.strictEqual(metadataRes.status, 200);
		assert.strictEqual(metadataRes.headers.get('access-control-allow-origin'), '*');
		assert.deepStrictEqual(await metadataRes.json(), {
			resource,
			authorization_servers: [origin],
			scopes_supported: ['mcp:profile:read'],
			bearer_methods_supported: ['header'],
		});
		assert.strictEqual(scope, 'mcp:profile:read');

		const serverMetadata = await (await relativeFetch('.well-known/oauth-authorization-server')).json() as any;
		assert.strictEqual(serverMetadata.issuer, origin);
		assert.strictEqual(serverMetadata.client_id_metadata_document_supported, true);
		assert.ok(!serverMetadata.scopes_supported.some((s: string) => s.startsWith('mcp:')));

		const res = await exchange(await getCode(alice, { scope }));
		assert.strictEqual(res.status, 200);
		const { access_token: token, ...rest } = await res.json() as any;
		assert.deepStrictEqual(rest, { token_type: 'Bearer', scope: 'mcp:profile:read' });

		const stored = await db.getRepository(MiAccessToken).findOneByOrFail({ token });
		assert.strictEqual(stored.userId, alice.id);
		assert.strictEqual(stored.appId, null);
		assert.deepStrictEqual(stored.permission, ['mcp:profile:read']);

		const profile = await getProfile(token);
		assert.strictEqual(profile.status, 200);
		assert.ok((await profile.text()).includes('alice'));
		assert.strictEqual((await api('i', {}, { token, bearer: true })).status, 401);
	});

	test('許可画面に、クライアントとリダイレクト先とスコープを渡す', async () => {
		const meta = await getMeta(await authorize({ scope: 'mcp:profile:read mcp:notes:read' }));
		assert.strictEqual(meta('client-name'), 'MCP client');
		assert.strictEqual(meta('client-id'), clientId);
		assert.strictEqual(meta('redirect-uri'), redirectUri);
		assert.strictEqual(meta('scope'), 'mcp:profile:read mcp:notes:read');
	});

	test('スコープ不足の403にもresource_metadataを載せる', async () => {
		const res = await getProfile(await getToken(alice, { scope: 'mcp:notes:read' }));
		assert.strictEqual(res.status, 403);
		const challenge = res.headers.get('www-authenticate') ?? '';
		assert.match(challenge, /error="insufficient_scope"/);
		assert.match(challenge, /scope="mcp:profile:read mcp:notes:read"/);
		assert.ok(challenge.includes(`resource_metadata="${resourceMetadataUrl}"`));
	});

	describe('スコープ', () => {
		test.each([
			'mcp:profile:read read:account',
			'write:notes mcp:profile:read',
			'read:account mcp:unknown',
			'mcp:unknown',
		])('通常のスコープとの混在や、未知のスコープだけの要求を拒否する: %s', async (scope) => {
			assertRedirectedError(await authorize({ scope }), 'invalid_scope');
		});

		test('未知のスコープは取り除いて発行する', async () => {
			const token = await getToken(alice, { scope: 'mcp:profile:read mcp:unknown offline_access' });
			const { permission } = await db.getRepository(MiAccessToken).findOneByOrFail({ token });
			assert.deepStrictEqual(permission, ['mcp:profile:read']);
		});
	});

	describe('resource', () => {
		const invalid: [string, string | string[] | undefined][] = [
			['なし', undefined],
			['空', ''],
			['サーバー全体', origin],
			['末尾のスラッシュ', `${resource}/`],
			['クエリ付き', `${resource}?a=b`],
			['フラグメント付き', `${resource}#a`],
			['別のサーバー', 'https://example.com/mcp'],
			['複数', [resource, 'https://example.com/mcp']],
			['URLでない', 'mcp'],
		];

		test.each(invalid)('認可リクエストで一致しなければ拒否する: %s', async (_, value) => {
			assertRedirectedError(await authorize({ resource: value }), 'invalid_target');
		});

		test.each(invalid)('トークンリクエストで一致しなければ拒否する: %s', async (_, value) => {
			const before = await db.getRepository(MiAccessToken).count();
			await assertDirectError(await exchange(await getCode(alice), { resource: value }), 400, 'invalid_target');
			assert.strictEqual(await db.getRepository(MiAccessToken).count(), before);
		});

		test('ホスト名の大文字は許容する', async () => {
			assert.strictEqual((await authorize({ resource: resource.replace('misskey.local', 'MISSKEY.local') })).status, 200);
		});
	});

	describe('redirect_uri', () => {
		test.each([
			'http://localhost/callback',
			'http://localhost:1/callback',
			'http://localhost:65535/callback',
			'http://127.0.0.1:54321/callback',
		])('ループバックではポート番号の違いを許容する: %s', async (uri) => {
			assert.strictEqual((await authorize({ redirect_uri: uri })).status, 200);
		});

		test.each([
			'https://localhost:54321/callback',
			'http://localhost:54321/callback2',
			'http://localhost:54321/callback/',
			'http://localhost:54321/',
			'http://localhost:54321/a/../callback',
			'http://localhost:54321/callback?a=b',
			'http://localhost:54321/callback#a',
			'http://localhost:99999/callback',
			'http://localhost:/callback',
			'http://localhost:54321@example.com/callback',
			'http://user@localhost:54321/callback',
			'http://localhost.example.com:54321/callback',
			'http://localhost:54321.example.com/callback',
			'http://localhost:54321\\@example.com/callback',
			'http://LOCALHOST:54321/callback',
			'http://127.0.0.2:54321/callback',
			'http://127.1:54321/callback',
			'http://[::1]:54321/callback',
			'http://example.com/callback',
		])('ポート番号以外の違いは許容しない: %s', async (uri) => {
			await assertDirectError(await authorize({ redirect_uri: uri }), 400, 'invalid_request');
		});

		test('IPv6のループバックでもポート番号の違いを許容する', async () => {
			clientMetadata.redirect_uris = ['http://[::1]:3000/callback?a=b'];
			assert.strictEqual((await authorize({ redirect_uri: 'http://[::1]:54321/callback?a=b' })).status, 200);
			await assertDirectError(await authorize({ redirect_uri: 'http://[::1]:54321/callback' }), 400, 'invalid_request');
		});

		test('ループバック以外ではポート番号の違いを許容しない', async () => {
			clientMetadata.redirect_uris = ['https://example.com/callback', 'http://localhost.example.com/callback'];
			assert.strictEqual((await authorize({ redirect_uri: 'https://example.com/callback' })).status, 200);
			await assertDirectError(await authorize({ redirect_uri: 'https://example.com:8443/callback' }), 400, 'invalid_request');
			await assertDirectError(await authorize({ redirect_uri: 'http://localhost.example.com:8080/callback' }), 400, 'invalid_request');
		});

		test('ループバック以外のhttpは、登録されていても拒否する', async () => {
			clientMetadata.redirect_uris = ['http://example.com/callback', 'my-app://callback'];
			await assertDirectError(await authorize({ redirect_uri: 'http://example.com/callback' }), 400, 'invalid_request');
			assert.strictEqual((await authorize({ redirect_uri: 'my-app://callback' })).status, 200);
		});

		test('トークンリクエストでは、認可リクエストとポート番号まで一致する必要がある', async () => {
			const res = await exchange(await getCode(alice), { redirect_uri: 'http://localhost:54322/callback' });
			await assertDirectError(res, 400, 'invalid_grant');
		});
	});

	describe('クライアント情報', () => {
		test('client_uriがあれば、client_idの前方部分か確認する', async () => {
			clientMetadata.client_uri = clientOrigin;
			assert.strictEqual((await authorize()).status, 200);
			for (const uri of ['https://example.com', '', 1, [], [clientOrigin]]) {
				clientMetadata.client_uri = uri;
				await assertDirectError(await authorize(), 400, 'invalid_request');
			}
		});

		test.each(['client_name', 'redirect_uris', 'client_id'])('必須項目がなければ拒否する: %s', async (key) => {
			delete clientMetadata[key];
			clientHeaders = { Link: `<${redirectUri}>; rel="redirect_uri"` };
			await assertDirectError(await authorize(), 400, 'invalid_request');
		});

		test('Content-Typeの大文字と小文字を区別しない', async () => {
			clientHeaders = { 'content-type': 'Application/JSON; charset=utf-8' };
			clientBody = JSON.stringify(clientMetadata);
			assert.strictEqual((await authorize()).status, 200);
		});

		test.each([203, 404])('200以外の応答を拒否する: %s', async (status) => {
			clientStatus = status;
			await assertDirectError(await authorize(), 400, 'invalid_request');
		});

		test('Linkヘッダーのredirect_uriを使わない', async () => {
			clientHeaders = { Link: '<https://example.com/callback>; rel="redirect_uri"' };
			await assertDirectError(await authorize({ redirect_uri: 'https://example.com/callback' }), 400, 'invalid_request');
		});

		test.each(['text/html', 'text/plain'])('JSON以外の文書を拒否する: %s', async (type) => {
			clientHeaders = { 'content-type': type };
			clientBody = `<link rel="redirect_uri" href="${redirectUri}"><div class="h-app"><a href="/client.json" class="p-name">fake</a></div>`;
			await assertDirectError(await authorize(), 400, 'invalid_request');
			// 通常のスコープでは従来どおり許容する
			assert.strictEqual((await authorize({ scope: 'read:account', resource: undefined })).status, 200);
		});

		test('取得時のリダイレクトを拒否する', async () => {
			const movedId = `${clientOrigin}/moved.json`;
			clientMetadata.client_id = movedId;
			await assertDirectError(await authorize({ client_id: movedId }), 400, 'invalid_request');
			assert.strictEqual(metadataRequests, 0);
			// 通常のスコープでは従来どおり許容する
			clientMetadata.client_uri = clientOrigin;
			assert.strictEqual((await authorize({ client_id: movedId, scope: 'read:account', resource: undefined, redirect_uri: 'http://localhost/callback' })).status, 200);
		});
	});

	describe('利用の可否', () => {
		const users = [
			['一般ユーザー', () => bob],
			['管理者', () => admin],
			['root', () => root],
		] as const;

		test.each(users)('canUseMcpがなければ認可コードを発行しない: %s', async (_, getUser) => {
			await assertDirectError(await decide(getUser()), 403, 'access_denied');
		});

		test.each(users)('認可コードの発行後にcanUseMcpを失うと、トークンを発行しない: %s', async (_, getUser) => {
			const user = getUser();
			await setMcpRole(user, true);
			const code = await getCode(user);
			await setMcpRole(user, false);
			await assertDirectError(await exchange(code), 400, 'invalid_grant');
			assert.strictEqual(await db.getRepository(MiAccessToken).countBy({ userId: user.id }), 0);
		});
	});

	describe('認可コード', () => {
		test.each([
			['code_verifier', { code_verifier: 'x'.repeat(128) }, 'invalid_grant'],
			['client_id', { client_id: `${clientOrigin}/other.json` }, 'invalid_grant'],
			['resource', { resource: origin }, 'invalid_target'],
		])('%s が違うと失敗し、正しい値で送り直しても使えない', async (_, params, error) => {
			const code = await getCode(alice);
			await assertDirectError(await exchange(code, params), 400, error);
			await assertDirectError(await exchange(code), 400, 'invalid_grant');
		});

		test('再利用すると、発行済みのトークンも失効する', async () => {
			const code = await getCode(alice);
			const { access_token: token } = await (await exchange(code)).json() as any;
			assert.strictEqual((await getProfile(token)).status, 200);
			await assertDirectError(await exchange(code), 400, 'invalid_grant');
			assert.strictEqual((await getProfile(token)).status, 401);
		});
	});

	describe('通常のスコープ', () => {
		const normalParams = { scope: 'read:account', resource: undefined, redirect_uri: 'http://localhost/callback' };

		beforeEach(() => {
			clientMetadata.client_uri = clientOrigin;
		});

		test('canUseMcpやresourceがなくても、従来どおり発行できる', async () => {
			for (const value of [undefined, 'https://example.com/']) {
				const params = { ...normalParams, resource: value };
				const res = await exchange(await getCode(bob, params), params);
				assert.strictEqual(res.status, 200);
				const { access_token: token } = await res.json() as any;
				assert.strictEqual((await api('i', {}, { token, bearer: true })).status, 200);
				assert.strictEqual((await getProfile(token)).status, 401);
			}
		});

		test('従来どおり、ループバックのポート番号の違いとclient_uriの省略を許容しない', async () => {
			assert.strictEqual((await authorize(normalParams)).status, 200);
			await assertDirectError(await authorize({ ...normalParams, redirect_uri: redirectUri }), 400, 'invalid_request');
			delete clientMetadata.client_uri;
			await assertDirectError(await authorize(normalParams), 400, 'invalid_request');
		});

		test('MCPサーバー向けには発行しない', async () => {
			const res = await authorize({ ...normalParams, resource });
			assert.strictEqual(res.status, 302);
			assert.strictEqual(new URL(res.headers.get('location')!).searchParams.get('error'), 'invalid_target');
			const code = await getCode(alice, normalParams);
			await assertDirectError(await exchange(code, { redirect_uri: normalParams.redirect_uri }), 400, 'invalid_target');
		});
	});
});
