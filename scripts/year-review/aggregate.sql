-- SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
-- SPDX-License-Identifier: AGPL-3.0-only
--
-- 対象者ごとに、振り返りの各項目を集計する。survey.sql を実行した DB で使う。
-- 対象者は、投稿数かリアクション数のどちらかが下限以上の人。下限は `psql -v min_posts=10 -v min_reactions=50` のように変えられる。

\set ON_ERROR_STOP on
\pset footer off
SET client_min_messages = warning;
SET work_mem = '256MB';
\if :{?min_posts} \else \set min_posts 10 \endif
\if :{?min_reactions} \else \set min_reactions 50 \endif

DROP TABLE IF EXISTS yr.target, yr.section, yr.popularity, yr.contact;

CREATE TABLE yr.target AS
SELECT id AS user_id, username, posts FROM yr.activity WHERE posts >= :min_posts OR reactions >= :min_reactions;
ALTER TABLE yr.target ADD PRIMARY KEY (user_id);

-- YearReviewData (packages/frontend/src/pages/year-review/types.ts) の項目を、1つずつ行にして持つ
CREATE TABLE yr.section (user_id text, name text, value jsonb, PRIMARY KEY (user_id, name));

-- 使ったリアクションの上位10。すでに削除されたカスタム絵文字は表示できないので除く
INSERT INTO yr.section
WITH used AS (
	SELECT r.user_id, substring(r.reaction FROM '^:([^:@]+)(?:@\.)?:$') AS emoji_name, r.reaction, count(*) AS count
	FROM yr.reaction r JOIN yr.target USING (user_id)
	GROUP BY r.user_id, r.reaction
),
merged AS (
	SELECT user_id, coalesce(':' || emoji_name || '@.:', reaction) AS reaction, sum(count)::int AS count
	FROM used
	WHERE CASE WHEN emoji_name IS NULL THEN reaction NOT LIKE ':%' ELSE emoji_name IN (SELECT name FROM yr.emoji) END
	GROUP BY 1, 2
),
ranked AS (
	SELECT *, row_number() OVER (PARTITION BY user_id ORDER BY count DESC, reaction) AS rank FROM merged
)
SELECT user_id, 'reactions', jsonb_agg(jsonb_build_object('reaction', reaction, 'count', count) ORDER BY rank)
FROM ranked WHERE rank <= 10 GROUP BY user_id;

-- 対象者の投稿についた、本人以外からのリアクションとリノート
CREATE TABLE yr.popularity AS
WITH notes AS (
	SELECT n.id, n.user_id FROM yr.note n JOIN yr.target USING (user_id)
	WHERE NOT n.is_renote AND n.visibility IN ('public', 'home')
),
reactions AS (
	SELECT n.id, count(*) AS count FROM notes n JOIN yr.reaction r ON r.note_id = n.id AND r.user_id <> n.user_id GROUP BY n.id
),
renotes AS (
	SELECT n.id, count(*) AS count
	FROM notes n
	JOIN yr.interaction i ON i.target_note_id = n.id AND i.kind IN ('renote', 'quote')
	JOIN yr."user" u ON u.id = i.actor_id AND NOT u.is_bot
	GROUP BY n.id
)
SELECT n.user_id, n.id AS note_id, coalesce(r.count, 0) AS reactions, coalesce(rn.count, 0) AS renotes
FROM notes n LEFT JOIN reactions r USING (id) LEFT JOIN renotes rn USING (id)
WHERE r.count IS NOT NULL OR rn.count IS NOT NULL;

INSERT INTO yr.section
WITH ranked AS (
	SELECT *, row_number() OVER (PARTITION BY user_id ORDER BY reactions + renotes * 2 DESC, reactions DESC, note_id) AS rank FROM yr.popularity
)
SELECT user_id, 'notes', jsonb_agg(jsonb_build_object('noteId', note_id, 'reactionCount', reactions, 'renoteCount', renotes) ORDER BY rank)
FROM ranked WHERE rank <= 5 GROUP BY user_id;

INSERT INTO yr.section
WITH days AS (
	SELECT day::date FROM yr.period, generate_series(date_trunc('year', since), date_trunc('year', since) + interval '1 year -1 day', interval '1 day') AS day
),
counts AS (
	SELECT user_id, day, count(*) AS count FROM yr.note WHERE NOT is_renote GROUP BY user_id, day
)
SELECT t.user_id, 'dailyPosts', jsonb_agg(coalesce(c.count, 0) ORDER BY d.day)
FROM yr.target t CROSS JOIN days d LEFT JOIN counts c ON c.user_id = t.user_id AND c.day = d.day
GROUP BY t.user_id;

