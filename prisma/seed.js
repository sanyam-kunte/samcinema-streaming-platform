const bcrypt = require('bcrypt');
const prisma = require('../src/utils/prisma');

async function main() {
  const adminEmail = 'admin@samcinema.com';
  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existing) {
    const hash = await bcrypt.hash('admin123', 10);
    await prisma.user.create({
      data: {
        email: adminEmail,
        username: 'admin',
        displayName: 'Administrator',
        passwordHash: hash,
        role: 'ADMIN',
        preferences: {
          create: {
            favoriteGenres: [],
            language: 'en',
            country: 'IN',
            autoplayNext: true,
          },
        },
      },
    });
    console.log('Seeded admin user: admin@samcinema.com / admin123');
  } else {
    console.log('Admin user already exists:', existing.email);
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
