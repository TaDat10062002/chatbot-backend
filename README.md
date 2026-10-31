# AI Chatbot Backend

A production-oriented backend for an AI chat application, built with TypeScript and Express. The project demonstrates modular backend architecture, streaming AI responses, structured data access, request validation, observability, and secure application configuration.

## Highlights

- AI-powered response generation through a dedicated integration layer
- Streaming response support for responsive chat experiences
- Conversation and message management
- Message retry support
- Modular, feature-oriented application structure
- Runtime request validation and centralized error handling
- Correlated request logging and rotating log files
- Security-focused HTTP middleware and configurable CORS
- Development API documentation support
- Strict TypeScript configuration for safer refactoring

## Architecture

The application uses clear technical boundaries so HTTP concerns, application coordination, data access, and external integrations can evolve independently.

```mermaid
flowchart LR
    Client[Client Application] --> Middleware[Shared Middleware]
    Middleware --> Routes[Routes]
    Routes --> Controllers[Controllers]
    Controllers --> Services[Application Services]
    Services --> Repositories[Repositories]
    Services --> Integrations[Integration Services]
    Repositories --> DataPlatform[(PostgreSQL / Supabase)]
    Integrations --> AIProvider[AI Provider]
    Config[Validated Configuration] --> Middleware
    Config --> Repositories
    Config --> Integrations
```

### Responsibilities

| Layer | Responsibility |
| --- | --- |
| Routes | Register HTTP routes and attach middleware. |
| Controllers | Translate HTTP requests and service results into HTTP responses. |
| Services | Coordinate application-level capabilities without depending on HTTP objects. |
| Repositories | Abstract data access behind feature-focused interfaces. |
| Integration services | Isolate third-party SDK and API communication. |
| Middlewares | Provide shared request processing, validation, security, and error handling. |
| Configuration | Validate and expose application and environment settings. |

## Tech Stack

| Area | Technology |
| --- | --- |
| Runtime | Node.js 22+ |
| Language | TypeScript |
| Web framework | Express 5 |
| Database platform | PostgreSQL with Supabase |
| AI integration | OpenAI SDK |
| Validation | Zod |
| Logging | Winston with daily rotation |
| Security | Helmet and CORS |
| API documentation | OpenAPI and Swagger UI |

## Project Structure

```text
src/
├── config/          # Validated application configuration
├── infrastructure/  # Database, logging, and documentation adapters
├── modules/         # Feature-oriented routes, controllers, services, and repositories
├── routes/          # Application route composition
├── services/        # Third-party integration services
├── shared/          # Shared errors, middleware, and types
├── types/           # Application-level TypeScript types
├── utils/           # Reusable utilities
└── validation/      # Runtime validation schemas
```

## Getting Started

### Prerequisites

- Node.js 22.12 or later
- npm
- A Supabase project
- Access to an AI provider supported by the integration layer

### Local Development

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local `.env` file and provide the required configuration and credentials for your environment. Never commit secret values.

3. Start the development server:

   ```bash
   npm run dev
   ```

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the development server with file watching. |
| `npm run build` | Compile the TypeScript project for production. |
| `npm start` | Run the compiled application. |
| `npm run typecheck` | Check types without emitting build output. |

## Engineering Focus

This repository is presented as a backend engineering portfolio project. Its public documentation intentionally focuses on technical architecture, separation of concerns, maintainability, security, and developer experience.
