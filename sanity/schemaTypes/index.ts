import { type SchemaTypeDefinition } from 'sanity'
import { category } from './category'
import { player } from './player'

export const schema: { types: SchemaTypeDefinition[] } = {
  types: [category, player],
}
