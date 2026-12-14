# Austin LangChain Community Docs Site 🌟

Welcome to the official repository for the Austin LangChain community group documentation website! 🤠

## About 📚

This is the source for [aimug.org](https://aimug.org). The live site is the [Astro](https://astro.build/) project in `site/`, deployed on Cloudflare Pages. `site/README.md` is the monthly runbook. `main-docs/` is the old Docusaurus site, kept as an archive and no longer built.

## Getting Started 🚀

To contribute to this project, you'll need:

- [Node.js](https://nodejs.org/) 22.23.4 or later (the version Astro requires)
- [npm](https://www.npmjs.com/) (usually comes with Node.js)

### Installation

1. Clone the repository and move to `site/`:
   ```
   git clone https://github.com/aimug-org/alc-docs.git
   cd alc-docs
   cd site
   ```

2. Install dependencies:
   ```
   npm install
   ```

3. Start the development server:
   ```
   npm run dev
   ```

4. Open your browser and visit `http://localhost:4321` to see the website.

### Available Commands

Once you've set up the project, you can run several commands:

- `npm run dev`: Starts the development server.
- `npm run build`: Checks the data, builds the static site into `dist/`, then checks the links. Any failure stops the deploy.
- `npm run preview`: Serves the built site locally with Cloudflare Pages Functions. It needs the [Wrangler](https://developers.cloudflare.com/workers/wrangler/) CLI, which is not a project dependency: `npm install -g wrangler`.

Cloudflare Pages deploys `main` automatically, and the site also rebuilds once a day.

## Contributing 🤝

We welcome contributions from all members of the Austin LangChain community! Whether you're fixing a typo, adding new documentation, or improving the site's functionality, your help is appreciated.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
   - We follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) specification for our commit messages
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## Learn More 🧠

See `site/README.md` for adding events, lineups and talks, and the [Astro documentation](https://docs.astro.build/) for the framework.

## Community 💬

Join our community discussions and stay updated:
- GitHub: [https://github.com/aimug-org](https://github.com/aimug-org)
- [Add other community links here]

Let's build an awesome resource for the Austin LangChain community together! 🎉
