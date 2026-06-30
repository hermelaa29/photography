const bcrypt = require('bcrypt');
require('dotenv').config();
const prisma = require('./lib/prisma');

async function main() {
    const email = 'fasica@gmail.com';

    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
        const hashedPassword = await bcrypt.hash('fasicaAdmin123@', 10);
        const admin = await prisma.user.create({
            data: {
                name: 'fasika',
                email,
                password: hashedPassword,
                role: 'ADMIN',
            },
        });

        console.log(`Admin created: ${admin.email} (id: ${admin.id})`);
    } else {
        console.log('Admin account already exists. Skipping admin seed.');
    }

    // Seed Services
    const existingServices = await prisma.service.count();
    if (existingServices === 0) {
        await prisma.service.createMany({
            data: [
                {
                    name: "Photo Shoot",
                    description: "Professional photography for all occasions.",
                    options: JSON.stringify(["Wedding", "Portrait", "Graduation", "Event"])
                },
                {
                    name: "Videography",
                    description: "High-quality video recording and editing.",
                    options: JSON.stringify(["Music Video", "Commercial", "Wedding", "Documentary"])
                }
            ]
        });
        console.log("Seeded default services.");
    }
    await prisma.$disconnect();
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
