import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readdirSync, readFileSync } from 'node:fs';
import { REPOSITORY, readSiteConfig, absoluteUrl, withBase, xmlEscape } from '../lib/site.mjs';
import { repositoryRoot, resolveSourceLink, resolveRepositoryLink } from '../lib/markdown.mjs';
import { analysisReports } from '../lib/analysis-reports.mjs';

test('unconfigured builds remain local and non-indexable', () => {
  assert.deepEqual(readSiteConfig({}), { site: 'http://localhost:4321', base: '/', preview: true });
  assert.equal(readSiteConfig({ SITE_URL: 'http://localhost:4321' }).preview, true);
});

test('canonical and asset URLs share a single deployment prefix', () => {
  const config = readSiteConfig({ SITE_URL: 'https://openhypothesis.test', BASE_PATH: '/research' });
  assert.equal(absoluteUrl('hypotheses/', config), 'https://openhypothesis.test/research/hypotheses/');
  assert.equal(withBase('/favicon.svg', config), '/research/favicon.svg');
  assert.equal(config.preview, false);
});

test('invalid site and base configuration fail before publishing bad links', () => {
  for (const SITE_URL of ['not a URL', 'ftp://example.test', 'https://example.test/subpath', 'https://user:password@example.test', 'https://example.test/?x=1', 'http://example.test']) {
    assert.throws(() => readSiteConfig({ SITE_URL }));
  }
  for (const BASE_PATH of ['relative', '//example.test/', '/../', '/a/../b', '/%2e%2e/', '/a?b', '/a\\b', '/white space/']) {
    assert.throws(() => readSiteConfig({ BASE_PATH }));
  }
});

test('source links route known records locally and supporting files to GitHub', () => {
  const config = readSiteConfig({ BASE_PATH: '/research' });
  const source = path.join(repositoryRoot, 'research/hypotheses/2026-12-12-cd38-macrophage-composition.md');
  assert.equal(resolveSourceLink('../literature/2026-12-12-cd38-evidence-map.md#summary', source, config), '/research/literature/2026-12-12-cd38-evidence-map/#summary');
  assert.equal(resolveSourceLink('../../docs/methodology.md', source, config), '/research/methodology/');
  assert.equal(resolveSourceLink('../analyses/OH-0001/plan.md', source, config), 'https://github.com/RunLumi/OpenHypothesis/blob/main/research/analyses/OH-0001/plan.md');
  assert.equal(resolveSourceLink('https://doi.org/10.1038/s41586-020-2496-1', source, config), 'https://doi.org/10.1038/s41586-020-2496-1');
  assert.throws(() => resolveSourceLink('../../../../escape.md', source, config), /escapes repository/);
  assert.throws(() => resolveSourceLink('../missing.md', source, config), /Broken Markdown/);
  assert.equal(resolveRepositoryLink('../analyses/OH-0002/feasibility.md', 'research/hypotheses/new-record.md', config), 'https://github.com/RunLumi/OpenHypothesis/blob/main/research/analyses/OH-0002/feasibility.md');
  assert.equal(resolveRepositoryLink('../analyses/OH-0002/report.md#findings', 'research/hypotheses/new-record.md', config), '/research/analyses/oh-0002/#findings');
  const report = path.join(repositoryRoot, 'research/analyses/OH-0002/report.md');
  assert.equal(resolveSourceLink('library-depth.png', report, config), '/research/figures/oh-0002/library-depth.png');
  assert.equal(resolveSourceLink('replication/association.png', report, config), '/research/figures/oh-0002/replication/association.png');
  assert.equal(resolveSourceLink('qc-followup/association.png', report, config), '/research/figures/oh-0002/qc-followup/association.png');
  assert.equal(resolveSourceLink('replication/results.json', report, config), 'https://github.com/RunLumi/OpenHypothesis/blob/main/research/analyses/OH-0002/replication/results.json');
  for (const origin of analysisReports) for (const target of analysisReports) {
    const relative = path.posix.relative(path.posix.dirname(origin.sourcePath), target.sourcePath);
    assert.equal(resolveSourceLink(relative + '#result', path.join(repositoryRoot, origin.sourcePath), config), `/research/analyses/${target.slug}/#result`, 'Canonical report links retain their distinct route and base path');
  }
  assert.equal(resolveSourceLink('results.json', path.join(repositoryRoot, 'research/analyses/OH-0002/measurement-audit/report.md'), config), 'https://github.com/RunLumi/OpenHypothesis/blob/main/research/analyses/OH-0002/measurement-audit/results.json');
  assert.throws(() => resolveRepositoryLink('../../../../escape.md', 'research/hypotheses/new-record.md', config), /escapes repository/);
});

test('feed text escapes XML delimiters', () => {
  assert.equal(xmlEscape('<claim a="one" & b=\'two\'>'), '&lt;claim a=&quot;one&quot; &amp; b=&apos;two&apos;&gt;');
});

test('workflow guards and the Pages address name the repository the site links to', () => {
  const repository = new URL(REPOSITORY).pathname.slice(1);
  const [owner, name] = repository.split('/');
  const directory = path.join(repositoryRoot, '.github/workflows');
  const read = file => readFileSync(path.join(directory, file), 'utf8');
  const guarded = readdirSync(directory).filter(file => /github\.repository == '/.test(read(file)));
  assert.ok(guarded.includes('pages.yml') && guarded.includes('release.yml'), 'Publishing workflows keep an explicit repository guard');
  for (const file of guarded) {
    // A guard for another owner skips the job without failing it.
    for (const [, guard] of read(file).matchAll(/github\.repository == '([^']+)'/g)) assert.equal(guard, repository, file);
  }
  const { official, mirror } = JSON.parse(readFileSync(path.join(repositoryRoot, 'hosting.json'), 'utf8'));
  const { origin, pathname } = new URL(official);
  assert.equal(mirror, `https://${owner.toLowerCase()}.github.io/${name}/`, 'The mirror belongs to the current repository');
  assert.ok(read('pages.yml').includes(`SITE_URL: ${origin}\n`), 'The workflow builds for the official origin');
  assert.ok(read('pages.yml').includes(`BASE_PATH: ${pathname}\n`), 'The workflow builds for the official path');
  assert.ok(read('pages.yml').includes(`MIRROR_URL: ${mirror}\n`), 'The workflow publishes the mirror to the current repository');
});
