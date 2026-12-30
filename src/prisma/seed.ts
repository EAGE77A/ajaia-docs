import "dotenv/config";
import { db } from "../lib/prisma";

const users = [
  { name: "Alice", email: "alice@ajaia.test" },
  { name: "Bob", email: "bob@ajaia.test" },
];

async function main() {
  for (const user of users) {
    const existing = await db.orm.public.User.where({ email: user.email }).first();
    if (!existing) await db.orm.public.User.create(user);
    console.log(`${existing ? "Exists " : "Created"} ${user.email}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());