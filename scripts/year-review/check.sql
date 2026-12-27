-- SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
-- SPDX-License-Identifier: AGPL-3.0-only
--
-- 集計が終わったあとに、全体としておかしなところがないかを見る。投稿の本文は表示しない。

\set ON_ERROR_STOP on
\pset footer off

\echo '== 項目ごとの、データがある人数と件数 (データがない人と、表示の下限に届かない人は、そのスライドが飛ばされる)'
SELECT s.name AS "項目", count(*) AS "人数", (SELECT count(*) FROM yr.target) - count(*) AS "データがない人数", min(jsonb_array_length(s.value)) AS "最少件数", max(jsonb_array_length(s.value)) AS "最多件数",
	count(*) FILTER (WHERE jsonb_array_length(s.value) < CASE s.name WHEN 'words' THEN 5 WHEN 'reactions' THEN 3 ELSE 1 END) AS "下限に届かない人数"
FROM yr.section s WHERE s.name <> 'stats' GROUP BY s.name ORDER BY s.name;

\echo '== 数字の範囲'
SELECT k.key AS "項目", min(k.value::text::bigint) AS "最小", percentile_disc(0.5) WITHIN GROUP (ORDER BY k.value::text::bigint) AS "中央値", max(k.value::text::bigint) AS "最大"
FROM yr.section s CROSS JOIN jsonb_each(s.value) AS k WHERE s.name = 'stats' GROUP BY k.key ORDER BY k.key;

\echo '== 日ごとの投稿数の合計が、投稿数と食い違う人数 (0 が正しい)'
SELECT count(*) AS "人数" FROM (
	SELECT t.user_id FROM yr.target t JOIN yr.section s ON s.user_id = t.user_id AND s.name = 'dailyPosts' CROSS JOIN jsonb_array_elements(s.value) AS day
	GROUP BY t.user_id, t.posts HAVING sum(day::text::int) <> t.posts
) AS broken;

\echo '== 多くの人のワードクラウドに出てくる言葉 (意味のない言葉が並ぶなら words.py の STOP_WORDS に足す)'
SELECT word->>'text' AS "言葉", count(*) AS "人数" FROM yr.section CROSS JOIN jsonb_array_elements(value) AS word
WHERE name = 'words' GROUP BY 1 HAVING count(*) > 1 ORDER BY 2 DESC, 1 LIMIT 40;

\echo '== 多くの人の「よく接したユーザー」に出てくるアカウント (bot の印がない bot が混ざっていないか)'
SELECT u.username AS "ユーザー名", u.is_local AS "ローカル", count(*) AS "人数"
FROM yr.section s CROSS JOIN jsonb_array_elements(s.value) AS other JOIN yr."user" u ON u.id = other->>'userId'
WHERE s.name = 'users' GROUP BY u.id, 1, 2 ORDER BY 3 DESC, 1 LIMIT 15;
