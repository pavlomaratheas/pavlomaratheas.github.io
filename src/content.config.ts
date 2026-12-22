import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Every field of a note is optional, so a plain Markdown file also works.
const md = (dir: string) => glob({ pattern: ['**/*.md', '!**/_*'], base: `./${dir}` });
const tags = z.array(z.coerce.string()).nullish().transform((t) => t ?? []);

export const collections = {
  notes: defineCollection({
    loader: md('notes'),
    schema: z.object({
      title: z.coerce.string().optional(), description: z.string().optional(),
      date: z.coerce.date().optional(), tags, draft: z.boolean().default(false),
    }),
  }),
  talks: defineCollection({
    loader: md('talks'),
    schema: z.object({
      title: z.coerce.string(), description: z.string().optional(), date: z.coerce.date().optional(),
      event: z.string().optional(), location: z.string().optional(), pdf: z.string().optional(),
    }),
  }),
  projects: defineCollection({
    loader: md('projects'),
    schema: z.object({
      title: z.string(), summary: z.string(), year: z.coerce.string().optional(), tags,
      figure: z.enum(['heart', 'decay', 'pulses', 'arm', 'none']).default('none'),
      repo: z.string().optional(), order: z.number().default(99),
    }),
  }),
  publications: defineCollection({
    loader: md('publications'),
    schema: z.object({
      title: z.string(), authors: z.string(), venue: z.string(), year: z.coerce.number(), link: z.string().optional(),
    }),
  }),
};
