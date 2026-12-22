import fs from 'node:fs';
import path from 'node:path';
import { getTalks, type Talk } from '../../lib/data';
export async function getStaticPaths() {
  return (await getTalks()).filter((t) => t.file).map((t) => ({ params: { slug: t.slug }, props: { t } }));
}
export const GET = ({ props }: { props: { t: Talk } }) =>
  new Response(fs.readFileSync(path.resolve('talks', props.t.file!)), { headers: { 'Content-Type': 'application/pdf' } });
