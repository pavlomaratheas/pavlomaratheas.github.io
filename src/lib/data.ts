import fs from 'node:fs';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { getCollection } from 'astro:content';

const read = (f: string) => yaml.load(fs.readFileSync(path.resolve(f), 'utf8')) as any;
export const profile = read('profile.yml');
export const experience = read('experience.yml') as any[];
export const news = read('news.yml') as any[];

export const formatDate = (d?: Date) =>
  d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const newest = (a: { date?: Date }, b: { date?: Date }) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0);

/** Date and readable title taken from a name like "2026-12-01-my-talk". */
function fromName(name: string) {
  const m = name.match(/^(\d{4}-\d{2}-\d{2})[-_ ]*(.*)$/);
  const parsed = m ? new Date(m[1]) : undefined;
  const words = (m && m[2] ? m[2] : name).replace(/[-_]+/g, ' ').trim();
  return {
    date: parsed && !isNaN(+parsed) ? parsed : undefined,
    title: words.charAt(0).toUpperCase() + words.slice(1),
  };
}

export async function getNotes() {
  return (await getCollection('notes', (n) => !n.data.draft)).map((entry) => {
    const name = fromName(entry.id.split('/').pop()!);
    const heading = entry.body?.trimStart().match(/^# +(.+)/)?.[1]?.trim();
    const title = entry.data.title ?? heading ?? name.title;
    return {
      entry, title, slug: entry.id, description: entry.data.description, tags: entry.data.tags,
      date: entry.data.date ?? name.date, hideHeading: heading === title,
    };
  }).sort(newest);
}

export type Talk = {
  slug: string; title: string; date?: Date; description?: string; event?: string;
  location?: string; file?: string; entry?: any;
};
/** Talks come from Markdown files, plus every PDF that no Markdown file mentions. */
export async function getTalks(): Promise<Talk[]> {
  const dir = path.resolve('talks');
  const pdfs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.pdf$/i.test(f) && !f.startsWith('_')) : [];
  const used = new Set<string>();
  const talks: Talk[] = (await getCollection('talks')).map((entry) => {
    const { pdf, ...data } = entry.data;
    const base = (f: string) => slugify(f.replace(/\.(pdf|md)$/i, ''));
    const file = pdf ? pdfs.find((f) => f === pdf) : pdfs.find((f) => base(f) === base(entry.id));
    if (pdf && !file) throw new Error(`talks/${entry.id}.md mentions "${pdf}", but that PDF is not in the talks folder.`);
    if (file) used.add(file);
    return { ...data, slug: slugify(entry.id), file, entry };
  });
  for (const f of pdfs) {
    if (used.has(f)) continue;
    const base = f.replace(/\.pdf$/i, '');
    talks.push({ slug: slugify(base), file: f, ...fromName(base) });
  }
  return talks.sort(newest);
}
export const getProjects = async () => (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order);
export const getPublications = async () => (await getCollection('publications')).sort((a, b) => b.data.year - a.data.year);
