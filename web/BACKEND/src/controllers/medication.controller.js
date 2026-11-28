import prisma from '../lib/prisma.js';

export async function listMedications(req, res) {
  try {
    const elderId = req.user.id;
    const medications = await prisma.medication.findMany({
      where: { elderId, active: true },
      include: { scheduleRule: true },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = medications.map((m) => ({
      id: m.id,
      name: m.name,
      strength: m.strength,
      instructions: m.instructions,
      quantityRemaining: m.quantityRemaining,
      refillThreshold: m.refillThreshold,
      active: m.active,
      times: m.scheduleRule?.timesJson || [],
      days: m.scheduleRule?.daysOfWeekJson || ['EVERY_DAY'],
      createdAt: m.createdAt,
    }));

    res.json({ medications: formatted });
  } catch (err) {
    console.error('List medications error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Could not fetch medications.' } });
  }
}

export async function createMedication(req, res) {
  try {
    const elderId = req.user.id;
    const { name, strength, instructions, quantityRemaining, refillThreshold, times, days } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Medication name is required.' } });
    }

    const timesArray = Array.isArray(times) && times.length ? times : ['08:00'];
    const daysArray = Array.isArray(days) && days.length ? days : ['EVERY_DAY'];

    const medication = await prisma.medication.create({
      data: {
        elderId,
        name: name.trim(),
        strength: strength?.trim() || null,
        instructions: instructions?.trim() || 'As prescribed',
        quantityRemaining: quantityRemaining !== undefined ? Number(quantityRemaining) : 30,
        refillThreshold: refillThreshold !== undefined ? Number(refillThreshold) : 7,
        active: true,
        scheduleRule: {
          create: {
            timesJson: timesArray,
            daysOfWeekJson: daysArray,
            startDate: new Date(),
            active: true,
          },
        },
      },
      include: { scheduleRule: true },
    });

    res.status(201).json({
      medication: {
        id: medication.id,
        name: medication.name,
        strength: medication.strength,
        instructions: medication.instructions,
        quantityRemaining: medication.quantityRemaining,
        refillThreshold: medication.refillThreshold,
        active: medication.active,
        times: medication.scheduleRule?.timesJson || [],
        days: medication.scheduleRule?.daysOfWeekJson || [],
      },
    });
  } catch (err) {
    console.error('Create medication error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Could not create medication.' } });
  }
}

export async function updateMedication(req, res) {
  try {
    const elderId = req.user.id;
    const { id } = req.params;
    const { name, strength, instructions, quantityRemaining, refillThreshold, times } = req.body;

    const existing = await prisma.medication.findFirst({
      where: { id, elderId, active: true },
    });

    if (!existing) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Medication not found.' } });
    }

    const updateData = {};
    if (name) updateData.name = name.trim();
    if (strength !== undefined) updateData.strength = strength ? strength.trim() : null;
    if (instructions !== undefined) updateData.instructions = instructions.trim();
    if (quantityRemaining !== undefined) updateData.quantityRemaining = Number(quantityRemaining);
    if (refillThreshold !== undefined) updateData.refillThreshold = Number(refillThreshold);

    if (times && Array.isArray(times)) {
      await prisma.scheduleRule.upsert({
        where: { medicationId: id },
        create: {
          medicationId: id,
          timesJson: times,
          daysOfWeekJson: ['EVERY_DAY'],
          startDate: new Date(),
        },
        update: { timesJson: times },
      });
    }

    const updated = await prisma.medication.update({
      where: { id },
      data: updateData,
      include: { scheduleRule: true },
    });

    res.json({
      medication: {
        id: updated.id,
        name: updated.name,
        strength: updated.strength,
        instructions: updated.instructions,
        quantityRemaining: updated.quantityRemaining,
        refillThreshold: updated.refillThreshold,
        active: updated.active,
        times: updated.scheduleRule?.timesJson || [],
      },
    });
  } catch (err) {
    console.error('Update medication error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Could not update medication.' } });
  }
}

export async function deleteMedication(req, res) {
  try {
    const elderId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.medication.findFirst({
      where: { id, elderId },
    });

    if (!existing) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Medication not found.' } });
    }

    await prisma.medication.update({
      where: { id },
      data: { active: false },
    });

    res.json({ success: true, message: 'Medication deactivated.' });
  } catch (err) {
    console.error('Delete medication error:', err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Could not delete medication.' } });
  }
}
