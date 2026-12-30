import { describe, expect, it } from 'vitest';

import type { Subscription } from '../entities/Subscription';
import { ReminderService, type SubscriptionReminder } from './ReminderService';

describe('ReminderService', () => {
  const baseDate = new Date('2026-08-26T12:00:00.000Z');

  const mockSub = (overrides: Partial<Subscription> = {}): Subscription => ({
    id: 'sub-1',
    userId: 'usr-1',
    accountId: 'acc-1',
    categoryId: 'cat-1',
    name: 'Netflix 4K',
    amount: 45,
    currency: 'PEN',
    frequency: 'MONTHLY',
    nextDueDate: '2026-08-26T00:00:00.000Z',
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  });

  describe('calculateDaysRemaining', () => {
    it('returns 0 when due date matches today', () => {
      const days = ReminderService.calculateDaysRemaining(
        '2026-08-26',
        baseDate,
        'UTC',
      );
      expect(days).toBe(0);
    });

    it('returns 1 when due date is tomorrow even with ISO midnight timestamp', () => {
      const days = ReminderService.calculateDaysRemaining(
        '2026-08-27T00:00:00.000Z',
        baseDate,
        'UTC',
      );
      expect(days).toBe(1);
    });

    it('returns positive integer for future dates', () => {
      const days = ReminderService.calculateDaysRemaining(
        '2026-08-29',
        baseDate,
        'UTC',
      );
      expect(days).toBe(3);
    });

    it('returns negative integer for past dates', () => {
      const days = ReminderService.calculateDaysRemaining(
        '2026-08-24',
        baseDate,
        'UTC',
      );
      expect(days).toBe(-2);
    });
  });

  describe('calculateDaysRemaining in the session user zone (S1)', () => {
    // 2026-11-01T04:30Z is October 31 at 23:30 in Lima and November 1 at
    // 00:30 in Caracas: the two users are on different days.
    const boundaryInstant = new Date('2026-11-01T04:30:00.000Z');

    it('counts from the user local day, so "due today" is zone specific', () => {
      expect(
        ReminderService.calculateDaysRemaining(
          '2026-10-31',
          boundaryInstant,
          'America/Lima',
        ),
      ).toBe(0);
      expect(
        ReminderService.calculateDaysRemaining(
          '2026-10-31',
          boundaryInstant,
          'America/Caracas',
        ),
      ).toBe(-1);
      expect(
        ReminderService.calculateDaysRemaining(
          '2026-10-31',
          boundaryInstant,
          null,
        ),
      ).toBe(-1);
    });

    it('counts the days remaining in the user local day', () => {
      expect(
        ReminderService.calculateDaysRemaining(
          '2026-11-02',
          boundaryInstant,
          'America/Lima',
        ),
      ).toBe(2);
      expect(
        ReminderService.calculateDaysRemaining(
          '2026-11-02',
          boundaryInstant,
          'America/Caracas',
        ),
      ).toBe(1);
    });

    it('stays exact across a daylight-saving change', () => {
      expect(
        ReminderService.calculateDaysRemaining(
          '2026-03-09',
          new Date('2026-03-07T12:00:00.000Z'),
          'America/New_York',
        ),
      ).toBe(2);
    });
  });

  describe('evaluateUrgency', () => {
    it('classifies days < 0 as OVERDUE', () => {
      expect(ReminderService.evaluateUrgency(-1)).toBe('OVERDUE');
      expect(ReminderService.evaluateUrgency(-5)).toBe('OVERDUE');
    });

    it('classifies days = 0 as DUE_TODAY', () => {
      expect(ReminderService.evaluateUrgency(0)).toBe('DUE_TODAY');
    });

    it('classifies 1 <= days <= 3 as DUE_SOON', () => {
      expect(ReminderService.evaluateUrgency(1)).toBe('DUE_SOON');
      expect(ReminderService.evaluateUrgency(3)).toBe('DUE_SOON');
    });

    it('classifies days > 3 as NORMAL', () => {
      expect(ReminderService.evaluateUrgency(4)).toBe('NORMAL');
      expect(ReminderService.evaluateUrgency(15)).toBe('NORMAL');
    });
  });

  describe('getUrgencyBadgeText', () => {
    it('formats DUE_TODAY correctly', () => {
      expect(ReminderService.getUrgencyBadgeText(0, 'DUE_TODAY')).toBe(
        'Vence hoy',
      );
    });

    it('formats DUE_SOON for 1 day as Vence mañana', () => {
      expect(ReminderService.getUrgencyBadgeText(1, 'DUE_SOON')).toBe(
        'Vence mañana',
      );
    });

    it('formats DUE_SOON for multiple days', () => {
      expect(ReminderService.getUrgencyBadgeText(2, 'DUE_SOON')).toBe(
        'Vence en 2 días',
      );
    });

    it('formats OVERDUE for 1 day as Venció ayer', () => {
      expect(ReminderService.getUrgencyBadgeText(-1, 'OVERDUE')).toBe(
        'Venció ayer',
      );
    });

    it('formats OVERDUE for multiple days', () => {
      expect(ReminderService.getUrgencyBadgeText(-3, 'OVERDUE')).toBe(
        'Venció hace 3 días',
      );
    });
  });

  describe('getUrgentReminders', () => {
    const subscriptions: Subscription[] = [
      mockSub({
        id: 's1',
        name: 'Spotify',
        nextDueDate: '2026-08-26',
        amount: 29.9,
      }), // today (0)
      mockSub({
        id: 's2',
        name: 'iCloud',
        nextDueDate: '2026-08-25',
        amount: 9.9,
      }), // overdue (-1)
      mockSub({
        id: 's3',
        name: 'GSuite',
        nextDueDate: '2026-08-28',
        amount: 20,
      }), // due soon (2)
      mockSub({
        id: 's4',
        name: 'Hosting',
        nextDueDate: '2026-09-15',
        amount: 100,
      }), // normal (20)
      mockSub({
        id: 's5',
        name: 'Gym Inactive',
        nextDueDate: '2026-08-26',
        isActive: false,
      }), // inactive
    ];

    const accountsMap = { 'acc-1': 'Cuenta BCP' };
    const categoriesMap = {
      'cat-1': {
        name: 'Entretenimiento',
        icon: 'i-heroicons-film',
        color: '#EF4444',
      },
    };
    const formatFn = (amt: number, curr: string) => `${curr} ${amt.toFixed(2)}`;

    it('filters only active subscriptions due within threshold or overdue, sorted by urgency', () => {
      const reminders = ReminderService.getUrgentReminders({
        subscriptions,
        accountsMap,
        categoriesMap,
        formatFn,
        thresholdDays: 3,
        currentDate: baseDate,
        timezone: 'UTC',
      });

      expect(reminders.length).toBe(3);
      // Order should be overdue first (-1) -> today (0) -> soon (2)
      expect(reminders[0].subscription.id).toBe('s2'); // iCloud (-1)
      expect(reminders[0].urgency).toBe('OVERDUE');
      expect(reminders[0].urgencyBadgeText).toBe('Venció ayer');

      expect(reminders[1].subscription.id).toBe('s1'); // Spotify (0)
      expect(reminders[1].urgency).toBe('DUE_TODAY');
      expect(reminders[1].urgencyBadgeText).toBe('Vence hoy');

      expect(reminders[2].subscription.id).toBe('s3'); // GSuite (2)
      expect(reminders[2].urgency).toBe('DUE_SOON');
      expect(reminders[2].urgencyBadgeText).toBe('Vence en 2 días');
    });

    it('excludes subscriptions beyond threshold and inactive ones', () => {
      const reminders = ReminderService.getUrgentReminders({
        subscriptions,
        accountsMap,
        categoriesMap,
        formatFn,
        thresholdDays: 1, // Only -1, 0, 1
        currentDate: baseDate,
        timezone: 'UTC',
      });

      expect(reminders.length).toBe(2);
      expect(reminders.map((r) => r.subscription.id)).toEqual(['s2', 's1']);
    });

    it('classifies reminders by the session user local day (S1)', () => {
      const boundaryInstant = new Date('2026-11-01T04:30:00.000Z');
      const zoneSubscriptions: Subscription[] = [
        mockSub({
          id: 'boundary',
          name: 'Alquiler',
          nextDueDate: '2026-10-31',
        }),
        mockSub({ id: 'two-days', name: 'Seguro', nextDueDate: '2026-11-02' }),
      ];

      const lima = ReminderService.getUrgentReminders({
        subscriptions: zoneSubscriptions,
        accountsMap,
        formatFn,
        thresholdDays: 3,
        currentDate: boundaryInstant,
        timezone: 'America/Lima',
      });
      expect(lima.map((r) => [r.subscription.id, r.urgency])).toEqual([
        ['boundary', 'DUE_TODAY'],
        ['two-days', 'DUE_SOON'],
      ]);
      expect(lima[0].urgencyBadgeText).toBe('Vence hoy');

      const caracas = ReminderService.getUrgentReminders({
        subscriptions: zoneSubscriptions,
        accountsMap,
        formatFn,
        thresholdDays: 3,
        currentDate: boundaryInstant,
        timezone: 'America/Caracas',
      });
      expect(caracas.map((r) => [r.subscription.id, r.urgency])).toEqual([
        ['boundary', 'OVERDUE'],
        ['two-days', 'DUE_SOON'],
      ]);
      expect(caracas[0].urgencyBadgeText).toBe('Venció ayer');
    });
  });

  describe('buildNotificationPayload', () => {
    it('creates well-formatted browser notification payload', () => {
      const reminder: SubscriptionReminder = {
        subscription: mockSub({ id: 's1', name: 'Netflix 4K' }),
        accountName: 'BBVA Sueldo',
        categoryName: 'Streaming',
        formattedAmount: 'PEN 45.00',
        formattedDueDate: '26 ago',
        daysRemaining: 0,
        urgency: 'DUE_TODAY',
        urgencyBadgeText: 'Vence hoy',
        isActionable: true,
      };

      const payload = ReminderService.buildNotificationPayload(reminder);
      expect(payload.title).toBe('¡Vence hoy! Netflix 4K');
      expect(payload.body).toContain('PEN 45.00');
      expect(payload.body).toContain('BBVA Sueldo');
      expect(payload.tag).toBe('sub-reminder-s1');
    });
  });
});
