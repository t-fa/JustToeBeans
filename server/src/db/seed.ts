// Fills an empty development database with the placeholder images in
// server/sample-images, plus a few anonymous likes and comments so the counts
// have something to show. Run with `npm run db:seed`. Does nothing if any
// images already exist.

import { count } from "drizzle-orm";
import { openDatabase, schema } from "./index.js";

const { db, close } = await openDatabase();

try {
  const [{ n }] = await db.select({ n: count() }).from(schema.images);
  if (n > 0) {
    console.log(`Database already has ${n} images; not seeding.`);
  } else {
    const visitors = await db
      .insert(schema.visitors)
      .values(Array.from({ length: 6 }, () => ({})))
      .returning({ id: schema.visitors.id });

    const images = await db
      .insert(schema.images)
      .values(
        Array.from({ length: 12 }, (_, i) => {
          const key = `sample/bean-${String(i + 1).padStart(2, "0")}.svg`;
          return {
            storageKey: key,
            thumbnailKey: key,
            mimeType: "image/svg+xml",
            width: 400,
            height: 400,
            altText: `Placeholder toe beans ${i + 1}`,
            status: "approved" as const,
            reviewedAt: new Date(),
            // Stagger creation times so "newest first" has a stable order.
            createdAt: new Date(Date.now() - i * 60_000),
          };
        }),
      )
      .returning({ id: schema.images.id });

    // Visitor v likes every image whose index is divisible by (v + 1), which
    // gives the images a spread of like counts.
    const likes = images.flatMap((image, i) =>
      visitors.filter((_, v) => i % (v + 1) === 0).map((visitor) => ({ imageId: image.id, visitorId: visitor.id })),
    );
    await db.insert(schema.likes).values(likes);

    await db.insert(schema.comments).values([
      { imageId: images[0].id, visitorId: visitors[0].id, body: "Those beans! 😻" },
      { imageId: images[0].id, visitorId: visitors[1].id, body: "Pink beans are the best beans." },
      { imageId: images[3].id, visitorId: visitors[2].id, body: "Jellybean toes." },
    ]);

    console.log(`Seeded ${images.length} images, ${likes.length} likes, 3 comments.`);
  }
} finally {
  await close();
}
