/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { YearReview, YearReviewData } from './types.js';
import { ensureSignin } from '@/i.js';
import { misskeyApi } from '@/utility/misskey-api.js';

/** 指定した年の振り返りを取得する。データがなければ null を返す */
export async function loadYearReview(year: number): Promise<YearReview | null> {
	const $i = ensureSignin();

	let data: YearReviewData;
	try {
		data = await misskeyApi('i/year-review', { year }) as unknown as YearReviewData;
	} catch (err) {
		if ((err as { code?: string }).code === 'NO_SUCH_YEAR_REVIEW') return null;
		throw err;
	}

	// 締め切り後に消えたり見えなくなったりした投稿と、消えたりブロックやミュートをしたりしたユーザーは、順位を詰めて除く
	const [notes, users] = await Promise.all([
		Promise.all(data.notes.map(async ({ noteId, ...counts }) => {
			try {
				return { note: await misskeyApi('notes/show', { noteId }), ...counts };
			} catch (err) {
				if ((err as { code?: string }).code === 'NO_SUCH_NOTE') return null;
				throw err;
			}
		})),
		data.users.length > 0 ? misskeyApi('users/show', { userIds: data.users.map(x => x.userId) }) : [],
	]);
	const usersById = new Map(users
		.filter(user => !(user.isBlocking || user.isBlocked || user.isMuted || user.isSuspended))
		.map(user => [user.id, user]));

	return {
		...data,
		me: $i,
		notes: notes.filter(x => x != null),
		users: data.users.map(x => usersById.get(x.userId)).filter(x => x != null),
	};
}
