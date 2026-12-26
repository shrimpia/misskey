#!/usr/bin/env python3
# SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
# SPDX-License-Identifier: AGPL-3.0-only
"""pg_dump のテキスト形式から、対象者の調査に必要な列だけを抜き出す。

標準入力で dump を受け取り、psql にそのまま流せる SQL を標準出力に書く。
投稿の本文、メールアドレス、トークンなどは出力しない。
"""

import argparse
import re
import sys
import time
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))
TIME2000 = 946684800000
COPY_RE = re.compile(rb'^COPY public\.("?)(\w+)\1 \((.*)\) FROM stdin;$')
NULL = rb'\N'

SCHEMA = b"""\
\\set ON_ERROR_STOP on
SET client_min_messages = warning;
DROP SCHEMA IF EXISTS yr CASCADE;
CREATE SCHEMA yr;
CREATE UNLOGGED TABLE yr."user" (id text, username text, registered date, is_bot boolean, is_suspended boolean, is_deleted boolean, is_moved boolean);
CREATE UNLOGGED TABLE yr.note (user_id text, day date, is_renote boolean);
CREATE UNLOGGED TABLE yr.reaction (user_id text, day date);
CREATE TABLE yr.period (since date, until date);
"""


def id_time(jst: datetime) -> bytes:
	"""aid / aidx の先頭8文字 (2000年からの経過ミリ秒のbase36) を作る。"""
	n = int(jst.timestamp() * 1000) - TIME2000
	digits = ''
	while n:
		n, r = divmod(n, 36)
		digits = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + digits
	return digits.rjust(8, '0').encode()


def id_day(row_id: bytes, cache: dict[int, bytes] = {}) -> bytes:
	"""ID の生成時刻を JST の日付にする。"""
	n = (int(row_id[:8], 36) + TIME2000 + 9 * 3600 * 1000) // 86400000
	if n not in cache:
		cache[n] = (datetime(1970, 1, 1) + timedelta(days=n)).strftime('%Y-%m-%d').encode()
	return cache[n]


def make_handlers(since: bytes, until: bytes):
	def user(r):
		if r['host'] != NULL:
			return None
		moved = b'f' if r['movedToUri'] == NULL else b't'
		return (r['id'], r['username'], id_day(r['id']), r['isBot'], r['isSuspended'], r['isDeleted'], moved)

	def note(r):
		if r['userHost'] != NULL or not since <= r['id'] < until:
			return None
		is_renote = (
			r['renoteId'] != NULL and r['replyId'] == NULL and r['text'] == NULL
			and r['cw'] == NULL and r['fileIds'] == b'{}' and r['hasPoll'] == b'f'
		)
		return (r['userId'], id_day(r['id']), b't' if is_renote else b'f')

	def reaction(r):
		if not since <= r['id'] < until:
			return None
		return (r['userId'], id_day(r['id']))

	return {
		b'user': (b'yr."user"', ['id', 'username', 'host', 'isBot', 'isSuspended', 'isDeleted', 'movedToUri'], user),
		b'note': (b'yr.note', ['id', 'userId', 'userHost', 'renoteId', 'replyId', 'text', 'cw', 'fileIds', 'hasPoll'], note),
		b'note_reaction': (b'yr.reaction', ['id', 'userId'], reaction),
	}


def main():
	parser = argparse.ArgumentParser(description=__doc__)
	parser.add_argument('--since', default='2026-01-01', help='開始日 (JST、この日を含む)')
	parser.add_argument('--until', default='2026-12-31', help='終了日 (JST、この日を含まない)')
	args = parser.parse_args()

	since, until = (id_time(datetime.fromisoformat(x).replace(tzinfo=JST)) for x in (args.since, args.until))
	handlers = make_handlers(since, until)

	src, out = sys.stdin.buffer, sys.stdout.buffer
	out.write(SCHEMA)
	out.write(f"INSERT INTO yr.period VALUES ('{args.since}', '{args.until}');\n".encode())

	started = time.monotonic()
	found = set()
	for line in src:
		if not line.startswith(b'COPY '):
			continue
		m = COPY_RE.match(line.rstrip(b'\r\n'))
		if m is None:
			sys.exit(f'COPY 文を解釈できない: {line[:200]!r}')
		table = m[2]

		if table not in handlers:
			for row in src:
				if row.startswith(b'\\.'):
					break
			continue

		dest, wanted, handle = handlers[table]
		columns = [c.strip().strip(b'"').decode() for c in m[3].split(b',')]
		index = [(name, columns.index(name)) for name in wanted]
		total = kept = 0
		ended = False
		out.write(b'COPY ' + dest + b' FROM stdin;\n')
		for row in src:
			if row.startswith(b'\\.'):
				ended = True
				break
			total += 1
			cells = row.rstrip(b'\r\n').split(b'\t')
			record = {name: cells[i] for name, i in index}
			if total == 1 and len(record['id']) not in (10, 16):
				sys.exit(f'aid / aidx 以外の ID 形式には対応していない: {table.decode()}')
			values = handle(record)
			if values is not None:
				kept += 1
				out.write(b'\t'.join(values) + b'\n')
		if not ended:
			sys.exit(f'dump が途中で切れている: {table.decode()}')
		out.write(b'\\.\n')
		found.add(table)
		print(f'{table.decode()}: {total:,} 行中 {kept:,} 行を抽出 ({time.monotonic() - started:.0f}秒経過)', file=sys.stderr)

	missing = handlers.keys() - found
	if missing:
		sys.exit(f'dump に見つからないテーブルがある: {", ".join(sorted(t.decode() for t in missing))}')
	out.write(b'ANALYZE;\n')


if __name__ == '__main__':
	main()
