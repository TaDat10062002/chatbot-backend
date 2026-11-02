const errorResponse = (description: string) => ({
  description,
  headers: {
    'X-Request-Id': { $ref: '#/components/headers/RequestId' },
  },
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/ErrorResponse' },
    },
  },
});

const requestIdParameter = {
  name: 'X-Request-Id',
  in: 'header',
  required: false,
  description: 'Optional trace ID. Missing or invalid IDs are replaced with a UUID.',
  schema: { type: 'string', pattern: '^[A-Za-z0-9._-]{1,128}$' },
};

const idParameter = (description: string) => ({
  name: 'id',
  in: 'path',
  required: true,
  description,
  schema: { type: 'string', format: 'uuid' },
});

const sseResponse = {
  description: 'UTF-8 server-sent event stream. Each event has an event name and a JSON data payload.',
  headers: {
    'Cache-Control': { schema: { type: 'string', example: 'no-cache, no-transform' } },
    'X-Request-Id': { $ref: '#/components/headers/RequestId' },
  },
  content: {
    'text/event-stream': {
      schema: { type: 'string' },
      examples: {
        stream: {
          summary: 'Text delta followed by completion',
          value: 'event: delta\ndata: {"text":"Hello"}\n\nevent: done\ndata: {"responseId":"resp_123"}\n\n',
        },
        error: {
          summary: 'Stream error',
          value: 'event: error\ndata: {"code":"STREAM_ERROR","message":"AI response failed"}\n\n',
        },
      },
    },
  },
};

const chatOperation = (operationId: string) => ({
  tags: ['Chat'],
  summary: 'Stream a chat completion using server-sent events',
  description: 'Saves the user message and a processing assistant message, then streams the AI response. The assistant message is marked completed before the done event, or failed if generation or persistence fails. SSE events are delta ({ text }), done ({ responseId }), and error ({ code, message }).',
  operationId,
  parameters: [requestIdParameter],
  requestBody: {
    required: true,
    content: {
      'application/json': {
        schema: { $ref: '#/components/schemas/ChatRequest' },
        example: {
          conversationId: '550e8400-e29b-41d4-a716-446655440000',
          message: { role: 'user', content: 'Explain how server-sent events work.' },
        },
      },
    },
  },
  responses: {
    '200': sseResponse,
    '400': errorResponse('Invalid JSON or chat request.'),
    '404': errorResponse('Conversation not found.'),
    '413': errorResponse('Request payload exceeds the 1 MB JSON body limit.'),
    '429': errorResponse('The AI provider rate limit was reached.'),
    '502': errorResponse('The AI provider is unavailable.'),
    '500': { $ref: '#/components/responses/InternalServerError' },
  },
});

const retryOperation = (operationId: string) => ({
  tags: ['Chat'],
  summary: 'Retry a failed assistant message using server-sent events',
  description: 'Retries the existing failed assistant message without creating a new message. The retry limit is three attempts. SSE events are delta ({ text }), done ({ responseId }), and error ({ code, message }).',
  operationId,
  parameters: [idParameter('Failed assistant message ID.'), requestIdParameter],
  responses: {
    '200': sseResponse,
    '400': errorResponse('Invalid message ID or JSON request.'),
    '404': errorResponse('Message not found or retry limit exceeded.'),
    '409': errorResponse('The message is not in a retryable state or has no original user message.'),
    '429': errorResponse('The AI provider rate limit was reached.'),
    '502': errorResponse('The AI provider is unavailable.'),
    '500': { $ref: '#/components/responses/InternalServerError' },
  },
});

