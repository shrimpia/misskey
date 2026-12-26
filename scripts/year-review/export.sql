-- SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
-- SPDX-License-Identifier: AGPL-3.0-only
--
-- 集計した項目を対象者ごとに1つの YearReviewData へまとめて書き出す。

\set ON_ERROR_STOP on
COPY (
	SELECT t.user_id, jsonb_build_object(
		'version', 1, 'year', extract(year FROM p.since)::int,
		'reactions', '[]'::jsonb, 'notes', '[]'::jsonb, 'requestedEmojis', '[]'::jsonb, 'words', '[]'::jsonb, 'users', '[]'::jsonb
	) || jsonb_object_agg(s.name, s.value)
	FROM yr.period p CROSS JOIN yr.target t JOIN yr.section s USING (user_id)
	GROUP BY t.user_id, p.since ORDER BY t.user_id
) TO STDOUT;
