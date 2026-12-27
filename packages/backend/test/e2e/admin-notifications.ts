/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'node:assert';
import { beforeAll, describe, test, vi } from 'vitest';
import { api, castAsError, signup } from '../utils.js';
import type * as misskey from 'misskey-js';

describe('admin/notifications/create', () => {
	let admin: misskey.entities.SignupResponse;
	let alice: misskey.entities.SignupResponse;
	let bob: misskey.entities.SignupResponse;

	beforeAll(async () => {
		admin = await signup({ username: 'admin' });
		alice = await signup({ username: 'alice' });
		bob = await signup({ username: 'bob' });
	});

	test('指定したユーザーにだけアプリ通知が届く', async () => {
		const res = await api('admin/notifications/create', {
			userId: alice.id,
			header: '見出し',
			body: '本文',
			icon: 'https://example.com/icon.png',
		}, admin);
		assert.strictEqual(res.status, 204);

		// 通知の作成は応答のあとに行われる
		await vi.waitFor(async () => {
			const received = await api('i/notifications', {}, alice);
			const notification = received.body.find(x => x.type === 'app');
			assert.ok(notification?.type === 'app');
			assert.strictEqual(notification.header, '見出し');
			assert.strictEqual(notification.body, '本文');
			assert.strictEqual(notification.icon, 'https://example.com/icon.png');
		}, { timeout: 3000, interval: 25 });

		const others = await api('i/notifications', {}, bob);
		assert.strictEqual(others.body.some(x => x.type === 'app'), false);
	});

	test('存在しないユーザーには送れない', async () => {
		const res = await api('admin/notifications/create', { userId: 'aaaaaaaaaa', body: '本文' }, admin);
		assert.strictEqual(res.status, 400);
		assert.strictEqual(castAsError(res.body as any).error.code, 'NO_SUCH_USER');
	});

	test('管理者以外は使えない', async () => {
		const res = await api('admin/notifications/create', { userId: bob.id, body: '本文' }, alice);
		assert.strictEqual(res.status, 403);
		assert.strictEqual(castAsError(res.body as any).error.code, 'ROLE_PERMISSION_DENIED');
	});

	test('アクセストークンでは、お知らせを操作する権限があるときだけ使える', async () => {
		const createToken = async (permission: string[]) => {
			const res = await api('miauth/gen-token', { session: null, permission }, admin);
			assert.strictEqual(res.status, 200);
			return { token: res.body.token, bearer: true };
		};

		const allowed = await api('admin/notifications/create', { userId: bob.id, body: '本文' }, await createToken(['write:admin:announcements']));
		assert.strictEqual(allowed.status, 204);

		const denied = await api('admin/notifications/create', { userId: bob.id, body: '本文' }, await createToken(['write:notifications']));
		assert.strictEqual(denied.status, 403);
		assert.strictEqual(castAsError(denied.body as any).error.code, 'PERMISSION_DENIED');
	});
});
