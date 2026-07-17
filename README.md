<a id="readme-top"></a>

<div align="center">
  <h1>Immich Contact Sheet</h1>
  <p>Turn an Immich album into a composed, previewable, downloadable contact sheet.</p>

  [![Apache 2.0 License][license-shield]][license-url]
  [![TypeScript][typescript-shield]][typescript-url]
  [![Immich][immich-shield]][immich-url]

  [Explore the code](https://github.com/wispdevon/immich-contact) · [Report a bug](https://github.com/wispdevon/immich-contact/issues) · [Request a feature](https://github.com/wispdevon/immich-contact/issues)
</div>

![Immich Contact Sheet configuration](docs/images/configuration.png)

<details>
  <summary>Table of contents</summary>
  <ol>
    <li><a href="#about-the-project">About the project</a></li>
    <li><a href="#composition-methods">Composition methods</a></li>
    <li><a href="#built-with">Built with</a></li>
    <li><a href="#getting-started">Getting started</a></li>
    <li><a href="#usage">Usage</a></li>
    <li><a href="#docker">Docker</a></li>
    <li><a href="#project-structure">Project structure</a></li>
    <li><a href="#privacy">Privacy</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
  </ol>
</details>

## About the project

Immich Contact Sheet is a focused, self-hosted companion for [Immich](https://immich.app). It reads albums and thumbnails through a least-privilege API key, lays the selected images onto a configurable sheet, and lets you inspect the finished result before downloading it as JPEG or PNG.

It is intentionally separate from the Immich server: there is no database, no account system, and no generated-image storage. Album dates, covers, and metadata come from Immich; composition happens in memory.

Features include:

- Albums sorted by newest image date, with cover thumbnails.
- Balanced automatic grids or fixed row and column counts.
- Default, true-to-ratio, and filmic composition methods.
- Full-color and black-and-white rendering.
- Warm white, middle gray, and black canvases.
- Optional transparent 135 with continuous perforated row strips, 135 without perfs, or 120 film-stock styles with dated edge markings.
- Adjustable output resolution with JPEG and PNG export.
- In-page preview before download.
- Metadata fallback warnings for incomplete Immich assets.
- Structured request and error logs with request IDs.
- Local hot reload and production Docker deployment.

### Standard contact sheet

The default style produces a compact, evenly cropped grid with the selected canvas and export settings.

![Standard generated contact sheet preview](docs/images/standard-contact-sheet-preview.png)

### Filmic contact sheet

Filmic composition can be combined with continuous perforated film stock, black-and-white rendering, transparent PNG output, and dated edge markings.

![Filmic generated contact sheet preview](docs/images/contact-sheet-preview.png)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Composition methods

- **Default** crops each image to a consistent 4:3 tile. This is the compact behavior used by the original version.
- **True to ratio** fits the complete image inside its tile using Immich dimensions and EXIF orientation, so portrait and landscape photographs are not cropped.
- **Filmic** preserves the full frame and turns portrait photographs sideways, like reading portrait exposures on a strip of film. Upside-down 180° frames are normalized to 0°, and 270° frames are normalized to the same 90° reading direction as other portrait frames.

True-to-ratio and filmic generation report how many assets are missing dimensions or orientation metadata. Filmic mode safely falls back to the rendered thumbnail dimensions to detect portrait frames, while true-to-ratio fitting prevents incomplete metadata from aborting the sheet.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Built with

- [Node.js](https://nodejs.org/)
- [TypeScript](https://www.typescriptlang.org/)
- [Express](https://expressjs.com/)
- [Sharp](https://sharp.pixelplumbing.com/)
- [Zod](https://zod.dev/)
- HTML, CSS, and browser JavaScript

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Getting started

### Prerequisites

- Node.js 20 or newer
- An accessible Immich server
- An Immich API key with `album.read`, `asset.read`, and `asset.view` permissions

Create the key from **Immich → Account settings → API Keys**. Use a dedicated read-only key rather than an administrative key.

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/wispdevon/immich-contact.git
   cd immich-contact
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create the local environment file:

   ```bash
   cp .env.example .env
   ```

4. Set `IMMICH_URL` and `IMMICH_API_KEY` in `.env`.

5. Start the hot-reloading development server:

   ```bash
   npm run dev
   ```

6. Open [http://localhost:4001](http://localhost:4001).

Never commit `.env` or expose the Immich API key to browser code. All authenticated Immich traffic is handled by the server.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Usage

1. Select an album. Albums are ordered by their newest image date.
2. Choose a composition method and grid layout.
3. Select color mode, canvas, format, and output width.
4. Generate the preview.
5. Review metadata warnings and the completed sheet.
6. Download the existing preview without rendering it again.

### Scripts

```bash
npm run dev    # Start the hot-reloading development server
npm run check  # Type-check without emitting files
npm test       # Run layout tests
npm run build  # Build production JavaScript
npm run start  # Start the production server
```

### Environment

See [.env.example](.env.example) for the supported variables.

- `IMMICH_URL`: Immich origin, with or without `/api`.
- `IMMICH_API_KEY`: Read-only key for albums, asset search, and thumbnails.
- `PORT`: Server port; the example uses `4001`.
- `MAX_ASSETS`: Maximum images accepted for one generated sheet.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Docker

Build and start the production service:

```bash
docker compose up --build -d
docker compose logs -f contact-sheet
```

Open [http://localhost:4001](http://localhost:4001).

If the app is not attached to Immich's Docker network, `IMMICH_URL` must be reachable from inside the container. `localhost` inside one container does not refer to another container or the Docker host.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Project structure

```text
src/                 Express server, Immich client, and sheet generator
public/              Browser interface and static assets
test/                Grid calculation tests
docs/images/         README screenshots
Dockerfile           Production container image
compose.yaml         Docker Compose deployment
```

Core files:

- [src/server.ts](src/server.ts): routes, validation, logging, and downloads.
- [src/immich.ts](src/immich.ts): Immich client and v3-compatible asset search.
- [src/sheet.ts](src/sheet.ts): image orientation, fitting, and composition.
- [src/grid.ts](src/grid.ts): automatic and fixed grid calculations.
- [public/app.js](public/app.js): album selection, preview, warnings, and download flow.

Immich v3 removed assets from album responses, so this project retrieves album contents through `POST /search/metadata` with EXIF data enabled.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Privacy

Contact sheets are composed in memory and returned to the browser. The application does not save generated sheets to disk or a database. Operational logs include request and album identifiers but exclude the Immich API key and image content.

Read the full [Privacy Policy](PRIVACY.md). Deployment operators remain responsible for environment secrets, TLS, network access, infrastructure logs, and their Immich server.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Roadmap

- [x] Automatic and fixed grids
- [x] Color and black-and-white export
- [x] Preview-before-download workflow
- [x] Album dates and cover thumbnails
- [x] True-to-ratio and filmic composition
- [ ] Optional filenames and capture dates beneath frames
- [ ] PDF and multi-page sheets
- [ ] Saved presets

See the [open issues](https://github.com/wispdevon/immich-contact/issues) for proposed features and known problems.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch: `git checkout -b feat/your-change`.
3. Run `npm run check`, `npm test`, and `npm run build`.
4. Commit using the project style, for example `feat: add sheet captions`.
5. Push the branch and open a pull request.

Please avoid committing `.env`, API keys, generated contact sheets, or private Immich data.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## License

Distributed under the Apache License 2.0. See [LICENSE](LICENSE) for details.

Built by [Devon Labs](https://devonlabs.space).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

[license-shield]: https://img.shields.io/badge/license-Apache%202.0-2f3136.svg?style=for-the-badge
[license-url]: LICENSE
[typescript-shield]: https://img.shields.io/badge/TypeScript-5-3178c6.svg?style=for-the-badge&logo=typescript&logoColor=white
[typescript-url]: https://www.typescriptlang.org/
[immich-shield]: https://img.shields.io/badge/Immich-companion-4250af.svg?style=for-the-badge
[immich-url]: https://immich.app/
