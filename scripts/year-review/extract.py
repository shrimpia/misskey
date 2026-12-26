#!/usr/bin/env python3
# SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
# SPDX-License-Identifier: AGPL-3.0-only
"""pg_dump のテキスト形式から、振り返りの集計に必要な行と列だけを抜き出す。

標準入力で dump を受け取り、psql にそのまま流せる SQL を標準出力に書く。
投稿の本文は、単語の集計に使うもの (ローカルユーザーの公開範囲がダイレクト以外で、CW のない投稿) だけを出力する。
メールアドレスやトークンなどは出力しない。
"""

import argparse
import re
import shutil
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone

JST = timezone(timedelta(hours=9))
TIME2000 = 946684800000
COPY_RE = re.compile(rb'^COPY public\.("?)(\w+)\1 \((.*)\) FROM stdin;$')
ESCAPE_RE = re.compile(r'\\.')
NULL = rb'\N'

SCHEMA = """\
\\set ON_ERROR_STOP on
SET client_min_messages = warning;
DROP SCHEMA IF EXISTS yr CASCADE;
CREATE SCHEMA yr;
CREATE TABLE yr.period (since date, until date);
CREATE UNLOGGED TABLE yr."user" (id text, username text, is_local boolean, registered date, is_bot boolean, is_suspended boolean, is_deleted boolean, is_moved boolean);
CREATE UNLOGGED TABLE yr.note_author (note_id text, user_id text);
CREATE UNLOGGED TABLE yr.note (id text, user_id text, day date, visibility text, is_renote boolean, characters int, file_ids text[], words_text text);
CREATE UNLOGGED TABLE yr.interaction (kind text, actor_id text, target_id text, target_note_id text);
CREATE UNLOGGED TABLE yr.reaction (user_id text, day date, note_id text, reaction text);
CREATE UNLOGGED TABLE yr.file (id text, size bigint);
CREATE UNLOGGED TABLE yr.follow (follower_id text, followee_id text);
CREATE UNLOGGED TABLE yr.block (blocker_id text, blockee_id text);
CREATE UNLOGGED TABLE yr.mute (muter_id text, mutee_id text);
CREATE UNLOGGED TABLE yr.emoji (name text, aliases text[]);
"""

