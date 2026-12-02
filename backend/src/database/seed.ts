import 'dotenv/config';
import 'reflect-metadata';
import * as bcrypt from 'bcryptjs';
import { DataSource, IsNull } from 'typeorm';
import { dbOptions } from './data-source';
import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { CATALOG, IMAGES, SIZES, STAFF } from './seed-data';
import { Category } from '../entities/category.entity';
import { Product } from '../entities/product.entity';
import { Staff } from '../entities/staff.entity';

const SEED_IMAGES = join(process.cwd(), 'seed-images');
const UPLOADS = join(process.cwd(), 'uploads', 'products');

/** copies the product photo into uploads/products (if missing) and returns its URL */
function productImage(name: string) {
  const file = IMAGES[name];
  if (!file || !existsSync(join(SEED_IMAGES, file))) return null;
  mkdirSync(UPLOADS, { recursive: true });
  if (!existsSync(join(UPLOADS, file))) copyFileSync(join(SEED_IMAGES, file), join(UPLOADS, file));
  return `/uploads/products/${file}`;
}

// Loads the categories, sample products (with photos and sizes) and one account per staff role.
// Safe to run again: it skips anything that already exists.
async function seed() {
  const db = await new DataSource({ ...dbOptions(), synchronize: true }).initialize();
  const staffRepo = db.getRepository(Staff);
  const catRepo = db.getRepository(Category);
  const productRepo = db.getRepository(Product);

  const passwordHash = await bcrypt.hash('RedBasket@123', 10);
  for (const s of STAFF) {
    if (await staffRepo.findOneBy({ email: s.email })) continue;
    // the seeded accounts can log in straight away; new staff get a temporary password
    await staffRepo.save({ ...s, passwordHash, mustChangePassword: false });
  }

  let sku = 1000;
  for (const [catName, subs] of Object.entries(CATALOG)) {
    const cat = (await catRepo.findOne({ where: { name: catName, parent: IsNull() } }))
      ?? (await catRepo.save({ name: catName, parent: null }));
    for (const [subName, rows] of Object.entries(subs)) {
      const sub = (await catRepo.findOne({ where: { name: subName, parent: { id: cat.id } } }))
        ?? (await catRepo.save({ name: subName, parent: cat }));
      for (const [name, brand, unit, price, stock] of rows) {
        sku++;
        const imageUrl = productImage(name);
        const existing = await productRepo.findOneBy({ name });
        if (existing) {
          // fill in a photo or sizes that an older database does not have yet, never overwrite what staff changed
          if (!existing.imageUrl && imageUrl) existing.imageUrl = imageUrl;
          if (!existing.sizes?.length && SIZES[name]) existing.sizes = SIZES[name];
          await productRepo.save(existing);
          continue;
        }
        await productRepo.save({
          name, brand, unit, price, sku: 'RB-' + sku, category: sub, imageUrl, sizes: SIZES[name] ?? [],
          costPrice: Math.round(price * 0.78),
          description: `${name} by ${brand}. Checked at our warehouse before it is packed for you.`,
          inventory: { quantityOnHand: stock, reorderPoint: 10 },
        });
      }
    }
  }
  console.log('Seed finished. Staff password for every seeded account: RedBasket@123');
  await db.destroy();
}

seed().catch((e) => {
  console.error(e);
  process.exit(1);
});
