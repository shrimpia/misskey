/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { Component } from 'vue';
import type { YearReview } from './types.js';
import XTitle from './slides/title.vue';
import XReactions from './slides/reactions.vue';
import XNotes from './slides/notes.vue';
import XMonthly from './slides/monthly.vue';
import XEmojis from './slides/emojis.vue';
import XWords from './slides/words.vue';
import XUsers from './slides/users.vue';
import XStats from './slides/stats.vue';
import XEnd from './slides/end.vue';

export type SlideDef = {
	id: string;
	component: Component;
	/** 1ページの表示時間 (ミリ秒)。内容に合わせて変えるときは関数にする。null なら自動で進まない */
	duration: number | ((review: YearReview) => number) | null;
	/** 複数のページに分けるときのページ数。ページの間は縦に動く */
	pages?: (review: YearReview) => number;
	/** false を返すとスライドごと飛ばす */
	isAvailable?: (review: YearReview) => boolean;
};

/** 表示順に並べたスライドの一覧。順番と長さはここで変える */
export const slideDefs: SlideDef[] = [{
	id: 'title',
	component: XTitle,
	duration: 7000,
}, {
	id: 'reactions',
	component: XReactions,
	duration: 8000,
	isAvailable: review => review.reactions.length >= 3,
}, {
	id: 'notes',
	component: XNotes,
	duration: 4000,
	pages: review => review.notes.length,
	isAvailable: review => review.notes.length > 0,
}, {
	id: 'monthly',
	component: XMonthly,
	duration: 8000,
	isAvailable: review => review.dailyPosts.some(count => count > 0),
}, {
	id: 'emojis',
	component: XEmojis,
	// 数が多いと縦に流すので、そのぶん長くする
	duration: review => 7000 + Math.max(0, review.requestedEmojis.length - 8) * 200,
	isAvailable: review => review.requestedEmojis.length > 0,
}, {
	id: 'words',
	component: XWords,
	duration: 8000,
	isAvailable: review => review.words.length >= 10,
}, {
	id: 'users',
	component: XUsers,
	duration: 7000,
	isAvailable: review => review.users.length > 0,
}, {
	id: 'stats',
	component: XStats,
	duration: 7000,
}, {
	id: 'end',
	component: XEnd,
	duration: null,
}];
