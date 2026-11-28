import prisma from '../lib/prisma.js';

export async function getTodayDoses(req, res) {
  try {
    const elderId = req.user.id;
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    // Fetch elder's active medications with rules
    const medications = await prisma.medication.findMany({
      where: { elderId, active: true },
      include: { scheduleRule: true },
    });

    // Ensure DoseInstances exist for today
    for (const med of medications) {
      const times = med.scheduleRule?.timesJson || [];
      for (const timeStr of times) {
        const [h, m] = timeStr.split(':').map(Number);
        const scheduledTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h || 8, m || 0);

        const exists = await prisma.doseInstance.findFirst({
          where: {
            medicationId: med.id,
            scheduledForUtc: {
              gte: new Date(scheduledTime.getTime() - 60000),
              lte: new Date(scheduledTime.getTime() + 60000),
            },
          },
        });

        if (!exists) {
          await prisma.doseInstance.create({
            data: {
              medicationId: med.id,
              scheduledForUtc: scheduledTime,
              status: 'PENDING',
            },
          });
        }
      }
    }

    // Retrieve today's dose instances
    const doses = await prisma.doseInstance.findMany({
      where: {
        medication: { elderId },
        scheduledForUtc: { gte: startOfDay, lte: endOfDay },
      },
      include: { medication: true },
      orderBy: { scheduledForUtc: 'asc' },
    });

    const formatted = doses.map((d) => {
      const timeStr = `${String(d.scheduledForUtc.getHours()).padStart(2, '0')}:${String(
        d.scheduledForUtc.getMinutes()
      ).padStart(2, '0')}`;

      return {
        id: d.id,
        medicationId: d.medicationId,
        name: d.medication.name,
        strength: d.medication.strength,
        instructions: d.medication.instructions,
        time: timeStr,
        status: d.status,
        scheduledFor: d.scheduledForUtc,
        loggedAt: d.loggedAt,
        note: d.note,
      };
    });

    res.json({ doses: formatted });
  } catch (err) {
    console.error('Get today doses error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Could not fetch today doses.' } });
  }
}

export async function updateDoseStatus(req, res) {
  try {
    const { id } = req.params;
    const { status, note } = req.body;
    const userId = req.user.id;

    if (!['TAKEN', 'SKIPPED', 'PENDING', 'MISSED'].includes(status)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid dose status.' } });
    }

    const dose = await prisma.doseInstance.findUnique({
      where: { id },
      include: { medication: true },
    });

    if (!dose) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Dose record not found.' } });
    }

    const updated = await prisma.doseInstance.update({
      where: { id },
      data: {
        status,
        note: note || null,
        loggedAt: new Date(),
        loggedByUserId: userId,
      },
      include: { medication: true },
    });

    // If taken, decrement pill supply
    if (status === 'TAKEN' && dose.medication.quantityRemaining && dose.medication.quantityRemaining > 0) {
      await prisma.medication.update({
        where: { id: dose.medicationId },
        data: { quantityRemaining: dose.medication.quantityRemaining - 1 },
      });
    }

    res.json({ dose: updated });
  } catch (err) {
    console.error('Update dose status error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Could not record dose status.' } });
  }
}

export async function getAdherenceSummary(req, res) {
  try {
    const elderId = req.user.id;
    const totalDoses = await prisma.doseInstance.count({
      where: { medication: { elderId } },
    });

    const takenDoses = await prisma.doseInstance.count({
      where: { medication: { elderId }, status: 'TAKEN' },
    });

    const rate = totalDoses > 0 ? Math.round((takenDoses / totalDoses) * 100) : 100;

    res.json({
      rate,
      totalDoses,
      takenDoses,
    });
  } catch (err) {
    console.error('Adherence summary error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Could not fetch adherence summary.' } });
  }
}
