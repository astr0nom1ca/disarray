import { defineArrayMember, defineField, defineType } from 'sanity';

export const category = defineType({
  name: 'category',
  title: 'Game Category',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Category Title',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'isDefaultScattergories',
      title: 'Include in Default Scattergories Deck?',
      type: 'boolean',
      initialValue: false,
      description: 'Checked for core categories like Name, Animal, Place, Thing.',
    }),
    defineField({
      name: 'supportedModes',
      title: 'Supported Game Modes',
      type: 'array',
      of: [defineArrayMember({ type: 'string' })],
      options: {
        list: [
          { title: 'Scattergories', value: 'scattergories' },
          { title: 'Rapid-Fire Listing', value: 'rapid-list' },
        ],
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'judgeHint',
      title: 'AI Judge Rule / Hint',
      type: 'text',
      description: 'Extra context for the LLM referee (e.g., "Accept stage names or real names").',
    }),
    defineField({
      name: 'acceptedAnswers',
      title: 'Pre-Approved Instant Answers',
      type: 'array',
      of: [defineArrayMember({ type: 'string' })],
    }),
  ],
});