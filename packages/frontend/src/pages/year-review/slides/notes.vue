<!--
SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div :class="$style.root">
	<h2 :class="$style.heading">伸びた投稿</h2>
	<div :class="$style.item">
		<div :class="$style.rank">{{ index + 1 }}位</div>
		<div :class="$style.note" inert>
			<Mfm :text="item.note.cw ?? item.note.text ?? ''" :author="item.note.user" :emojiUrls="item.note.emojis" :class="$style.text"/>
			<img v-if="image" :src="image" alt="" :class="$style.image">
		</div>
		<div :class="$style.counts">
			<span><i class="ti ti-mood-smile"></i> {{ number(item.reactionCount) }}</span>
			<span><i class="ti ti-repeat"></i> {{ number(item.renoteCount) }}</span>
		</div>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import type { SlideProps } from '../types.js';
import number from '@/filters/number.js';

const props = defineProps<SlideProps>();

// 最下位から1位へ、1ページずつ発表する
const index = computed(() => props.review.notes.length - 1 - props.page);
const item = computed(() => props.review.notes[index.value]);
const image = computed(() => {
	if (item.value.note.cw != null) return null;
	return item.value.note.files?.find(file => !file.isSensitive && file.thumbnailUrl != null)?.thumbnailUrl;
});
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

.item {
	flex: 1;
	display: flex;
	flex-direction: column;
	justify-content: center;
	gap: 3cqh;
	min-height: 0;
	animation: appear 0.5s both;
}

.rank {
	color: var(--primary);
	font-size: 16cqw;
	font-weight: bold;
	text-align: center;
}

.note {
	padding: 20px;
	border-radius: var(--MI-radius);
	background: var(--panel);
	box-shadow: var(--shadow-sm);
}

.text {
	display: -webkit-box;
	overflow: clip;
	font-size: 4.5cqw;
	overflow-wrap: anywhere;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 8;

	img {
		max-width: 100%;
		object-fit: contain;
	}
}

.image {
	display: block;
	width: 100%;
	max-height: 30cqh;
	margin-top: 12px;
	object-fit: contain;
}

.counts {
	display: flex;
	justify-content: center;
	gap: 8cqw;
	font-size: 6cqw;
	font-weight: bold;
}

@keyframes appear {
	from { opacity: 0; transform: translateY(24px); }
}
</style>
