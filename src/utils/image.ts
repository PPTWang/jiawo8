// 图片加固工具：真实文件头（magic bytes）校验 + 元数据剥离。
// Workers 环境没有 sharp / libvips，无法重新编码像素，这里只做字节级裁剪：
// 移除 JPEG 的 APPn/EXIF/注释段、PNG 的文本/EXIF 块、WebP 的 EXIF/XMP 块，
// 不改动图像本身的像素数据。解析失败时原样返回，避免把图片剪坏。

export type ImageType = "jpeg" | "png" | "webp";

export const IMAGE_META: Record<ImageType, { ext: string; contentType: string }> = {
  jpeg: { ext: "jpg", contentType: "image/jpeg" },
  png: { ext: "png", contentType: "image/png" },
  webp: { ext: "webp", contentType: "image/webp" },
};

function eq(src: Uint8Array, offset: number, bytes: number[]): boolean {
  for (let i = 0; i < bytes.length; i++) {
    if (src[offset + i] !== bytes[i]) return false;
  }
  return true;
}

/** 按文件头判断真实图片类型；SVG / 伪装图片 / 其他格式一律返回 null */
export function detectImageType(src: Uint8Array): ImageType | null {
  if (src.length < 12) return null;
  // JPEG: FF D8 FF
  if (src[0] === 0xff && src[1] === 0xd8 && src[2] === 0xff) return "jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (eq(src, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  // WebP: "RIFF" .... "WEBP"
  if (
    eq(src, 0, [0x52, 0x49, 0x46, 0x46]) &&
    eq(src, 8, [0x57, 0x45, 0x42, 0x50])
  ) {
    return "webp";
  }
  return null;
}

function readU16BE(src: Uint8Array, i: number): number {
  return (src[i] << 8) | src[i + 1];
}

function stripJpeg(src: Uint8Array): Uint8Array {
  const n = src.length;
  const out: number[] = [];
  out.push(0xff, 0xd8);
  let i = 2;

  while (i < n) {
    if (src[i] !== 0xff) {
      out.push(src[i]);
      i++;
      continue;
    }
    if (i + 1 >= n) return src;
    const marker = src[i + 1];

    //  standalone 标记：SOI / EOI / RSTn，不带长度段
    if (marker === 0xd8) {
      out.push(0xff, 0xd8);
      i += 2;
      continue;
    }
    if (marker === 0xd9) {
      out.push(0xff, 0xd9);
      break;
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      out.push(src[i], marker);
      i += 2;
      continue;
    }

    if (i + 3 >= n) return src;
    const segLen = readU16BE(src, i + 2);
    if (segLen < 2 || i + segLen + 2 > n) return src;

    // SOS 之后是熵编码数据，一直拷到下一个标记（EOI / RST）为止
    if (marker === 0xda) {
      for (let k = i; k < i + segLen + 2; k++) out.push(src[k]);
      let j = i + segLen + 2;
      while (j < n) {
        if (src[j] === 0xff) {
          const next = src[j + 1];
          if (next === 0x00) {
            // 熵流里的 FF 必须转义为 FF00，这一对字节要原样保留，
            // 只跳过不拷贝会让后续熵流整体错位，整图解码成纯色横带
            out.push(0xff, 0x00);
            j += 2;
            continue; // 填充字节，不是真标记
          }
          break;
        }
        out.push(src[j]);
        j++;
      }
      i = j;
      continue;
    }

    // 保留：SOF(0xC0-CF)、DHT(0xC4)、DQT(0xDB)、DRI(0xDD)
    const keep =
      (marker >= 0xc0 && marker <= 0xcf) ||
      marker === 0xc4 ||
      marker === 0xdb ||
      marker === 0xdd;
    if (keep) {
      for (let k = i; k < i + segLen + 2; k++) out.push(src[k]);
    }
    // 其余 APPn(0xE0-EF)、COM(0xFE) 等元数据段整体丢弃
    i += segLen + 2;
  }

  return new Uint8Array(out);
}

function stripPng(src: Uint8Array): Uint8Array {
  const n = src.length;
  const out: number[] = [];
  // PNG 签名 8 字节原样保留
  for (let k = 0; k < 8; k++) out.push(src[k]);

  // 丢弃这些文本 / 元数据块；图像相关块（IHDR/PLTE/tRNS/IDAT/IEND 等）保留
  const drop = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "iCCP", "gAMA", "cHRM", "XMP "]);
  let i = 8;

  while (i + 12 <= n) {
    const len = (src[i] << 24) | (src[i + 1] << 16) | (src[i + 2] << 8) | src[i + 3];
    const type = String.fromCharCode(src[i + 4], src[i + 5], src[i + 6], src[i + 7]);
    const chunkEnd = i + 12 + len;
    if (chunkEnd > n) return src;
    if (!drop.has(type)) {
      for (let k = i; k < chunkEnd; k++) out.push(src[k]);
    }
    i = chunkEnd;
    if (type === "IEND") break;
  }

  return new Uint8Array(out);
}

function fourcc(src: Uint8Array, i: number): string {
  return String.fromCharCode(src[i], src[i + 1], src[i + 2], src[i + 3]);
}

function readU32LE(src: Uint8Array, i: number): number {
  return src[i] | (src[i + 1] << 8) | (src[i + 2] << 16) | (src[i + 3] << 24);
}

function stripWebp(src: Uint8Array): Uint8Array {
  const n = src.length;
  const out: number[] = [];
  // RIFF 头 12 字节先拷下来（总大小最后回填）
  for (let k = 0; k < 12; k++) out.push(src[k]);

  const drop = new Set(["EXIF", "XMP "]);
  let i = 12;

  while (i + 8 <= n) {
    const type = fourcc(src, i);
    const len = readU32LE(src, i + 4);
    const chunkEnd = i + 8 + len + (len & 1 ? 1 : 0);
    if (chunkEnd > n) return src;
    if (!drop.has(type)) {
      for (let k = i; k < chunkEnd; k++) out.push(src[k]);
    }
    i = chunkEnd;
  }

  // 回填 RIFF 总大小（LE）：文件总长 - 8
  const total = out.length - 8;
  out[4] = total & 0xff;
  out[5] = (total >> 8) & 0xff;
  out[6] = (total >> 16) & 0xff;
  out[7] = (total >> 24) & 0xff;

  return new Uint8Array(out);
}

/** 剥离图片中的 EXIF / 文本注释等元数据；解析失败时返回原始字节 */
export function stripImageMetadata(src: Uint8Array, type: ImageType): Uint8Array {
  try {
    if (type === "jpeg") return stripJpeg(src);
    if (type === "png") return stripPng(src);
    return stripWebp(src);
  } catch {
    return src;
  }
}
