#!/usr/bin/env python3
# SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
# SPDX-License-Identifier: AGPL-3.0-only
"""振り返りができたことを、対象者に1人ずつアプリ通知で知らせる。

標準入力の各行の先頭の列をユーザー ID として読む。export.sql の出力をそのまま渡せる。
`--send` を付けるまでは、送る人数と文面を表示するだけで何も送らない。
送り終えた人は記録ファイルに残し、もう一度実行したときは飛ばす。
"""

import argparse
import getpass
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


class ApiError(Exception):
	def __init__(self, status: int, code: str | None):
		super().__init__(f'HTTP {status} {code or ""}'.rstrip())
		self.status = status
		self.code = code


class NoRedirect(urllib.request.HTTPRedirectHandler):
	"""転送先にトークンを渡さないように、転送をエラーとして扱う。"""

	def redirect_request(self, *args):
		return None


opener = urllib.request.build_opener(NoRedirect)


def call(origin: str, user_agent: str, endpoint: str, params: dict, token: str | None = None):
	headers = {'Content-Type': 'application/json', 'User-Agent': user_agent}
	if token:
		headers['Authorization'] = f'Bearer {token}'
	request = urllib.request.Request(f'{origin}/api/{endpoint}', json.dumps(params).encode(), headers)
	try:
		with opener.open(request, timeout=30) as response:
			body = response.read()
	except urllib.error.HTTPError as error:
		try:
			code = json.loads(error.read())['error']['code']
		except (ValueError, KeyError, TypeError):
			code = None
		raise ApiError(error.code, code) from None
	return json.loads(body) if body else None


def main():
	parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
	parser.add_argument('--origin', required=True, help='サーバーの URL (例: https://example.com)')
	parser.add_argument('--year', type=int, default=2026)
	parser.add_argument('--interval', type=float, default=5, help='1人ごとに空ける秒数')
	parser.add_argument('--log', type=Path, default=Path('notified.txt'), help='送り終えた人の記録ファイル')
	parser.add_argument('--user-agent', default='year-review-notify', help='送信に使う User-Agent')
	parser.add_argument('--send', action='store_true', help='実際に送る')
	args = parser.parse_args()
	origin = args.origin.rstrip('/')
	url = urllib.parse.urlsplit(origin)
	if url.scheme != 'https' and url.hostname not in ('localhost', '127.0.0.1'):
		sys.exit('--origin は https:// から始まる URL にする')

	user_ids = list(dict.fromkeys(line.split('\t', 1)[0].strip() for line in sys.stdin if line.strip()))
	notified = set(args.log.read_text().split()) if args.log.exists() else set()
	remaining = [user_id for user_id in user_ids if user_id not in notified]

	header = f'{args.year}年の振り返りができました'
	body = f'あなたの{args.year}年をまとめました。ここから見られます！\n{origin}/year-review/{args.year}'
	try:
		icon = call(origin, args.user_agent, 'meta', {'detail': False}).get('iconUrl') or f'{origin}/favicon.ico'
	except (ApiError, OSError) as error:
		sys.exit(f'{origin} に接続できない: {error}')

	print(f'対象 {len(user_ids)}人、送信済み {len(user_ids) - len(remaining)}人、これから送る {len(remaining)}人')
	print(f'所要時間の目安: 約{len(remaining) * args.interval / 60:.0f}分')
	print(f'--- 文面\n{header}\n{body}\n---')
	if not args.send:
		print('確認だけで、まだ送っていない。送るときは --send を付ける')
		return
	if not remaining:
		return

	token = os.environ.get('MISSKEY_TOKEN') or getpass.getpass('アクセストークン: ')
	skipped = 0
	with args.log.open('a') as log:
		for i, user_id in enumerate(remaining):
			if i > 0:
				time.sleep(args.interval)
			try:
				call(origin, args.user_agent, 'admin/notifications/create', {'userId': user_id, 'header': header, 'body': body, 'icon': icon}, token)
			except ApiError as error:
				# 集計のあとに削除されたユーザーは飛ばす
				if error.code != 'NO_SUCH_USER':
					note = '。この人には届いている可能性がある' if error.status >= 500 else ''
					sys.exit(f'{user_id} で止めた: {error}{note}。原因を直して同じコマンドを実行すると、この人から送る')
				skipped += 1
				print(f'[{i + 1}/{len(remaining)}] {user_id}: ユーザーがいないので飛ばした', flush=True)
				continue
			except OSError as error:
				sys.exit(f'{user_id} で止めた: {error}。この人には届いている可能性がある。同じコマンドを実行すると、この人から送り直す')
			log.write(f'{user_id}\n')
			log.flush()
			print(f'[{i + 1}/{len(remaining)}] {user_id}', flush=True)
	print(f'完了: {len(remaining) - skipped}人に送った' + (f'、{skipped}人は飛ばした' if skipped else ''))


if __name__ == '__main__':
	main()
