import { userSeed } from "./users/seed";

const seed = async (): Promise<void> => {
  console.info("Starting database seeding...\n");

  await userSeed();

  console.info("\nDatabase seeding complete.");
};

try {
  await seed();
} catch (error) {
  console.error("Seeding failed:", error);
  process.exit(1);
}

process.exit(0);
