import { defineConfig } from 'vite';

const repositoryName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const isUserOrOrgSite = repositoryName?.endsWith('.github.io');
const base = process.env.VITE_BASE_PATH
  || (process.env.GITHUB_ACTIONS && repositoryName && !isUserOrOrgSite ? `/${repositoryName}/` : '/');

export default defineConfig({ base });

