# Graph Report - backend  (2026-11-01)

## Corpus Check
- Corpus is ~13,830 words - fits in a single context window. You may not need a graph.

## Summary
- 344 nodes · 635 edges · 20 communities (14 shown, 6 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 36 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Dependencies and Swagger
- Supabase Data Access
- Express Core and Errors
- SSE and Route Controllers
- Conversation and Message APIs
- Architecture and Chat Rules
- Logging and Type Sync
- Environment and OpenAI
- Chat Orchestration
- TypeScript Build Config
- Chat Controller Tests
- Package Scripts
- Test TypeScript Config
- Repository Governance
- Error Logging Policy
- Postman Globals
- Express Type Augmentation
- Postman CLI Policy

## God Nodes (most connected - your core abstractions)
1. `express` - 21 edges
2. `AppError` - 16 edges
3. `compilerOptions` - 15 edges
4. `vitest` - 13 edges
5. `zod` - 10 edges
6. `errorMiddleware()` - 10 edges
7. `scripts` - 9 edges
8. `errorMetadata()` - 9 edges
9. `ERROR_CODES` - 9 edges
10. `openAIService` - 8 edges

## Surprising Connections (you probably didn't know these)
- `Module Business Logic Ownership` --semantically_similar_to--> `Feature-Local Ownership`  [INFERRED] [semantically similar]
  src/services/README.md → BACKEND_ARCHITECTURE_PLAN.md
- `OpenAI Responses API Adapter` --semantically_similar_to--> `OpenAI Integration Adapter`  [INFERRED] [semantically similar]
  src/services/README.md → BACKEND_ARCHITECTURE_PLAN.md
- `createErrorTestApp()` --indirect_call--> `errorMiddleware()`  [INFERRED]
  tests/error-middleware.test.ts → src/shared/middleware/error-middleware.ts
- `createErrorTestApp()` --indirect_call--> `notFoundMiddleware()`  [INFERRED]
  tests/error-middleware.test.ts → src/shared/middleware/not-found.middleware.ts
- `createErrorTestApp()` --indirect_call--> `requestIdMiddleware()`  [INFERRED]
  tests/error-middleware.test.ts → src/shared/middleware/request-id.middleware.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Layered Backend Dependency Flow** — backend_architecture_plan_http_request_flow, backend_architecture_plan_feature_local_ownership, backend_architecture_plan_openai_integration_adapter, backend_architecture_plan_postgresql_supabase [EXTRACTED 1.00]
- **Approved Chat Streaming Lifecycle** — backend_architecture_plan_chat_sse_endpoints, backend_architecture_plan_chat_context_construction, backend_architecture_plan_assistant_message_lifecycle, backend_architecture_plan_chat_retry_flow, backend_architecture_plan_chat_repository_ownership [EXTRACTED 1.00]
- **Integration Boundary Governance** — agents_third_party_service_boundary, src_services_readme_integration_call_flow, src_services_readme_module_business_logic_ownership, src_services_readme_openai_responses_api_adapter [INFERRED 0.85]

## Communities (20 total, 6 thin omitted)

### Community 0 - "Dependencies and Swagger"
Cohesion: 0.05
Nodes (50): dependencies, cors@^2.8.6, express@^5.3.0, helmet@^8.3.0, @prisma/client@^7.10.1, @supabase/server@^1.9.2, @supabase/supabase-js@^2.118.0, winston@^3.19.0 (+42 more)

### Community 1 - "Supabase Data Access"
Cohesion: 0.07
Nodes (22): CompositeTypes, Constants, Database, DatabaseWithoutInternals, DefaultSchema, Enums, Json, Tables (+14 more)

### Community 2 - "Express Core and Errors"
Cohesion: 0.14
Nodes (26): express, zod, createApp(), logger, AppError, AppErrorOptions, isAppError(), ERROR_CODES (+18 more)

### Community 3 - "SSE and Route Controllers"
Cohesion: 0.11
Nodes (20): errorMetadata(), chat(), chatController, ChatStreamEvent, ChatStreamResult, handleChatStream(), retry(), writeSse() (+12 more)

### Community 4 - "Conversation and Message APIs"
Cohesion: 0.13
Nodes (19): conversationController, conversationRoutes, conversationService, controllerMessage, createConversation, createConversationSchema, CursorData, cursorSchema (+11 more)

### Community 5 - "Architecture and Chat Rules"
Cohesion: 0.09
Nodes (18): Supabase Admin Data Access, Third-Party Service Boundary, Assistant Message Lifecycle, Approved Chat API Exception, Chat Context Construction, Chat Retry Flow, Chat SSE Endpoints, Express Request Lifecycle (+10 more)

### Community 6 - "Logging and Type Sync"
Cohesion: 0.12
Nodes (14): dotenv@^18.0.9, winston-daily-rotate-file@^5.0.0, dotenv, winston-daily-rotate-file, databaseTypes, outputFile, projectId, projectRoot (+6 more)

### Community 7 - "Environment and OpenAI"
Cohesion: 0.13
Nodes (13): openai@^7.45.1, vitest@^5.0.5, openai, vitest, env, envSchema, result, openAIService (+5 more)

### Community 8 - "Chat Orchestration"
Cohesion: 0.13
Nodes (15): CHAT_DEVELOPER_PROMPT, chatService, createStream(), failAssistantMessage(), mapOpenAIError(), prepareChat(), retry(), startChatStream() (+7 more)

### Community 9 - "TypeScript Build Config"
Cohesion: 0.11
Nodes (17): compilerOptions, esModuleInterop, exactOptionalPropertyTypes, forceConsistentCasingInFileNames, module, moduleResolution, noUncheckedIndexedAccess, outDir (+9 more)

### Community 10 - "Chat Controller Tests"
Cohesion: 0.18
Nodes (9): app, createChatStream, createMessage, findConversationById, findMessageById, getRecentMessages, input, StreamEvent (+1 more)

### Community 11 - "Package Scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:generate, db:pull, dev, start, sync-database, test (+1 more)

### Community 12 - "Test TypeScript Config"
Cohesion: 0.25
Nodes (7): ./tsconfig.json, compilerOptions, noEmit, rootDir, exclude, extends, include

### Community 13 - "Repository Governance"
Cohesion: 0.29
Nodes (3): Architecture Source of Truth Policy, Backend Technology Stack, Environment Validation

## Knowledge Gaps
- **91 isolated node(s):** `name`, `version`, `private`, `description`, `type` (+86 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 126 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What connects `name`, `version`, `private` to the rest of the system?**
  _91 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dependencies and Swagger` be split into smaller, more focused modules?**
  _Cohesion score 0.05224963715529753 - nodes in this community are weakly interconnected._
- **Should `Supabase Data Access` be split into smaller, more focused modules?**
  _Cohesion score 0.07308970099667775 - nodes in this community are weakly interconnected._
- **Should `Express Core and Errors` be split into smaller, more focused modules?**
  _Cohesion score 0.13630229419703105 - nodes in this community are weakly interconnected._
- **Should `SSE and Route Controllers` be split into smaller, more focused modules?**
  _Cohesion score 0.11396011396011396 - nodes in this community are weakly interconnected._
- **Should `Conversation and Message APIs` be split into smaller, more focused modules?**
  _Cohesion score 0.12535612535612536 - nodes in this community are weakly interconnected._
- **Should `Architecture and Chat Rules` be split into smaller, more focused modules?**
  _Cohesion score 0.09333333333333334 - nodes in this community are weakly interconnected._