import { LocalNotifications } from '@capacitor/local-notifications';
import { isNative } from './platform';
import { formatTime } from '../../utils/formatTime';

const CHANNEL = 'dose-reminders';
const FOLLOW_UP_MINUTES = 30;
let ready = false;

// Notification ids must be 32-bit ints; derive them from medicine + time so a
// reschedule replaces the same reminder instead of stacking a new one.
function idFor(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(hash) % 2_000_000_000;
}

async function setup() {
  if (ready) return;
  if (isNative) {
    // Private on the lock screen: the text never names the medicine anyway.
    await LocalNotifications.createChannel({
      id: CHANNEL,
      name: 'Medicine reminders',
      description: 'Reminders for scheduled doses',
      importance: 5,
      visibility: 0,
      vibration: true,
    });
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: 'DOSE',
          actions: [
            { id: 'taken', title: 'I took it' },
            { id: 'snooze', title: 'Remind me in 10 min' },
          ],
        },
      ],
    });
  }
  ready = true;
}

export async function remindersAllowed() {
  try {
    const { display } = await LocalNotifications.checkPermissions();
    return display === 'granted';
  } catch {
    return false;
  }
}

export async function askForReminders() {
  try {
    const { display } = await LocalNotifications.requestPermissions();
    return display === 'granted';
  } catch {
    return false;
  }
}

async function cancelAll() {
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) {
    await LocalNotifications.cancel({ notifications: notifications.map((n) => ({ id: n.id })) });
  }
}

// Rebuilds the next 48 hours of reminders from the doses the server expects.
export async function syncReminders(doses) {
  if (!(await remindersAllowed())) return 0;
  await setup();
  await cancelAll();

  const now = Date.now();
  const notifications = [];
  for (const dose of doses) {
    if (dose.status !== 'PENDING') continue;
    const at = new Date(dose.scheduledForUtc);
    const key = `${dose.medicationId}|${dose.scheduledForUtc}`;
    const extra = { medicationId: dose.medicationId, scheduledForUtc: dose.scheduledForUtc, doseId: dose.id };
    const time = formatTime(dose.time);

    if (+at > now) {
      notifications.push({
        id: idFor(key),
        title: 'Time for your medicine',
        body: `Your ${time} medicine is due. Tap to open MediOne.`,
        schedule: { at, allowWhileIdle: true },
        channelId: CHANNEL,
        actionTypeId: 'DOSE',
        extra,
      });
    }
    const followUp = new Date(+at + FOLLOW_UP_MINUTES * 60000);
    if (+followUp > now) {
      notifications.push({
        id: idFor(`${key}|follow`),
        title: 'Did you take your medicine?',
        body: `Your ${time} medicine has not been marked yet.`,
        schedule: { at: followUp, allowWhileIdle: true },
        channelId: CHANNEL,
        actionTypeId: 'DOSE',
        extra,
      });
    }
  }

  if (notifications.length) {
    await LocalNotifications.schedule({ notifications: notifications.slice(0, 60) });
  }
  return notifications.length;
}

export async function snoozeReminder(dose, minutes = 10) {
  if (!(await remindersAllowed())) return false;
  await setup();
  await LocalNotifications.schedule({
    notifications: [
      {
        id: idFor(`${dose.medicationId}|${dose.scheduledForUtc}|snooze|${Date.now()}`),
        title: 'Reminder: time for your medicine',
        body: `Your ${dose.time ? `${formatTime(dose.time)} ` : ''}medicine is still waiting.`,
        schedule: { at: new Date(Date.now() + minutes * 60000), allowWhileIdle: true },
        channelId: CHANNEL,
        actionTypeId: 'DOSE',
        extra: { medicationId: dose.medicationId, scheduledForUtc: dose.scheduledForUtc, doseId: dose.id },
      },
    ],
  });
  return true;
}

export async function sendTestReminder(seconds = 10) {
  if (!(await remindersAllowed()) && !(await askForReminders())) return false;
  await setup();
  await LocalNotifications.schedule({
    notifications: [
      {
        id: idFor(`test|${Date.now()}`),
        title: 'Time for your medicine',
        body: 'This is a test reminder from MediOne.',
        schedule: { at: new Date(Date.now() + seconds * 1000), allowWhileIdle: true },
        channelId: CHANNEL,
      },
    ],
  });
  return true;
}

export async function stopAllReminders() {
  try {
    await cancelAll();
  } catch {
    // nothing scheduled
  }
}

// "I took it" / "Remind me" pressed on a notification.
export function onReminderAction(handler) {
  if (!isNative) return () => {};
  const listener = LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    handler(event.actionId, event.notification.extra || {});
  });
  return () => listener.then((l) => l.remove());
}