const editOperation = (operationId: string) => ({
  tags: ['Chat'],
  summary: 'Edit a completed user message and stream a replacement assistant response',
  description: 'Only user messages with a completed assistant reply can be edited. Later messages in the conversation are removed before a replacement assistant message is created. A conflict is returned if a later response is still processing. SSE events are delta ({ text }), done ({ responseId }), and error ({ code, message }).',
  operationId,
  parameters: [idParameter('User message ID to edit.'), requestIdParameter],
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
    '200': sseResponse,
    '400': errorResponse('Invalid message ID, JSON, or edit content.'),
    '404': errorResponse('Message not found.'),
    '409': errorResponse('Only user messages in completed turns can be edited, and no later response may be processing.'),
    '429': errorResponse('The AI provider rate limit was reached.'),
    '502': errorResponse('The AI provider is unavailable.'),
    '500': { $ref: '#/components/responses/InternalServerError' },
  },
});

const conversationListParameters = [
  requestIdParameter,
  {
    name: 'limit', in: 'query', required: false,
    description: 'Maximum number of conversations to return.',
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
  },
  {
    name: 'cursor', in: 'query', required: false,
    description: 'Opaque base64 cursor returned in pagination.nextCursor.',
    schema: { type: 'string', minLength: 1, format: 'byte' },
  },
  {
    name: 'search', in: 'query', required: false,
    description: 'Case-insensitive substring search in conversation titles.',
    schema: { type: 'string' },
  },
];