# 今年活動したローカルユーザー。bot・凍結・削除済み・引っ越し済みを除く
ACTIVITY = """\
ANALYZE;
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
WHERE u.is_local AND NOT (u.is_bot OR u.is_suspended OR u.is_deleted OR u.is_moved);
ANALYZE yr.activity;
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


def text_length(value: bytes) -> bytes:
	"""COPY 形式でエスケープされた文字列の、元の文字数を数える。"""
	return b'0' if value == NULL else str(len(ESCAPE_RE.sub('_', value.decode()))).encode()


def make_handlers(since: bytes, until: bytes):
	"""元のテーブルごとに、読む列と、出力先のテーブルと行を返す関数を定義する。"""
	def user(r):
		is_local = b't' if r['host'] == NULL else b'f'
		moved = b'f' if r['movedToUri'] == NULL else b't'
		yield b'yr."user"', (r['id'], r['username'], is_local, id_day(r['id']), r['isBot'], r['isSuspended'], r['isDeleted'], moved)

	def note(r):
		yield b'yr.note_author', (r['id'], r['userId'])
		if not since <= r['id'] < until:
			return

		is_renote = (
			r['renoteId'] != NULL and r['replyId'] == NULL and r['text'] == NULL
			and r['cw'] == NULL and r['fileIds'] == b'{}' and r['hasPoll'] == b'f'
		)
		is_local = r['userHost'] == NULL
		is_direct = r['visibility'] == b'specified'

		if is_local:
			words_text = NULL if is_direct or r['cw'] != NULL else r['text']
			yield b'yr.note', (
				r['id'], r['userId'], id_day(r['id']), r['visibility'], b't' if is_renote else b'f',
				text_length(r['text']), r['fileIds'], words_text,
			)

		if is_direct:
			return
		if r['replyUserId'] not in (NULL, r['userId']) and (is_local or r['replyUserHost'] == NULL):
			yield b'yr.interaction', (b'reply', r['userId'], r['replyUserId'], r['replyId'])
		if r['renoteUserId'] not in (NULL, r['userId']) and (is_local or r['renoteUserHost'] == NULL):
			yield b'yr.interaction', (b'renote' if is_renote else b'quote', r['userId'], r['renoteUserId'], r['renoteId'])

	def reaction(r):
		if since <= r['id'] < until:
			yield b'yr.reaction', (r['userId'], id_day(r['id']), r['noteId'], r['reaction'])

	def drive_file(r):
		if r['userHost'] == NULL:
			yield b'yr.file', (r['id'], r['size'])

	def following(r):
		if r['followerHost'] == NULL or r['followeeHost'] == NULL:
			yield b'yr.follow', (r['followerId'], r['followeeId'])

	def blocking(r):
		yield b'yr.block', (r['blockerId'], r['blockeeId'])

	def muting(r):
		yield b'yr.mute', (r['muterId'], r['muteeId'])

	def emoji(r):
		if r['host'] == NULL:
			yield b'yr.emoji', (r['name'], r['aliases'])

	return {
		b'user': (['id', 'username', 'host', 'isBot', 'isSuspended', 'isDeleted', 'movedToUri'], user),
		b'note': ([
			'id', 'userId', 'userHost', 'visibility', 'text', 'cw', 'fileIds', 'hasPoll',
			'replyId', 'replyUserId', 'replyUserHost', 'renoteId', 'renoteUserId', 'renoteUserHost',
		], note),
		b'note_reaction': (['id', 'userId', 'noteId', 'reaction'], reaction),
		b'drive_file': (['id', 'userHost', 'size'], drive_file),
		b'following': (['followerId', 'followerHost', 'followeeId', 'followeeHost'], following),
		b'blocking': (['blockerId', 'blockeeId'], blocking),
		b'muting': (['muterId', 'muteeId'], muting),
		b'emoji': (['name', 'host', 'aliases'], emoji),
	}


# ID から日時を読み取るテーブル
TIMED_TABLES = (b'user', b'note', b'note_reaction')


def main():
	parser = argparse.ArgumentParser(description=__doc__)
	parser.add_argument('--since', default='2026-01-01', help='開始日 (JST、この日を含む)')
	parser.add_argument('--until', default='2026-12-31', help='終了日 (JST、この日を含まない)')
	args = parser.parse_args()

	since, until = (id_time(datetime.fromisoformat(x).replace(tzinfo=JST)) for x in (args.since, args.until))
	handlers = make_handlers(since, until)

	src = sys.stdin.buffer
	# COPY は同時に1つのテーブルにしか流せないので、出力先ごとに一時ファイルへ溜めておく
	spools: dict[bytes, tempfile._TemporaryFileWrapper] = {}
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

		wanted, handle = handlers[table]
		columns = [c.strip().strip(b'"').decode() for c in m[3].split(b',')]
		missing_columns = [name for name in wanted if name not in columns]
		if missing_columns:
			sys.exit(f'{table.decode()} に列がない: {", ".join(missing_columns)}')
		index = [(name, columns.index(name)) for name in wanted]
		total = 0
		ended = False
		for row in src:
			if row.startswith(b'\\.'):
				ended = True
				break
			total += 1
			cells = row.rstrip(b'\r\n').split(b'\t')
			record = {name: cells[i] for name, i in index}
			if total == 1 and table in TIMED_TABLES and len(record['id']) not in (10, 16):
				sys.exit(f'aid / aidx 以外の ID 形式には対応していない: {table.decode()}')
			for dest, values in handle(record):
				if dest not in spools:
					spools[dest] = tempfile.TemporaryFile()
				spools[dest].write(b'\t'.join(values) + b'\n')
		if not ended:
			sys.exit(f'dump が途中で切れている: {table.decode()}')
		found.add(table)
		print(f'{table.decode()}: {total:,} 行 ({time.monotonic() - started:.0f}秒経過)', file=sys.stderr)

	missing = handlers.keys() - found
	if missing:
		sys.exit(f'dump に見つからないテーブルがある: {", ".join(sorted(t.decode() for t in missing))}')

	out = sys.stdout.buffer
	out.write(SCHEMA.encode())
	out.write(f"INSERT INTO yr.period VALUES ('{args.since}', '{args.until}');\n".encode())
	for dest, spool in spools.items():
		out.write(b'COPY ' + dest + b' FROM stdin;\n')
		spool.seek(0)
		shutil.copyfileobj(spool, out, 1 << 20)
		out.write(b'\\.\n')
	out.write(ACTIVITY.encode())


if __name__ == '__main__':
	main()
