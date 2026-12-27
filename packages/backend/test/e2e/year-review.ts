/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'node:assert';
import { beforeAll, describe, test } from 'vitest';
import { api, castAsError, signup } from '../utils.js';
import type * as misskey from 'misskey-js';

describe('i/year-review', () => {
	let alice: misskey.entities.SignupResponse;
	let bob: misskey.entities.SignupResponse;

	beforeAll(async () => {
		alice = await signup({ username: 'alice' });
		bob = await signup({ username: 'bob' });
		await api('i/registry/set', { scope: ['client', 'yearReview'], key: '2026', value: { year: 2026 } }, alice);
	});

	test('自分の振り返りを取得できる', async () => {
		const res = await api('i/year-review', { year: 2026 }, alice);
		assert.strictEqual(res.status, 200);
		assert.deepStrictEqual(res.body, { year: 2026 });
	});

	test('アクセストークンでも取得できる', async () => {
		const { body: { token } } = await api('miauth/gen-token', { session: null, permission: ['read:account'] }, alice);
		const res = await api('i/year-review', { year: 2026 }, { token, bearer: true });
		assert.strictEqual(res.status, 200);
		assert.deepStrictEqual(res.body, { year: 2026 });
	});

	test('データがなければエラーになる', async () => {
		for (const [year, user] of [[2025, alice], [2026, bob]] as const) {
			const res = await api('i/year-review', { year }, user);
			assert.strictEqual(res.status, 400);
			assert.strictEqual(castAsError(res.body as any).error.code, 'NO_SUCH_YEAR_REVIEW');
		}
	});
});
