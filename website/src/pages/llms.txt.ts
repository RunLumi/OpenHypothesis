import type { APIRoute } from 'astro';
import { allResearch, recordPath } from '../lib/content';
import { absoluteUrl, isReviewed, REPOSITORY, SITE_DESCRIPTION } from '../../lib/site.mjs';

// Lists indexable pages and data files only. Draft record pages are noindex, so they stay out.
export const GET: APIRoute = async () => {
  const link = (path: string, title: string, note: string) => `- [${title}](${absoluteUrl(path)}): ${note}`;
  const reviewed = (await allResearch()).filter(record => isReviewed(record.data.status));
  const text = [
    '# OpenHypothesis',
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    'Records are working drafts unless marked reviewed. Computational results are not biological or wet-lab validation, and nothing here is medical advice.',
    '',
    '## Pages',
    '',
    link('hypotheses/', 'Hypotheses', 'testable hypotheses with their status and how each could be refuted'),
    link('analyses/', 'Analyses', 'public-dataset re-analyses with recorded outcomes and limits'),
    link('literature/', 'Literature maps', 'what the cited sources do and do not support'),
    link('methodology/', 'Methodology', 'how records are written, checked and reviewed'),
    link('about/', 'About', 'who maintains the project and how AI takes part'),
    '',
    '## Reviewed records',
    '',
    ...(reviewed.length
      ? reviewed.map(record => link(recordPath(record), record.data.title, record.data.description))
      : ['No record has passed editorial review yet.']),
    '',
    '## Data and source',
    '',
    link('hypotheses.json', 'Hypothesis catalog (JSON)', 'status, confidence and sources for every record'),
    link('analyses.json', 'Analysis catalog (JSON)', 'outcome, evidence role and limits for every report'),
    link('rss.xml', 'Updates (RSS)', 'new and changed records, labeled by status'),
    `- [Source repository](${REPOSITORY}): all records, analysis code and reports`,
    '',
  ].join('\n');
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
