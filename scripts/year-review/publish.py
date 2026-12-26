#!/usr/bin/env python3
# SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
# SPDX-License-Identifier: AGPL-3.0-only
"""export.sql の出力から、本番のレジストリに登録する SQL を作る。

同じ年のデータがすでにあれば置き換えるので、何度流してもよい。
"""

import json
import secrets
import sys
import time

TIME2000 = 946684800000
DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'


def base36(n: int, width: int) -> str:
	digits = ''
	while n:
		n, r = divmod(n, 36)
		digits = DIGITS[r] + digits
	return digits.rjust(width, '0')


def main():
	rows = [line.rstrip('\n').split('\t') for line in sys.stdin]
	if not rows:
		sys.exit('対象者がいない')
	years = {json.loads(value.replace('\\\\', '\\'))['year'] for _, value in rows}
	if len(years) != 1:
		sys.exit(f'複数の年が混ざっている: {years}')
	year = years.pop()

	# aidx と同じ形式の ID を振る
	now = base36(int(time.time() * 1000) - TIME2000, 8)
	node = ''.join(secrets.choice(DIGITS) for _ in range(4))

	print(r'''\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE year_review (id text, user_id text, value jsonb) ON COMMIT DROP;
COPY year_review FROM stdin;''')
	for i, (user_id, value) in enumerate(rows):
		print(f'{now}{node}{base36(i, 4)}', user_id, value, sep='\t')
	print(rf'''\.
DELETE FROM registry_item WHERE domain IS NULL AND scope = '{{client,yearReview}}' AND key = '{year}';
-- 集計のあとに削除されたユーザーは飛ばす
INSERT INTO registry_item (id, "updatedAt", "userId", key, value, scope, domain)
SELECT r.id, now(), r.user_id, '{year}', r.value, '{{client,yearReview}}', NULL FROM year_review r JOIN "user" u ON u.id = r.user_id;
COMMIT;''')
	print(f'{year}年: {len(rows)}人分', file=sys.stderr)


if __name__ == '__main__':
	main()
