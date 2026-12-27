<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">よく接したユーザー</h2>
	<ol :class="$style.list">
		<li v-for="(user, i) in review.users" :key="user.id" :class="$style.item" :style="{ animationDelay: `${(review.users.length - i) * 0.6}s` }">
			<span :class="$style.rank">{{ i + 1 }}</span>
			<MkAvatar :user="user" :class="$style.avatar"/>
			<div :class="$style.names">
				<MkUserName :user="user" :class="$style.name"/>
				<div :class="$style.acct"><MkAcct :user="user"/></div>
			</div>
		</li>
	</ol>
</div>
</template>

<script lang="ts" setup>
import type { SlideProps } from '../types.js';

defineProps<SlideProps>();
</script>

<style lang="scss" module>
.root {
	display: flex;
	flex-direction: column;
}

.heading {
	color: var(--primary);
	margin: 0;
	font-size: 6cqw;
	text-align: center;
}

.list {
	flex: 1;
	display: flex;
	flex-direction: column;
	justify-content: space-evenly;
	margin: 0;
	padding: 0;
	list-style: none;
}

.item {
	display: flex;
	align-items: center;
	gap: 4cqw;
	animation: appear 0.6s both;
}

.rank {
	color: var(--primary);
	width: 8cqw;
	font-size: 8cqw;
	font-weight: bold;
	text-align: center;
}

.avatar {
	flex-shrink: 0;
	width: 16cqw;
	height: 16cqw;
}

.names {
	flex: 1;
	min-width: 0;
	overflow: clip;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.name {
	font-size: 5cqw;
	font-weight: bold;

	/* 横長の絵文字だけで名前の欄が埋まらないようにする */
	img {
		max-width: 4em;
		object-fit: contain;
	}
}

.acct {
	overflow: clip;
	font-size: 3.5cqw;
	text-overflow: ellipsis;
	opacity: 0.7;
}

@keyframes appear {
	from { opacity: 0; transform: translateY(24px); }
}
</style>
