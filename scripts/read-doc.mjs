// Reads repo files for the tests that check a file against the code
// (test/operation-table.test.ts). Test files cannot import node:fs: n8n's
// lint refuses it in any file it reads.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function readDoc(name) {
	return readFileSync(fileURLToPath(new URL(`../docs/${name}`, import.meta.url)), 'utf8');
}

/** Reads any file in the repo, by its path from the root: `.github/workflows/publish.yml`. */
export function readRepoFile(path) {
	return readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');
}

/** Whether a file or folder exists in the repo, by its path from the root (the README link check). */
export function repoPathExists(path) {
	return existsSync(fileURLToPath(new URL(`../${path}`, import.meta.url)));
}

/** The names in a folder of the repo, by its path from the root: `examples`. */
export function listRepoDir(path) {
	return readdirSync(fileURLToPath(new URL(`../${path}`, import.meta.url))).sort();
}
