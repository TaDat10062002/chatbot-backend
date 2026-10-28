import { Router } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from '@/infrastructure/swagger/openapi.js';

export const swaggerRoutes = Router();

// Keep CSP protection, but allow local HTTP assets without upgrading to HTTPS.
swaggerRoutes.use(helmet.contentSecurityPolicy({
  directives: { upgradeInsecureRequests: null },
}));

swaggerRoutes.get('/openapi.json', (_req, res) => {
  res.json(openApiDocument);
});

const options = {
  customSiteTitle: 'Chatbot Backend API',
  swaggerOptions: {
    url: '/docs/openapi.json',
    validatorUrl: null,
  },
};

swaggerRoutes.use(swaggerUi.serveFiles(undefined, options));
swaggerRoutes.get('/', swaggerUi.setup(null, options));
