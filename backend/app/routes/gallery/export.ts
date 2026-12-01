import {
  createHash,
} from "node:crypto";
import {
  createReadStream,
  createWriteStream,
} from "node:fs";
import {
  mkdtemp,
  rm,
  stat,
} from "node:fs/promises";
import {
  tmpdir,
} from "node:os";
import {
  join,
} from "node:path";
import {
  pipeline,
} from "node:stream/promises";
import JSZip from "jszip";
import contentDisposition from "content-disposition";
import {
  StatusCodes,
} from "http-status-codes";
import {
  Router,
} from "../../helpers/route";
import {
  prisma,
} from "../../providers/prisma";
import {
  BUCKET_NAME,
  minio,
} from "../../providers/minio";
import {
  captureError,
} from "../../services/error-service";
import {
  extFromMime,
  lazyObjectStream,
  mapWithConcurrency,
  objectExists,
  objectSize,
  safeName,
  uniqueZipPaths,
} from "../../helpers/export";

type GalleryExportImage = {
  uid: string,
  name: string,
  photo: {
    original: {
      minioKey: string,
      mimeType: string,
      etag: string,
    },
  },
};

const CACHE_PREFIX = "exports/gallery/";
const ZIP_FILENAME = "Job_Fair_galerija.zip";

// The zip is public, so it is built once per gallery state and served from MinIO afterwards
const inFlightBuilds = new Map<string, Promise<boolean>>();

const buildOnce = (key: string, build: () => Promise<boolean>): Promise<boolean> => {
  const running = inFlightBuilds.get(key);
  if (running) {
    return running;
  }

  const promise = build().finally(() => inFlightBuilds.delete(key));
  inFlightBuilds.set(key, promise);
  return promise;
};

const removeStaleZips = async (keep: string) => {
  const stale: string[] = [];

  for await (const item of minio.listObjectsV2(BUCKET_NAME, CACHE_PREFIX, true)) {
    const { name } = item as { name?: string, };
    if (name && name !== keep) {
      stale.push(name);
    }
  }

  if (stale.length) {
    await minio.removeObjects(BUCKET_NAME, stale);
  }
};


const buildGalleryZip = async (images: GalleryExportImage[], key: string): Promise<boolean> => {
  const exists = await mapWithConcurrency(images, 8, (image) => objectExists(image.photo.original.minioKey));
  const available = images.filter((_, i) => exists[i]);
  const missing = images.filter((_, i) => !exists[i]);

  if (missing.length) {
    captureError(new Error("Gallery export: original image missing in storage"), {
      extra: {
        missing: missing.map((image) => image.photo.original.minioKey),
      },
    });
  }

  if (!available.length) {
    return false;
  }

  const zip = new JSZip();
  const zipPath = uniqueZipPaths();
  const pad = String(available.length).length;

  available.forEach((image, i) => {
    const { minioKey, mimeType } = image.photo.original;
    const baseName = `${ String(i + 1).padStart(pad, "0") }-${ safeName(image.name.replace(/\.[a-z0-9]{1,5}$/i, ""), 100, "image") }`;

    zip.file(zipPath("", baseName, extFromMime(mimeType)), lazyObjectStream(minioKey));
  });

  const dir = await mkdtemp(join(tmpdir(), "jf-gallery-"));
  const file = join(dir, "gallery.zip");

  try {
    await pipeline(zip.generateNodeStream({ type: "nodebuffer", streamFiles: true }), createWriteStream(file));

    const { size } = await stat(file);

    await minio.putObject(BUCKET_NAME, key, createReadStream(file), size, {
      "Content-Type": "application/zip",
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }

  try {
    await removeStaleZips(key);
  } catch (e) {
    captureError(e, { extra: { key } });
  }

  return true;
};

const router = new Router();

router.getRaw("/photos.zip", async (req, res) => {
  const images = await prisma.galleryImage.findMany({
    where: {
      visible: true,
    },
    orderBy: {
      order: "asc",
    },
    select: {
      uid: true,
      name: true,
      photo: {
        select: {
          original: {
            select: {
              minioKey: true,
              mimeType: true,
              etag: true,
            },
          },
        },
      },
    },
  });

  if (!images.length) {
    return res.sendStatus(StatusCodes.NOT_FOUND);
  }

  const fingerprint =
    createHash("sha256")
      .update(JSON.stringify(images.map((image) => [ image.uid, image.name, image.photo.original.etag ])))
      .digest("hex")
      .slice(0, 32)
  ;
  const key = `${ CACHE_PREFIX }${ fingerprint }.zip`;
  const etag = `"${ fingerprint }"`;

  res
    .header("etag", etag)
    .header("cache-control", "public, max-age=300")
  ;

  const ifNoneMatch = req.headers["if-none-match"];
  if (ifNoneMatch && ifNoneMatch.split(",").some((tag) => [ etag, `W/${ etag }`, "*" ].includes(tag.trim()))) {
    return res.status(StatusCodes.NOT_MODIFIED);
  }

  let size = await objectSize(key);

  if (null === size) {
    try {
      const built = await buildOnce(key, () => buildGalleryZip(images, key));
      if (!built) {
        return res.header("cache-control", "no-cache").sendStatus(StatusCodes.NOT_FOUND);
      }
    } catch (e) {
      captureError(e, { extra: { key } });
      return res.header("cache-control", "no-cache").sendStatus(StatusCodes.INTERNAL_SERVER_ERROR);
    }

    size = await objectSize(key);
    if (null === size) {
      return res.header("cache-control", "no-cache").sendStatus(StatusCodes.INTERNAL_SERVER_ERROR);
    }
  }

  res
    .header("content-type", "application/zip")
    .header("content-length", String(size))
    .header("content-disposition", contentDisposition(ZIP_FILENAME))
  ;

  try {
    await pipeline(await minio.getObject(BUCKET_NAME, key), res);
  } catch (e) {
    if ("ERR_STREAM_PREMATURE_CLOSE" === (e as { code?: unknown, }).code) {
      return;
    }

    captureError(e, { extra: { key } });
    res.destroy();
  }
});

export default router;
