import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Swagger configuration
const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Business Management System - Management API',
      version: '2.0.0',
      description: `
        ## Модерна система за управление на верига магазини за осветителни тела
        
        Тази API система предоставя пълна функционалност за управление на:
        - 🏪 **Магазини и складове**
        - 👥 **Потребители и служители**
        - 💡 **Продукти и осветителни тела**
        - 🛒 **Клиенти и поръчки**
        - 📊 **Аналитика и отчети**
        - 🔄 **Real-time актуализации**
        
        ### Функционалности:
        - JWT Authentication & Authorization
        - Role-based Access Control (Admin, Manager, Employee, Customer)
        - Real-time notifications with Socket.IO
        - Advanced caching with Redis
        - File upload support
        - Comprehensive logging
        - Rate limiting and security
        - Inventory management
        - Order processing
        - Customer loyalty programs
        - Analytics and reporting
        
        ### Технологии:
        - Node.js + Express.js
        - MongoDB + Mongoose
        - Redis for caching
        - Socket.IO for real-time features
        - JWT for authentication
        - Multer for file uploads
        - Winston for logging
      `,
      termsOfService: 'https://example.com/terms',
      contact: {
        name: 'API Support',
        email: 'support@lightingstore.com',
        url: 'https://lightingstore.com/support'
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT'
      },
    },
    servers: [
      {
        url: process.env.NODE_ENV === 'production' 
          ? 'https://api.lightingstore.com/api/v2'
          : `http://localhost:${process.env.PORT || 5000}/api/v2`,
        description: process.env.NODE_ENV === 'production' ? 'Production server' : 'Development server'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter JWT token in format: Bearer <token>'
        }
      },
      schemas: {
        // User schemas
        User: {
          type: 'object',
          required: ['username', 'email', 'password', 'firstName', 'lastName', 'role'],
          properties: {
            _id: { type: 'string', description: 'User ID' },
            username: { type: 'string', minLength: 3, maxLength: 30 },
            email: { type: 'string', format: 'email' },
            firstName: { type: 'string', minLength: 2, maxLength: 50 },
            lastName: { type: 'string', minLength: 2, maxLength: 50 },
            phone: { type: 'string' },
            role: { 
              type: 'string', 
              enum: ['admin', 'manager', 'employee', 'customer'],
              description: 'User role determining permissions'
            },
            storeId: { type: 'string', description: 'Associated store ID (for employees)' },
            avatar: { type: 'string', description: 'Avatar image URL' },
            isActive: { type: 'boolean', default: true },
            lastLoginAt: { type: 'string', format: 'date-time' },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' }
          }
        },
        
        // Store schemas
        Store: {
          type: 'object',
          required: ['name', 'address', 'phone', 'email'],
          properties: {
            _id: { type: 'string' },
            name: { type: 'string', minLength: 3, maxLength: 100 },
            description: { type: 'string', maxLength: 500 },
            address: {
              type: 'object',
              properties: {
                street: { type: 'string' },
                city: { type: 'string' },
                state: { type: 'string' },
                postalCode: { type: 'string' },
                country: { type: 'string', default: 'Bulgaria' }
              }
            },
            phone: { type: 'string' },
            email: { type: 'string', format: 'email' },
            manager: { type: 'string', description: 'Manager user ID' },
            openingHours: {
              type: 'object',
              additionalProperties: {
                type: 'object',
                properties: {
                  open: { type: 'string' },
                  close: { type: 'string' },
                  closed: { type: 'boolean' }
                }
              }
            },
            isActive: { type: 'boolean', default: true },
            createdAt: { type: 'string', format: 'date-time' }
          }
        },
        
        // Product schemas
        Product: {
          type: 'object',
          required: ['name', 'sku', 'category', 'price'],
          properties: {
            _id: { type: 'string' },
            name: { type: 'string', minLength: 3, maxLength: 200 },
            description: { type: 'string', maxLength: 2000 },
            sku: { type: 'string', description: 'Unique product code' },
            category: { 
              type: 'string',
              enum: ['chandeliers', 'pendant_lights', 'table_lamps', 'floor_lamps', 'wall_lights', 'outdoor_lights', 'led_bulbs', 'smart_lights', 'accessories']
            },
            brand: { type: 'string' },
            price: {
              type: 'object',
              properties: {
                cost: { type: 'number', minimum: 0 },
                wholesale: { type: 'number', minimum: 0 },
                retail: { type: 'number', minimum: 0 }
              }
            },
            images: {
              type: 'array',
              items: { type: 'string', description: 'Image URL' }
            },
            specifications: {
              type: 'object',
              properties: {
                wattage: { type: 'number' },
                voltage: { type: 'string' },
                lightType: { type: 'string' },
                material: { type: 'string' },
                dimensions: { type: 'string' },
                weight: { type: 'number' },
                color: { type: 'string' },
                style: { type: 'string' }
              }
            },
            tags: {
              type: 'array',
              items: { type: 'string' }
            },
            isActive: { type: 'boolean', default: true },
            totalSold: { type: 'number', default: 0 },
            averageRating: { type: 'number', default: 0 },
            reviewsCount: { type: 'number', default: 0 },
            createdAt: { type: 'string', format: 'date-time' }
          }
        },
        
        // Customer schemas
        Customer: {
          type: 'object',
          required: ['firstName', 'lastName', 'email'],
          properties: {
            _id: { type: 'string' },
            firstName: { type: 'string', minLength: 2, maxLength: 50 },
            lastName: { type: 'string', minLength: 2, maxLength: 50 },
            email: { type: 'string', format: 'email' },
            phone: { type: 'string' },
            address: {
              type: 'object',
              properties: {
                street: { type: 'string' },
                city: { type: 'string' },
                state: { type: 'string' },
                postalCode: { type: 'string' },
                country: { type: 'string', default: 'Bulgaria' }
              }
            },
            customerType: {
              type: 'string',
              enum: ['individual', 'business'],
              default: 'individual'
            },
            companyName: { type: 'string' },
            vatNumber: { type: 'string' },
            loyaltyProgram: {
              type: 'object',
              properties: {
                tier: { type: 'string', enum: ['bronze', 'silver', 'gold', 'platinum'] },
                points: { type: 'number', default: 0 },
                totalSpent: { type: 'number', default: 0 }
              }
            },
            registrationStore: { type: 'string' },
            lastOrderDate: { type: 'string', format: 'date-time' },
            isActive: { type: 'boolean', default: true },
            createdAt: { type: 'string', format: 'date-time' }
          }
        },
        
        // Order schemas
        Order: {
          type: 'object',
          required: ['customer', 'store', 'items'],
          properties: {
            _id: { type: 'string' },
            orderNumber: { type: 'string', description: 'Unique order number' },
            customer: { type: 'string', description: 'Customer ID' },
            store: { type: 'string', description: 'Store ID' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  product: { type: 'string' },
                  quantity: { type: 'number', minimum: 1 },
                  unitPrice: { type: 'number', minimum: 0 },
                  totalPrice: { type: 'number', minimum: 0 }
                }
              }
            },
            totals: {
              type: 'object',
              properties: {
                subtotal: { type: 'number' },
                discount: { type: 'number', default: 0 },
                tax: { type: 'number' },
                shipping: { type: 'number', default: 0 },
                total: { type: 'number' }
              }
            },
            status: {
              type: 'string',
              enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'],
              default: 'pending'
            },
            paymentStatus: {
              type: 'string',
              enum: ['pending', 'paid', 'failed', 'refunded'],
              default: 'pending'
            },
            paymentMethod: {
              type: 'string',
              enum: ['cash', 'card', 'bank_transfer', 'online']
            },
            deliveryInfo: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['pickup', 'delivery', 'shipping'] },
                address: { type: 'object' },
                scheduledDate: { type: 'string', format: 'date-time' },
                actualDate: { type: 'string', format: 'date-time' },
                notes: { type: 'string' }
              }
            },
            notes: { type: 'string' },
            createdBy: { type: 'string', description: 'User who created the order' },
            createdAt: { type: 'string', format: 'date-time' }
          }
        },
        
        // Common response schemas
        ApiResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            data: { type: 'object' },
            error: { type: 'string' }
          }
        },
        
        PaginatedResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: { type: 'array' },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'number' },
                limit: { type: 'number' },
                total: { type: 'number' },
                pages: { type: 'number' }
              }
            }
          }
        },
        
        ValidationError: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'Validation failed' },
            errors: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: { type: 'string' },
                  message: { type: 'string' }
                }
              }
            }
          }
        }
      },
      
      parameters: {
        PageParam: {
          name: 'page',
          in: 'query',
          description: 'Page number',
          required: false,
          schema: { type: 'integer', minimum: 1, default: 1 }
        },
        LimitParam: {
          name: 'limit',
          in: 'query',
          description: 'Number of items per page',
          required: false,
          schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 }
        },
        SearchParam: {
          name: 'search',
          in: 'query',
          description: 'Search term',
          required: false,
          schema: { type: 'string' }
        },
        SortParam: {
          name: 'sort',
          in: 'query',
          description: 'Sort field and direction (e.g., "name" or "-createdAt")',
          required: false,
          schema: { type: 'string' }
        }
      },
      
      responses: {
        NotFound: {
          description: 'Resource not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  message: { type: 'string', example: 'Resource not found' }
                }
              }
            }
          }
        },
        Unauthorized: {
          description: 'Authentication required',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  message: { type: 'string', example: 'Access denied. No token provided.' }
                }
              }
            }
          }
        },
        ValidationError: {
          description: 'Validation error',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ValidationError' }
            }
          }
        },
        ServerError: {
          description: 'Internal server error',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  message: { type: 'string', example: 'Internal server error' }
                }
              }
            }
          }
        }
      }
    },
    
    security: [{ bearerAuth: [] }],
    
    tags: [
      {
        name: 'Authentication',
        description: 'User authentication and authorization'
      },
      {
        name: 'Users',
        description: 'User management operations'
      },
      {
        name: 'Stores',
        description: 'Store management operations'
      },
      {
        name: 'Products',
        description: 'Product catalog management'
      },
      {
        name: 'Customers',
        description: 'Customer management operations'
      },
      {
        name: 'Orders',
        description: 'Order processing and management'
      },
      {
        name: 'Analytics',
        description: 'Business analytics and reporting'
      },
      {
        name: 'Inventory',
        description: 'Inventory management operations'
      },
      {
        name: 'Upload',
        description: 'File upload operations'
      },
      {
        name: 'Health',
        description: 'API health and monitoring'
      }
    ]
  },
  apis: [
    join(__dirname, '../routes/*.js'),
    join(__dirname, '../models/*.js'),
    join(__dirname, '../middleware/*.js'),
  ],
};

const specs = swaggerJsdoc(options);

// Custom CSS for Swagger UI
const customCss = `
  .swagger-ui .topbar { display: none; }
  .swagger-ui .info { margin: 50px 0; }
  .swagger-ui .info .title { color: #1976d2; }
  .swagger-ui .scheme-container { background: #fafafa; padding: 20px; border-radius: 5px; }
  .swagger-ui .btn.authorize { background-color: #1976d2; border-color: #1976d2; }
  .swagger-ui .btn.authorize:hover { background-color: #1565c0; }
`;

export const swaggerOptions = {
  customCss,
  customSiteTitle: 'Business Management System - Management API',
  customfavIcon: '/favicon.ico',
  swaggerOptions: {
    persistAuthorization: true,
    displayRequestDuration: true,
    docExpansion: 'none',
    filter: true,
    showExtensions: true,
    showCommonExtensions: true,
    tryItOutEnabled: true,
  }
};

export { specs, swaggerUi };
export default { specs, swaggerUi, swaggerOptions };