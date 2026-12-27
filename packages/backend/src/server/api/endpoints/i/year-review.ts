/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { RegistryApiService } from '@/core/RegistryApiService.js';
import { ApiError } from '@/server/api/error.js';

export const meta = {
	tags: ['account'],

	description: 'Get the year-in-review data of the current user.',

	requireCredential: true,
	kind: 'read:account',

	errors: {
		noSuchYearReview: {
			message: 'No such year review.',
			code: 'NO_SUCH_YEAR_REVIEW',
			id: 'cb0581f8-75aa-4379-b728-7c52fd5af7eb',
		},
	},

	res: {
		type: 'object',
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		year: { type: 'integer' },
	},
	required: ['year'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		private registryApiService: RegistryApiService,
	) {
		super(meta, paramDef, async (ps, me) => {
			// i/registry/get はアクセストークンごとに分かれた領域しか読めず、サードパーティのクライアントから使えない
			const item = await this.registryApiService.getItem(me.id, null, ['client', 'yearReview'], ps.year.toString());

			if (item == null) {
				throw new ApiError(meta.errors.noSuchYearReview);
			}

			return item.value;
		});
	}
}
