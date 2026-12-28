[![.github/workflows/integration-tests-actions.yml](https://github.com/leinerf/treasure/actions/workflows/integration-tests-actions.yml/badge.svg)](https://github.com/leinerf/treasure/actions/workflows/integration-tests-actions.yml)

[![Types and Lint Check](https://github.com/leinerf/treasure/actions/workflows/types-and-lint-checks-actions.yml/badge.svg)](https://github.com/leinerf/treasure/actions/workflows/types-and-lint-checks-actions.yml)

# Treasure

Treasure is a React and TypeScript application with an Express API and a
PostgreSQL database. It is an Authentication Service that focuses on security. This includes
defense against cross-site scripting(XSS), cross-site request forgery(CSRF), and resource abuse.

## Requirements
- Node.js 26 or newer and npm
- PostgreSQL 15
- Docker with BuildKit, for the Docker image

## Backend Configuration

Create `backend/.env.dev` with the following configuration, replacing the example
values with your own:

```
NODE_ENV="dev"
API_HOST="localhost"
API_PORT=3000
ALLOWED_ORIGINS=http://localhost:5173
API_STATIC_DIR="public"
GMAIL_ADDRESS="example@gmail.com"
GMAIL_APP_PASSWORD="gmail_app_password"
SALT_ROUNDS=10
DB_HOST="localhost"
DB_PORT=5433
DB_USERNAME="postgres"
DB_PASSWORD="password"
DB_NAME="treasure"
APP_BASE_URL=http://localhost:5173
VERIFICATION_CODE_SECRET="your-verification-code-secret"
RESET_PASSWORD_URL=http://localhost:5173/reset-password
ACCESS_TOKEN_SECRET="your-access-token-secret"
REFRESH_TOKEN_SECRET="your-refresh-token-secret"
CSRF_TOKEN_SECRET="your-csrf-token-secret"
```

### Backend Installation

Run from backend to install packages
```
nvm use //uses the proper node version 26.6.0
npm install
```

### Configuring Database
Create database with given name in `backend/.env.dev`
Once your configurations are set you can setup your database with
```
npm run migration_run_dev
```
This will create the required database using the migrations in `infra/db/migrations`

### Backend API Server start
Once you have finished adding environment variables, installing packages with proper node version, and apply database, you can start the backend server with `npm run start:dev`

### Backend Tests, Checks, and Lints

#### Tests
Create a `backend/.env.test` with same values as `backend/.env.dev`. Change the Database settings to be different than your main database so that the tests do not affect the dev, staging, and prod database.

Example test database configuration
```
DB_HOST="localhost"
DB_PORT=5433
DB_USERNAME="postgres"
DB_PASSWORD="password"
DB_NAME="test_treasure"
```

Create database with given name in `backend/.env.test`
Then run `npm run migration_run_test`

If set up properly, you can run `npm run test`. This should return passing tests for all integration/unit testing

Can also run backend in test env `npm run start:test`

#### Checks and Lints
If you want to check if your code follows typescript rules run `npx tsc`.

If you want to check if your code follows linter rules run `npm run lint`. Warnings are considered an error.

### Backend Workflow
The `integration-tests-actions.yml` file should work as long as you update the database name in that file and the `integration-test.env` to match each other.

**TODO (REPO-7):** Update frontend section in readme after refactoring frontend

For local frontend development, create `frontend/.env`:

```
NODE_ENV=dev
DEV_BASE_URL=http://localhost:5173
PROD_BASE_URL=https://example.com
```

These are public frontend values, embedded into the browser bundle. The base
URL is used for password-reset links; set it to the address users will open.
The frontend selects `PROD_BASE_URL` when `NODE_ENV` is `prod`, and
`DEV_BASE_URL` otherwise.

## Local development

From the repository root, install dependencies and apply the database migrations:

```sh
npm ci --prefix backend
npm ci --prefix frontend
npm run migration_run_dev --prefix backend
```

Start the backend and frontend in separate terminals:

```sh
npm run start:dev --prefix backend
```

```sh
npm run dev --prefix frontend
```

Open the URL printed by Vite, normally <http://localhost:5173>. Vite proxies
`/api` requests to the backend on port 3000.

To type-check and build the frontend into `backend/src/app/public`:

```sh
npm run build --prefix frontend
```
**TODO (REPO-6):** This Docker section is out of date. Fix in given ticket
## Build and run the Docker image

The development image builds the frontend and serves it from the backend on
port 3000. Separate build stages keep frontend dependencies, backend TypeScript
source, and backend development dependencies out of the final image. The
backend runs compiled JavaScript. From the repository root:

```sh
docker build -f dev.dockerfile -t treasure-dev \
  --build-arg DEV_BASE_URL=http://localhost:3000 \
  --build-arg PROD_BASE_URL=https://example.com \
  .
```

Both URL build arguments are required, even when only one is used. Change them
to the public addresses appropriate for your environment. The optional
`NODE_ENV` build argument defaults to `dev`; setting it to `prod` selects
`PROD_BASE_URL` in the frontend. Build arguments and frontend values are not
secret. Rebuild the image when they change.

 Before running it, configure `backend/.env.dev` with a database host reachable from the container.
For PostgreSQL running on the host with Docker Desktop, use
`DB_HOST=host.docker.internal` instead of `localhost`. Set `API_PORT=3000`
and `API_STATIC_DIR=public` to match the image.

Build the backend stage to apply migrations, then start the application:

```sh
docker build -f dev.dockerfile --target backend-build -t treasure-migrations .
docker run --rm --env-file backend/.env.dev treasure-migrations \
  npm run migration_run_dev

docker run --rm --name treasure-dev -p 3000:3000 \
  --env-file backend/.env.dev \
  -v treasure-uploads:/app/backend/src/app/public/images \
  treasure-dev
```

Open <http://localhost:3000>. The named volume persists uploaded images across
container restarts when `API_IMG_DIR=images`. The image serves a frontend
snapshot from build time; rebuild it after frontend changes.

The backend currently serves static files without a single-page-app fallback,
so directly opening or refreshing a frontend route such as `/login` may return
404. Start at the root URL instead.

## Tests and lint

```sh
npm test --prefix backend
npm run lint --prefix backend
npm run lint --prefix frontend
```

**TODO (AUTH-18):** put the design doc in the repo and link it from the README