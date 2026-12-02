import { defineField, defineType } from 'sanity';

export const player = defineType({
  name: 'player',
  title: 'Player Profile (Admin / VIP)',
  type: 'document',
  fields: [
    defineField({
      name: 'supabaseUserId',
      title: 'Supabase User UUID',
      type: 'string',
      description: 'Matches auth.users.id in Supabase',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'displayName',
      title: 'Display Name',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'equippedAvatar',
      title: 'Equipped Avatar',
      type: 'reference',
      to: [{ type: 'cosmetic' }],
      options: {
        filter: 'category == "avatar"',
      },
    }),
    defineField({
      name: 'equippedFrame',
      title: 'Equipped Frame',
      type: 'reference',
      to: [{ type: 'cosmetic' }],
      options: {
        filter: 'category == "frame"',
      },
    }),
    defineField({
      name: 'unlockedCosmetics',
      title: 'Granted / Unlocked Cosmetics',
      type: 'array',
      of: [{ type: 'reference', to: [{ type: 'cosmetic' }] }],
    }),
  ],
});