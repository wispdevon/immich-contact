# Immich Contact Sheet

Immich Contact Sheet is a self-hosted companion app that turns an Immich album into a clean, downloadable JPEG or PNG contact sheet. It uses Immich's read-only API, provides balanced or fixed grid layouts, and previews each result before download.

## Features

- Browse Immich albums in newest-photo-first order.
- Preview the selected album's cover thumbnail.
- Generate balanced automatic grids or configure rows and columns.
- Render in full color or black and white.
- Choose a warm white or black canvas.
- Export JPEG or PNG at adjustable resolutions.
- Preview the finished sheet before downloading it.
- Process thumbnails concurrently without retaining generated sheets.
- Use structured request and error logs with request IDs.
- Run locally with hot reload or deploy with Docker Compose.

## Tech Stack

- Node.js 20+
- TypeScript
- Express 5
- Sharp
- Zod
- Vanilla HTML, CSS, and JavaScript

## Getting Started

Install dependencies:

```bash
npm install
```

Create environment variables:

```bash
cp .env.example .env
```

In Immich, open **Account settings → API Keys** and create a read-only key with `album.read`, `asset.read`, and `asset.view` permissions. Add the Immich URL and key to `.env`.

Start the development server:

```bash
npm run dev
```

Open [http://localhost:4001](http://localhost:4001).

## Scripts

```bash
npm run dev    # Start the hot-reloading development server
npm run check  # Type-check without emitting files
npm test       # Run layout tests
npm run build  # Build production JavaScript
npm run start  # Start the production server
```

## Environment

See [.env.example](.env.example) for the full set of supported variables.

Important variables:

- `IMMICH_URL`: Immich server origin, with or without `/api`.
- `IMMICH_API_KEY`: Read-only API key used for albums, asset search, and thumbnails.
- `PORT`: Local server port. The example uses `4001`.
- `MAX_ASSETS`: Maximum number of images accepted for one sheet.

Never commit `.env` or expose the Immich API key to browser code. All authenticated Immich requests are made by the server.

## Project Structure

```text
src/                 Express server, Immich client, and sheet generator
public/              Browser interface and static assets
test/                Grid calculation tests
Dockerfile           Production container image
compose.yaml         Docker Compose deployment
```

Core files:

- [src/server.ts](src/server.ts): HTTP routes, input validation, logging, and downloads.
- [src/immich.ts](src/immich.ts): Immich API client and v3-compatible album asset search.
- [src/sheet.ts](src/sheet.ts): Thumbnail processing and contact-sheet composition.
- [src/grid.ts](src/grid.ts): Automatic and fixed grid calculations.
- [public/app.js](public/app.js): Album selection, preview, and browser download flow.

## Docker

Build and run the production image:

```bash
docker compose up --build -d
```

Open [http://localhost:4001](http://localhost:4001). Follow logs with:

```bash
docker compose logs -f contact-sheet
```

If the app is not attached to Immich's Docker network, `IMMICH_URL` must be reachable from inside the container. Do not use `localhost` to refer to a different container.

## Data and Privacy

The app reads album metadata and thumbnails from the configured Immich server. Generated contact sheets are composed in memory, returned to the browser, and not stored by the application. Operational logs include request and album identifiers but do not include the Immich API key or image content.

See [PRIVACY.md](PRIVACY.md) for the full privacy policy. Deployment operators are responsible for protecting environment variables, transport security, access logs, and their Immich server.

## Development Notes

- Immich v3 removed assets from album responses. Album assets are retrieved through `POST /search/metadata`.
- Keep API credentials and authenticated requests on the server.
- Preserve bounded thumbnail concurrency when changing generation behavior.
- Run `npm run check`, `npm test`, and `npm run build` before deployment.

## License

Immich Contact Sheet is licensed under the [Apache License 2.0](LICENSE).

Built by [Devon Labs](https://devonlabs.space).
