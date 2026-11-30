# INVORA frontend

Astro 7 renders the INVORA pages as static HTML. Tailwind CSS 4 provides the utility styling, and small browser modules handle app interactions. The Java server serves the production build and provides the persistent local API.

## Commands

```sh
npm ci
npm run dev      # Astro at localhost:4321; expects Java API at localhost:8000
npm run build    # production output in dist/
npm run preview  # preview the static build
npm run deploy   # rebuild the website and Windows installer
```

Run `npm run deploy` from this folder after installing dependencies with `npm ci`. It requires the bundled OpenJDK 25 tools and Windows IExpress. The installer and OpenJDK source archive are written to the project's `release/` folder. This creates a new installer to share; it does not automatically update copies already installed on other computers.

See the repository root README for the Windows launch flow, data storage, API, and limitations.