const messageListParameters = [
  idParameter('Conversation ID.'),
  requestIdParameter,
  {
    name: 'limit', in: 'query', required: false,
    description: 'Maximum number of messages to return.',
    schema: { type: 'integer', minimum: 1, maximum: 50, default: 10 },
  },
  {
    name: 'cursor', in: 'query', required: false,
    description: 'Opaque base64 cursor returned in pagination.nextCursor.',
    schema: { type: 'string', minLength: 1, format: 'byte' },
  },
];

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Chatbot Backend API',
    version: '0.1.0',
    description: 'OpenAPI documentation for the Chatbot Backend. Swagger UI and the OpenAPI document are available at /docs and /docs/openapi.json in development mode.',
  },
  servers: [{ url: '/', description: 'Current server' }],
  tags: [
    { name: 'Health', description: 'Application liveness' },
    { name: 'Conversations', description: 'Create, list, retrieve, update, and delete conversations' },
    { name: 'Messages', description: 'Conversation message history' },
    { name: 'Chat', description: 'AI chat completion, retry, and edit operations' },
  ],
  paths: {
    '/api/chat': { post: chatOperation('streamChatCompletion') },
    '/api/retry/{id}': { post: retryOperation('retryChatCompletion') },
    '/api/chat/messages/{id}/edit': { patch: editOperation('editCompletedUserMessage') },
    '/api/v1/chat': { post: chatOperation('streamChatCompletionV1') },
    '/api/v1/retry/{id}': { post: retryOperation('retryChatCompletionV1') },
    '/api/v1/chat/messages/{id}/edit': { patch: editOperation('editCompletedUserMessageV1') },
    '/api/v1/health': {
      get: {
        tags: ['Health'],
        summary: 'Check application liveness',
        description: 'Returns the running process status without querying the database.',
        operationId: 'getHealth',
        parameters: [requestIdParameter],
        responses: {
          '200': {
            description: 'The application is running.',
            headers: { 'X-Request-Id': { $ref: '#/components/headers/RequestId' } },
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/HealthResponse' },
                example: { status: 'ok' },
              },
            },
          },
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/conversations': {
      get: {
        tags: ['Conversations'],
        summary: 'List conversations',
        description: 'Returns conversations ordered by updated_at descending, with cursor pagination and optional title search.',
        operationId: 'listConversations',
        parameters: conversationListParameters,
        responses: {
          '200': {
            description: 'Conversations returned successfully.',
            headers: { 'X-Request-Id': { $ref: '#/components/headers/RequestId' } },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ConversationListResponse' } } },
          },
          '400': errorResponse('Invalid query parameters or cursor.'),
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/conversation': {
      post: {
        tags: ['Conversations'],
        summary: 'Create a conversation',
        description: 'Generates a short title from the initial user message and creates the conversation.',
        operationId: 'createConversation',
        parameters: [requestIdParameter],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CreateConversationRequest' },
              example: { message: 'Help me plan a weekend trip to Da Lat.' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Conversation created successfully.',
            headers: { 'X-Request-Id': { $ref: '#/components/headers/RequestId' } },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ConversationMutationResponse' } } },
          },
          '400': errorResponse('Invalid JSON or request body.'),
          '429': errorResponse('The AI provider rate limit was reached.'),
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/conversation/{id}': {
      parameters: [idParameter('Conversation ID.'), requestIdParameter],
      get: {
        tags: ['Conversations'],
        summary: 'Get a conversation',
        operationId: 'getConversation',
        responses: {
          '200': {
            description: 'Conversation returned successfully.',
            headers: { 'X-Request-Id': { $ref: '#/components/headers/RequestId' } },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ConversationResponse' } } },
          },
          '400': errorResponse('Invalid conversation ID.'),
          '404': errorResponse('Conversation not found.'),
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
      patch: {
        tags: ['Conversations'],
        summary: 'Update a conversation title',
        operationId: 'updateConversation',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/UpdateConversationRequest' },
              example: { title: 'Weekend in Da Lat' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Conversation title updated successfully.',
            headers: { 'X-Request-Id': { $ref: '#/components/headers/RequestId' } },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ConversationMutationResponse' } } },
          },
          '400': errorResponse('Invalid conversation ID or request body.'),
          '404': errorResponse('Conversation not found.'),
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
      delete: {
        tags: ['Conversations'],
        summary: 'Delete a conversation',
        description: 'Deletes the conversation. Related message deletion depends on the database foreign-key behavior.',
        operationId: 'deleteConversation',
        responses: {
          '200': {
            description: 'Conversation deleted successfully.',
            headers: { 'X-Request-Id': { $ref: '#/components/headers/RequestId' } },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/DeleteConversationResponse' } } },
          },
          '400': errorResponse('Invalid conversation ID.'),
          '404': errorResponse('Conversation not found.'),
          '500': { $ref: '#/components/responses/InternalServerError' },
        },
      },
    },
    '/api/v1/conversation/{id}/messages': {
      get: {
        tags: ['Messages'],
        summary: 'List messages in a conversation',
        description: 'Returns messages ordered by created_at descending, with cursor pagination.',
        operationId: 'listConversationMessages',
        parameters: messageListParameters,
        responses: {
          '200': {
            description: 'Messages returned successfully.',
            headers: { 'X-Request-Id': { $ref: '#/components/headers/RequestId' } },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/MessageListResponse' } } },
          },
          '400': errorResponse('Invalid conversation ID, query parameters, or cursor.'),
          '404': errorResponse('Conversation not found.'),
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
      HealthResponse: {
        type: 'object', required: ['status'],
        properties: { status: { type: 'string', enum: ['ok'] } },
      },
      Conversation: {
        type: 'object', additionalProperties: false,
        required: ['id', 'title', 'created_at', 'updated_at'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          title: { type: 'string' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      Message: {
        type: 'object', additionalProperties: false,
        required: ['id', 'conversation_id', 'role', 'content', 'status', 'reply_to_message_id', 'retry_time', 'created_at', 'updated_at'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          conversation_id: { type: 'string', format: 'uuid' },
          role: { type: 'string', enum: ['user', 'assistant'] },
          content: { type: 'string' },
          status: { type: 'string', enum: ['processing', 'completed', 'failed'], nullable: true },
          reply_to_message_id: { type: 'string', format: 'uuid', nullable: true },
          retry_time: { type: 'integer', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      Pagination: {
        type: 'object', additionalProperties: false,
        required: ['limit', 'nextCursor', 'hasMore'],
        properties: {
          limit: { type: 'integer' },
          nextCursor: { type: 'string', nullable: true, description: 'Opaque base64 cursor for the next page.' },
          hasMore: { type: 'boolean' },
        },
      },
      ChatMessage: {
        type: 'object', additionalProperties: false,
        required: ['role', 'content'],
        properties: {
          role: { type: 'string', enum: ['user'] },
          content: { type: 'string', minLength: 1, maxLength: 2000 },
        },
      },
      ChatRequest: {
        type: 'object', additionalProperties: false,
        required: ['conversationId', 'message'],
        properties: {
          conversationId: { type: 'string', format: 'uuid' },
          message: { $ref: '#/components/schemas/ChatMessage' },
        },
      },
      CreateConversationRequest: {
        type: 'object', required: ['message'],
        properties: { message: { type: 'string', minLength: 1, description: 'Initial user message used to generate the conversation title.' } },
      },
      UpdateConversationRequest: {
        type: 'object', required: ['title'],
        properties: { title: { type: 'string', minLength: 1 } },
      },
      EditMessageRequest: {
        type: 'object', additionalProperties: false,
        required: ['content'],
        properties: { content: { type: 'string', minLength: 1, maxLength: 2000 } },
      },
      ConversationListResponse: {
        type: 'object', required: ['success', 'data', 'pagination', 'message', 'requestId'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          data: { type: 'array', items: { $ref: '#/components/schemas/Conversation' } },
          pagination: { $ref: '#/components/schemas/Pagination' },
          message: { type: 'string', example: 'Get conversations list successfully' },
          requestId: { type: 'string' },
        },
      },
      ConversationResponse: {
        type: 'object', required: ['success', 'data', 'message', 'requestId'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          data: { $ref: '#/components/schemas/Conversation' },
          message: { type: 'string' },
          requestId: { type: 'string' },
        },
      },
      ConversationMutationResponse: {
        type: 'object', required: ['success', 'data', 'message', 'requestId'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          data: {
            type: 'object', required: ['id', 'title'],
            properties: {
              id: { type: 'string', format: 'uuid' },
              title: { type: 'string' },
            },
          },
          message: { type: 'string' },
          requestId: { type: 'string' },
        },
      },
      DeleteConversationResponse: {
        type: 'object', required: ['success', 'id', 'message', 'requestId'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          id: { type: 'string', format: 'uuid' },
          message: { type: 'string', example: 'Deleted conversation successfully' },
          requestId: { type: 'string' },
        },
      },
      MessageListResponse: {
        type: 'object', required: ['success', 'data', 'message', 'pagination', 'requestId'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          data: { type: 'array', items: { $ref: '#/components/schemas/Message' } },
          message: { type: 'string', example: 'Get list of messages successfully' },
          pagination: { $ref: '#/components/schemas/Pagination' },
          requestId: { type: 'string' },
        },
      },
      ErrorResponse: {
        type: 'object', additionalProperties: false,
        required: ['success', 'error', 'requestId'],
        properties: {
          success: { type: 'boolean', enum: [false] },
          error: {
            type: 'object', required: ['code', 'message'],
            properties: {
              code: { type: 'string', enum: ['BAD_REQUEST', 'VALIDATION_ERROR', 'UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'CONFLICT', 'PAYLOAD_TOO_LARGE', 'UNSUPPORTED_MEDIA_TYPE', 'TOO_MANY_REQUESTS', 'DATABASE_ERROR', 'INTERNAL_SERVER_ERROR', 'SERVICE_UNAVAILABLE', 'RETRY_LIMIT_EXCEEDED'] },
              message: { type: 'string' },
              details: { description: 'Optional safe structured details, such as validation issues.' },
            },
          },
          requestId: { type: 'string' },
        },
      },
    },
    responses: {
      InternalServerError: {
        ...errorResponse('An unexpected server or database error occurred.'),
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ErrorResponse' },
            example: {
              success: false,
              error: { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' },
              requestId: '550e8400-e29b-41d4-a716-446655440000',
            },
          },
        },
      },
    },
  },
};