-- よく接したユーザー。リプライ5・引用4・リノート3・リアクション1 の重みを、送った側と受けた側で別々に足し、その調和平均を点数にする。
-- 両方が大きく、釣り合っているほど高くなる。一方通行の相手は0点になり、釣り合いのある相手が足りないときだけ、送った量の多い順に入る
CREATE TABLE yr.contact AS
WITH actions AS (
	SELECT actor_id, target_id, sum(CASE kind WHEN 'reply' THEN 5 WHEN 'quote' THEN 4 ELSE 3 END) AS points
	FROM yr.interaction GROUP BY 1, 2
	UNION ALL
	SELECT r.user_id, a.user_id, count(*)
	FROM yr.reaction r JOIN yr.note_author a USING (note_id)
	WHERE r.user_id <> a.user_id GROUP BY 1, 2
),
pairs AS (
	SELECT actor_id AS user_id, target_id AS other_id, points AS sent, 0 AS received FROM actions
	UNION ALL
	SELECT target_id, actor_id, 0, points FROM actions
),
summed AS (
	SELECT user_id, other_id, sum(sent) AS sent, sum(received) AS received
	FROM pairs JOIN yr.target USING (user_id) GROUP BY 1, 2
)
SELECT s.user_id, s.other_id, s.sent, s.received,
	2.0 * s.sent * s.received / (s.sent + s.received) * CASE WHEN f1.follower_id IS NOT NULL AND f2.follower_id IS NOT NULL THEN 1.2 ELSE 1 END AS score
FROM summed s
JOIN yr."user" u ON u.id = s.other_id AND NOT (u.is_bot OR u.is_suspended OR u.is_deleted)
LEFT JOIN yr.follow f1 ON f1.follower_id = s.user_id AND f1.followee_id = s.other_id
LEFT JOIN yr.follow f2 ON f2.follower_id = s.other_id AND f2.followee_id = s.user_id
-- 相手から一方的に反応されているだけなら、接したとは言えない
WHERE s.sent > 0
	AND NOT EXISTS (SELECT 1 FROM yr.block b WHERE (b.blocker_id, b.blockee_id) IN ((s.user_id, s.other_id), (s.other_id, s.user_id)))
	AND NOT EXISTS (SELECT 1 FROM yr.mute m WHERE m.muter_id = s.user_id AND m.mutee_id = s.other_id);

INSERT INTO yr.section
WITH ranked AS (
	SELECT *, row_number() OVER (PARTITION BY user_id ORDER BY score DESC, sent DESC, other_id) AS rank FROM yr.contact
)
SELECT user_id, 'users', jsonb_agg(jsonb_build_object('userId', other_id) ORDER BY rank)
FROM ranked WHERE rank <= 5 GROUP BY user_id;

INSERT INTO yr.section
WITH characters AS (
	SELECT user_id, sum(characters) AS characters FROM yr.note GROUP BY user_id
),
sent AS (
	SELECT user_id, count(*) AS count FROM yr.reaction GROUP BY user_id
),
received AS (
	SELECT a.user_id, count(*) AS count
	FROM yr.reaction r JOIN yr.note_author a USING (note_id) JOIN yr.target t ON t.user_id = a.user_id
	WHERE r.user_id <> a.user_id GROUP BY a.user_id
),
files AS (
	SELECT user_id, sum(size) AS bytes FROM (
		SELECT DISTINCT n.user_id, f.id, f.size FROM yr.note n CROSS JOIN unnest(n.file_ids) AS file_id JOIN yr.file f ON f.id = file_id
	) AS attached GROUP BY user_id
)
SELECT t.user_id, 'stats', jsonb_build_object(
	'posts', t.posts, 'reactionsSent', coalesce(s.count, 0), 'reactionsReceived', coalesce(r.count, 0),
	'characters', coalesce(c.characters, 0), 'fileBytes', coalesce(f.bytes, 0))
FROM yr.target t LEFT JOIN characters c USING (user_id) LEFT JOIN sent s USING (user_id) LEFT JOIN received r USING (user_id) LEFT JOIN files f USING (user_id);

\echo '== 対象者と、項目ごとのデータがある人数'
SELECT (SELECT count(*) FROM yr.target) AS "対象者", name AS "項目", count(*) AS "人数" FROM yr.section GROUP BY name ORDER BY name;
