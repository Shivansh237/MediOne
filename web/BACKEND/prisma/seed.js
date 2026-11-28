import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const elderPassword = process.env.DEMO_ELDER_PASSWORD;
  const caregiverPassword = process.env.DEMO_CAREGIVER_PASSWORD;

  if (!elderPassword || !caregiverPassword) {
    throw new Error(
      'Set DEMO_ELDER_PASSWORD and DEMO_CAREGIVER_PASSWORD in .env before seeding.'
    );
  }

  const elder = await prisma.user.upsert({
    where: { email: 'elder.demo@medicinecompanion.local' },
    update: {},
    create: {
      email: 'elder.demo@medicinecompanion.local',
      passwordHash: await bcrypt.hash(elderPassword, 12),
      role: 'ELDER',
      displayName: 'Demo Elder',
      timezone: 'Asia/Kolkata',
    },
  });

  const caregiver = await prisma.user.upsert({
    where: { email: 'caregiver.demo@medicinecompanion.local' },
    update: {},
    create: {
      email: 'caregiver.demo@medicinecompanion.local',
      passwordHash: await bcrypt.hash(caregiverPassword, 12),
      role: 'CAREGIVER',
      displayName: 'Demo Caregiver',
      timezone: 'Asia/Kolkata',
    },
  });

  await prisma.careRelationship.upsert({
    where: {
      caregiverId_elderId: {
        caregiverId: caregiver.id,
        elderId: elder.id,
      },
    },
    update: {},
    create: {
      caregiverId: caregiver.id,
      elderId: elder.id,
    },
  });

  console.log('Seed complete.');
  console.log(`  Elder:     ${elder.email} (${elder.id})`);
  console.log(`  Caregiver: ${caregiver.email} (${caregiver.id})`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
