/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type * as Misskey from 'misskey-js';

/** レジストリに保存する振り返りデータ。投稿とユーザーは表示時に取得するため ID だけを持つ */
export type YearReviewData = {
	version: 1;
	year: number;
	/** 多い順。reaction はリアクション文字列 (`:name@.:` または Unicode 絵文字) */
	reactions: { reaction: string; count: number }[];
	/** 順位の高い順 */
	notes: { noteId: string; reactionCount: number; renoteCount: number }[];
	/** 1月1日から順に並べた、日ごとの投稿数 */
	dailyPosts: number[];
	/** 申請して採用された絵文字の名前 */
	requestedEmojis: string[];
	/** 多い順。count はその言葉を使った投稿の数で、2 以上 */
	words: { text: string; count: number }[];
	/** 順位の高い順 */
	users: { userId: string }[];
	stats: {
		posts: number;
		reactionsSent: number;
		reactionsReceived: number;
		characters: number;
		fileBytes: number;
	};
};

/** 投稿とユーザーを取得し終えた、スライドに渡すデータ */
export type YearReview = Omit<YearReviewData, 'notes' | 'users'> & {
	me: Misskey.entities.UserLite;
	notes: { note: Misskey.entities.Note; reactionCount: number; renoteCount: number }[];
	users: Misskey.entities.UserLite[];
};

/** すべてのスライドが受け取る props */
export type SlideProps = {
	review: YearReview;
	/** 複数のページに分けたスライドで、何ページ目か (0 始まり) */
	page: number;
	/** スライドが始まってからの経過時間 (ミリ秒)。一時停止中は進まない */
	elapsed: number;
	/** スライドの長さ (ミリ秒)。自動で進まないスライドでは null */
	duration: number | null;
};
