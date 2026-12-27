-- SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
-- SPDX-License-Identifier: AGPL-3.0-only
--
-- 今年活動した人をまとめて、対象者の基準を決めるための人数を出す。extract.py の出力を流し込んだ DB で実行する。
-- 基準は `psql -v min_posts=10 -v min_reactions=50` のように変えられる。

\set ON_ERROR_STOP on
\pset footer off
SET client_min_messages = warning;
SET work_mem = '256MB';
\if :{?min_posts} \else \set min_posts 10 \endif
\if :{?min_reactions} \else \set min_reactions 50 \endif

-- 今年活動したローカルユーザー。凍結・削除済み・引っ越し済みを除く
DROP TABLE IF EXISTS yr.activity;
CREATE TABLE yr.activity AS
WITH days AS (
	SELECT user_id, day FROM yr.note
	UNION
	SELECT user_id, day FROM yr.reaction
),
day_counts AS (
	SELECT user_id, count(*) AS active_days, max(day) AS last_active FROM days GROUP BY user_id
),
note_counts AS (
	SELECT user_id, count(*) FILTER (WHERE NOT is_renote) AS posts, count(*) FILTER (WHERE is_renote) AS renotes
	FROM yr.note GROUP BY user_id
),
reaction_counts AS (
	SELECT user_id, count(*) AS reactions FROM yr.reaction GROUP BY user_id
)
SELECT u.id, u.username, u.registered, u.is_bot, d.active_days, d.last_active,
	coalesce(n.posts, 0) AS posts, coalesce(n.renotes, 0) AS renotes, coalesce(r.reactions, 0) AS reactions
FROM yr."user" u
JOIN day_counts d ON d.user_id = u.id
LEFT JOIN note_counts n ON n.user_id = u.id
LEFT JOIN reaction_counts r ON r.user_id = u.id
WHERE u.is_local AND NOT (u.is_suspended OR u.is_deleted OR u.is_moved);
ANALYZE yr.activity;

\echo '== 今年1日以上活動した人 (凍結・削除済み・引っ越し済みを除く)'
SELECT count(*) AS "人数", count(*) FILTER (WHERE is_bot) AS "うち bot" FROM yr.activity;

\echo '== 活動日数の分布'
SELECT b.label AS "活動日数", count(a.id) AS "人数",
	count(a.id) FILTER (WHERE a.posts >= :min_posts OR a.reactions >= :min_reactions) AS "うち対象",
	percentile_cont(0.5) WITHIN GROUP (ORDER BY a.posts) AS "投稿数の中央値",
	percentile_cont(0.5) WITHIN GROUP (ORDER BY a.reactions) AS "リアクション数の中央値"
FROM (VALUES (1, 1, '1'), (2, 4, '2-4'), (5, 9, '5-9'), (10, 19, '10-19'), (20, 29, '20-29'), (30, 59, '30-59'),
	(60, 119, '60-119'), (120, 239, '120-239'), (240, 366, '240-')) AS b (lo, hi, label)
LEFT JOIN yr.activity a ON a.active_days BETWEEN b.lo AND b.hi
GROUP BY b.lo, b.label ORDER BY b.lo;

\echo '== 基準ごとの対象人数 (行の投稿数以上、または列のリアクション数以上)'
SELECT t.p AS "投稿数",
	count(*) FILTER (WHERE a.posts >= t.p OR a.reactions >= 10) AS "反応10-", count(*) FILTER (WHERE a.posts >= t.p OR a.reactions >= 30) AS "反応30-",
	count(*) FILTER (WHERE a.posts >= t.p OR a.reactions >= 50) AS "反応50-", count(*) FILTER (WHERE a.posts >= t.p OR a.reactions >= 100) AS "反応100-",
	count(*) FILTER (WHERE a.posts >= t.p) AS "投稿だけで判定"
FROM (VALUES (5), (10), (20), (30), (50), (100)) AS t (p) CROSS JOIN yr.activity a
GROUP BY t.p ORDER BY t.p;

\echo '== 今の基準での対象者 (投稿数の下限' :min_posts '、リアクション数の下限' :min_reactions ')'
SELECT count(*) AS "対象者", count(*) FILTER (WHERE is_bot) AS "うち bot",
	count(*) FILTER (WHERE posts < :min_posts) AS "リアクションだけで対象", count(*) FILTER (WHERE reactions < :min_reactions) AS "投稿だけで対象"
FROM yr.activity WHERE posts >= :min_posts OR reactions >= :min_reactions;

\echo '== 今の基準の境界付近にいる人 (下限の半分以上、2倍未満)'
SELECT username, registered AS "登録日", active_days AS "活動日数", last_active AS "最終活動日", posts AS "投稿", renotes AS "リノート", reactions AS "リアクション", is_bot AS "bot",
	CASE WHEN posts >= :min_posts OR reactions >= :min_reactions THEN '対象' ELSE '対象外' END AS "判定"
FROM yr.activity
WHERE posts < :min_posts * 2 AND reactions < :min_reactions * 2 AND (posts * 2 >= :min_posts OR reactions * 2 >= :min_reactions)
ORDER BY "判定", posts DESC, reactions DESC;

\echo '== 対象になる bot'
SELECT username, active_days AS "活動日数", posts AS "投稿", reactions AS "リアクション"
FROM yr.activity WHERE is_bot AND (posts >= :min_posts OR reactions >= :min_reactions) ORDER BY posts DESC;
