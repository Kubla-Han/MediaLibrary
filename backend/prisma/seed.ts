import "dotenv/config";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env["DATABASE_URL"];

if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required to run seed.");
}

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";

const SAMPLE_FOLDERS: ReadonlyArray<{
  id: string;
  name: string;
  slug: string;
  is_public: boolean;
}> = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    name: "Books",
    slug: "books",
    is_public: true,
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    name: "Movies",
    slug: "movies",
    is_public: true,
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    name: "Video Games",
    slug: "video-games",
    is_public: true,
  },
  {
    id: "20000000-0000-4000-8000-000000000004",
    name: "Anime",
    slug: "anime",
    is_public: true,
  },
  {
    id: "20000000-0000-4000-8000-000000000005",
    name: "Comics",
    slug: "comics",
    is_public: true,
  },
  {
    id: "20000000-0000-4000-8000-000000000006",
    name: "Manga",
    slug: "manga",
    is_public: true,
  },
  {
    id: "20000000-0000-4000-8000-000000000007",
    name: "Board Games",
    slug: "board-games",
    is_public: true,
  },
];

const SAMPLE_ITEMS: ReadonlyArray<{
  id: string;
  title: string;
  description: string;
  release_date: Date;
  cover_image_url: string;
  folder_id: string;
}> = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    title: "Dune",
    description:
      "Set on the desert planet Arrakis, Paul Atreides navigates noble house politics, ecological scarcity, and a prophetic destiny.",
    release_date: new Date("1965-08-01T00:00:00.000Z"),
    cover_image_url:
      "https://placehold.co/400x600/0f172a/fbbf24.png?text=Dune+(Book)",
    folder_id: "20000000-0000-4000-8000-000000000001",
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    title: "Blade Runner 2049",
    description:
      "Young Blade Runner K unearths a long-buried secret that leads him on a quest to find former LAPD officer Rick Deckard.",
    release_date: new Date("2017-10-06T00:00:00.000Z"),
    cover_image_url:
      "https://placehold.co/400x600/0f172a/38bdf8.png?text=Blade+Runner+2049",
    folder_id: "20000000-0000-4000-8000-000000000002",
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    title: "Elden Ring",
    description:
      "An expansive dark-fantasy action RPG set in the Lands Between, crafted with interconnected exploration and challenging combat.",
    release_date: new Date("2022-02-25T00:00:00.000Z"),
    cover_image_url:
      "https://placehold.co/400x600/0f172a/eab308.png?text=Elden+Ring",
    folder_id: "20000000-0000-4000-8000-000000000003",
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    title: "Frieren: Beyond Journey's End",
    description:
      "After a ten-year quest to defeat the Demon King, the elven mage Frieren embarks on a quiet journey to understand human mortality.",
    release_date: new Date("2023-09-29T00:00:00.000Z"),
    cover_image_url:
      "https://placehold.co/400x600/0f172a/a5b4fc.png?text=Frieren",
    folder_id: "20000000-0000-4000-8000-000000000004",
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    title: "Watchmen",
    description:
      "A deconstruction of costumed vigilantes set in an alternate Cold War 1985, exploring power, ethics, and historical paranoia.",
    release_date: new Date("1986-09-01T00:00:00.000Z"),
    cover_image_url:
      "https://placehold.co/400x600/0f172a/facc15.png?text=Watchmen",
    folder_id: "20000000-0000-4000-8000-000000000005",
  },
  {
    id: "10000000-0000-4000-8000-000000000006",
    title: "Vagabond",
    description:
      "Takehiko Inoue's illustrated retelling of the life of swordsman Miyamoto Musashi and his relentless pursuit of enlightenment.",
    release_date: new Date("1998-09-03T00:00:00.000Z"),
    cover_image_url:
      "https://placehold.co/400x600/0f172a/f87171.png?text=Vagabond",
    folder_id: "20000000-0000-4000-8000-000000000006",
  },
  {
    id: "10000000-0000-4000-8000-000000000007",
    title: "Terraforming Mars",
    description:
      "Competing corporations raise temperature, oxygen, and ocean coverage on Mars through deep engine-building and card drafting.",
    release_date: new Date("2016-09-01T00:00:00.000Z"),
    cover_image_url:
      "https://placehold.co/400x600/0f172a/fb923c.png?text=Terraforming+Mars",
    folder_id: "20000000-0000-4000-8000-000000000007",
  },
];

const SAMPLE_REVIEWS: ReadonlyArray<{
  item_id: string;
  rating: number;
  text: string;
}> = [
  {
    item_id: "10000000-0000-4000-8000-000000000001",
    rating: 10,
    text: "Unmatched world-building and political intrigue. Every chapter adds weight to Arrakis as a living ecosystem.",
  },
  {
    item_id: "10000000-0000-4000-8000-000000000002",
    rating: 9,
    text: "Roger Deakins' cinematography and Denis Villeneuve's pacing make every frame feel deliberate and haunting.",
  },
  {
    item_id: "10000000-0000-4000-8000-000000000003",
    rating: 9,
    text: "Extraordinary sense of discovery. Turning a corner and uncovering an entire subterranean region never gets old.",
  },
];

async function main(): Promise<void> {
  const demoUser = await prisma.user.upsert({
    where: { id: DEMO_USER_ID },
    update: {
      username: "demo_user",
      email: "demo@example.com",
    },
    create: {
      id: DEMO_USER_ID,
      username: "demo_user",
      email: "demo@example.com",
      password_hash: "$2b$10$dummyHash",
    },
  });

  console.log(`Seeded user: ${demoUser.username} (${demoUser.id})`);

  for (const folder of SAMPLE_FOLDERS) {
    await prisma.folder.upsert({
      where: { id: folder.id },
      update: {
        name: folder.name,
        slug: folder.slug,
        is_public: folder.is_public,
      },
      create: {
        id: folder.id,
        user_id: demoUser.id,
        name: folder.name,
        slug: folder.slug,
        is_public: folder.is_public,
      },
    });
  }

  console.log(`Seeded ${SAMPLE_FOLDERS.length} folders.`);

  for (const item of SAMPLE_ITEMS) {
    await prisma.item.upsert({
      where: { id: item.id },
      update: {
        title: item.title,
        description: item.description,
        release_date: item.release_date,
        cover_image_url: item.cover_image_url,
        folder_id: item.folder_id,
      },
      create: item,
    });
  }

  console.log(`Seeded ${SAMPLE_ITEMS.length} media items.`);

  for (const review of SAMPLE_REVIEWS) {
    await prisma.review.upsert({
      where: {
        user_id_item_id: {
          user_id: demoUser.id,
          item_id: review.item_id,
        },
      },
      update: {
        rating: review.rating,
        text: review.text,
      },
      create: {
        user_id: demoUser.id,
        item_id: review.item_id,
        rating: review.rating,
        text: review.text,
      },
    });
  }

  console.log(`Seeded ${SAMPLE_REVIEWS.length} reviews for ${demoUser.username}.`);
}

main()
  .catch((error: unknown) => {
    console.error("Database seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
