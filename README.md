# Sardi Saathi

Sardi Saathi helps families care for older relatives during cold-weather and air-quality risks. Families can share multilingual check-ins, see household-specific winter guidance, and coordinate around alerts in one dashboard. The goal is to make it easier to notice a potential problem early and agree on a practical next step—not to diagnose or replace professional medical care.

## What it does

- Shows household members' check-in status, winter plans, and hourly guidance.
- Tailors guidance using member profiles and preferences, including preferred language and clothing style.
- Processes check-in messages for safety signals, updates the household plan, and raises alerts when appropriate.
- Lets family members acknowledge or escalate alerts, with an audit trail of key actions.
- Includes good-day, bad-day, and AQI-spike scenarios for demonstrating the experience.

## How AWS fits

The web dashboard calls an API Gateway REST API. AWS Lambda functions handle household login and preferences, dashboard reads, check-ins, scenario replay, and alert actions. Amazon DynamoDB stores household profiles, plans, snapshots, alerts, and audit events. Amazon SNS publishes alert messages, and Amazon Bedrock (configured for Amazon Nova Lite) can generate contextual guidance. Safety rules in the backend provide a deterministic safety floor around generated recommendations.

The repository also includes a local demo API backed by sample scenario data. It runs without AWS resources; its state is in memory and resets when the Next.js server restarts. The scenario data is for demonstration, not a live weather or air-quality feed.

## Repository layout

```text
apps/web/       Next.js dashboard and local demo API
services/       AWS Lambda handlers and AWS SAM template
shared/         Shared TypeScript types and scenario fixtures
WriteUP/        Short project overview
```

## Run the local demo

### Prerequisites

- Node.js 22 or later and npm

### Start the web app

From the repository root, install the web dependencies:

```bash
cd apps/web
npm ci
```

Create `apps/web/.env.local` with:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:3000/api
NEXT_PUBLIC_HOUSEHOLD_ID=demo-sharma-family
```

The local API URL routes the dashboard to the Next.js demo endpoints. Start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Choose a scenario to populate the dashboard, then try check-ins and alert actions. The demo household uses sample data; changes are not persisted across server restarts.

Useful web commands, run from `apps/web/`:

```bash
npm run lint
npm run build
npm run start
```

<h2 class="emoji">Demo Video</h2>
<p><em>(https://youtu.be/73RiSikytjQ)</em></p>


## Deploy the AWS backend

The backend is deployed separately from the web app using [AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/what-is-sam.html).

### Prerequisites

- Node.js 22 or later and npm
- AWS CLI configured with credentials and permissions to create the resources in `services/template.yaml`
- AWS SAM CLI
- Access to the configured Amazon Bedrock model in the deployment region for AI-generated guidance

From the repository root:

```bash
cd services
npm install
sam build
sam deploy --guided
```

Follow the guided deployment prompts. The template creates an API Gateway API, Lambda functions, a DynamoDB table, and an SNS topic. After deployment, copy the stack's `ApiUrl` output. To receive email alerts, subscribe the appropriate addresses to the created SNS topic and confirm each subscription; the template creates the topic but does not configure subscribers.

Set the web app's `NEXT_PUBLIC_API_URL` to the deployed `ApiUrl` (without a trailing slash), then rebuild and deploy the frontend. `NEXT_PUBLIC_HOUSEHOLD_ID` is optional and defaults to `demo-sharma-family`.

The SAM template configures `MODEL_PROVIDER=bedrock` and `BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0`. Bedrock model availability and permissions are region-specific. The backend can also run with `MODEL_PROVIDER=rules-only`; see `services/src/lib/llm.ts` for supported provider settings.

## Checks

Run the web lint and production build from `apps/web/`:

```bash
npm run lint
npm run build
```

The services package does not currently define an `npm test` suite. Its standalone safety and agent demonstrations can be run from `services/`:

```bash
npm exec tsx -- src/safety/test-safety.ts
npm exec tsx -- src/test-agents.ts
```

## Safety note

**Sardi Saathi is a family coordination and winter-safety demo, not a medical device, diagnostic tool, or emergency-response service. Its guidance may be incomplete or incorrect. For urgent symptoms or emergencies, contact local emergency services or a qualified healthcare professional.**
