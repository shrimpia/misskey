#!/usr/bin/env python3
# SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
# SPDX-License-Identifier: AGPL-3.0-only
"""投稿の本文から、対象者ごとの「よく使った言葉」を選ぶ。

words-input.sql の出力を標準入力で受け取り、psql にそのまま流せる SQL を標準出力に書く。
"""

import json
import math
import re
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

import sudachidict_full
from sudachipy import Config, Dictionary, SplitMode
from sudachipy.sudachipy import build_user_dic

MAX_WORDS = 40
# 1つの言葉につき、これだけの数の投稿で使っていなければ「よく使った」とはみなさない
MIN_POSTS = 3
# 選んだ言葉がこの数に届かない人だけ、FALLBACK_MIN_POSTS 以上の投稿で使った言葉で補う
ENOUGH_WORDS = 20
FALLBACK_MIN_POSTS = 2

UNESCAPE = {'n': '\n', 't': '\t', 'r': '\r', 'b': '\b', 'f': '\f', 'v': '\v'}

# 本人の言葉ではない部分と、Misskey の記法を取り除く
NOISE_RES = [re.compile(pattern, flags) for pattern, flags in [
	(r'```.*?```', re.DOTALL),
	(r'`[^`\n]*`', 0),
	(r'^>.*$', re.MULTILINE),
	(r'https?://\S+', 0),
	(r'@[\w.-]+(?:@[\w.-]+)?', re.ASCII),
	(r':[\w+-]+(?:@[\w.-]+)?:', re.ASCII),
	(r'\$\[[\w.,=-]+', re.ASCII),
	(r'</?\w+>', re.ASCII),
]]

# それだけでは意味を持たない名詞と、共有の定型文によく入る言葉。英字は小文字で書く
STOP_WORDS = set('''
こと もの とき ところ ため よう ほう わけ はず まま つもり やつ ひと たち さん ちゃん くん
それ これ あれ どれ そこ ここ あそこ どこ なに 何 誰 事 物 時 所 方 人 者 中 前 後 上 下 他 気 感じ 自分 場合 以上 以下 最近 普通 本当 結構 全部 一番 無い 良い 多い ちなみ
score total
'''.split())

KANA_KANJI_RE = re.compile(r'[ァ-ヶ一-龠々]')
HIRAGANA_RE = re.compile(r'[ぁ-ゖー]+')
# 記号・数字だけのものと、笑いの「www」
SYMBOL_RE = re.compile(r'[\W\d_ー]+|[wWｗＷ]+')


def unescape(value: str) -> str:
	return re.sub(r'\\(.)', lambda m: UNESCAPE.get(m[1], m[1]), value)


def clean(text: str) -> str:
	for pattern in NOISE_RES:
		text = pattern.sub(' ', text)
	return text


def build_dictionary(aliases: set[str], directory: Path) -> Dictionary:
	"""絵文字の別名のうち、既定の辞書だと細切れになる名詞を辞書に足す。"""
	tokenizer = Dictionary(dict='full').tokenizer()
	rows = []
	for alias in sorted(aliases):
		if not 2 <= len(alias) <= 15 or KANA_KANJI_RE.search(alias) is None or re.search(r'[\s,"]', alias):
			continue
		morphemes = tokenizer.tokenize(alias, SplitMode.C)
		if len(morphemes) == 1 and not morphemes[0].is_oov():
			continue
		if any(m.part_of_speech()[0] not in ('名詞', '接頭辞', '接尾辞', '形状詞') for m in morphemes):
			continue
		surface = ''.join(m.surface() for m in tokenizer.tokenize(alias)).lower()
		rows.append(f'{surface},4786,4786,5000,{alias},名詞,固有名詞,一般,*,*,*,*,{alias},*,*,*,*,*')
	print(f'辞書に足した言葉: {len(rows)}', file=sys.stderr)
	if not rows:
		return Dictionary(dict='full')

	lexicon = directory / 'emoji.csv'
	lexicon.write_text('\n'.join(rows) + '\n')
	system = Path(sudachidict_full.__file__).parent / 'resources' / 'system.dic'
	build_user_dic(system=system, lex=[lexicon], output=directory / 'emoji.dic')
	return Dictionary(dict='full', config=Config(user=[str(directory / 'emoji.dic')]))


