import { BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { extname } from 'path';

const IMAGE_TYPES = ['.jpg', '.jpeg', '.png', '.webp'];

/** JPG, PNG or WebP up to 2 MB, saved in uploads/<folder> (REQ-PRD-4, REQ-SEC-11) */
export const imageUpload = (folder = '') => {
  const dir = folder ? `uploads/${folder}` : 'uploads';
  mkdirSync(dir, { recursive: true });
  return FileInterceptor('file', {
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ok = IMAGE_TYPES.includes(extname(file.originalname).toLowerCase()) && /^image\/(jpeg|png|webp)$/.test(file.mimetype);
      cb(ok ? null : new BadRequestException('Use a JPG, PNG or WebP image.'), ok);
    },
    storage: diskStorage({
      destination: dir,
      filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${extname(file.originalname).toLowerCase()}`),
    }),
  });
};
