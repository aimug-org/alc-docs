# Austin LangChain Community Documentation (ALC-Docs)

This repository contains the documentation and blog posts for the Austin LangChain AI Middleware User Group (AIMUG).

## Project Structure

- `/site` - aimug.org: the Astro site on Cloudflare Pages (runbook: `site/README.md`)
  - `/src/content` - Blog posts, docs and talks
  - `/src/data` - Events, speakers, supporters and site settings
  - `/scripts` - Build checks and content tools
  - `/functions` - Cloudflare Pages Functions
- `/main-docs` - Archived Docusaurus site (reference only, not built or deployed)
  - `/blog` - Blog posts and announcements
  - `/docs` - Technical documentation organized by month/year
  - `/src` - React components and customizations
  - `/static` - Static assets like images
  - `/email-templates` - Email templates for mailing list communications
- Community labs and projects live in the separate [aimug-org/austin_langchain](https://github.com/aimug-org/austin_langchain) repo, not in this one:
  - `/labs` - Hands-on labs organized by LangChain course numbers (101-112)
  - `/mcps` - Model Context Protocol servers
  - `/resources` - Meeting notes, presentations, and community resources
- `/scripts` - Utility scripts for automation and content generation
  - `/video-pipeline` - Video content pipeline (Python with venv)

## Video Pipeline Development

**Python Virtual Environment:**
This worktree uses a Python virtual environment for the video pipeline:
- Location: `scripts/video-pipeline/venv`
- Auto-activation: `.envrc` file (requires direnv)
- Manual activation: `source scripts/video-pipeline/venv/bin/activate`

**All Python commands MUST be run from the activated venv.**

## Technologies

- **Astro** on Cloudflare Pages (the live site, in `site/`)
- **Markdown** for content
- **Mermaid** for diagrams and visualizations
- **Python** scripts for automation
- **Node.js** 22.23.4 or later for development

## Development Commands

```bash
# The live site
cd site

# Install dependencies
npm install

# Start development server
npm run dev

# Build for production (checks the data, builds, then checks the links)
npm run build

# Serve the built site with Pages Functions (needs a global wrangler CLI)
npm run preview

# Deploys happen on push to main (Cloudflare Pages)
```

## Content Guidelines

- Blog posts should include truncation marker (`<!-- truncate -->`) after introduction
- New content goes in `site/src/content`; `site/README.md` has the steps
- Follow existing naming conventions for files and directories
- Create `.context.md` files for new blog posts to document purpose
- Organize docs by month/year in `site/src/content/docs/`

## Key Components (archived Docusaurus site)

- **IndependenceDayPopup** - Fundraising campaign popup
- **NewsletterPopup** - Mailing list subscription popup
- **EventCard** - Displays community events
- **EventFilters** - Filters for event listings

## Community Resources

- **Mailing List**: newsletter.aimug.org
- **GitHub**: github.com/aimug-org
- **Events**: Organized monthly showcases and weekly office hours
- **Labs**: Hands-on coding workshops and tutorials

## Recent Focus Areas

- Model Context Protocol (MCP) integrations
- Agent-to-Agent (A2A) communication protocols
- Voice agent development with FastRTC
- AI workflows and automation
- LangGraph and LangChain ecosystem updates