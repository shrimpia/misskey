-- SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
-- SPDX-License-Identifier: AGPL-3.0-only
--
-- words.py に渡す、絵文字の別名と投稿の本文を書き出す。
-- 対象者以外 (other) の投稿は、その言葉を使う人が鯖全体でどれだけいるかを数えるためだけに使う。

\set ON_ERROR_STOP on
COPY (
	SELECT 'alias', '', alias FROM yr.emoji CROSS JOIN unnest(aliases) AS alias WHERE alias <> ''
	UNION ALL
	SELECT CASE WHEN t.user_id IS NULL THEN 'other' ELSE 'target' END, n.user_id, n.words_text
	FROM yr.note n JOIN yr.activity a ON a.id = n.user_id LEFT JOIN yr.target t ON t.user_id = n.user_id
	WHERE n.words_text IS NOT NULL
) TO STDOUT;
