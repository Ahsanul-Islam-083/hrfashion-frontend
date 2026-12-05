/**
 * Clear the JWKS stored in MongoDB so better-auth regenerates a signing
 * keypair encrypted with the CURRENT BETTER_AUTH_SECRET.
 *
 * Fixes: "Failed to decrypt private key. Make sure the secret currently in
 * use is the same as the one used to encrypt the private key."
 *
 * Side effect: previously issued JWTs become invalid — any active logins
 * (including backend-authenticated requests) must sign in again. Only the
 * `jwks` collection is touched; user/session data is untouched.
 *
 * Run: npx tsx scripts/clear-jwks.ts  (from hrfashion-frontend/)
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const client = (await import("../src/lib/mongodb")).default;

  await client.connect();
  const db = client.db(process.env.DATABASE_NAME as string);

  const jwksCollection = db.collection("jwks");
  const count = await jwksCollection.countDocuments();

  if (count === 0) {
    console.log("ℹ️ jwks collection is already empty. Nothing to do.");
    return;
  }

  const result = await jwksCollection.deleteMany({});
  console.log(`✅ Deleted ${result.deletedCount} jwks record(s).`);
  console.log("Restart the Next.js dev server so better-auth can regenerate the keypair with the current secret.");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
