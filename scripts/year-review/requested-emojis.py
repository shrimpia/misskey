#!/usr/bin/env python3
# SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
# SPDX-License-Identifier: AGPL-3.0-only
"""ポータルの DB から取り出した、採用された絵文字の申請を集計に加える。

`wrangler d1 execute --json` の出力を標準入力で受け取り、psql にそのまま流せる SQL を標準出力に書く。
"""

import json
import sys


def main():
	rows = [row for result in json.load(sys.stdin) for row in result['results']]
	print(r'''\set ON_ERROR_STOP on
SET client_min_messages = warning;
DROP TABLE IF EXISTS yr.emoji_request;
CREATE TABLE yr.emoji_request (value jsonb);
COPY yr.emoji_request FROM stdin;''')
	for row in rows:
		print(json.dumps(row, ensure_ascii=False).replace('\\', '\\\\'))
	print(r'''\.
DELETE FROM yr.section WHERE name = 'requestedEmojis';
-- ポータルは Misskey のユーザー ID を持たないので、ユーザー名で突き合わせる。採用後に削除された絵文字は除く
INSERT INTO yr.section
SELECT t.user_id, 'requestedEmojis', jsonb_agg(r.value->'name' ORDER BY (r.value->>'created_at')::bigint)
FROM yr.emoji_request r
JOIN yr.target t ON lower(t.username) = lower(r.value->>'username')
JOIN yr.emoji e ON e.name = r.value->>'name'
GROUP BY t.user_id;
SELECT count(*) AS "申請が採用された対象者" FROM yr.section WHERE name = 'requestedEmojis';''')


if __name__ == '__main__':
	main()
