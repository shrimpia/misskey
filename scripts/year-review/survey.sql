-- SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
-- SPDX-License-Identifier: AGPL-3.0-only
--
-- 対象者の基準を決めるための集計。extract.py の出力を流し込んだ DB で実行する。

\set ON_ERROR_STOP on
\pset footer off
SET client_min_messages = warning;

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
SELECT u.id, u.username, u.registered, d.active_days, d.last_active,
	coalesce(n.posts, 0) AS posts, coalesce(n.renotes, 0) AS renotes, coalesce(r.reactions, 0) AS reactions
FROM yr."user" u
JOIN day_counts d ON d.user_id = u.id
LEFT JOIN note_counts n ON n.user_id = u.id
LEFT JOIN reaction_counts r ON r.user_id = u.id
WHERE NOT (u.is_bot OR u.is_suspended OR u.is_deleted OR u.is_moved);

\echo '== 今年1日以上活動した人 (bot・凍結・削除済み・引っ越し済みを除く)'
SELECT count(*) AS "人数" FROM yr.activity;

\echo '== 活動日数の分布'
SELECT b.label AS "活動日数", count(a.id) AS "人数",
	percentile_cont(0.5) WITHIN GROUP (ORDER BY a.posts) AS "投稿数の中央値",
	percentile_cont(0.5) WITHIN GROUP (ORDER BY a.reactions) AS "リアクション数の中央値"
FROM (VALUES (1, 1, '1'), (2, 4, '2-4'), (5, 9, '5-9'), (10, 19, '10-19'), (20, 29, '20-29'), (30, 59, '30-59'),
	(60, 119, '60-119'), (120, 239, '120-239'), (240, 366, '240-')) AS b (lo, hi, label)
LEFT JOIN yr.activity a ON a.active_days BETWEEN b.lo AND b.hi
GROUP BY b.lo, b.label ORDER BY b.lo;

\echo '== 基準ごとの対象人数 (行: 活動日数の下限、列: 投稿数の下限)'
SELECT t.d AS "活動日数",
	count(a.id) AS "投稿0-", count(a.id) FILTER (WHERE a.posts >= 10) AS "投稿10-",
	count(a.id) FILTER (WHERE a.posts >= 30) AS "投稿30-", count(a.id) FILTER (WHERE a.posts >= 50) AS "投稿50-",
	count(a.id) FILTER (WHERE a.posts >= 100) AS "投稿100-"
FROM (VALUES (5), (10), (20), (30), (50), (100)) AS t (d)
LEFT JOIN yr.activity a ON a.active_days >= t.d
GROUP BY t.d ORDER BY t.d;

\echo '== 案 (30日以上かつ投稿10件以上) の境界付近にいる人'
SELECT username, registered AS "登録日", active_days AS "活動日数", last_active AS "最終活動日", posts AS "投稿", renotes AS "リノート", reactions AS "リアクション",
	CASE WHEN active_days >= 30 AND posts >= 10 THEN '対象' ELSE '対象外' END AS "判定"
FROM yr.activity
WHERE active_days BETWEEN 20 AND 40 OR (active_days >= 30 AND posts < 10)
ORDER BY active_days DESC, posts DESC;