def extract_words(morphemes) -> set[tuple[str, str]]:
	"""1つの投稿に出てくる言葉を、表記ゆれをまとめた形と、表示用の形の組で返す。"""
	words = set()
	for m in morphemes:
		pos = m.part_of_speech()
		is_noun = pos[0] == '名詞' and (pos[1] == '固有名詞' or pos[1] == '普通名詞' and pos[2] in ('一般', 'サ変可能', 'サ変形状詞可能', '形状詞可能'))
		if not (is_noun or pos[0] == '形状詞' and pos[1] == '一般' or pos[0] == '形容詞' and pos[1] == '一般'):
			continue
		key, text = m.normalized_form(), m.surface() if is_noun else m.dictionary_form()
		if key in STOP_WORDS or text.lower() in STOP_WORDS or SYMBOL_RE.fullmatch(text) or len(text) > 20:
			continue
		# 短いひらがなやアルファベットは、区切りを誤った切れ端であることが多い
		if len(text) <= 2 and (HIRAGANA_RE.fullmatch(text) or text.isascii()) or len(text) == 1 and KANA_KANJI_RE.search(text) is None:
			continue
		words.add((key, text))
	return words


def count_words(posts: list[set[tuple[str, str]]]) -> tuple[Counter, dict[str, Counter]]:
	"""言葉ごとに、使った投稿の数と、表示用の形の内訳を数える。"""
	# 同じ表記でも、文脈によって違う言葉と判定されることがある。いちばん多い判定に揃える
	readings: dict[str, Counter] = defaultdict(Counter)
	for words in posts:
		for key, text in words:
			readings[text.lower()][key] += 1
	keys = {text: counter.most_common(1)[0][0] for text, counter in readings.items()}

	counts: Counter = Counter()
	forms: dict[str, Counter] = defaultdict(Counter)
	for words in posts:
		counts.update({keys[text.lower()] for _, text in words})
		for text in {text for _, text in words}:
			forms[keys[text.lower()]][text] += 1
	return counts, forms


def main():
	aliases: set[str] = set()
	texts: dict[str, set[str]] = defaultdict(set)
	targets: set[str] = set()
	for line in sys.stdin:
		kind, user_id, value = line.rstrip('\n').split('\t')
		if kind == 'alias':
			aliases.add(unescape(value))
		else:
			# 同じ文面の繰り返しは1回だけ数える
			texts[user_id].add(clean(unescape(value)))
			if kind == 'target':
				targets.add(user_id)

	post_counts: dict[str, Counter] = {}
	spellings: dict[str, dict[str, Counter]] = {}
	user_counts: Counter = Counter()
	with tempfile.TemporaryDirectory() as directory:
		tokenizer = build_dictionary(aliases, Path(directory)).tokenizer()
		for user_id, user_texts in texts.items():
			posts = []
			for text in user_texts:
				# 1回に渡せる長さに上限があるので、行ごとに区切る
				words = set()
				for row in text.split('\n'):
					for start in range(0, len(row), 10000):
						words |= extract_words(tokenizer.tokenize(row[start:start + 10000], SplitMode.C))
				posts.append(words)
			counts, forms = count_words(posts)
			user_counts.update(counts.keys())
			if user_id in targets:
				post_counts[user_id] = counts
				spellings[user_id] = forms

	out = sys.stdout
	out.write("\\set ON_ERROR_STOP on\nDELETE FROM yr.section WHERE name = 'words';\nCOPY yr.section FROM stdin;\n")
	for user_id, counts in post_counts.items():
		# 使った投稿の数に、鯖の中で使う人が少ない言葉ほど大きくなる係数を掛ける
		ranking = sorted(counts, key=lambda key: (-counts[key] * math.log(1 + len(texts) / user_counts[key]), key))
		keys = [key for key in ranking if counts[key] >= MIN_POSTS][:MAX_WORDS]
		if len(keys) < ENOUGH_WORDS:
			fallback = [key for key in ranking if FALLBACK_MIN_POSTS <= counts[key] < MIN_POSTS]
			keys += fallback[:ENOUGH_WORDS - len(keys)]
		if not keys:
			continue
		# 表示するときは回数の多い順に並べる。同じ回数なら上の順番のまま
		keys.sort(key=lambda key: -counts[key])
		words = [{'text': spellings[user_id][key].most_common(1)[0][0], 'count': counts[key]} for key in keys]
		value = json.dumps(words, ensure_ascii=False).replace('\\', '\\\\')
		out.write(f'{user_id}\twords\t{value}\n')
	out.write('\\.\n')
	print(f'言葉を集計した対象者: {len(post_counts)}', file=sys.stderr)


if __name__ == '__main__':
	main()
