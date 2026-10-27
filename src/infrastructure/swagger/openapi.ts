export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Chatbot Backend API',
    version: '0.1.0',
    description: 'Backend foundation. API documentation is available only in development.',
  },
  servers: [{ url: '/', description: 'Current server' }],
  tags: [{ name: 'Health', description: 'Application liveness' }],
  paths: {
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
  },
  components: {
    headers: {
      RequestId: { description: 'Trace ID for this request.', schema: { type: 'string' } },
    },
    schemas: {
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
