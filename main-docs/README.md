# Archived: old Docusaurus site

aimug.org is the Astro site in `../site`. Its content was copied from here once by `site/scripts/migrate-content.mjs`, and this folder is no longer built or deployed. It stays as a reference for the old blog, docs, `communications-kit/` and `email-templates/`. `package.json` and `package-lock.json` were removed on 2026-12-13 so its unused dev-server dependencies stop raising Dependabot alerts; restore them from git history if you ever need to run it again.

## Original README

This website is built using [Docusaurus](https://docusaurus.io/), a modern static website generator.

### Installation

```
$ yarn
```

### Local Development

```
$ yarn start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

### Build

```
$ yarn build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

### Deployment

Using SSH:

```
$ USE_SSH=true yarn deploy
```

Not using SSH:

```
$ GIT_USER=<Your GitHub username> yarn deploy
```

If you are using GitHub pages for hosting, this command is a convenient way to build the website and push to the `gh-pages` branch.
