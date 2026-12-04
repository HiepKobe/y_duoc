import { ArticlesModule } from './articles/articles.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { DataSourcesModule } from './data-sources/data-sources.module.js';
import { DiseasesModule } from './diseases/diseases.module.js';
import { FavoritesModule } from './favorites/favorites.module.js';
import { HomeModule } from './home/home.module.js';
import { IngredientsModule } from './ingredients/ingredients.module.js';
import { LookupsModule } from './lookups/lookups.module.js';
import { ManufacturersModule } from './manufacturers/manufacturers.module.js';
import { MediaModule } from './media/media.module.js';
import { ProductsModule } from './products/products.module.js';
import { RolesModule } from './roles/roles.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { UsersModule } from './users/users.module.js';

/** Module nghiệp vụ theo domain (SYSTEM_ARCHITECTURE §2.2). */
export const DOMAIN_MODULES = [
  LookupsModule,
  DataSourcesModule,
  ManufacturersModule,
  CategoriesModule,
  IngredientsModule,
  DiseasesModule,
  ProductsModule,
  ArticlesModule,
  MediaModule,
  UsersModule,
  RolesModule,
  ReviewsModule,
  FavoritesModule,
  HomeModule,
];
