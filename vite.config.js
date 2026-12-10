import { defineConfig } from 'vite';

const repository = process.env.GITHUB_REPOSITORY;
const repositoryName = repository?.split('/')[1];
const isUserOrOrgSite = repositoryName?.endsWith('.github.io');
const base = process.env.VITE_BASE_PATH
  || (process.env.GITHUB_ACTIONS && repositoryName && !isUserOrOrgSite ? `/${repositoryName}/` : '/');
const siteUrl = process.env.VITE_SITE_URL
  || (repository && repositoryName
    ? `https://${repository.split('/')[0]}.github.io${isUserOrOrgSite ? '' : `/${repositoryName}`}`
    : '');

export default defineConfig({ base, define: { 'import.meta.env.VITE_SITE_URL': JSON.stringify(siteUrl) } });

