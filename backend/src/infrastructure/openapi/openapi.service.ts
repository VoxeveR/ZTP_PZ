import { Injectable, INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerDocumentOptions, SwaggerModule } from '@nestjs/swagger';
import { ProductsModule } from '../../features/products/products.module';
import { ProductHistoryModule } from '../../features/product-history/product-history.module';
import { NotificationsModule } from '../../features/notifications/notifications.module';
import { IdentityModule } from '../../features/identity/identity.module';
import { CartModule } from '../../features/cart/cart.module';
import { OrdersModule } from '../../features/orders/orders.module';

@Injectable()
export class OpenApiService {
  setup(app: INestApplication): void {
    // /docs documents the whole API; the other pages show one functional area each.
    this.publish(app, 'docs', 'ZTP API', 'Products, product history, notifications, identity, cart and orders');
    this.publish(app, 'products-docs', 'Products API', 'Products CRUD, validation, PATCH and product history', [
      ProductsModule,
      ProductHistoryModule,
    ]);
    this.publish(app, 'notifications-docs', 'Notifications API', 'Scheduled notifications with UTC times', [
      NotificationsModule,
    ]);
    this.publish(app, 'identity-docs', 'Identity API', 'Registration, cookie sessions (auth_token), current user', [
      IdentityModule,
    ]);
    this.publish(
      app,
      'cart-docs',
      'Cart API',
      'Cart, checkout, order history and completing orders (log in at /identity-docs first)',
      [CartModule, OrdersModule],
    );
  }

  private publish(
    app: INestApplication,
    path: string,
    title: string,
    description: string,
    include?: SwaggerDocumentOptions['include'],
  ) {
    const config = new DocumentBuilder().setTitle(title).setDescription(description).setVersion('2.1').build();
    SwaggerModule.setup(path, app, SwaggerModule.createDocument(app, config, { include }));
  }
}
