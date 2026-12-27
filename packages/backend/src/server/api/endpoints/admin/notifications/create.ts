/*
 * SPDX-FileCopyrightText: Ebise Lutica and GitHub Contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import { IsNull } from 'typeorm';
import type { UsersRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { NotificationService } from '@/core/NotificationService.js';
import { DI } from '@/di-symbols.js';

export const meta = {
	tags: ['admin'],

	description: 'Send an app notification to a local user.',

	requireCredential: true,
	requireAdmin: true,
	kind: 'write:admin:announcements',

	errors: {
		noSuchUser: {
			message: 'No such user.',
			code: 'NO_SUCH_USER',
			id: '7a5535ef-e171-40ac-b1ac-c96b4b177ed8',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		userId: { type: 'string', format: 'misskey:id' },
		body: { type: 'string', minLength: 1 },
		header: { type: 'string', nullable: true },
		icon: { type: 'string', nullable: true },
	},
	required: ['userId', 'body'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.usersRepository)
		private usersRepository: UsersRepository,

		private notificationService: NotificationService,
	) {
		super(meta, paramDef, async (ps) => {
			if (!await this.usersRepository.existsBy({ id: ps.userId, host: IsNull() })) {
				throw new ApiError(meta.errors.noSuchUser);
			}

			this.notificationService.createNotification(ps.userId, 'app', {
				appAccessTokenId: null,
				customBody: ps.body,
				customHeader: ps.header ?? null,
				customIcon: ps.icon ?? null,
			});
		});
	}
}
