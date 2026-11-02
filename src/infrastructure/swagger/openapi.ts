export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Chatbot Backend API',
    version: '0.1.0',
    description: 'Backend foundation. API documentation is available only in development.',
  },
  servers: [{ url: '/', description: 'Current server' }],
  tags: [
    { name: 'Health', description: 'Application liveness' },
    { name: 'Conversations', description: 'Conversation resources' },
    { name: 'Messages', description: 'Message resources' },
    { name: 'Chat', description: 'AI chat completion resources' },
  ],
  paths: {
    '/api/chat': {
      post: {
        tags: ['Chat'],
        summary: 'Stream a chat completion using server-sent events',
        description: 'Creates an empty assistant message with status processing before requesting the OpenAI stream. Updates that same message to completed with its content before sending done, or attempts to mark it failed on a generation or persistence error. Empty assistant placeholders are excluded from the model context.',
        operationId: 'streamChatCompletion',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ChatRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'SSE stream containing delta, done, or error events.',
            content: {
              'text/event-stream': { schema: { type: 'string' } },
            },
          },
          '400': { description: 'Invalid chat request.' },
          '404': { description: 'Conversation not found.' },
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/retry/{id}': {
      post: {
        tags: ['Chat'],
        summary: 'Retry a failed assistant message using server-sent events',
        description: 'Retries the same failed assistant message without creating new messages. The message returns to processing while OpenAI streams, then follows the same completed or failed lifecycle as a new chat request.',
        operationId: 'retryChatCompletion',
        parameters: [{
          name: 'id',
          in: 'path',
          required: true,
          description: 'Failed assistant message ID.',
          schema: { type: 'string', format: 'uuid' },
        }],
        responses: {
          '200': {
            description: 'SSE stream containing delta, done, or error events.',
            content: {
              'text/event-stream': { schema: { type: 'string' } },
            },
          },
          '400': { description: 'Invalid assistant message ID.' },
          '404': { description: 'Message not found or retry limit exceeded.' },
          '409': { description: 'The message is not in a retryable state.' },
          '429': { description: 'The AI provider rate limit was reached.' },
          '502': { description: 'The AI provider is unavailable.' },
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/chat/messages/{id}/edit': {
      patch: {
        tags: ['Chat'],
        summary: 'Edit a completed user message and stream a new assistant response',
        description: 'Accepts edits only for user messages with a completed assistant response. Removes all later messages in the conversation before creating a replacement assistant message in processing state. Returns the same SSE delta, done, and error events as chat. Returns a conflict if a later response is still processing.',
        operationId: 'editCompletedUserMessage',
        parameters: [{
          name: 'id',
          in: 'path',
          required: true,
          description: 'User message ID to edit.',
          schema: { type: 'string', format: 'uuid' },
        }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/EditMessageRequest' },
              example: { content: 'Updated user message' },
            },
          },
        },
        responses: {
          '200': {
            description: 'SSE stream containing delta, done, or error events.',
            content: {
              'text/event-stream': { schema: { type: 'string' } },
            },
          },
          '400': { description: 'Invalid message ID or edit content.' },
          '404': { description: 'Message or conversation not found.' },
          '409': { description: 'The message is not from a completed turn, or a later response is processing.' },
          '429': { description: 'The AI provider rate limit was reached.' },
          '502': { description: 'The AI provider is unavailable.' },
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/health': {
      get: {
        tags: ['Health'],
        summary: 'Check application liveness',
        description: 'Returns the running process status. Does not query the database.',
        operationId: 'getHealth',
        parameters: [{
          name: 'X-Request-Id',
          in: 'header',
          required: false,
          description: 'Optional trace ID. Missing or invalid IDs are replaced with a UUID.',
          schema: { type: 'string', pattern: '^[A-Za-z0-9._-]{1,128}$' },
        }],
        responses: {
          '200': {
            description: 'The application is running.',
            headers: {
              'X-Request-Id': { $ref: '#/components/headers/RequestId' },
            },
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['status'],
                  properties: { status: { type: 'string', enum: ['ok'] } },
                },
                example: { status: 'ok' },
              },
            },
          },
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/conversation/{id}/messages': {
      get: {
        tags: ['Messages'],
        summary: 'List conversation messages',
        operationId: 'getConversationMessages',
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            description: 'Conversation ID.',
            schema: { type: 'string', format: 'uuid' },
          },
          {
            name: 'limit',
            in: 'query',
            required: false,
            description: 'Maximum number of messages to return.',
            schema: {
              type: 'integer',
              minimum: 1,
              maximum: 100,
              default: 20,
            },
          },
          {
            name: 'before',
            in: 'query',
            required: false,
            description: 'Return messages created before this timestamp.',
            schema: { type: 'string', format: 'date-time' },
          },
        ],
        responses: {
          '200': { description: 'Conversation messages returned successfully.' },
          '400': { description: 'Invalid path or query parameters.' },
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/conversation/{id}': {
      patch: {
        tags: ['Conversations'],
        summary: 'Update a conversation title',
        operationId: 'updateConversation',
        parameters: [{
          name: 'id',
          in: 'path',
          required: true,
          description: 'Conversation ID.',
          schema: { type: 'string', format: 'uuid' },
        }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title'],
                properties: {
                  title: { type: 'string', minLength: 1 },
                },
              },
              example: { title: 'Updated conversation title' },
            },
          },
        },
        responses: {
          '200': { description: 'Conversation title updated successfully.' },
          '400': { description: 'Invalid path parameters or request body.' },
          '404': { description: 'Conversation not found.' },
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
  },
  components: {
    headers: {
      RequestId: { description: 'Trace ID for this request.', schema: { type: 'string' } },
    },
    schemas: {
      ChatMessage: {
        type: 'object',
        additionalProperties: false,
        required: ['role', 'content'],
        properties: {
          role: { type: 'string', enum: ['user'] },
          content: { type: 'string', minLength: 1, maxLength: 2000 },
        },
      },
      ChatRequest: {
        type: 'object',
        additionalProperties: false,
        required: ['conversationId', 'message'],
        properties: {
          conversationId: { type: 'string', format: 'uuid' },
          message: { $ref: '#/components/schemas/ChatMessage' },
        },
      },
      EditMessageRequest: {
        type: 'object',
        additionalProperties: false,
        required: ['content'],
        properties: {
          content: { type: 'string', minLength: 1, maxLength: 2000 },
        },
      },
      ErrorResponse: {
        type: 'object',
        required: ['success', 'error', 'requestId'],
        properties: {
          success: { type: 'boolean', enum: [false] },
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: {
                description: 'Safe structured details for operational errors, when available.',
              },
            },
          },
          requestId: { type: 'string' },
        },
      },
    },
    responses: {
      InternalServerError: {
        description: 'An unexpected server error occurred.',
        headers: {
          'X-Request-Id': { $ref: '#/components/headers/RequestId' },
        },
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
            example: {
              success: false,
              error: {
                code: 'INTERNAL_SERVER_ERROR',
                message: 'Internal server error',
              },
              requestId: '550e8400-e29b-41d4-a716-446655440000',
            },
          },
        },
      },
    },
  },
};
